-- 복구용. rollback/20261227235000_shared_editing.sql을 실행한 DB에서 한 번만 실행한다.
-- 되돌리기가 지운 것만 다시 만들고, 이어서 아직 적용하지 않은 두 migration을 적용한다.
-- 책의 사진과 글은 바꾸지 않는다. 도중에 오류가 나면 아무것도 바뀌지 않는다.
begin;
do $check$
begin
  if to_regprocedure('public.change_book(uuid, uuid, jsonb, integer, uuid)') is not null then
    raise exception '이미 복구되어 있습니다. 다시 실행하지 않아도 됩니다.';
  end if;
  if to_regprocedure('public.change_book(uuid, uuid, jsonb, integer)') is not null or to_regprocedure('private.book_v3(jsonb, uuid)') is null then
    raise exception '이 파일이 필요한 상태가 아닙니다. supabase/migrations의 파일을 차례로 실행하세요.';
  end if;
end;
$check$;

-- 1. From 20261227235000_shared_editing.sql: only what its rollback takes away.
-- Spreads get ids again; parts still have theirs.
alter table public.books disable trigger user;
update public.books b set document = b.document || jsonb_build_object('schemaVersion', 3, 'spreads', (
  select jsonb_agg(jsonb_build_object('id', private.lasting_id(b.id || ' spread ' || s.place)) || s.value order by s.place)
  from jsonb_array_elements(b.document -> 'spreads') with ordinality as s (value, place)
)) where b.document ->> 'schemaVersion' = '2';
alter table public.books enable trigger user;

create table public.book_changes (
  book_id uuid not null references public.books (id) on delete cascade,
  change_id uuid not null,
  author_id uuid references public.profiles (id) on delete set null,
  revision integer not null, -- of the book after the change
  touched text[], -- ids of spreads; null once this is too old to catch up from
  created_at timestamptz not null default now(),
  primary key (book_id, change_id)
);
create index book_changes_revision_idx on public.book_changes (book_id, revision);
alter table public.book_changes enable row level security;
revoke all on public.book_changes from anon, authenticated;
revoke update (document) on public.books from authenticated;

