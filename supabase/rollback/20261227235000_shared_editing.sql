-- 되돌리기용 파일. 새로 적용할 때 쓰는 파일은 supabase/migrations/에 있다.
-- 정말 되돌리려면 아래 stop 한 줄을 지우고 실행한다.
do $stop$ begin raise exception '되돌리기용 파일이라 멈췄습니다. 바뀐 것은 없습니다. 적용하려면 supabase/migrations/의 같은 이름 파일을 실행하세요.'; end $stop$;

-- Takes back 20261227235000_shared_editing.sql, for use with the app as it was
-- before it. Not a migration: run it by hand, only when needed. Books keep
-- everything that was changed since; only the ids of spreads go. Books taken over by
-- an album's owner stay with them.
alter table public.books disable trigger user;
update public.books b set document = b.document || jsonb_build_object('schemaVersion', 2, 'spreads', (
  select jsonb_agg(jsonb_build_object('elements', s.value -> 'elements') order by s.place)
  from jsonb_array_elements(b.document -> 'spreads') with ordinality as s (value, place)
)) where b.document ->> 'schemaVersion' = '3';
alter table public.books enable trigger user;
update public.shared_books b set document = b.document || jsonb_build_object('schemaVersion', 2, 'spreads', (
  select jsonb_agg(jsonb_build_object('elements', s.value -> 'elements') order by s.place)
  from jsonb_array_elements(b.document -> 'spreads') with ordinality as s (value, place)
)) where b.document ->> 'schemaVersion' = '3';
drop function public.change_book(uuid, uuid, jsonb, integer);
drop function public.book_state(uuid, integer);
drop table public.book_changes;
grant update (document) on public.books to authenticated;
-- A single damaged book can be put back as it was on the day of the change:
--   update public.books b set document = k.document from private.books_before_v3 k
--   where k.book_id = b.id and b.id = '<book id>';
