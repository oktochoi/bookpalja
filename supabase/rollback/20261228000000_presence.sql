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