-- The book for an editor: all of it, or after `since` the order of the spreads and
-- those that changed, as they are now. Null when the person asking may not see it.
create function public.book_state(target_book uuid, since integer default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  book public.books;
  changed text[];
  shown jsonb;
begin
  select * into book from public.books b where b.id = target_book;
  if not found or not private.is_approved_member(book.album_id) then
    return null;
  end if;
  -- Only when every step in between is still known.
  if since <= book.revision and (
    select count(distinct c.revision) from public.book_changes c
    where c.book_id = target_book and c.revision > since and c.touched is not null
  ) = book.revision - since then
    changed := array(select distinct t from public.book_changes c, unnest(c.touched) t where c.book_id = target_book and c.revision > since);
  end if;
  select coalesce(jsonb_agg(
    jsonb_build_object('id', s.value -> 'id', 'elements', private.shown_elements(s.value -> 'elements', book.creator_id, book.album_id)) order by s.place
  ), '[]'::jsonb) into shown
  from jsonb_array_elements(book.document -> 'spreads') with ordinality as s (value, place)
  where changed is null or s.value ->> 'id' = any (changed);
  return jsonb_build_object(
    'revision', book.revision, 'title', book.title, 'album_id', book.album_id, 'mine', book.creator_id = (select auth.uid()),
    'order', (select jsonb_agg(s.value -> 'id' order by s.place) from jsonb_array_elements(book.document -> 'spreads') with ordinality as s (value, place)),
    'spreads', shown,
    'assets', (
      select coalesce(jsonb_object_agg(a.id, jsonb_build_object('width', a.width, 'height', a.height)), '{}'::jsonb)
      from public.assets a where a.id in (
        select (e ->> 'assetId')::uuid from jsonb_array_elements(shown) s, jsonb_array_elements(s -> 'elements') e where e ->> 'type' = 'image'
      )
    ),
    -- Parts that may no longer be in the book; the next change takes them out.
    'lost', case when since is null then
      private.element_count(book.document) - private.element_count(private.usable_document(book.document, book.creator_id, book.album_id))
    end
  );
end;
$$;

-- Steps (lib/print/book-ops.ts makes the same ones):
--   put {spread, element}        a new part, or all of one that is there
--   patch {id, type, set}        some properties of a part
--   remove {id}
--   add_spread {id, after}       remove_spread {id, ifBlank}       move_spread {id, after}
-- A step about something that is gone does nothing, so an old change never brings it back.
create function public.change_book(target_book uuid, this_change uuid, steps jsonb, since integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  book public.books;
  ids text[];
  parts jsonb[];
  step jsonb;
  part jsonb;
  patch jsonb;
  kind text;
  part_id text;
  at integer;
  after_at integer;
  held jsonb;
  refused integer := 0;
  next_document jsonb;
  new_revision integer;
begin
  if this_change is null or steps is null or jsonb_typeof(steps) <> 'array' or jsonb_array_length(steps) > 5000 then
    raise exception 'malformed change' using errcode = '22023';
  end if;
  -- Membership first and held until the end: removing someone waits for this change or stops it.
  perform 1 from public.album_members m
  where m.album_id = (select b.album_id from public.books b where b.id = target_book) and m.user_id = me and m.status = 'approved'
  for share;
  if not found then
    raise exception 'not in this album' using errcode = '42501';
  end if;
  select * into book from public.books b where b.id = target_book for update; -- one change at a time
  if not found then
    raise exception 'no such book' using errcode = '42501';
  end if;
  if exists (select 1 from public.book_changes c where c.book_id = target_book and c.change_id = this_change) then
    return public.book_state(target_book, since) || jsonb_build_object('refused', 0);
  end if;

  select array_agg(s.value ->> 'id' order by s.place),
    array_agg(private.usable_elements(s.value -> 'elements', book.creator_id, book.album_id) order by s.place)
  into ids, parts
  from jsonb_array_elements(book.document -> 'spreads') with ordinality as s (value, place);

  for step in select value from jsonb_array_elements(steps) loop
    kind := step ->> 'do';
    if kind in ('put', 'patch', 'remove') then
      part_id := case when kind = 'put' then step -> 'element' ->> 'id' else step ->> 'id' end;
      if part_id is null or char_length(part_id) not between 1 and 64 then
        raise exception 'malformed change' using errcode = '22023';
      end if;
      at := (select i from generate_subscripts(parts, 1) i where parts[i] @> jsonb_build_array(jsonb_build_object('id', part_id)) limit 1);
      part := case when at is not null then (select e from jsonb_array_elements(parts[at]) e where e ->> 'id' = part_id limit 1) end;
      if kind = 'remove' then
        continue when at is null;
        parts[at] := (
          select coalesce(jsonb_agg(e.value order by e.place), '[]'::jsonb)
          from jsonb_array_elements(parts[at]) with ordinality as e (value, place) where e.value ->> 'id' <> part_id
        );
        continue;
      end if;
      if kind = 'patch' then
        continue when at is null or part ->> 'type' is distinct from step ->> 'type';
        patch := step -> 'set';
        if jsonb_typeof(patch) is distinct from 'object' then
          raise exception 'malformed change' using errcode = '22023';
        end if;
        patch := part || (patch - array['id', 'type', 'memoryId']);
      else
        patch := step -> 'element';
        if patch ->> 'type' is null or patch ->> 'type' not in ('image', 'text', 'stroke') then
          raise exception 'malformed change' using errcode = '22023';
        end if;
      end if;
      -- What is already in the book stays usable; anything new needs consent.
      if (part is null or part -> 'assetId' is distinct from patch -> 'assetId' or part -> 'memoryId' is distinct from patch -> 'memoryId')
        and not private.may_put(patch, book.creator_id, book.album_id) then
        refused := refused + 1;
        continue;
      end if;
      if at is null then
        at := array_position(ids, step ->> 'spread');
        continue when at is null;
        parts[at] := parts[at] || jsonb_build_array(patch);
      else
        parts[at] := (
          select jsonb_agg(case when e.value ->> 'id' = part_id then patch else e.value end order by e.place)
          from jsonb_array_elements(parts[at]) with ordinality as e (value, place)
        );
      end if;
    elsif kind in ('add_spread', 'remove_spread', 'move_spread') then
      part_id := step ->> 'id';
      if part_id is null or char_length(part_id) not between 1 and 64 then
        raise exception 'malformed change' using errcode = '22023';
      end if;
      at := array_position(ids, part_id);
      after_at := array_position(ids, step ->> 'after');
      if kind = 'add_spread' then
        continue when at is not null;
        after_at := coalesce(after_at, cardinality(ids));
        held := '[]'::jsonb;
      else
        continue when at is null or at = 1; -- the cover stays outside
        held := parts[at];
        if kind = 'remove_spread' then
          continue when coalesce((step ->> 'ifBlank')::boolean, false) and jsonb_array_length(held) > 0;
          -- Not with something in it that this person cannot see.
          if jsonb_array_length(private.shown_elements(held, book.creator_id, book.album_id)) < jsonb_array_length(held) then
            refused := refused + 1;
            continue;
          end if;
        else
          continue when after_at is null or after_at = at;
        end if;
        ids := ids[1:at - 1] || ids[at + 1:];
        parts := parts[1:at - 1] || parts[at + 1:];
        continue when kind = 'remove_spread';
        after_at := array_position(ids, step ->> 'after');
      end if;
      ids := ids[1:after_at] || array[part_id] || ids[after_at + 1:];
      parts := parts[1:after_at] || array[held] || parts[after_at + 1:];
    else
      raise exception 'malformed change' using errcode = '22023';
    end if;
  end loop;

  -- Paper comes in fours, so spreads come in pairs, whoever added or took out what.
  if cardinality(ids) % 2 = 1 then
    if cardinality(ids) > 2 and parts[cardinality(ids)] = '[]'::jsonb then
      parts := parts[1:cardinality(ids) - 1];
      ids := ids[1:cardinality(ids) - 1];
    else
      ids := ids || array[gen_random_uuid()::text];
      parts := parts || array['[]'::jsonb];
    end if;
  end if;
  if cardinality(ids) > 32 or exists (select 1 from unnest(parts) p where jsonb_array_length(p) > 500) then
    raise exception 'book is full' using errcode = '54000';
  end if;

  next_document := book.document || jsonb_build_object('pageCount', cardinality(ids) * 2, 'spreads', (
    select jsonb_agg(jsonb_build_object('id', ids[i], 'elements', parts[i]) order by i) from generate_subscripts(ids, 1) i
  ));
  new_revision := book.revision;
  if next_document <> book.document then
    update public.books b set document = next_document where b.id = target_book returning b.revision into new_revision;
  end if;
  insert into public.book_changes (book_id, change_id, author_id, revision, touched)
  values (target_book, this_change, me, new_revision, array(
    select s ->> 'id' from jsonb_array_elements(next_document -> 'spreads') s
    where not exists (select 1 from jsonb_array_elements(book.document -> 'spreads') o where o = s)
  ));
  update public.book_changes c set touched = null
  where c.book_id = target_book and c.revision <= new_revision - 500 and c.touched is not null;
  return public.book_state(target_book, since) || jsonb_build_object('refused', refused);
end;
$$;

revoke all on function public.book_state(uuid, integer), public.change_book(uuid, uuid, jsonb, integer) from public, anon;
grant execute on function public.book_state(uuid, integer), public.change_book(uuid, uuid, jsonb, integer) to authenticated;

-- 2. 20261228000000_presence.sql, unchanged.
-- Seeing each other in a book: who is there, where they look, what they hold,
-- and one person at a time in a text.

-- 1. The room of an album. Realtime checks who may be in a channel only when they
-- connect, so when somebody leaves, everyone else moves to a room with a new name.
alter table public.albums add column room uuid not null default gen_random_uuid();

create function private.can_join_room(topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when topic ~ '^room:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then exists (
      select 1 from public.books b join public.albums a on a.id = b.album_id
      where b.id = split_part(topic, ':', 2)::uuid and a.room = split_part(topic, ':', 3)::uuid and private.is_approved_member(a.id)
    )
    else false
  end;
$$;
create policy "see who is in a room" on realtime.messages for select to authenticated
  using (extension in ('broadcast', 'presence') and private.can_join_room((select realtime.topic())));
create policy "show yourself in a room" on realtime.messages for insert to authenticated
  with check (extension in ('broadcast', 'presence') and private.can_join_room((select realtime.topic())));

-- Names come from here and never from what browsers tell each other. The order,
-- and with it everyone's colour, is the same for all.
create function public.book_room(target_book uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('room', a.room, 'me', (select auth.uid()), 'people', (
    select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name) order by m.created_at, p.id)
    from public.album_members m join public.profiles p on p.id = m.user_id
    where m.album_id = a.id and m.status = 'approved'
  ))
  from public.books b join public.albums a on a.id = b.album_id
  where b.id = target_book and private.is_approved_member(a.id);
$$;

-- 2. Texts being typed in. Held for a short while and renewed, so that a closed
-- browser or a lost connection never keeps a text shut.
create table public.text_locks (
  book_id uuid not null references public.books (id) on delete cascade,
  part_id text not null check (char_length(part_id) between 1 and 64),
  holder_id uuid not null references public.profiles (id) on delete cascade,
  session_id uuid not null, -- one open editor; the same person may have two
  expires_at timestamptz not null,
  primary key (book_id, part_id)
);
alter table public.text_locks enable row level security;
revoke all on public.text_locks from anon, authenticated;

-- Takes or renews a text. `revision` tells an editor whether it has the latest words.
create function public.hold_text(target_book uuid, part text, this_session uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  held public.text_locks;
begin
  perform 1 from public.album_members m
  where m.album_id = (select b.album_id from public.books b where b.id = target_book) and m.user_id = me and m.status = 'approved'
  for share;
  if not found then
    raise exception 'not in this album' using errcode = '42501';
  end if;
  delete from public.text_locks l where l.book_id = target_book and l.expires_at < now();
  if (select count(*) from public.text_locks l where l.book_id = target_book and l.session_id = this_session) >= 5 then
    raise exception 'too many texts held' using errcode = '54000';
  end if;
  insert into public.text_locks as l (book_id, part_id, holder_id, session_id, expires_at)
  values (target_book, part, me, this_session, now() + interval '20 seconds')
  on conflict (book_id, part_id) do update set expires_at = excluded.expires_at
    where l.session_id = excluded.session_id and l.holder_id = excluded.holder_id;
  select * into held from public.text_locks l where l.book_id = target_book and l.part_id = part;
  return jsonb_build_object(
    'held', held.session_id = this_session and held.holder_id = me, 'by', held.holder_id,
    'revision', (select b.revision from public.books b where b.id = target_book)
  );
end;
$$;
create function public.release_text(target_book uuid, part text, this_session uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.text_locks l
  where l.book_id = target_book and l.part_id = part and l.session_id = this_session and l.holder_id = (select auth.uid());
$$;

-- 3. Changes leave alone what somebody else is typing in. The merging itself stays
-- as it was, now behind this check.
alter function public.change_book(uuid, uuid, jsonb, integer) set schema private;
revoke all on function private.change_book(uuid, uuid, jsonb, integer) from public, anon, authenticated;
create function public.change_book(target_book uuid, this_change uuid, steps jsonb, since integer, this_session uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  shut text[];
  free jsonb := steps;
  result jsonb;
begin
  shut := array(
    select l.part_id from public.text_locks l
    where l.book_id = target_book and l.expires_at >= now()
      and (l.session_id is distinct from this_session or l.holder_id <> (select auth.uid()))
  );
  if cardinality(shut) > 0 and jsonb_typeof(steps) = 'array' then
    select coalesce(jsonb_agg(s.value order by s.place), '[]'::jsonb) into free
    from jsonb_array_elements(steps) with ordinality as s (value, place)
    where not coalesce(case s.value ->> 'do'
      when 'put' then s.value -> 'element' ->> 'id' = any (shut)
      when 'patch' then s.value ->> 'id' = any (shut)
      when 'remove' then s.value ->> 'id' = any (shut)
      when 'remove_spread' then exists (
        select 1 from public.books b, jsonb_array_elements(b.document -> 'spreads') d, jsonb_array_elements(d -> 'elements') e
        where b.id = target_book and d ->> 'id' = s.value ->> 'id' and e ->> 'id' = any (shut)
      )
    end, false);
  end if;
  result := private.change_book(target_book, this_change, free, since);
  return result || jsonb_build_object('shut', case when free is null or jsonb_typeof(free) <> 'array' then 0 else jsonb_array_length(steps) - jsonb_array_length(free) end);
end;
$$;

-- 4. Someone who is no longer in the album: out of the room, and nothing stays held.
create function private.change_rooms() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  book uuid;
begin
  update public.albums a set room = gen_random_uuid() where a.id = new.album_id;
  delete from public.text_locks l using public.books b
  where b.id = l.book_id and b.album_id = new.album_id and l.holder_id = new.user_id;
  for book in select b.id from public.books b where b.album_id = new.album_id loop
    begin
      perform realtime.send('{}'::jsonb, 'room', 'book:' || book::text, true);
    exception when others then
      raise warning 'room signal not sent: %', sqlerrm;
    end;
  end loop;
  return null;
end;
$$;
create trigger album_members_change_rooms after update of status on public.album_members
  for each row when (old.status = 'approved' and new.status <> 'approved') execute function private.change_rooms();

-- 5. Rights.
revoke all on function private.can_join_room(text), private.change_rooms() from public;
grant execute on function private.can_join_room(text) to authenticated;
revoke all on function
  public.book_room(uuid), public.hold_text(uuid, text, uuid), public.release_text(uuid, text, uuid), public.change_book(uuid, uuid, jsonb, integer, uuid)
  from public, anon;
grant execute on function
  public.book_room(uuid), public.hold_text(uuid, text, uuid), public.release_text(uuid, text, uuid), public.change_book(uuid, uuid, jsonb, integer, uuid)
  to authenticated;

-- 3. 20261228030000_admin_only_pdf.sql, unchanged.
-- PDFs are for the people who handle orders. Whoever orders hands in the print
-- file but cannot read it back; an admin gets it for an order that is not
-- canceled, and every time is written down before the file is given out.

-- 1. Who opened which file.
create table public.print_file_opens (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.print_orders (id) on delete cascade,
  opened_by uuid references public.profiles (id) on delete set null,
  opener_name text not null,
  opened_at timestamptz not null default now()
);
create index print_file_opens_order_idx on public.print_file_opens (order_id, opened_at desc);
create index print_file_opens_person_idx on public.print_file_opens (opened_by);
alter table public.print_file_opens enable row level security;
revoke all on public.print_file_opens from anon, authenticated;
grant select on public.print_file_opens to authenticated;
create policy "admins see who opened files" on public.print_file_opens
  for select to authenticated using ((select private.is_admin()));

-- 2. The one place that decides who may have the PDF of an order. When e-books
-- are sold, a check of the purchase goes here.
create function private.may_open_print_file(target_order uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin()
    and exists (select 1 from public.print_orders o where o.id = target_order and o.status <> 'canceled');
$$;

create function public.open_print_file(target_order uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.may_open_print_file(target_order) then
    raise exception 'not for you' using errcode = '42501';
  end if;
  insert into public.print_file_opens (order_id, opened_by, opener_name)
  select target_order, p.id, p.display_name from public.profiles p where p.id = (select auth.uid());
  return (select o.file_path from public.print_orders o where o.id = target_order);
end;
$$;

-- 3. Storage gives a file out only right after it was written down.
create function private.just_opened(file_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.print_orders o join public.print_file_opens l on l.order_id = o.id
    where o.file_path = file_name and l.opened_by = (select auth.uid()) and l.opened_at > now() - interval '1 minute'
      and private.may_open_print_file(o.id)
  );
$$;
drop policy "orders: read own files, all as admin" on storage.objects;
create policy "orders: read a file just opened" on storage.objects
  for select to authenticated using (bucket_id = 'orders' and private.just_opened(name));
-- Taking a file away needs the right to read it, so a new try uses a new name instead.
drop policy "orders: replace a file before ordering" on storage.objects;

-- 4. The file has a name of its own instead of that of the order.
drop function public.place_order(uuid, uuid, integer, text, text, text, text, text, text);
create function public.place_order(
  order_id uuid, target_book uuid, quantity integer, recipient text, phone text,
  postcode text, address text, address_detail text, request_note text, print_file uuid
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  book public.books;
  file text := me::text || '/' || print_file::text || '.pdf';
begin
  if me is null or coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) then
    raise exception 'an account is needed' using errcode = '42501';
  end if;
  select * into book from public.books b where b.id = target_book and b.creator_id = me;
  if not found then
    raise exception 'not your book' using errcode = '42501';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'orders' and o.name = file) then
    raise exception 'print file missing' using errcode = '22023';
  end if;
  -- One at a time per person, so the limit below holds.
  perform 1 from public.profiles p where p.id = me for update;
  if (select count(*) from public.print_orders o where o.orderer_id = me and o.status = 'requested') >= 5 then
    raise exception 'too many open orders' using errcode = '54000';
  end if;
  insert into public.print_orders (
    id, orderer_id, orderer_name, book_id, book_title, page_count, file_path,
    quantity, recipient, phone, postcode, address, address_detail, request_note
  )
  select
    order_id, me, p.display_name, book.id, book.title, (book.document ->> 'pageCount')::integer, file,
    place_order.quantity, place_order.recipient, place_order.phone, place_order.postcode,
    place_order.address, place_order.address_detail, place_order.request_note
  from public.profiles p where p.id = me;
end;
$$;

revoke all on function private.may_open_print_file(uuid), private.just_opened(text) from public;
grant execute on function private.just_opened(text) to authenticated;
revoke all on function
  public.open_print_file(uuid),
  public.place_order(uuid, uuid, integer, text, text, text, text, text, text, uuid)
  from public, anon;
grant execute on function
  public.open_print_file(uuid),
  public.place_order(uuid, uuid, integer, text, text, text, text, text, text, uuid)
  to authenticated;

commit;
notify pgrst, 'reload schema';
select '복구 완료' as result, count(*) as books from public.books;
