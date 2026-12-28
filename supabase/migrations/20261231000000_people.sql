-- Short invitations their owner can look up again, news of requests and answers as they
-- happen, and closing one's own account.

-- 1. Eight letters instead of 64. Whoever has a link still sees only the album's name
-- until the owner lets them in, so it is kept as it is, for the owner alone.
-- Not called "token": invite_info and join_album have a parameter of that name.
alter table public.album_invites add column link text;
grant select (link) on public.album_invites to authenticated;

create function private.short_token() returns text
language sql volatile set search_path = '' as $$
  -- 32 letters, without those that look like others. Bytes 6 and 8 of a random UUID are not all random.
  select string_agg(substr('abcdefghijkmnpqrstuvwxyz23456789', get_byte(u.bytes, i) % 32 + 1, 1), '')
  from (select uuid_send(gen_random_uuid()) as bytes) u, unnest(array[0, 1, 2, 3, 4, 5, 9, 10]) i;
$$;

create or replace function public.create_invite(target_album uuid) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  fresh text;
begin
  if not private.is_album_owner(target_album) then
    raise exception 'only the owner invites' using errcode = '42501';
  end if;
  loop
    fresh := private.short_token();
    exit when not exists (select 1 from public.album_invites i where i.token_hash = private.invite_hash(fresh));
  end loop;
  insert into public.album_invites (album_id, token_hash, link)
  values (target_album, private.invite_hash(fresh), fresh)
  on conflict (album_id) do update
    set token_hash = excluded.token_hash, link = excluded.link, created_at = now(), expires_at = excluded.expires_at;
  return fresh;
end;
$$;

-- 2. Asking, answering and leaving are told to everyone in the album and to the person
-- it is about, each on a channel only they can hear. The message is empty.
create function private.announce_member() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  person uuid;
begin
  for person in
    select new.user_id
    union
    select m.user_id from public.album_members m
    where m.album_id = new.album_id and m.status = 'approved'
      -- A request is the owner's business only.
      and (m.role = 'owner' or new.status = 'approved' or (tg_op = 'UPDATE' and old.status = 'approved'))
  loop
    begin
      perform realtime.send('{}'::jsonb, 'albums', 'person:' || person::text, true);
    exception when others then
      raise warning 'member signal not sent: %', sqlerrm; -- the answer itself matters more
    end;
  end loop;
  return null;
end;
$$;
create trigger album_members_announce after insert or update of status, role on public.album_members
  for each row execute function private.announce_member();
create policy "hear news about yourself" on realtime.messages
  for select to authenticated
  using (extension = 'broadcast' and (select realtime.topic()) = 'person:' || (select auth.uid())::text);

-- 3. Closing an account. Storage lets files go only through its own service, so it takes
-- three steps, each of which can be repeated: close_account, the files, delete_account.
create table private.discarded_photos (
  asset_id uuid primary key,
  user_id uuid not null -- who may take the files away; no reference, so that it never stands in the way
);
create index discarded_photos_user_idx on private.discarded_photos (user_id);
alter table private.discarded_photos enable row level security;
revoke all on private.discarded_photos from public, anon, authenticated;

create function private.is_discarded_file(file_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.discarded_photos d
    where d.asset_id::text = split_part(file_name, '/', 1) and d.user_id = (select auth.uid())
  );
$$;
create policy "photos: see what you leave behind" on storage.objects
  for select to authenticated using (bucket_id = 'photos' and private.is_discarded_file(name));
create policy "photos: delete what you leave behind" on storage.objects
  for delete to authenticated using (bucket_id = 'photos' and private.is_discarded_file(name));

-- Takes everything of one's own away and answers with the photos whose files are left.
-- Albums with friends in them go on: whoever has been there longest looks after them,
-- someone with an account first. Books made there stay, without what is deleted here.
create function public.close_account() returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  album uuid;
  heir uuid;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  perform 1 from public.profiles p where p.id = me for update;
  if exists (select 1 from public.print_orders o where o.orderer_id = me and o.status in ('unpaid', 'requested', 'confirmed', 'printing')) then
    raise exception 'open orders' using errcode = 'PT409';
  end if;

  for album in select a.id from public.albums a where a.owner_id = me for update loop
    select m.user_id into heir
    from public.album_members m join auth.users u on u.id = m.user_id
    where m.album_id = album and m.status = 'approved' and m.user_id <> me
    order by coalesce(u.is_anonymous, false), m.approved_at, m.user_id limit 1;
    continue when not found;
    delete from public.album_invites i where i.album_id = album;
    update public.album_members m set role = 'member' where m.album_id = album and m.user_id = me;
    -- The cover shows its owner's photos only, and those go.
    update public.albums a set owner_id = heir,
      cover_style = case when cardinality(a.cover_photos) > 0 then 'classic' else a.cover_style end,
      cover_layout = case when cardinality(a.cover_photos) > 0 then null else a.cover_layout end,
      cover_photos = '{}'
    where a.id = album;
    update public.album_members m set role = 'owner' where m.album_id = album and m.user_id = heir;
  end loop;
  -- Triggers hand the books over and close the rooms, as when leaving.
  update public.album_members m set status = 'revoked', changed_at = now()
  where m.user_id = me and m.role = 'member' and m.status in ('pending', 'approved');

  insert into private.discarded_photos (asset_id, user_id)
  select a.id, me from public.assets a
  where a.uploader_id = me or a.album_id in (select b.id from public.albums b where b.owner_id = me)
  on conflict (asset_id) do nothing;
  delete from public.memories m
  where m.author_id = me or m.album_id in (select b.id from public.albums b where b.owner_id = me);
  delete from public.albums a where a.owner_id = me;
  delete from public.assets a where a.uploader_id = me;

  return coalesce((
    select array_agg(d.asset_id) from private.discarded_photos d
    where d.user_id = me and exists (
      select 1 from storage.objects o
      where o.bucket_id = 'photos' and o.name in (d.asset_id::text || '/print.jpg', d.asset_id::text || '/view.webp', d.asset_id::text || '/thumb.webp')
    )
  ), '{}');
end;
$$;

-- The last step. What was ordered stays, without a link to the person.
create function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if cardinality(public.close_account()) > 0 then
    raise exception 'files left' using errcode = 'PT409';
  end if;
  delete from private.discarded_photos d where d.user_id = me;
  delete from auth.users u where u.id = me;
end;
$$;

revoke all on function private.short_token(), private.announce_member(), private.is_discarded_file(text) from public;
grant execute on function private.is_discarded_file(text) to authenticated;
revoke all on function public.close_account(), public.delete_account() from public, anon;
grant execute on function public.close_account(), public.delete_account() to authenticated;
