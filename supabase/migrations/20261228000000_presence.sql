-- Seeing each other in a book: who is there, where they look, what they hold,
-- and one person at a time in a text.

-- 1. The room of an album. Realtime checks who may be in a channel only when they
-- connect, so when somebody leaves, everyone else moves to a room with a new name.
alter table public.albums add column room uuid not null default gen_random_uuid();

create function private.can_join_room(topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when topic ~ '^room:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then exists (
      select 1 from public.books b join public.albums a on a.id = b.album_id
      where b.id = split_part(topic, ':', 2)::uuid and a.room = split_part(topic, ':', 3)::uuid and private.is_approved_member(a.id)
    )
    else false
  end;
$$;
create policy "see who is in a room" on realtime.messages for select to authenticated
  using (extension in ('broadcast', 'presence') and private.can_join_room((select realtime.topic())));
create policy "show yourself in a room" on realtime.messages for insert to authenticated
  with check (extension in ('broadcast', 'presence') and private.can_join_room((select realtime.topic())));

-- Names come from here and never from what browsers tell each other. The order,
-- and with it everyone's colour, is the same for all.
create function public.book_room(target_book uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('room', a.room, 'me', (select auth.uid()), 'people', (
    select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name) order by m.created_at, p.id)
    from public.album_members m join public.profiles p on p.id = m.user_id
    where m.album_id = a.id and m.status = 'approved'
  ))
  from public.books b join public.albums a on a.id = b.album_id
  where b.id = target_book and private.is_approved_member(a.id);
$$;

-- 2. Texts being typed in. Held for a short while and renewed, so that a closed
-- browser or a lost connection never keeps a text shut.
create table public.text_locks (
  book_id uuid not null references public.books (id) on delete cascade,
  part_id text not null check (char_length(part_id) between 1 and 64),
  holder_id uuid not null references public.profiles (id) on delete cascade,
  session_id uuid not null, -- one open editor; the same person may have two
  expires_at timestamptz not null,
  primary key (book_id, part_id)
);
alter table public.text_locks enable row level security;
revoke all on public.text_locks from anon, authenticated;

-- Takes or renews a text. `revision` tells an editor whether it has the latest words.
create function public.hold_text(target_book uuid, part text, this_session uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  held public.text_locks;
begin
  perform 1 from public.album_members m
  where m.album_id = (select b.album_id from public.books b where b.id = target_book) and m.user_id = me and m.status = 'approved'
  for share;
  if not found then
    raise exception 'not in this album' using errcode = '42501';
  end if;
  delete from public.text_locks l where l.book_id = target_book and l.expires_at < now();
  if (select count(*) from public.text_locks l where l.book_id = target_book and l.session_id = this_session) >= 5 then
    raise exception 'too many texts held' using errcode = '54000';
  end if;
  insert into public.text_locks as l (book_id, part_id, holder_id, session_id, expires_at)
  values (target_book, part, me, this_session, now() + interval '20 seconds')
  on conflict (book_id, part_id) do update set expires_at = excluded.expires_at
    where l.session_id = excluded.session_id and l.holder_id = excluded.holder_id;
  select * into held from public.text_locks l where l.book_id = target_book and l.part_id = part;
  return jsonb_build_object(
    'held', held.session_id = this_session and held.holder_id = me, 'by', held.holder_id,
    'revision', (select b.revision from public.books b where b.id = target_book)
  );
end;
$$;
create function public.release_text(target_book uuid, part text, this_session uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.text_locks l
  where l.book_id = target_book and l.part_id = part and l.session_id = this_session and l.holder_id = (select auth.uid());
$$;

-- 3. Changes leave alone what somebody else is typing in. The merging itself stays
-- as it was, now behind this check.
alter function public.change_book(uuid, uuid, jsonb, integer) set schema private;
revoke all on function private.change_book(uuid, uuid, jsonb, integer) from public, anon, authenticated;
create function public.change_book(target_book uuid, this_change uuid, steps jsonb, since integer, this_session uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  shut text[];
  free jsonb := steps;
  result jsonb;
begin
  shut := array(
    select l.part_id from public.text_locks l
    where l.book_id = target_book and l.expires_at >= now()
      and (l.session_id is distinct from this_session or l.holder_id <> (select auth.uid()))
  );
  if cardinality(shut) > 0 and jsonb_typeof(steps) = 'array' then
    select coalesce(jsonb_agg(s.value order by s.place), '[]'::jsonb) into free
    from jsonb_array_elements(steps) with ordinality as s (value, place)
    where not coalesce(case s.value ->> 'do'
      when 'put' then s.value -> 'element' ->> 'id' = any (shut)
      when 'patch' then s.value ->> 'id' = any (shut)
      when 'remove' then s.value ->> 'id' = any (shut)
      when 'remove_spread' then exists (
        select 1 from public.books b, jsonb_array_elements(b.document -> 'spreads') d, jsonb_array_elements(d -> 'elements') e
        where b.id = target_book and d ->> 'id' = s.value ->> 'id' and e ->> 'id' = any (shut)
      )
    end, false);
  end if;
  result := private.change_book(target_book, this_change, free, since);
  return result || jsonb_build_object('shut', case when free is null or jsonb_typeof(free) <> 'array' then 0 else jsonb_array_length(steps) - jsonb_array_length(free) end);
end;
$$;

-- 4. Someone who is no longer in the album: out of the room, and nothing stays held.
create function private.change_rooms() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  book uuid;
begin
  update public.albums a set room = gen_random_uuid() where a.id = new.album_id;
  delete from public.text_locks l using public.books b
  where b.id = l.book_id and b.album_id = new.album_id and l.holder_id = new.user_id;
  for book in select b.id from public.books b where b.album_id = new.album_id loop
    begin
      perform realtime.send('{}'::jsonb, 'room', 'book:' || book::text, true);
    exception when others then
      raise warning 'room signal not sent: %', sqlerrm;
    end;
  end loop;
  return null;
end;
$$;
create trigger album_members_change_rooms after update of status on public.album_members
  for each row when (old.status = 'approved' and new.status <> 'approved') execute function private.change_rooms();

-- 5. Rights.
revoke all on function private.can_join_room(text), private.change_rooms() from public;
grant execute on function private.can_join_room(text) to authenticated;
revoke all on function
  public.book_room(uuid), public.hold_text(uuid, text, uuid), public.release_text(uuid, text, uuid), public.change_book(uuid, uuid, jsonb, integer, uuid)
  from public, anon;
grant execute on function
  public.book_room(uuid), public.hold_text(uuid, text, uuid), public.release_text(uuid, text, uuid), public.change_book(uuid, uuid, jsonb, integer, uuid)
  to authenticated;
