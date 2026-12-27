-- Photo memories. A new memory is visible to its author only; sharing comes
-- with invitations. Files live in a private bucket as <asset id>/<size>.

create table public.assets (
  id uuid primary key default gen_random_uuid(),
  album_id uuid not null references public.albums (id) on delete cascade,
  uploader_id uuid not null default auth.uid() references public.profiles (id),
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  byte_size integer not null check (byte_size > 0),
  -- "ready" once every size is stored; only ready photos can join a memory.
  status text not null default 'pending' check (status in ('pending', 'ready')),
  created_at timestamptz not null default now(),
  unique (id, album_id)
);
create index assets_album_id_idx on public.assets (album_id);
create index assets_uploader_id_idx on public.assets (uploader_id);

create table public.memories (
  id uuid primary key,
  album_id uuid not null references public.albums (id) on delete cascade,
  author_id uuid not null references public.profiles (id),
  caption text not null default '' check (char_length(caption) <= 1000),
  occurred_on date,
  visibility text not null default 'private' check (visibility in ('private', 'members')),
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, album_id)
);
create index memories_album_order_idx on public.memories (album_id, occurred_on desc nulls last, created_at desc);
create index memories_author_id_idx on public.memories (author_id);

create table public.memory_assets (
  memory_id uuid not null,
  asset_id uuid not null unique,
  -- Repeated here so that a photo can never join a memory of another album.
  album_id uuid not null,
  position smallint not null check (position between 0 and 9),
  primary key (memory_id, position),
  foreign key (memory_id, album_id) references public.memories (id, album_id) on delete cascade,
  foreign key (asset_id, album_id) references public.assets (id, album_id)
);

create function private.can_see_memory(target_memory uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memories m
    where m.id = target_memory
      and private.is_approved_member(m.album_id)
      and (m.author_id = (select auth.uid()) or m.visibility = 'members')
  );
$$;

create function private.can_see_asset(target_asset uuid) returns boolean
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

-- Compared as text, so a malformed file name is refused instead of failing.
create function private.can_see_photo_file(file_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.assets a
    where a.id::text = split_part(file_name, '/', 1) and private.can_see_asset(a.id)
  );
$$;

create function private.can_change_photo_file(file_name text, wanted_status text) returns boolean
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

-- One call, so a memory never exists with half of its photos.
create function public.create_memory(
  memory_id uuid, target_album uuid, caption text, occurred_on date, asset_ids uuid[]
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

  insert into public.memories (id, album_id, author_id, caption, occurred_on)
  values (memory_id, target_album, me, create_memory.caption, create_memory.occurred_on);
  insert into public.memory_assets (memory_id, asset_id, album_id, position)
  select create_memory.memory_id, photo.id, target_album, photo.place - 1
  from unnest(asset_ids) with ordinality as photo (id, place);
end;
$$;

create function private.revise_memory() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if btrim(new.caption, E' \n\r\t') = ''
    and not exists (select 1 from public.memory_assets ma where ma.memory_id = new.id) then
    raise exception 'empty memory' using errcode = '22023';
  end if;
  new.revision = old.revision + 1;
  new.updated_at = now();
  return new;
end;
$$;
create trigger memories_revise before update on public.memories
  for each row execute function private.revise_memory();

revoke all on all functions in schema private from public;
grant execute on function
  private.can_see_memory(uuid), private.can_see_asset(uuid),
  private.can_see_photo_file(text), private.can_change_photo_file(text, text)
  to authenticated;
revoke all on function public.create_memory(uuid, uuid, text, date, uuid[]) from public, anon;
grant execute on function public.create_memory(uuid, uuid, text, date, uuid[]) to authenticated;

alter table public.assets enable row level security;
alter table public.memories enable row level security;
alter table public.memory_assets enable row level security;

revoke all on public.assets, public.memories, public.memory_assets from anon, authenticated;
grant select, delete, insert (id, album_id, width, height, byte_size), update (status) on public.assets to authenticated;
grant select, delete, update (caption, occurred_on) on public.memories to authenticated;
grant select on public.memory_assets to authenticated;

create policy "see own uploads and shared photos" on public.assets
  for select to authenticated
  using ((uploader_id = (select auth.uid()) and private.is_approved_member(album_id)) or private.can_see_asset(id));
create policy "members upload" on public.assets
  for insert to authenticated
  with check (uploader_id = (select auth.uid()) and private.is_approved_member(album_id));
create policy "uploader marks ready" on public.assets
  for update to authenticated
  using (uploader_id = (select auth.uid()) and private.is_approved_member(album_id))
  with check (uploader_id = (select auth.uid()) and private.is_approved_member(album_id));
create policy "uploader deletes" on public.assets
  for delete to authenticated
  using (uploader_id = (select auth.uid()) and private.is_approved_member(album_id));

create policy "read own and shared memories" on public.memories
  for select to authenticated
  using (private.is_approved_member(album_id) and (author_id = (select auth.uid()) or visibility = 'members'));
create policy "author edits" on public.memories
  for update to authenticated
  using (author_id = (select auth.uid()) and private.is_approved_member(album_id))
  with check (author_id = (select auth.uid()) and private.is_approved_member(album_id));
create policy "author deletes" on public.memories
  for delete to authenticated
  using (author_id = (select auth.uid()) and private.is_approved_member(album_id));

create policy "read with the memory" on public.memory_assets
  for select to authenticated
  using (private.can_see_memory(memory_id));

-- What the album page shows, read with the caller's own rights.
create view public.memory_feed with (security_invoker = true) as
select
  m.id, m.album_id, m.author_id, p.display_name as author_name,
  m.caption, m.occurred_on, m.visibility, m.revision, m.created_at,
  coalesce(
    (
      select jsonb_agg(jsonb_build_object('id', a.id, 'width', a.width, 'height', a.height) order by ma.position)
      from public.memory_assets ma join public.assets a on a.id = ma.asset_id
      where ma.memory_id = m.id
    ),
    '[]'::jsonb
  ) as photos
from public.memories m
left join public.profiles p on p.id = m.author_id;
revoke all on public.memory_feed from anon, authenticated;
grant select on public.memory_feed to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 20971520, array['image/jpeg', 'image/webp']);

create policy "photos: read what you may see" on storage.objects
  for select to authenticated
  using (bucket_id = 'photos' and private.can_see_photo_file(name));
create policy "photos: fill your pending upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'photos' and private.can_change_photo_file(name, 'pending'));
create policy "photos: delete your loose upload" on storage.objects
  for delete to authenticated
  using (bucket_id = 'photos' and private.can_change_photo_file(name, null));
