-- 1. Someone turned away or removed is told so on their own shelf, until they put it away.
-- 2. Permission to show a photo to people outside can be asked for, as printing can already.

-- 1. Null: nothing to tell. People who left by themselves, and answers from before this, are not told anything.
alter table public.album_members add column answer text check (answer in ('rejected', 'removed'));

create function private.keep_answer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.answer = case
    when new.status = 'rejected' then 'rejected'
    when new.status = 'revoked' and old.status = 'approved' and (select auth.uid()) is distinct from new.user_id then 'removed'
  end;
  return new;
end;
$$;
create trigger album_members_answer before update of status on public.album_members
  for each row when (new.status is distinct from old.status) execute function private.keep_answer();

-- Only names they have seen already: on the invitation or in the album.
create function public.my_answers() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('album_id', a.id, 'title', a.title, 'answer', m.answer) order by m.changed_at desc), '[]'::jsonb)
  from public.album_members m
  join public.albums a on a.id = m.album_id
  where m.user_id = (select auth.uid()) and m.answer is not null;
$$;
create function public.forget_answer(target_album uuid) returns void
language sql security definer set search_path = '' as $$
  update public.album_members m set answer = null
  where m.album_id = target_album and m.user_id = (select auth.uid()) and m.answer is not null;
$$;

-- 2. Apart from print_asks: a writer may say yes to one and no to the other.
create table public.gift_asks (
  book_id uuid not null references public.books (id) on delete cascade,
  memory_id uuid not null references public.memories (id) on delete cascade,
  album_id uuid not null references public.albums (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  asked_by uuid not null references public.profiles (id) on delete cascade,
  declined boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (book_id, memory_id)
);
create index gift_asks_author_idx on public.gift_asks (author_id);
create index gift_asks_memory_idx on public.gift_asks (memory_id);
create index gift_asks_asker_idx on public.gift_asks (asked_by);
create index gift_asks_album_idx on public.gift_asks (album_id);
alter table public.gift_asks enable row level security;
revoke all on public.gift_asks from anon, authenticated;
grant select on public.gift_asks to authenticated;
create policy "asked or asking" on public.gift_asks
  for select to authenticated
  using ((author_id = (select auth.uid()) or asked_by = (select auth.uid())) and private.is_approved_member(album_id));

-- Everyone whose memories this book holds but a gift of it leaves out. Someone who said no is not asked again.
create function public.ask_for_gift(target_book uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  book public.books;
  person uuid;
  asked integer;
begin
  select * into book from public.books b where b.id = target_book and b.creator_id = me;
  if not found or not private.is_approved_member(book.album_id) then
    raise exception 'not your book' using errcode = '42501';
  end if;
  insert into public.gift_asks (book_id, memory_id, album_id, author_id, asked_by)
  select distinct book.id, m.id, book.album_id, m.author_id, me
  from jsonb_array_elements(book.document -> 'spreads') s, jsonb_array_elements(s -> 'elements') e
  left join public.memory_assets ma on e ->> 'type' = 'image' and ma.asset_id = (e ->> 'assetId')::uuid
  join public.memories m on m.id = coalesce(ma.memory_id, (e ->> 'memoryId')::uuid)
  -- Usable means shared by someone who is still in the album, so there is someone to answer.
  where private.usable_memory(m.id, me, book.album_id) and not private.giftable_memory(m.id, me, book.album_id)
  on conflict (book_id, memory_id) do nothing;
  get diagnostics asked = row_count;
  if asked > 0 then
    for person in select distinct k.author_id from public.gift_asks k where k.book_id = book.id and not k.declined loop
      perform private.tell_person(person);
    end loop;
  end if;
  return asked;
end;
$$;

-- What others asked of the person: per book, with the photos it is about.
create function public.gifts_asked_of_me(target_album uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(row.ask order by row.asked_at desc), '[]'::jsonb)
  from (
    select max(k.created_at) as asked_at, jsonb_build_object(
      'book_id', b.id, 'title', b.title, 'asked_by', p.display_name, 'memories', count(distinct k.memory_id),
      'photos', coalesce(jsonb_agg(ma.asset_id order by ma.memory_id, ma.position) filter (where ma.asset_id is not null), '[]'::jsonb)
    ) as ask
    from public.gift_asks k
    join public.books b on b.id = k.book_id
    join public.profiles p on p.id = k.asked_by
    left join public.memory_assets ma on ma.memory_id = k.memory_id
    where k.album_id = target_album and k.author_id = (select auth.uid()) and not k.declined and private.is_approved_member(target_album)
    group by b.id, b.title, p.display_name
  ) row;
$$;
create function public.answer_gift_ask(target_book uuid, allow boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  asker uuid := (select k.asked_by from public.gift_asks k where k.book_id = target_book and k.author_id = me limit 1);
begin
  if asker is null or not private.is_approved_member((select b.album_id from public.books b where b.id = target_book)) then
    return; -- taken back meanwhile
  end if;
  if allow then
    update public.memories m set gift_consent = true
    where m.author_id = me and m.digital_consent and m.gift_consent is false
      and m.id in (select k.memory_id from public.gift_asks k where k.book_id = target_book and k.author_id = me and not k.declined);
    delete from public.gift_asks k where k.book_id = target_book and k.author_id = me and not k.declined;
  else
    update public.gift_asks k set declined = true where k.book_id = target_book and k.author_id = me;
  end if;
  perform private.tell_person(asker);
end;
$$;
-- Allowed in some other way: nothing is left to ask.
create function private.drop_gift_asks() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.gift_asks k where k.memory_id = new.id;
  return null;
end;
$$;
create trigger memories_gift_allowed after update of gift_consent on public.memories
  for each row when (new.gift_consent and not coalesce(old.gift_consent, false)) execute function private.drop_gift_asks();
-- Whoever left neither asks nor answers.
create function private.end_gift_asks() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.gift_asks k where k.album_id = new.album_id and (k.asked_by = new.user_id or k.author_id = new.user_id);
  return null;
end;
$$;
create trigger album_members_end_gift_asks after update of status on public.album_members
  for each row when (old.status = 'approved' and new.status = 'revoked') execute function private.end_gift_asks();

-- 3. Rights.
revoke all on function private.keep_answer(), private.drop_gift_asks(), private.end_gift_asks() from public;
revoke all on function
  public.my_answers(), public.forget_answer(uuid), public.ask_for_gift(uuid), public.gifts_asked_of_me(uuid), public.answer_gift_ask(uuid, boolean)
  from public, anon;
grant execute on function
  public.my_answers(), public.forget_answer(uuid), public.ask_for_gift(uuid), public.gifts_asked_of_me(uuid), public.answer_gift_ask(uuid, boolean)
  to authenticated;
