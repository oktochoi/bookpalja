-- 되돌리기용 파일. 새로 적용할 때 쓰는 파일은 supabase/migrations/에 있다.
-- 정말 되돌리려면 아래 stop 한 줄을 지우고 실행한다.
do $stop$ begin raise exception '되돌리기용 파일이라 멈췄습니다. 바뀐 것은 없습니다. 적용하려면 supabase/migrations/의 같은 이름 파일을 실행하세요.'; end $stop$;

-- Takes back 20270101010000_album_news.sql. No memory is touched.
drop trigger memories_announce_new on public.memories;
drop trigger memories_announce_edit on public.memories;
drop trigger memories_announce_gone on public.memories;
drop function private.announce_memories(), public.see_album(uuid), public.album_news();
drop table private.album_visits;
