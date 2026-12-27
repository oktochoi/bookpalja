-- Anyone in an album makes books there, and open books hear when they changed.

-- 1. Books belong to the album: its members make them, and someone who is no
-- longer in the album cannot open, change or send the ones they made.
drop policy "own books" on public.books;
drop policy "album owner makes books" on public.books;
drop policy "edit own books" on public.books;
drop policy "delete own books" on public.books;
create policy "own books" on public.books
  for select to authenticated using (creator_id = (select auth.uid()) and private.is_approved_member(album_id));
create policy "members make books" on public.books
  for insert to authenticated with check (creator_id = (select auth.uid()) and private.is_approved_member(album_id));
create policy "edit own books" on public.books
  for update to authenticated
  using (creator_id = (select auth.uid()) and private.is_approved_member(album_id))
  with check (creator_id = (select auth.uid()) and private.is_approved_member(album_id));
create policy "delete own books" on public.books
  for delete to authenticated using (creator_id = (select auth.uid()) and private.is_approved_member(album_id));

create or replace function private.can_read_shared(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.shared_books f
    where f.id = target and (
      (f.creator_id = (select auth.uid()) and private.is_approved_member(f.album_id))
      or exists (select 1 from public.gift_readers r where r.shared_id = f.id and r.user_id = (select auth.uid()))
    )
  );
$$;

-- As before, but only while the maker is in the album. create_gift goes through here too.
create or replace function public.publish_book(target_book uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  book public.books;
  result uuid;
begin
  select * into book from public.books b where b.id = target_book and b.creator_id = (select auth.uid()) for update;
  if not found or not private.is_approved_member(book.album_id) then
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

-- 2. Reading a book of the album, with a version that changes whenever what this
-- reader sees changes: an edit, a new title, or consent that was taken back.
create function private.album_book(target_book uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'album_id', b.album_id, 'title', b.title, 'creator_name', p.display_name, 'mine', b.creator_id = (select auth.uid()),
    'document', jsonb_set(b.document, '{spreads}', coalesce((
      select jsonb_agg(jsonb_build_object('elements', private.album_elements(s.value -> 'elements', b.creator_id, b.album_id)) order by s.place)
      from jsonb_array_elements(b.document -> 'spreads') with ordinality as s (value, place)
    ), '[]'::jsonb))
  )
  from public.books b
  join public.profiles p on p.id = b.creator_id
  where b.id = target_book and private.is_approved_member(b.album_id);
$$;
create or replace function public.read_album_book(target_book uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with found as materialized (select private.album_book(target_book) as book)
  select book || jsonb_build_object('version', md5(book::text)) from found;
$$;
-- Null when the book is gone or the person asking may no longer see it.
create function public.album_book_version(target_book uuid) returns text
language sql stable security definer set search_path = '' as $$
  select md5(private.album_book(target_book)::text);
$$;

-- 3. The signal. It says only that something changed: Realtime checks who may
-- listen when they connect, not for every message, so what changed is always
-- asked for through the functions above.
create function private.announce_book() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    perform realtime.send(jsonb_build_object('revision', case when tg_op = 'UPDATE' then new.revision end), 'changed', 'book:' || old.id::text, true);
  exception when others then
    raise warning 'book signal not sent: %', sqlerrm; -- saving matters more
  end;
  return null;
end;
$$;
create trigger books_announce after update or delete on public.books
  for each row execute function private.announce_book();

create function private.can_hear_book(topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when topic ~ '^book:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then exists (
      select 1 from public.books b where b.id = substr(topic, 6)::uuid and private.is_approved_member(b.album_id)
    )
    else false
  end;
$$;
-- Listening only: without an insert policy nobody can send into the channel.
create policy "hear changes to books of your albums" on realtime.messages
  for select to authenticated
  using (extension = 'broadcast' and private.can_hear_book((select realtime.topic())));

revoke all on function private.album_book(uuid), private.announce_book(), private.can_hear_book(text) from public;
grant execute on function private.can_hear_book(text) to authenticated;
revoke all on function public.album_book_version(uuid) from public, anon;
grant execute on function public.album_book_version(uuid) to authenticated;
