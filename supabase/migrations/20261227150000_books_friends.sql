-- Books made from an album, invitations, and sharing memories with friends.

-- 1. Sharing: who sees a memory, and whether it may go into someone's book.
alter table public.memories
  add column digital_consent boolean not null default false,
  add column print_consent boolean not null default false,
  add constraint memories_book_needs_sharing check (visibility = 'members' or not digital_consent),
  add constraint memories_print_needs_digital check (digital_consent or not print_consent);
grant update (visibility, digital_consent, print_consent) on public.memories to authenticated;

drop function public.create_memory(uuid, uuid, text, date, uuid[]);
create function public.create_memory(
  memory_id uuid, target_album uuid, caption text, occurred_on date, asset_ids uuid[],
  visibility text default 'private', digital_consent boolean default false, print_consent boolean default false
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

  insert into public.memories (id, album_id, author_id, caption, occurred_on, visibility, digital_consent, print_consent)
  values (
    memory_id, target_album, me, create_memory.caption, create_memory.occurred_on,
    create_memory.visibility, create_memory.digital_consent, create_memory.print_consent
  );
  insert into public.memory_assets (memory_id, asset_id, album_id, position)
  select create_memory.memory_id, photo.id, target_album, photo.place - 1
  from unnest(asset_ids) with ordinality as photo (id, place);
end;
$$;
revoke all on function public.create_memory(uuid, uuid, text, date, uuid[], text, boolean, boolean) from public, anon;
grant execute on function public.create_memory(uuid, uuid, text, date, uuid[], text, boolean, boolean) to authenticated;

-- book_ok / print_ok: may the person asking put this memory in a book of theirs?
-- Their own always; someone else's with consent, while that person is a member.
create or replace view public.memory_feed with (security_invoker = true) as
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
  ) as photos,
  m.digital_consent, m.print_consent,
  (m.author_id = (select auth.uid()) or (m.digital_consent and author.user_id is not null)) as book_ok,
  (m.author_id = (select auth.uid()) or (m.print_consent and author.user_id is not null)) as print_ok
from public.memories m
left join public.profiles p on p.id = m.author_id
left join public.album_members author
  on author.album_id = m.album_id and author.user_id = m.author_id and author.status = 'approved';

-- 2. Books. For now only the album's owner makes them, and only they see them.
create table public.books (
  id uuid primary key,
  album_id uuid not null references public.albums (id) on delete cascade,
  creator_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 40),
  document jsonb not null check (octet_length(document::text) <= 8 * 1024 * 1024),
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index books_album_id_idx on public.books (album_id);
create index books_creator_id_idx on public.books (creator_id);

create function private.revise_book() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.revision = old.revision + 1;
  new.updated_at = now();
  return new;
end;
$$;
create trigger books_revise before update on public.books
  for each row execute function private.revise_book();

alter table public.books enable row level security;
revoke all on public.books from anon, authenticated;
grant select, delete, insert (id, album_id, title, document), update (document) on public.books to authenticated;
create policy "own books" on public.books
  for select to authenticated using (creator_id = (select auth.uid()));
create policy "album owner makes books" on public.books
  for insert to authenticated
  with check (creator_id = (select auth.uid()) and private.is_album_owner(album_id));
create policy "edit own books" on public.books
  for update to authenticated
  using (creator_id = (select auth.uid())) with check (creator_id = (select auth.uid()));
create policy "delete own books" on public.books
  for delete to authenticated using (creator_id = (select auth.uid()));

-- Enough to draw a shelf without loading whole books.
create view public.book_shelf with (security_invoker = true) as
select
  id, album_id, title, created_at, updated_at,
  (document ->> 'pageCount')::integer as page_count,
  coalesce(document -> 'spreads' -> 0 -> 'elements', '[]'::jsonb) as cover
from public.books;
revoke all on public.book_shelf from anon, authenticated;
grant select on public.book_shelf to authenticated;

-- 3. Invitations. One link per album; a new link replaces the old one.
-- Only a hash is kept, so reading the table does not reveal a working link.
alter table public.album_members add column changed_at timestamptz not null default now();

