-- 되돌리기용 파일. 새로 적용할 때 쓰는 파일은 supabase/migrations/에 있다.
-- 정말 되돌리려면 아래 stop 한 줄을 지우고 실행한다.
do $stop$ begin raise exception '되돌리기용 파일이라 멈췄습니다. 바뀐 것은 없습니다. 적용하려면 supabase/migrations/의 같은 이름 파일을 실행하세요.'; end $stop$;

-- Takes back 20270101000000_consent.sql. Answers about gifts and joining are lost. Links that
-- ended would start working again without these columns, so they are deleted.
delete from public.gift_links where ended_at is not null;
drop trigger print_orders_consent on public.print_orders;
drop trigger memories_print_allowed on public.memories;
drop function public.ask_to_print(uuid), public.asked_of_me(uuid), public.answer_print_ask(uuid, boolean), public.album_gifts(uuid), public.set_my_defaults(uuid, boolean, boolean);
drop function public.join_album(text, boolean, boolean);
drop function public.create_memory(uuid, uuid, text, date, uuid[], text, boolean, boolean, boolean);
create or replace function private.hand_over_books() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.books b set creator_id = a.owner_id
  from public.albums a where a.id = new.album_id and b.album_id = a.id and b.creator_id = new.user_id;
  update public.shared_books f set creator_id = a.owner_id
  from public.albums a where a.id = new.album_id and f.album_id = a.id and f.creator_id = new.user_id;
  return null;
end;
$$;
create or replace function public.create_gift(target_book uuid, message text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  insert into public.gift_links (shared_id, token_hash, message)
  values (public.publish_book(target_book), private.invite_hash(token), create_gift.message)
  on conflict (shared_id) do update set
    token_hash = excluded.token_hash, message = excluded.message,
    created_at = now(), expires_at = excluded.expires_at;
  return token;
end;
$$;
create or replace function public.take_back_gift(target_book uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  target uuid := (select f.id from public.shared_books f where f.book_id = target_book and f.creator_id = (select auth.uid()));
begin
  delete from public.gift_links g where g.shared_id = target;
  delete from public.gift_readers r where r.shared_id = target;
end;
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
create or replace function public.read_shared_book(target uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', f.title, 'creator_name', p.display_name, 'updated_at', f.updated_at,
    'document', private.usable_document(f.document, f.creator_id, f.album_id),
    'my_book', case when f.creator_id = (select auth.uid()) then f.book_id end
  )
  from public.shared_books f
  join public.profiles p on p.id = f.creator_id
  where f.id = target and private.can_read_shared(f.id);
$$;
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
create or replace function public.gift_info(token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', f.title, 'from_name', p.display_name, 'message', g.message,
    'opened', case when private.can_read_shared(f.id) then f.id end
  )
  from public.gift_links g
  join public.shared_books f on f.id = g.shared_id
  join public.profiles p on p.id = f.creator_id
  where g.token_hash = private.invite_hash(token) and g.expires_at > now();
$$;
create or replace function public.open_gift(token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  gift public.gift_links;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select * into gift from public.gift_links g
  where g.token_hash = private.invite_hash(token) and g.expires_at > now()
  for update; -- one at a time, so the limit below holds
  if not found then
    raise exception 'gift does not work' using errcode = '22023';
  end if;
  if exists (select 1 from public.shared_books f where f.id = gift.shared_id and f.creator_id = me)
    or exists (select 1 from public.gift_readers r where r.shared_id = gift.shared_id and r.user_id = me) then
    return gift.shared_id;
  end if;
  if (select count(*) from public.gift_readers r where r.shared_id = gift.shared_id) >= 100 then
    raise exception 'too many readers' using errcode = '54000';
  end if;
  insert into public.gift_readers (shared_id, user_id) values (gift.shared_id, me);
  return gift.shared_id;
end;
$$;
create or replace function private.in_shared_book(target_asset uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.shared_books f
    where f.asset_ids @> array[target_asset]
      and private.can_read_shared(f.id)
      and private.usable_photo(target_asset, f.creator_id, f.album_id)
  );
$$;
create or replace function public.invite_info(token text) returns jsonb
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
create or replace function public.my_requests() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('album_id', a.id, 'title', a.title) order by m.changed_at desc), '[]'::jsonb)
  from public.album_members m join public.albums a on a.id = m.album_id
  where m.user_id = (select auth.uid()) and m.status = 'pending';
$$;
create or replace function public.join_album(token text) returns void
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
create or replace function public.create_memory(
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
create or replace function private.revise_memory() returns trigger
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

drop table public.print_asks;
drop function private.drop_print_asks(), private.check_print_consent(), private.unprintable_memories(uuid), private.printable_memory(uuid, uuid, uuid),
  private.tell_person(uuid), private.end_gifts(uuid[], text), private.giftable_document(jsonb, uuid, uuid), private.giftable_elements(jsonb, uuid, uuid),
  private.giftable_photo(uuid, uuid, uuid), private.giftable_memory(uuid, uuid, uuid);
alter table public.gift_links drop column maker_id, drop column ended_at, drop column end_reason;
alter table public.album_members drop column print_default, drop column gift_default;
alter table public.memories drop column gift_consent;
revoke all on function public.create_memory(uuid, uuid, text, date, uuid[], text, boolean, boolean), public.join_album(text) from public, anon;
grant execute on function public.create_memory(uuid, uuid, text, date, uuid[], text, boolean, boolean), public.join_album(text) to authenticated;
