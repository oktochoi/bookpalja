-- A photo that may not be shown any more takes its frame, tape and shadow with it.
-- They are ordinary shapes in one group with the photo, so without it they stayed as an empty frame.

-- `held` is what there was, `kept` what is left of it. A group that lost a photo and has only
-- shapes left goes; with words, ink or another photo in it, it stays as it is.
create function private.without_empty_frames(held jsonb, kept jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when jsonb_array_length(held) = jsonb_array_length(kept) then kept else (
    with groups as (
      select h.value ->> 'groupId' as id from jsonb_array_elements(held) h
      where h.value ->> 'type' = 'image' and h.value ->> 'groupId' is not null
      except
      select k.value ->> 'groupId' from jsonb_array_elements(kept) k where k.value ->> 'type' <> 'shape'
    )
    select coalesce(jsonb_agg(k.value order by k.place), '[]'::jsonb)
    from jsonb_array_elements(kept) with ordinality as k (value, place)
    where k.value ->> 'groupId' is null or k.value ->> 'groupId' not in (select g.id from groups g)
  ) end;
$$;
revoke all on function private.without_empty_frames(jsonb, jsonb) from public;

-- The three places where parts are left out: for everyone, for the album, and for a gift.
-- The conditions are those of 20261227210000, 20261227230000 and 20270101000000.
create or replace function private.usable_elements(elements jsonb, maker uuid, target_album uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.without_empty_frames(elements, coalesce(jsonb_agg(e.value order by e.place), '[]'::jsonb))
  from jsonb_array_elements(elements) with ordinality as e (value, place)
  where case
    when e.value ->> 'type' = 'image' then private.usable_photo((e.value ->> 'assetId')::uuid, maker, target_album)
    when e.value ->> 'memoryId' is not null then private.usable_memory((e.value ->> 'memoryId')::uuid, maker, target_album)
    else true
  end;
$$;
create or replace function private.album_elements(elements jsonb, maker uuid, target_album uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.without_empty_frames(elements, coalesce(jsonb_agg(e.value order by e.place), '[]'::jsonb))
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
create or replace function private.giftable_elements(elements jsonb, maker uuid, target_album uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.without_empty_frames(elements, coalesce(jsonb_agg(e.value order by e.place), '[]'::jsonb))
  from jsonb_array_elements(elements) with ordinality as e (value, place)
  where case
    when e.value ->> 'type' = 'image' then private.giftable_photo((e.value ->> 'assetId')::uuid, maker, target_album)
    when e.value ->> 'memoryId' is not null then private.giftable_memory((e.value ->> 'memoryId')::uuid, maker, target_album)
    else true
  end;
$$;
