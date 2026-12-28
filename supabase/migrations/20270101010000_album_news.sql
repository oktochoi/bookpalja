-- News of memories as they come, and a quiet mark on the shelf for those not seen yet.

-- 1. When somebody last looked into an album. Kept apart from album_members, which the
-- others in the album can read: when a person looked is nobody else's business.
create table private.album_visits (
  album_id uuid not null references public.albums (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (album_id, user_id)
);
create index album_visits_user_idx on private.album_visits (user_id);
alter table private.album_visits enable row level security;
revoke all on private.album_visits from public, anon, authenticated;

-- What was there before counts as seen. Somebody who joins later starts when they are let in.
insert into private.album_visits (album_id, user_id)
select m.album_id, m.user_id from public.album_members m where m.status = 'approved';

create function public.see_album(target_album uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.album_members m where m.album_id = target_album and m.user_id = (select auth.uid()) and m.status = 'approved') then
    raise exception 'not in this album' using errcode = '42501';
  end if;
  insert into private.album_visits as v (album_id, user_id) values (target_album, (select auth.uid()))
  on conflict (album_id, user_id) do update set seen_at = now();
end;
$$;

-- How many memories of others came since then, for each album that has any.
create function public.album_news() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('album_id', n.album_id, 'fresh', n.fresh)), '[]'::jsonb) from (
  select me.album_id, count(*)::int as fresh
  from public.album_members me
  left join private.album_visits v on v.album_id = me.album_id and v.user_id = me.user_id
  join public.memories m on m.album_id = me.album_id and m.author_id <> me.user_id and m.visibility = 'members'
    and m.created_at > greatest(v.seen_at, me.approved_at)
  where me.user_id = (select auth.uid()) and me.status = 'approved'
  group by me.album_id
  ) n;
$$;

-- 2. The others in the album are told, on the channel only they can hear, that there is
-- something to load. The message is empty; loading asks for permission as always.
-- Once for all that one command changes: closing an account can delete hundreds.
create function private.announce_memories() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  touched uuid[];
  person uuid;
begin
  -- Private memories can be seen by nobody else.
  if tg_op = 'UPDATE' then
    select array_agg(distinct c.album_id) into touched
    from changed c join before b on b.id = c.id
    where c.visibility = 'members' or b.visibility = 'members';
  else
    select array_agg(distinct c.album_id) into touched from changed c where c.visibility = 'members';
  end if;
  for person in
    select distinct m.user_id from public.album_members m
    where m.album_id = any (touched) and m.status = 'approved' and m.user_id is distinct from (select auth.uid())
  loop
    begin
      perform realtime.send('{}'::jsonb, 'albums', 'person:' || person::text, true);
    exception when others then
      raise warning 'memory signal not sent: %', sqlerrm; -- the memory itself matters more
    end;
  end loop;
  return null;
end;
$$;
create trigger memories_announce_new after insert on public.memories
  referencing new table as changed for each statement execute function private.announce_memories();
create trigger memories_announce_edit after update on public.memories
  referencing old table as before new table as changed for each statement execute function private.announce_memories();
create trigger memories_announce_gone after delete on public.memories
  referencing old table as changed for each statement execute function private.announce_memories();

revoke all on function private.announce_memories() from public;
revoke all on function public.see_album(uuid), public.album_news() from public, anon;
grant execute on function public.see_album(uuid), public.album_news() to authenticated;
