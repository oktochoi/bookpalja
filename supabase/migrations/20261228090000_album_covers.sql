-- An album's cover: a design, one of twelve colours and up to four photos.
-- Albums made before this keep their colour and category, on the plain design.
-- Who may read, change or join an album stays as it was, and an invitation still
-- shows names and a colour, never a photo.

-- 1. More categories, one of them in your own words, and more colours.
alter table public.albums drop constraint albums_purpose_check, drop constraint albums_cover_color_check;
alter table public.albums
  add constraint albums_purpose_check check (purpose in (
    'daily', 'travel', 'couple', 'friends', 'school', 'club', 'gift', 'faith', 'game', 'anniversary', 'diary', 'other'
  )),
  add constraint albums_cover_color_check check (cover_color in (
    'cobalt', 'navy', 'sky', 'lavender', 'blush', 'coral', 'wine', 'butter', 'ivory', 'sage', 'forest', 'charcoal'
  )),
  add column custom_category text,
  add constraint albums_custom_category_check check (
    custom_category is null
    or (purpose is not distinct from 'other' and char_length(custom_category) <= 20 and btrim(custom_category) <> '')
  );

-- 2. The design. A cover that shows photos always has them, and a plain one has none.
alter table public.albums
  add column cover_style text not null default 'classic',
  add column cover_layout jsonb,
  add column cover_photos uuid[] not null default '{}',
  add constraint albums_cover_layout_check check (
    case when cover_style = 'custom' then coalesce(
      jsonb_typeof(cover_layout) = 'object'
      and cover_layout - array['title', 'align', 'photo'] = '{}'::jsonb
      and cover_layout ->> 'title' in ('top', 'middle', 'bottom')
      and cover_layout ->> 'align' in ('left', 'center')
      and cover_layout ->> 'photo' in ('none', 'window', 'circle', 'full'), false)
    else cover_layout is null end
  ),
  add constraint albums_cover_photos_check check (
    case cover_style
      when 'classic' then cardinality(cover_photos) = 0
      when 'photo' then cardinality(cover_photos) = 1
      when 'polaroid' then cardinality(cover_photos) = 1
      when 'full' then cardinality(cover_photos) = 1
      when 'collage' then cardinality(cover_photos) between 2 and 4
      when 'custom' then cardinality(cover_photos) = case when cover_layout ->> 'photo' = 'none' then 0 else 1 end
      else false
    end
  );
-- The three above are written by set_album_cover only.
grant insert (custom_category), update (custom_category) on public.albums to authenticated;

-- The designs an album may have. The form asks for it as well, and offers nothing
-- that could not be saved.
create function public.album_cover_styles() returns text[]
language sql immutable set search_path = '' as $$ select array['classic', 'photo', 'polaroid', 'full', 'collage', 'custom']; $$;

-- One call, so an album never has a photo design without its photos. They must be the
-- owner's own finished uploads in this album.
create function public.set_album_cover(target_album uuid, style text, layout jsonb, photos uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  usable integer;
begin
  if me is null or not private.is_album_owner(target_album) then
    raise exception 'only the owner changes the cover' using errcode = '42501';
  end if;
  if photos is null or cardinality(photos) > 4 then
    raise exception 'malformed photo list' using errcode = '22023';
  end if;
  -- Held until the end, so a photo cannot be deleted while it joins the cover.
  perform 1 from public.assets a where a.id = any (photos) for share;
  select count(*) into usable from public.assets a
  where a.id = any (photos) and a.album_id = target_album and a.uploader_id = me and a.status = 'ready';
  if usable <> cardinality(photos) then
    raise exception 'photo not available' using errcode = '22023';
  end if;
  update public.albums a
  set cover_style = set_album_cover.style, cover_layout = set_album_cover.layout, cover_photos = set_album_cover.photos
  where a.id = target_album;
end;
$$;

-- 3. Cover photos are for the approved people of the album, like its other photos,
-- and cannot be deleted from under the cover.
create function private.is_cover_photo(target_asset uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.assets a join public.albums b on b.id = a.album_id
    where a.id = target_asset and a.id = any (b.cover_photos)
  );
$$;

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
        or private.is_cover_photo(a.id)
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
      -- A photo that is part of a memory or a cover cannot be pulled out from under it.
      and not exists (select 1 from public.memory_assets ma where ma.asset_id = a.id)
      and not private.is_cover_photo(a.id)
  ) and split_part(file_name, '/', 2) in ('print.jpg', 'view.webp', 'thumb.webp')
    and split_part(file_name, '/', 3) = '';
$$;

drop policy "uploader deletes" on public.assets;
create policy "uploader deletes" on public.assets
  for delete to authenticated
  using (uploader_id = (select auth.uid()) and private.is_approved_member(album_id) and not private.is_cover_photo(id));

revoke all on function private.is_cover_photo(uuid) from public;
grant execute on function private.is_cover_photo(uuid) to authenticated;
revoke all on function public.album_cover_styles(), public.set_album_cover(uuid, text, jsonb, uuid[]) from public, anon;
grant execute on function public.album_cover_styles(), public.set_album_cover(uuid, text, jsonb, uuid[]) to authenticated;
