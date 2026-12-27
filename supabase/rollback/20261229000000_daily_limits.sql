-- 되돌리기용 파일. 새로 적용할 때 쓰는 파일은 supabase/migrations/에 있다.
-- 정말 되돌리려면 아래 stop 한 줄을 지우고 실행한다.
do $stop$ begin raise exception '되돌리기용 파일이라 멈췄습니다. 바뀐 것은 없습니다. 적용하려면 supabase/migrations/의 같은 이름 파일을 실행하세요.'; end $stop$;

-- Takes back 20261229000000_daily_limits.sql. Nothing that people made changes.
drop policy "orders: not too many files a day" on storage.objects;
drop function private.may_add_order_file();
create index assets_uploader_id_idx on public.assets (uploader_id);
drop index public.assets_uploader_day_idx;
drop trigger assets_per_day on public.assets;
drop trigger memories_per_day on public.memories;
drop trigger albums_per_day on public.albums;
drop trigger books_per_day on public.books;
drop trigger print_orders_per_day on public.print_orders;
drop function private.limit_per_day();
