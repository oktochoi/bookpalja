-- Shapes, tape, stickers, stamps and paper in books. They are drawn by the app, so a
-- book holds only which design it is, its colour and its size: no files, no consent.

-- The kinds of parts a book may hold. The editor asks for it as well, and offers
-- nothing that could not be saved.
create function public.book_part_types() returns text[]
language sql immutable set search_path = '' as $$ select array['image', 'text', 'stroke', 'shape']; $$;
revoke all on function public.book_part_types() from public, anon;
grant execute on function public.book_part_types() to authenticated;

-- As in 20261227235000_shared_editing.sql except for the check of the type.
create or replace function private.change_book(target_book uuid, this_change uuid, steps jsonb, since integer) returns jsonb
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
        if patch ->> 'type' is null or patch ->> 'type' <> all (public.book_part_types()) then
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