create table public.album_invites (
  album_id uuid primary key references public.albums (id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);
alter table public.album_invites enable row level security;
revoke all on public.album_invites from anon, authenticated;
grant select (album_id, expires_at), delete on public.album_invites to authenticated;
create policy "owner sees the invite" on public.album_invites
  for select to authenticated using (private.is_album_owner(album_id));
create policy "owner closes the invite" on public.album_invites
  for delete to authenticated using (private.is_album_owner(album_id));

create function private.invite_hash(token text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(token, 'UTF8')), 'hex');
$$;

create function public.create_invite(target_album uuid) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  -- Two random UUIDs carry 244 random bits.
  token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not private.is_album_owner(target_album) then
    raise exception 'only the owner invites' using errcode = '42501';
  end if;
  insert into public.album_invites (album_id, token_hash)
  values (target_album, private.invite_hash(token))
  on conflict (album_id) do update
    set token_hash = excluded.token_hash, created_at = now(), expires_at = excluded.expires_at;
  return token;
end;
$$;

-- What a link shows before approval: names, never photos. Null when it no longer works.
-- Someone turned away is "blocked" until the owner makes a newer link.
create function public.invite_info(token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'album_id', a.id, 'title', a.title, 'cover_color', a.cover_color, 'owner_name', p.display_name,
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

create function public.join_album(token text) returns void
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
  insert into public.album_members (album_id, user_id) values (invite.album_id, me)
  on conflict (album_id, user_id) do update set status = 'pending', approved_at = null, changed_at = now()
    where album_members.status in ('rejected', 'revoked') and album_members.changed_at < invite.created_at;
end;
$$;

-- The owner lets people in, turns them away, or removes them. False when nothing changed.
create function public.decide_member(target_album uuid, target_user uuid, decision text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_album_owner(target_album) then
    raise exception 'only the owner decides' using errcode = '42501';
  end if;
  update public.album_members m
  set status = decision, changed_at = now(), approved_at = case when decision = 'approved' then now() else m.approved_at end
  where m.album_id = target_album and m.user_id = target_user and m.role = 'member'
    and (m.status, decision) in (('pending', 'approved'), ('pending', 'rejected'), ('approved', 'revoked'));
  return found;
end;
$$;

create function public.leave_album(target_album uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.album_members m set status = 'revoked', changed_at = now()
  where m.album_id = target_album and m.user_id = (select auth.uid())
    and m.role = 'member' and m.status in ('pending', 'approved');
  return found;
end;
$$;

-- Albums that have not answered yet; the albums themselves stay unreadable.
create function public.my_requests() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('album_id', a.id, 'title', a.title) order by m.changed_at desc), '[]'::jsonb)
  from public.album_members m join public.albums a on a.id = m.album_id
  where m.user_id = (select auth.uid()) and m.status = 'pending';
$$;

-- Names: also people asking to join your album, and writers of shared memories who have left.
create or replace function private.shares_album_with(other_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.album_members mine
    join public.album_members theirs on theirs.album_id = mine.album_id
    where mine.user_id = (select auth.uid()) and mine.status = 'approved'
      and theirs.user_id = other_user
      and (
        theirs.status = 'approved'
        or (theirs.status = 'pending' and mine.role = 'owner')
        or exists (
          select 1 from public.memories m
          where m.album_id = mine.album_id and m.author_id = other_user and m.visibility = 'members'
        )
      )
  );
$$;

revoke all on function private.revise_book(), private.invite_hash(text) from public;
revoke all on function
  public.create_invite(uuid), public.invite_info(text), public.join_album(text),
  public.decide_member(uuid, uuid, text), public.leave_album(uuid), public.my_requests()
  from public, anon;
grant execute on function
  public.create_invite(uuid), public.invite_info(text), public.join_album(text),
  public.decide_member(uuid, uuid, text), public.leave_album(uuid), public.my_requests()
  to authenticated;
-- People open the link before they have an account.
grant execute on function public.invite_info(text) to anon;
