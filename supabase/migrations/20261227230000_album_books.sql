-- Everyone in an album sees its books as they are now, without the maker
-- having to show them. The kept copy (shared_books) is only for gifts from here on.

-- 1. A book as the album's friends see it: also without memories its maker keeps private.
create function private.album_elements(elements jsonb, maker uuid, target_album uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(e.value order by e.place), '[]'::jsonb)
  from jsonb_array_elements(private.usable_elements(elements, maker, target_album)) with ordinality as e (value, place)
  where case
    when e.value ->> 'type' = 'image' then exists (
      select 1 from public.memory_assets ma join public.memories m on m.id = ma.memory_id
      where ma.asset_id = (e.value ->> 'assetId')::uuid and m.album_id = target_album and m.visibility = 'members'
    )
    when e.value ->> 'memoryId' is not null then exists (
      select 1 from public.memories m
      where m.id = (e.value ->> 'memoryId')::uuid and m.album_id = target_album and m.visibility = 'members'
    )
    else true
  end;
$$;

-- Null when it is not there or the person asking is not in the album.
create function public.read_album_book(target_book uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'album_id', b.album_id, 'title', b.title, 'creator_name', p.display_name, 'mine', b.creator_id = (select auth.uid()),
    'document', jsonb_set(b.document, '{spreads}', coalesce((
      select jsonb_agg(jsonb_build_object('elements', private.album_elements(s.value -> 'elements', b.creator_id, b.album_id)) order by s.place)
      from jsonb_array_elements(b.document -> 'spreads') with ordinality as s (value, place)
    ), '[]'::jsonb))
  )
  from public.books b
  join public.profiles p on p.id = b.creator_id
  where b.id = target_book and private.is_approved_member(b.album_id);
$$;

-- 2. The shelf: books others made in your albums, and books you were given.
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
      'cover', private.usable_elements(f.document -> 'spreads' -> 0 -> 'elements', f.creator_id, f.album_id)
    )
    from public.gift_readers r
    join public.shared_books f on f.id = r.shared_id
    join public.profiles p on p.id = f.creator_id
    where r.user_id = (select auth.uid()) and only_album is null and not private.is_approved_member(f.album_id)
    order by updated_at desc
    limit 100
  ) row;
$$;

-- 3. The copy no longer goes to the album's friends.
create or replace function private.can_read_shared(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.shared_books f
    where f.id = target and (
      f.creator_id = (select auth.uid())
      or exists (select 1 from public.gift_readers r where r.shared_id = f.id and r.user_id = (select auth.uid()))
    )
  );
$$;
create or replace function public.book_sharing(target_book uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'shared_id', f.id,
    'friends', (select count(*) from public.album_members a where a.album_id = b.album_id and a.status = 'approved' and a.role = 'member'),
    'has_gift', g.shared_id is not null,
    'gift_until', case when g.expires_at > now() then g.expires_at end,
    'readers', (select count(*) from public.gift_readers r where r.shared_id = f.id),
    'outdated', coalesce(g.shared_id is not null and (f.book_revision, f.title) <> (b.revision, b.title), false)
  )
  from public.books b
  left join public.shared_books f on f.book_id = b.id
  left join public.gift_links g on g.shared_id = f.id
  where b.id = target_book and b.creator_id = (select auth.uid());
$$;
drop function public.share_with_friends(uuid, boolean);
alter table public.shared_books drop column with_friends;

revoke all on function private.album_elements(jsonb, uuid, uuid) from public;
revoke all on function public.read_album_book(uuid) from public, anon;
grant execute on function public.read_album_book(uuid) to authenticated;
