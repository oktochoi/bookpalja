-- Three separate permissions: seeing a memory inside the album (digital_consent), showing it
-- to people outside through a gift link (gift_consent), and printing it (print_consent).
-- Gift links end when their maker leaves the album, and the album's owner can end them too.

-- 1. The permission for gifts. Nothing already written is changed: null means it was written
-- when one notice covered both the album and gifts, and it goes on as that notice said.
alter table public.memories
  add column gift_consent boolean,
  add constraint memories_gift_needs_digital check (digital_consent or not coalesce(gift_consent, false));
grant update (gift_consent) on public.memories to authenticated;

create or replace function private.revise_memory() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if btrim(new.caption, E' \n\r\t') = ''
    and not exists (select 1 from public.memory_assets ma where ma.memory_id = new.id) then
    raise exception 'empty memory' using errcode = '22023';
  end if;
  -- Opened to the album just now, under a notice that asks about gifts separately.
  if new.digital_consent and not old.digital_consent then
    new.gift_consent = coalesce(new.gift_consent, false);
  end if;
  new.revision = old.revision + 1;
  new.updated_at = now();
  return new;
end;
$$;

drop function public.create_memory(uuid, uuid, text, date, uuid[], text, boolean, boolean);
create function public.create_memory(
  memory_id uuid, target_album uuid, caption text, occurred_on date, asset_ids uuid[],
  visibility text default 'private', digital_consent boolean default false, print_consent boolean default false,
  gift_consent boolean default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  usable integer;
begin
  if me is null or not private.is_approved_member(target_album) then
    raise exception 'not a member of this album' using errcode = '42501';
  end if;
  -- A null list would slip past every count below.
  if asset_ids is null then
    raise exception 'photo list missing' using errcode = '22023';
  end if;
  if cardinality(asset_ids) > 10 then
    raise exception 'too many photos' using errcode = '22023';
  end if;
  if cardinality(asset_ids) = 0 and btrim(create_memory.caption, E' \n\r\t') = '' then
    raise exception 'empty memory' using errcode = '22023';
  end if;
  select count(*) into usable from public.assets a
  where a.id = any (asset_ids) and a.album_id = target_album and a.uploader_id = me and a.status = 'ready';
  if usable <> cardinality(asset_ids) then
    raise exception 'photo not available' using errcode = '22023';
  end if;

  insert into public.memories (id, album_id, author_id, caption, occurred_on, visibility, digital_consent, print_consent, gift_consent)
  values (
    memory_id, target_album, me, create_memory.caption, create_memory.occurred_on,
    create_memory.visibility, create_memory.digital_consent, create_memory.print_consent, create_memory.gift_consent
  );
  insert into public.memory_assets (memory_id, asset_id, album_id, position)
  select create_memory.memory_id, photo.id, target_album, photo.place - 1
  from unnest(asset_ids) with ordinality as photo (id, place);
end;
$$;

-- 2. What someone answered when joining. It fills in the form for what they add from then on;
-- each memory keeps its own answer. Null: never asked.
alter table public.album_members add column print_default boolean, add column gift_default boolean;

create function public.set_my_defaults(target_album uuid, print_ok boolean, gift_ok boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.album_members m
  set print_default = coalesce(print_ok, false), gift_default = coalesce(gift_ok, false)
  where m.album_id = target_album and m.user_id = (select auth.uid()) and m.status = 'approved';
  if not found then
    raise exception 'not in this album' using errcode = '42501';
  end if;
end;
$$;

drop function public.join_album(text);
create function public.join_album(token text, print_ok boolean default false, gift_ok boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  invite public.album_invites;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select * into invite from public.album_invites i
  where i.token_hash = private.invite_hash(token) and i.expires_at > now()
  for update; -- one at a time, so the limit below holds
  if not found then
    raise exception 'invite does not work' using errcode = '22023';
  end if;
  if (
    select count(*) from public.album_members m
    where m.album_id = invite.album_id and m.user_id <> me and m.status in ('pending', 'approved')
  ) >= 50 then
    raise exception 'album is full' using errcode = '54000';
  end if;
  insert into public.album_members (album_id, user_id, print_default, gift_default)
  values (invite.album_id, me, coalesce(print_ok, false), coalesce(gift_ok, false))
  on conflict (album_id, user_id) do update
    set status = 'pending', approved_at = null, changed_at = now(), print_default = excluded.print_default, gift_default = excluded.gift_default
    where album_members.status in ('rejected', 'revoked') and album_members.changed_at < invite.created_at;
end;
$$;

-- `asks`: this database can keep the answers above.
create or replace function public.invite_info(token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'album_id', a.id, 'title', a.title, 'cover_color', a.cover_color, 'owner_name', p.display_name, 'asks', true,
    'my_status', case
      when m.status in ('pending', 'approved') then m.status
      when m.changed_at >= i.created_at then 'blocked'
    end
  )
  from public.album_invites i
  join public.albums a on a.id = i.album_id
  join public.profiles p on p.id = a.owner_id
  left join public.album_members m on m.album_id = a.id and m.user_id = (select auth.uid())
  where i.token_hash = private.invite_hash(token) and i.expires_at > now();
$$;
-- Still no photo: a colour and names, as on the invitation.
create or replace function public.my_requests() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('album_id', a.id, 'title', a.title, 'cover_color', a.cover_color, 'owner_name', p.display_name) order by m.changed_at desc), '[]'::jsonb)
  from public.album_members m
  join public.albums a on a.id = m.album_id
  join public.profiles p on p.id = a.owner_id
  where m.user_id = (select auth.uid()) and m.status = 'pending';
$$;

-- 3. What a gift shows. The rule for books inside the album (private.usable_*) stays as it was.
create function private.giftable_memory(target_memory uuid, maker uuid, target_album uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memories m
    where m.id = target_memory and m.album_id = target_album and (
      m.author_id = maker
      or (m.digital_consent and coalesce(m.gift_consent, true) and exists (
        select 1 from public.album_members a
        where a.album_id = m.album_id and a.user_id = m.author_id and a.status = 'approved'
      ))
    )
  );
$$;
create function private.giftable_photo(target_asset uuid, maker uuid, target_album uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memory_assets ma
    where ma.asset_id = target_asset and private.giftable_memory(ma.memory_id, maker, target_album)
  );
$$;
create function private.giftable_elements(elements jsonb, maker uuid, target_album uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(e.value order by e.place), '[]'::jsonb)
  from jsonb_array_elements(elements) with ordinality as e (value, place)
  where case
    when e.value ->> 'type' = 'image' then private.giftable_photo((e.value ->> 'assetId')::uuid, maker, target_album)
    when e.value ->> 'memoryId' is not null then private.giftable_memory((e.value ->> 'memoryId')::uuid, maker, target_album)
    else true
  end;
$$;
create function private.giftable_document(document jsonb, maker uuid, target_album uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_set(document, '{spreads}', coalesce(
    jsonb_agg(s.value || jsonb_build_object('elements', private.giftable_elements(s.value -> 'elements', maker, target_album)) order by s.place),
    '[]'::jsonb
  ))
  from jsonb_array_elements(document -> 'spreads') with ordinality as s (value, place);
$$;
-- Photos are asked for one by one in Storage, so the same rule holds there.
create or replace function private.in_shared_book(target_asset uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.shared_books f
    where f.asset_ids @> array[target_asset]
      and private.can_read_shared(f.id)
      and private.giftable_photo(target_asset, f.creator_id, f.album_id)
  );
$$;

-- 4. Who made a link stays with it, whoever the book goes to later. A link that ended is
-- kept without readers, so that its book does not look as if it was never given away.
alter table public.gift_links
  add column maker_id uuid references public.profiles (id) on delete set null,
  add column ended_at timestamptz,
  add column end_reason text check (end_reason in ('maker', 'owner', 'left'));
-- Books of people who had left were handed over before this, and which ones was not written
-- down. Where that may have happened the maker stays unknown instead of being guessed.
update public.gift_links g set maker_id = f.creator_id
from public.shared_books f
where f.id = g.shared_id and not exists (
  select 1 from public.album_members m where m.album_id = f.album_id and m.status = 'revoked' and m.approved_at is not null
);

create function private.end_gifts(of_books uuid[], reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  ended uuid[];
begin
  -- Links first: open_gift holds the link while it lets someone in.
  with gone as (
    update public.gift_links g set ended_at = now(), end_reason = reason
    from public.shared_books f
    where f.id = g.shared_id and f.book_id = any (of_books) and g.ended_at is null
    returning g.shared_id
  )
  select array_agg(shared_id) into ended from gone;
  delete from public.gift_readers r where r.shared_id = any (ended);
end;
$$;

create or replace function public.create_gift(target_book uuid, message text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  insert into public.gift_links (shared_id, token_hash, message, maker_id)
  values (public.publish_book(target_book), private.invite_hash(token), create_gift.message, (select auth.uid()))
  on conflict (shared_id) do update set
    token_hash = excluded.token_hash, message = excluded.message, maker_id = excluded.maker_id,
    created_at = now(), expires_at = excluded.expires_at, ended_at = null, end_reason = null;
  return token;
end;
$$;

-- The maker of the book, or the owner of the album.
create or replace function public.take_back_gift(target_book uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  book public.books;
begin
  select * into book from public.books b where b.id = target_book;
  if not found or not private.is_approved_member(book.album_id) or not (book.creator_id = me or private.is_album_owner(book.album_id)) then
    raise exception 'not your gift' using errcode = '42501';
  end if;
  perform private.end_gifts(array[target_book], case when book.creator_id = me then 'maker' else 'owner' end);
end;
$$;

-- Books of the album and the gifts made from them: all for the owner, one's own for others.
create function public.album_gifts(target_album uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'book_id', b.id, 'title', b.title, 'creator_id', b.creator_id,
    'gift', case when g.shared_id is not null and g.ended_at is null then jsonb_build_object(
      'maker_name', p.display_name, 'created_at', g.created_at,
      'until', case when g.expires_at > now() then g.expires_at end,
      'readers', (select count(*) from public.gift_readers r where r.shared_id = f.id)
    ) end
  ) order by g.created_at desc nulls last, b.created_at desc), '[]'::jsonb)
  from public.books b
  left join public.shared_books f on f.book_id = b.id
  left join public.gift_links g on g.shared_id = f.id
  left join public.profiles p on p.id = g.maker_id
  where b.album_id = target_album and private.is_approved_member(target_album)
    and (b.creator_id = (select auth.uid()) or private.is_album_owner(target_album));
$$;

-- `withheld`: what the book holds but a gift leaves out, because its writer does not let it outside.
create or replace function public.book_sharing(target_book uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'shared_id', case when g.ended_at is null then f.id end,
    'friends', (select count(*) from public.album_members a where a.album_id = b.album_id and a.status = 'approved' and a.role = 'member'),
    'has_gift', g.shared_id is not null and g.ended_at is null,
    'gift_until', case when g.expires_at > now() and g.ended_at is null then g.expires_at end,
    'ended', g.end_reason,
    'readers', (select count(*) from public.gift_readers r where r.shared_id = f.id),
    'outdated', coalesce(g.shared_id is not null and g.ended_at is null and (f.book_revision, f.title) <> (b.revision, b.title), false),
    'withheld', (
      select coalesce(jsonb_agg(distinct jsonb_build_object('memory_id', m.id, 'asset_id', ma.asset_id, 'author_name', p.display_name)), '[]'::jsonb)
      from jsonb_array_elements(b.document -> 'spreads') s, jsonb_array_elements(s -> 'elements') e
      left join public.memory_assets ma on e ->> 'type' = 'image' and ma.asset_id = (e ->> 'assetId')::uuid
      join public.memories m on m.id = coalesce(ma.memory_id, (e ->> 'memoryId')::uuid)
      join public.profiles p on p.id = m.author_id
      where private.usable_memory(m.id, b.creator_id, b.album_id) and not private.giftable_memory(m.id, b.creator_id, b.album_id)
    )
  )
  from public.books b
  left join public.shared_books f on f.book_id = b.id
  left join public.gift_links g on g.shared_id = f.id
  where b.id = target_book and b.creator_id = (select auth.uid()) and private.is_approved_member(b.album_id);
$$;

-- The name is of whoever made the gift; null when that is not known any more.
create or replace function public.read_shared_book(target uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', f.title, 'creator_name', p.display_name, 'updated_at', f.updated_at,
    'document', private.giftable_document(f.document, f.creator_id, f.album_id),
    'my_book', case when f.creator_id = (select auth.uid()) then f.book_id end
  )
  from public.shared_books f
  left join public.gift_links g on g.shared_id = f.id
  left join public.profiles p on p.id = g.maker_id
  where f.id = target and private.can_read_shared(f.id);
$$;
create or replace function public.shared_shelf(only_album uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(row.book order by row.updated_at desc), '[]'::jsonb)
  from (
    select b.updated_at, jsonb_build_object(
      'id', b.id, 'title', b.title, 'creator_name', p.display_name, 'in_album', true,
      'cover', private.album_elements(coalesce(b.document -> 'spreads' -> 0 -> 'elements', '[]'::jsonb), b.creator_id, b.album_id)
    ) as book
    from public.books b
    join public.profiles p on p.id = b.creator_id
    where (only_album is null or b.album_id = only_album)
      and b.creator_id <> (select auth.uid()) and private.is_approved_member(b.album_id)
    union all
    select f.updated_at, jsonb_build_object(
      'id', f.id, 'title', f.title, 'creator_name', p.display_name, 'in_album', false,
      'cover', private.giftable_elements(f.document -> 'spreads' -> 0 -> 'elements', f.creator_id, f.album_id)
    )
    from public.gift_readers r
    join public.shared_books f on f.id = r.shared_id
    left join public.gift_links g on g.shared_id = f.id
    left join public.profiles p on p.id = g.maker_id
    where r.user_id = (select auth.uid()) and only_album is null and not private.is_approved_member(f.album_id)
    order by updated_at desc
    limit 100
  ) row;
$$;
create or replace function public.gift_info(token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', f.title, 'from_name', p.display_name, 'message', g.message,
    'opened', case when private.can_read_shared(f.id) then f.id end
  )
  from public.gift_links g
  join public.shared_books f on f.id = g.shared_id
  left join public.profiles p on p.id = g.maker_id
  where g.token_hash = private.invite_hash(token) and g.expires_at > now() and g.ended_at is null;
$$;
create or replace function public.open_gift(token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  gift public.gift_links;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select * into gift from public.gift_links g
  where g.token_hash = private.invite_hash(token) and g.expires_at > now() and g.ended_at is null
  for update; -- one at a time, so the limit below holds
  if not found then
    raise exception 'gift does not work' using errcode = '22023';
  end if;
  if exists (select 1 from public.shared_books f where f.id = gift.shared_id and f.creator_id = me and private.is_approved_member(f.album_id))
    or exists (select 1 from public.gift_readers r where r.shared_id = gift.shared_id and r.user_id = me) then
    return gift.shared_id;
  end if;
  if (select count(*) from public.gift_readers r where r.shared_id = gift.shared_id) >= 100 then
    raise exception 'too many readers' using errcode = '54000';
  end if;
  insert into public.gift_readers (shared_id, user_id) values (gift.shared_id, me);
  return gift.shared_id;
end;
$$;

-- 5. Printing. Asking a writer for permission, and an order that cannot be written without it.
create function private.printable_memory(target_memory uuid, maker uuid, target_album uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memories m
    where m.id = target_memory and m.album_id = target_album and (
      m.author_id = maker
      or (m.print_consent and exists (
        select 1 from public.album_members a
        where a.album_id = m.album_id and a.user_id = m.author_id and a.status = 'approved'
      ))
    )
  );
$$;
create function private.unprintable_memories(target_book uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct m.id
  from public.books b, jsonb_array_elements(b.document -> 'spreads') s, jsonb_array_elements(s -> 'elements') e
  left join public.memory_assets ma on e ->> 'type' = 'image' and ma.asset_id = (e ->> 'assetId')::uuid
  join public.memories m on m.id = coalesce(ma.memory_id, (e ->> 'memoryId')::uuid)
  where b.id = target_book and not private.printable_memory(m.id, b.creator_id, b.album_id);
$$;
create function private.check_print_consent() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.unprintable_memories(new.book_id)) then
    raise exception 'no print consent' using errcode = 'PT409';
  end if;
  return new;
end;
$$;
create trigger print_orders_consent before insert on public.print_orders
  for each row execute function private.check_print_consent();

create table public.print_asks (
  book_id uuid not null references public.books (id) on delete cascade,
  memory_id uuid not null references public.memories (id) on delete cascade,
  album_id uuid not null references public.albums (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  asked_by uuid not null references public.profiles (id) on delete cascade,
  declined boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (book_id, memory_id)
);
create index print_asks_author_idx on public.print_asks (author_id);
create index print_asks_memory_idx on public.print_asks (memory_id);
create index print_asks_asker_idx on public.print_asks (asked_by);
create index print_asks_album_idx on public.print_asks (album_id);
alter table public.print_asks enable row level security;
revoke all on public.print_asks from anon, authenticated;
grant select on public.print_asks to authenticated;
create policy "asked or asking" on public.print_asks
  for select to authenticated
  using ((author_id = (select auth.uid()) or asked_by = (select auth.uid())) and private.is_approved_member(album_id));

create function private.tell_person(person uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, 'albums', 'person:' || person::text, true);
exception when others then
  raise warning 'signal not sent: %', sqlerrm;
end;
$$;

-- Everyone whose memories in this book may not be printed yet. Someone who said no is not asked again.
create function public.ask_to_print(target_book uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  book public.books;
  person uuid;
  asked integer;
begin
  select * into book from public.books b where b.id = target_book and b.creator_id = me;
  if not found or not private.is_approved_member(book.album_id) then
    raise exception 'not your book' using errcode = '42501';
  end if;
  insert into public.print_asks (book_id, memory_id, album_id, author_id, asked_by)
  select book.id, m.id, book.album_id, m.author_id, me
  from private.unprintable_memories(book.id) u (id) join public.memories m on m.id = u.id
  -- People who left cannot answer.
  join public.album_members a on a.album_id = m.album_id and a.user_id = m.author_id and a.status = 'approved'
  where m.digital_consent
  on conflict (book_id, memory_id) do nothing;
  get diagnostics asked = row_count;
  if asked > 0 then
    for person in select distinct k.author_id from public.print_asks k where k.book_id = book.id and not k.declined loop
      perform private.tell_person(person);
    end loop;
  end if;
  return asked;
end;
$$;

-- What others asked of the person: per book, with the photos it is about.
create function public.asked_of_me(target_album uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(row.ask order by row.asked_at desc), '[]'::jsonb)
  from (
    select max(k.created_at) as asked_at, jsonb_build_object(
      'book_id', b.id, 'title', b.title, 'asked_by', p.display_name, 'memories', count(distinct k.memory_id),
      'photos', coalesce(jsonb_agg(ma.asset_id order by ma.memory_id, ma.position) filter (where ma.asset_id is not null), '[]'::jsonb)
    ) as ask
    from public.print_asks k
    join public.books b on b.id = k.book_id
    join public.profiles p on p.id = k.asked_by
    left join public.memory_assets ma on ma.memory_id = k.memory_id
    where k.album_id = target_album and k.author_id = (select auth.uid()) and not k.declined and private.is_approved_member(target_album)
    group by b.id, b.title, p.display_name
  ) row;
$$;
create function public.answer_print_ask(target_book uuid, allow boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  asker uuid := (select k.asked_by from public.print_asks k where k.book_id = target_book and k.author_id = me limit 1);
begin
  if asker is null or not private.is_approved_member((select b.album_id from public.books b where b.id = target_book)) then
    return; -- taken back meanwhile
  end if;
  if allow then
    update public.memories m set print_consent = true
    where m.author_id = me and m.digital_consent and not m.print_consent
      and m.id in (select k.memory_id from public.print_asks k where k.book_id = target_book and k.author_id = me and not k.declined);
    delete from public.print_asks k where k.book_id = target_book and k.author_id = me and not k.declined;
  else
    update public.print_asks k set declined = true where k.book_id = target_book and k.author_id = me;
  end if;
  perform private.tell_person(asker);
end;
$$;
-- Allowed in some other way: nothing is left to ask.
create function private.drop_print_asks() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.print_asks k where k.memory_id = new.id;
  return null;
end;
$$;
create trigger memories_print_allowed after update of print_consent on public.memories
  for each row when (new.print_consent and not old.print_consent) execute function private.drop_print_asks();

-- 6. Someone who leaves: their gifts end, their books go to the owner. Books come first,
-- because a gift that is being made holds its book: whichever is first, no link is left.
create or replace function private.hand_over_books() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  theirs uuid[];
begin
  with moved as (
    update public.books b set creator_id = a.owner_id
    from public.albums a where a.id = new.album_id and b.album_id = a.id and b.creator_id = new.user_id
    returning b.id
  )
  select array_agg(id) into theirs from moved;
  perform private.end_gifts(theirs, 'left');
  update public.shared_books f set creator_id = a.owner_id
  from public.albums a where a.id = new.album_id and f.album_id = a.id and f.creator_id = new.user_id;
  delete from public.print_asks k where k.album_id = new.album_id and (k.asked_by = new.user_id or k.author_id = new.user_id);
  return null;
end;
$$;

-- 7. Rights.
revoke all on function
  private.giftable_memory(uuid, uuid, uuid), private.giftable_photo(uuid, uuid, uuid), private.giftable_elements(jsonb, uuid, uuid),
  private.giftable_document(jsonb, uuid, uuid), private.end_gifts(uuid[], text), private.printable_memory(uuid, uuid, uuid),
  private.unprintable_memories(uuid), private.check_print_consent(), private.tell_person(uuid), private.drop_print_asks()
  from public;
revoke all on function
  public.create_memory(uuid, uuid, text, date, uuid[], text, boolean, boolean, boolean), public.set_my_defaults(uuid, boolean, boolean),
  public.join_album(text, boolean, boolean), public.album_gifts(uuid), public.ask_to_print(uuid), public.asked_of_me(uuid), public.answer_print_ask(uuid, boolean)
  from public, anon;
grant execute on function
  public.create_memory(uuid, uuid, text, date, uuid[], text, boolean, boolean, boolean), public.set_my_defaults(uuid, boolean, boolean),
  public.join_album(text, boolean, boolean), public.album_gifts(uuid), public.ask_to_print(uuid), public.asked_of_me(uuid), public.answer_print_ask(uuid, boolean)
  to authenticated;
