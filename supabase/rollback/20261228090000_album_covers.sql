-- 되돌리기용 파일. 새로 적용할 때 쓰는 파일은 supabase/migrations/에 있다.
-- 정말 되돌리려면 아래 stop 한 줄을 지우고 실행한다.
do $stop$ begin raise exception '되돌리기용 파일이라 멈췄습니다. 바뀐 것은 없습니다. 적용하려면 supabase/migrations/의 같은 이름 파일을 실행하세요.'; end $stop$;

-- Takes back 20261228090000_album_covers.sql. Not a migration: run it by hand, only
-- when needed. Albums stay, but their design and cover photos are forgotten, the new
-- colours become cobalt and the new categories are emptied.
drop policy "uploader deletes" on public.assets;
create policy "uploader deletes" on public.assets
  for delete to authenticated
  using (uploader_id = (select auth.uid()) and private.is_approved_member(album_id));
create or replace function private.can_see_asset(target_asset uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.assets a
    where a.id = target_asset
      and private.is_approved_member(a.album_id)
      and (
        a.uploader_id = (select auth.uid())
        or exists (
          select 1 from public.memory_assets ma
          where ma.asset_id = a.id and private.can_see_memory(ma.memory_id)
        )
      )
  );
$$;
create or replace function private.can_change_photo_file(file_name text, wanted_status text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.assets a
    where a.id::text = split_part(file_name, '/', 1)
      and a.uploader_id = (select auth.uid())
      and (wanted_status is null or a.status = wanted_status)
      and private.is_approved_member(a.album_id)
      -- A photo that is part of a memory cannot be pulled out from under it.
      and not exists (select 1 from public.memory_assets ma where ma.asset_id = a.id)
  ) and split_part(file_name, '/', 2) in ('print.jpg', 'view.webp', 'thumb.webp')
    and split_part(file_name, '/', 3) = '';
$$;
drop function private.is_cover_photo(uuid), public.set_album_cover(uuid, text, jsonb, uuid[]), public.album_cover_styles();

alter table public.albums
  drop constraint albums_cover_photos_check, drop constraint albums_cover_layout_check, drop constraint albums_custom_category_check,
  drop constraint albums_purpose_check, drop constraint albums_cover_color_check,
  drop column cover_photos, drop column cover_layout, drop column cover_style, drop column custom_category;
update public.albums set purpose = null where purpose not in ('daily', 'club', 'travel', 'gift');
update public.albums set cover_color = 'cobalt' where cover_color not in ('cobalt', 'coral', 'butter', 'sage');
alter table public.albums
  add constraint albums_purpose_check check (purpose in ('daily', 'club', 'travel', 'gift')),
  add constraint albums_cover_color_check check (cover_color in ('cobalt', 'coral', 'butter', 'sage'));
