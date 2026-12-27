-- Shared books: the copy of a book that others see, for the album's friends
-- when its maker says so, and for people with a gift link. Editing goes on
-- in the book itself; the copy follows only when the maker sends it again.

-- 1. The copy. The pages are never handed out directly, only through
-- read_shared_book, which leaves out what may no longer be shown.
create table public.shared_books (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null unique references public.books (id) on delete cascade,
  book_revision integer not null,
  album_id uuid not null references public.albums (id) on delete cascade,
  creator_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  document jsonb not null,
  asset_ids uuid[] not null,
  with_friends boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shared_books_album_idx on public.shared_books (album_id);
create index shared_books_creator_idx on public.shared_books (creator_id);
create index shared_books_assets_idx on public.shared_books using gin (asset_ids);

-- One link per book, kept as a hash. It lets people in for 30 days;
-- whoever came in keeps the book until the maker takes the gift back.
create table public.gift_links (
  shared_id uuid primary key references public.shared_books (id) on delete cascade,
  token_hash text not null unique,
  message text not null default '' check (char_length(message) <= 200),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days'
);
create table public.gift_readers (
  shared_id uuid not null references public.shared_books (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  opened_at timestamptz not null default now(),
  primary key (shared_id, user_id)
);
create index gift_readers_user_idx on public.gift_readers (user_id);

-- 2. Who reads it, and what is left in it.
create function private.can_read_shared(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.shared_books f
    where f.id = target and (
      f.creator_id = (select auth.uid())
      or (f.with_friends and private.is_approved_member(f.album_id))
      or exists (select 1 from public.gift_readers r where r.shared_id = f.id and r.user_id = (select auth.uid()))
    )
  );
$$;

-- The same rule as book_ok in memory_feed, but asked for the maker and not for the reader.
create function private.usable_memory(target_memory uuid, maker uuid, target_album uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memories m
    where m.id = target_memory and m.album_id = target_album and (
      m.author_id = maker
      or (m.digital_consent and exists (
        select 1 from public.album_members a
        where a.album_id = m.album_id and a.user_id = m.author_id and a.status = 'approved'
      ))
    )
  );
$$;
create function private.usable_photo(target_asset uuid, maker uuid, target_album uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memory_assets ma
    where ma.asset_id = target_asset and private.usable_memory(ma.memory_id, maker, target_album)
  );
$$;
create function private.usable_elements(elements jsonb, maker uuid, target_album uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(e.value order by e.place), '[]'::jsonb)
  from jsonb_array_elements(elements) with ordinality as e (value, place)
  where case
    when e.value ->> 'type' = 'image' then private.usable_photo((e.value ->> 'assetId')::uuid, maker, target_album)
    when e.value ->> 'memoryId' is not null then private.usable_memory((e.value ->> 'memoryId')::uuid, maker, target_album)
    else true
  end;
$$;
create function private.usable_document(document jsonb, maker uuid, target_album uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_set(document, '{spreads}', coalesce(
    jsonb_agg(jsonb_build_object('elements', private.usable_elements(s.value -> 'elements', maker, target_album)) order by s.place),
    '[]'::jsonb
  ))
  from jsonb_array_elements(document -> 'spreads') with ordinality as s (value, place);
$$;
create function private.element_count(document jsonb) returns integer
language sql immutable set search_path = '' as $$
  select coalesce(sum(jsonb_array_length(s -> 'elements')), 0)::integer from jsonb_array_elements(document -> 'spreads') s;
$$;

-- 3. Sending the book as it is now. Used by everything below that shows it to others.
create function public.publish_book(target_book uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  book public.books;
  result uuid;
begin
  select * into book from public.books b where b.id = target_book and b.creator_id = (select auth.uid()) for update;
  if not found then
    raise exception 'not your book' using errcode = '42501';
  end if;
  if private.element_count(book.document) = 0 then
    raise exception 'empty book' using errcode = '22023';
  end if;
  if private.element_count(private.usable_document(book.document, book.creator_id, book.album_id)) <> private.element_count(book.document) then
    raise exception 'something may not be in the book' using errcode = 'P0001';
  end if;
  insert into public.shared_books (book_id, book_revision, album_id, creator_id, title, document, asset_ids)
  values (
    book.id, book.revision, book.album_id, book.creator_id, book.title, book.document,
    array(
      select distinct (e ->> 'assetId')::uuid
      from jsonb_array_elements(book.document -> 'spreads') s, jsonb_array_elements(s -> 'elements') e
      where e ->> 'type' = 'image'
    )
  )
  on conflict (book_id) do update set
    book_revision = excluded.book_revision, title = excluded.title, document = excluded.document,
    asset_ids = excluded.asset_ids, updated_at = now()
  returning id into result;
  return result;
end;
$$;

create function public.share_with_friends(target_book uuid, wanted boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if wanted then
    perform public.publish_book(target_book);
  end if;
  update public.shared_books f set with_friends = wanted
  where f.book_id = target_book and f.creator_id = (select auth.uid());
end;
$$;

-- What the maker sees next to the choices. Null when it is not their book.
create function public.book_sharing(target_book uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'shared_id', f.id, 'with_friends', coalesce(f.with_friends, false),
    'friends', (select count(*) from public.album_members a where a.album_id = b.album_id and a.status = 'approved' and a.role = 'member'),
    'has_gift', g.shared_id is not null,
    'gift_until', case when g.expires_at > now() then g.expires_at end,
    'readers', (select count(*) from public.gift_readers r where r.shared_id = f.id),
    'outdated', coalesce((f.with_friends or g.shared_id is not null) and (f.book_revision, f.title) <> (b.revision, b.title), false)
  )
  from public.books b
  left join public.shared_books f on f.book_id = b.id
  left join public.gift_links g on g.shared_id = f.id
  where b.id = target_book and b.creator_id = (select auth.uid());
$$;

-- 4. Reading. Null when it is not there or not for the person asking.
create function public.read_shared_book(target uuid) returns jsonb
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

-- Covers of the books other people show you: all of them, or those of one album.
create function public.shared_shelf(only_album uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(row.book order by row.updated_at desc), '[]'::jsonb)
  from (
    select f.updated_at, jsonb_build_object(
      'id', f.id, 'title', f.title, 'creator_name', p.display_name,
      'cover', private.usable_elements(f.document -> 'spreads' -> 0 -> 'elements', f.creator_id, f.album_id)
    ) as book
    from public.shared_books f
    join public.profiles p on p.id = f.creator_id
    where (only_album is null or f.album_id = only_album)
      and f.creator_id <> (select auth.uid()) and private.can_read_shared(f.id)
    order by f.updated_at desc
    limit 100
  ) row;
$$;

-- 5. Gifts.
create function public.create_gift(target_book uuid, message text) returns text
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

create function public.take_back_gift(target_book uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  target uuid := (select f.id from public.shared_books f where f.book_id = target_book and f.creator_id = (select auth.uid()));
begin
  delete from public.gift_links g where g.shared_id = target;
  delete from public.gift_readers r where r.shared_id = target;
end;
$$;

-- What the wrapping shows before the book is opened. `opened` is the book for someone already let in.
create function public.gift_info(token text) returns jsonb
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

create function public.open_gift(token text) returns uuid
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

-- 6. Photos in a shared book, in screen sizes only.
create function private.in_shared_book(target_asset uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.shared_books f
    where f.asset_ids @> array[target_asset]
      and private.can_read_shared(f.id)
      and private.usable_photo(target_asset, f.creator_id, f.album_id)
  );
$$;
create function private.can_see_shared_file(file_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when file_name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/(view|thumb)\.webp$'
    then private.in_shared_book(split_part(file_name, '/', 1)::uuid)
    else false
  end;
$$;
create policy "photos: read those in a shared book" on storage.objects
  for select to authenticated
  using (bucket_id = 'photos' and private.can_see_shared_file(name));

-- For a browser asking whether it may still show the copy it has.
create function public.can_see_photo(target_asset uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can_see_asset(target_asset) or private.in_shared_book(target_asset);
$$;

-- 7. Rights. Everything goes through the functions.
alter table public.shared_books enable row level security;
alter table public.gift_links enable row level security;
alter table public.gift_readers enable row level security;
revoke all on public.shared_books, public.gift_links, public.gift_readers from anon, authenticated;

revoke all on function
  private.can_read_shared(uuid), private.usable_memory(uuid, uuid, uuid), private.usable_photo(uuid, uuid, uuid),
  private.usable_elements(jsonb, uuid, uuid), private.usable_document(jsonb, uuid, uuid), private.element_count(jsonb),
  private.in_shared_book(uuid), private.can_see_shared_file(text)
  from public;
grant execute on function private.can_see_shared_file(text) to authenticated;
revoke all on function
  public.publish_book(uuid), public.share_with_friends(uuid, boolean), public.book_sharing(uuid), public.read_shared_book(uuid), public.shared_shelf(uuid),
  public.create_gift(uuid, text), public.take_back_gift(uuid), public.gift_info(text), public.open_gift(text),
  public.can_see_photo(uuid)
  from public, anon;
grant execute on function
  public.publish_book(uuid), public.share_with_friends(uuid, boolean), public.book_sharing(uuid), public.read_shared_book(uuid), public.shared_shelf(uuid),
  public.create_gift(uuid, text), public.take_back_gift(uuid), public.gift_info(text), public.open_gift(text),
  public.can_see_photo(uuid)
  to authenticated;
-- People open the link before they are signed in.
grant execute on function public.gift_info(text) to anon;
