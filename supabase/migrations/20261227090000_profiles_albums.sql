-- Profiles, albums and memberships. Everything is private by default:
-- only approved members can read an album, and only its owner can change it.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.albums (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id),
  title text not null check (char_length(btrim(title)) between 1 and 40),
  purpose text check (purpose in ('daily', 'club', 'travel', 'gift')),
  cover_color text not null default 'cobalt' check (cover_color in ('cobalt', 'coral', 'butter', 'sage')),
  status text not null default 'open' check (status in ('open', 'closed', 'archived')),
  closes_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index albums_owner_id_idx on public.albums (owner_id);

create table public.album_members (
  album_id uuid not null references public.albums (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'revoked')),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (album_id, user_id),
  check (role <> 'owner' or status = 'approved')
);
create index album_members_user_id_idx on public.album_members (user_id);
create unique index album_members_one_owner_idx on public.album_members (album_id) where role = 'owner';

-- Helpers skip RLS so that policies on album_members do not call themselves.
create function private.is_approved_member(target_album uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.album_members m
    where m.album_id = target_album and m.user_id = (select auth.uid()) and m.status = 'approved'
  );
$$;

create function private.is_album_owner(target_album uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.albums a
    where a.id = target_album and a.owner_id = (select auth.uid())
  );
$$;

create function private.shares_album_with(other_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.album_members mine
    join public.album_members theirs on theirs.album_id = mine.album_id
    where mine.user_id = (select auth.uid()) and mine.status = 'approved'
      and theirs.user_id = other_user and theirs.status = 'approved'
  );
$$;

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();
create trigger albums_touch before update on public.albums
  for each row execute function private.touch_updated_at();

-- A name typed at sign-up is a label, not proof of identity.
create function private.profile_name(metadata jsonb) returns text
language sql immutable set search_path = '' as $$
  select coalesce(nullif(btrim(left(btrim(metadata ->> 'display_name'), 20)), ''), '이름 없음');
$$;

create function private.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, private.profile_name(new.raw_user_meta_data));
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.create_profile();

-- Accounts made before this migration.
insert into public.profiles (id, display_name)
select id, private.profile_name(raw_user_meta_data) from auth.users
on conflict (id) do nothing;

create function private.add_owner_membership() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.album_members (album_id, user_id, role, status, approved_at)
  values (new.id, new.owner_id, 'owner', 'approved', now());
  return new;
end;
$$;
create trigger on_album_created after insert on public.albums
  for each row execute function private.add_owner_membership();

revoke all on all functions in schema private from public;
grant execute on function
  private.is_approved_member(uuid), private.is_album_owner(uuid), private.shares_album_with(uuid)
  to authenticated;

alter table public.profiles enable row level security;
alter table public.albums enable row level security;
alter table public.album_members enable row level security;

-- Columns not listed here (owner, status, role …) cannot be written from the app.
revoke all on public.profiles, public.albums, public.album_members from anon, authenticated;
grant select, update (display_name) on public.profiles to authenticated;
grant select, insert (id, title, purpose, cover_color, closes_on),
  update (title, purpose, cover_color, closes_on) on public.albums to authenticated;
grant select on public.album_members to authenticated;

create policy "read own profile and album mates" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or private.shares_album_with(id));
create policy "rename yourself" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- owner_id is checked too, because a new row is returned before its membership exists.
create policy "approved members read" on public.albums
  for select to authenticated
  using (owner_id = (select auth.uid()) or private.is_approved_member(id));
create policy "real accounts create" on public.albums
  for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and not coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false)
  );
create policy "owner edits" on public.albums
  for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy "see yourself, approved mates, and all as owner" on public.album_members
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.is_album_owner(album_id)
    or (status = 'approved' and private.is_approved_member(album_id))
  );
