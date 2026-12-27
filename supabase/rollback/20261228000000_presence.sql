-- 되돌리기용 파일. 새로 적용할 때 쓰는 파일은 supabase/migrations/에 있다.
-- 정말 되돌리려면 아래 stop 한 줄을 지우고 실행한다.
do $stop$ begin raise exception '되돌리기용 파일이라 멈췄습니다. 바뀐 것은 없습니다. 적용하려면 supabase/migrations/의 같은 이름 파일을 실행하세요.'; end $stop$;

-- Takes back 20261228000000_presence.sql. Not a migration: run it by hand, only
-- when needed, and before the rollback of 20261227235000_shared_editing.sql.
drop trigger album_members_change_rooms on public.album_members;
drop function private.change_rooms();
drop function public.change_book(uuid, uuid, jsonb, integer, uuid);
alter function private.change_book(uuid, uuid, jsonb, integer) set schema public;
grant execute on function public.change_book(uuid, uuid, jsonb, integer) to authenticated;
drop function public.hold_text(uuid, text, uuid), public.release_text(uuid, text, uuid), public.book_room(uuid);
drop table public.text_locks;
drop policy "see who is in a room" on realtime.messages;
drop policy "show yourself in a room" on realtime.messages;
drop function private.can_join_room(text);
alter table public.albums drop column room;
