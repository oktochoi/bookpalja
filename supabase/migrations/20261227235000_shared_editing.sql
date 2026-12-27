-- Editing a book together. Editors send what they changed, part by part; the
-- database puts changes in order and is the only place where they are merged.

-- 1. Every spread and every part gets a lasting id (schemaVersion 3), once and
-- here, so that all browsers agree on them. The books as they were are kept.
create table private.books_before_v3 (
  book_id uuid primary key references public.books (id) on delete cascade,
  document jsonb not null,
  revision integer not null,
  kept_at timestamptz not null default now()
);
insert into private.books_before_v3 (book_id, document, revision) select id, document, revision from public.books;

create function private.lasting_id(name text) returns text
language sql immutable set search_path = '' as $$ select md5(name)::uuid::text; $$;
create function private.book_v3(document jsonb, book_id uuid) returns jsonb
language sql immutable set search_path = '' as $$
  select document || jsonb_build_object('schemaVersion', 3, 'spreads', coalesce(jsonb_agg(
    jsonb_build_object(
      'id', private.lasting_id(book_id || ' spread ' || s.place),
      'elements', (
        select coalesce(jsonb_agg(e.value || jsonb_build_object('id', private.lasting_id(book_id || ' part ' || (e.value ->> 'id'))) order by e.place), '[]'::jsonb)
        from jsonb_array_elements(s.value -> 'elements') with ordinality as e (value, place)
      )
    ) order by s.place
  ), '[]'::jsonb))
  from jsonb_array_elements(document -> 'spreads') with ordinality as s (value, place);
$$;
-- Nothing anyone sees changes here, so it is no new revision and nobody is told.
alter table public.books disable trigger user;
update public.books b set document = private.book_v3(b.document, b.id) where b.document ->> 'schemaVersion' = '2';
alter table public.books enable trigger user;

-- Spreads keep their ids when parts are left out for a reader.
create or replace function private.usable_document(document jsonb, maker uuid, target_album uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_set(document, '{spreads}', coalesce(
    jsonb_agg(s.value || jsonb_build_object('elements', private.usable_elements(s.value -> 'elements', maker, target_album)) order by s.place),
    '[]'::jsonb
  ))
  from jsonb_array_elements(document -> 'spreads') with ordinality as s (value, place);
$$;
create or replace function private.album_book(target_book uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'album_id', b.album_id, 'title', b.title, 'creator_name', p.display_name, 'mine', b.creator_id = (select auth.uid()),
    'document', jsonb_set(b.document, '{spreads}', coalesce((
      select jsonb_agg(s.value || jsonb_build_object('elements', private.album_elements(s.value -> 'elements', b.creator_id, b.album_id)) order by s.place)
      from jsonb_array_elements(b.document -> 'spreads') with ordinality as s (value, place)
    ), '[]'::jsonb))
  )
  from public.books b
  join public.profiles p on p.id = b.creator_id
  where b.id = target_book and private.is_approved_member(b.album_id);
$$;

-- 2. Someone who leaves the album leaves their books to its owner.
create function private.hand_over_books() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.books b set creator_id = a.owner_id
  from public.albums a where a.id = new.album_id and b.album_id = a.id and b.creator_id = new.user_id;
  update public.shared_books f set creator_id = a.owner_id
  from public.albums a where a.id = new.album_id and f.album_id = a.id and f.creator_id = new.user_id;
  return null;
end;
$$;
create trigger album_members_hand_over after update of status on public.album_members
  for each row when (old.status = 'approved' and new.status <> 'approved') execute function private.hand_over_books();
update public.shared_books f set creator_id = a.owner_id
from public.albums a where a.id = f.album_id and not exists (
  select 1 from public.album_members m where m.album_id = a.id and m.user_id = f.creator_id and m.status = 'approved'
);
update public.books b set creator_id = a.owner_id
from public.albums a where a.id = b.album_id and not exists (
  select 1 from public.album_members m where m.album_id = a.id and m.user_id = b.creator_id and m.status = 'approved'
);

-- 3. What was changed. Only which spreads, never their contents, so that deleted
-- words do not live on here. A repeated request is known by its change_id.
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

-- 4. Reading. The maker sees their own private memories in it, others do not.
create function private.shown_elements(elements jsonb, maker uuid, target_album uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when maker = (select auth.uid())
    then private.usable_elements(elements, maker, target_album)
    else private.album_elements(elements, maker, target_album)
  end;
$$;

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

-- 5. Changing. May the person asking put this memory in? With its writer's consent,
-- or when it is their own and the book is theirs too.
create function private.may_put_memory(target_memory uuid, maker uuid, target_album uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memories m
    where m.id = target_memory and m.album_id = target_album and (
      (m.author_id = maker and maker = (select auth.uid()))
      or (m.digital_consent and exists (
        select 1 from public.album_members a where a.album_id = m.album_id and a.user_id = m.author_id and a.status = 'approved'
      ))
    )
  );
$$;
create function private.may_put(element jsonb, maker uuid, target_album uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when element ->> 'type' = 'image' then exists (
      select 1 from public.memory_assets ma
      where ma.asset_id = (element ->> 'assetId')::uuid and private.may_put_memory(ma.memory_id, maker, target_album)
    )
    when element ->> 'memoryId' is not null then private.may_put_memory((element ->> 'memoryId')::uuid, maker, target_album)
    else true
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

-- 6. Rights.
revoke all on function
  private.lasting_id(text), private.book_v3(jsonb, uuid), private.hand_over_books(), private.shown_elements(jsonb, uuid, uuid),
  private.may_put_memory(uuid, uuid, uuid), private.may_put(jsonb, uuid, uuid)
  from public;
revoke all on function public.book_state(uuid, integer), public.change_book(uuid, uuid, jsonb, integer) from public, anon;
grant execute on function public.book_state(uuid, integer), public.change_book(uuid, uuid, jsonb, integer) to authenticated;
