-- 되돌리기용 파일. 새로 적용할 때 쓰는 파일은 supabase/migrations/에 있다.
-- 정말 되돌리려면 아래 stop 한 줄을 지우고 실행한다.
do $stop$ begin raise exception '되돌리기용 파일이라 멈췄습니다. 바뀐 것은 없습니다. 적용하려면 supabase/migrations/의 같은 이름 파일을 실행하세요.'; end $stop$;

-- Takes back 20270101020000_empty_frames.sql. Frames that already left a book do not come back.
create or replace function private.usable_elements(elements jsonb, maker uuid, target_album uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(e.value order by e.place), '[]'::jsonb)
  from jsonb_array_elements(elements) with ordinality as e (value, place)
  where case
    when e.value ->> 'type' = 'image' then private.usable_photo((e.value ->> 'assetId')::uuid, maker, target_album)
    when e.value ->> 'memoryId' is not null then private.usable_memory((e.value ->> 'memoryId')::uuid, maker, target_album)
    else true
  end;
$$;
create or replace function private.album_elements(elements jsonb, maker uuid, target_album uuid) returns jsonb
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
create or replace function private.giftable_elements(elements jsonb, maker uuid, target_album uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(e.value order by e.place), '[]'::jsonb)
  from jsonb_array_elements(elements) with ordinality as e (value, place)
  where case
    when e.value ->> 'type' = 'image' then private.giftable_photo((e.value ->> 'assetId')::uuid, maker, target_album)
    when e.value ->> 'memoryId' is not null then private.giftable_memory((e.value ->> 'memoryId')::uuid, maker, target_album)
    else true
  end;
$$;
drop function private.without_empty_frames(jsonb, jsonb);
