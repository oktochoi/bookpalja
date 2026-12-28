-- 되돌리기용 파일. 새로 적용할 때 쓰는 파일은 supabase/migrations/에 있다.
-- 정말 되돌리려면 아래 stop 한 줄을 지우고 실행한다.
do $stop$ begin raise exception '되돌리기용 파일이라 멈췄습니다. 바뀐 것은 없습니다. 적용하려면 supabase/migrations/의 같은 이름 파일을 실행하세요.'; end $stop$;

-- Takes back 20270101040000_answers.sql. Permissions that were given stay given.
drop trigger album_members_end_gift_asks on public.album_members;
drop trigger memories_gift_allowed on public.memories;
drop trigger album_members_answer on public.album_members;
drop function public.my_answers(), public.forget_answer(uuid), public.ask_for_gift(uuid), public.gifts_asked_of_me(uuid), public.answer_gift_ask(uuid, boolean),
  private.keep_answer(), private.drop_gift_asks(), private.end_gift_asks();
drop table public.gift_asks;
alter table public.album_members drop column answer;
