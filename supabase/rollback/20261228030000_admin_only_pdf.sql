-- 되돌리기용 파일. 새로 적용할 때 쓰는 파일은 supabase/migrations/에 있다.
-- 정말 되돌리려면 아래 stop 한 줄을 지우고 실행한다.
do $stop$ begin raise exception '되돌리기용 파일이라 멈췄습니다. 바뀐 것은 없습니다. 적용하려면 supabase/migrations/의 같은 이름 파일을 실행하세요.'; end $stop$;

-- Takes back 20261228030000_admin_only_pdf.sql. Not a migration: run it by hand,
-- only when needed. Orders made meanwhile stay; the record of who opened files goes.
drop policy "orders: read a file just opened" on storage.objects;
create policy "orders: read own files, all as admin" on storage.objects
  for select to authenticated
  using (bucket_id = 'orders' and (split_part(name, '/', 1) = (select auth.uid())::text or (select private.is_admin())));
create policy "orders: replace a file before ordering" on storage.objects
  for delete to authenticated
  using (bucket_id = 'orders' and private.is_loose_order_file(name));

drop function public.place_order(uuid, uuid, integer, text, text, text, text, text, text, uuid);
-- The print file has to be in place first. Title and page count come from the book itself.
create function public.place_order(
  order_id uuid, target_book uuid, quantity integer, recipient text, phone text,
  postcode text, address text, address_detail text, request_note text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  book public.books;
  file text := me::text || '/' || order_id::text || '.pdf';
begin
  if me is null or coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) then
    raise exception 'an account is needed' using errcode = '42501';
  end if;
  select * into book from public.books b where b.id = target_book and b.creator_id = me;
  if not found then
    raise exception 'not your book' using errcode = '42501';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'orders' and o.name = file) then
    raise exception 'print file missing' using errcode = '22023';
  end if;
  -- One at a time per person, so the limit below holds.
  perform 1 from public.profiles p where p.id = me for update;
  if (select count(*) from public.print_orders o where o.orderer_id = me and o.status = 'requested') >= 5 then
    raise exception 'too many open orders' using errcode = '54000';
  end if;
  insert into public.print_orders (
    id, orderer_id, orderer_name, book_id, book_title, page_count, file_path,
    quantity, recipient, phone, postcode, address, address_detail, request_note
  )
  select
    order_id, me, p.display_name, book.id, book.title, (book.document ->> 'pageCount')::integer, file,
    place_order.quantity, place_order.recipient, place_order.phone, place_order.postcode,
    place_order.address, place_order.address_detail, place_order.request_note
  from public.profiles p where p.id = me;
end;
$$;

revoke all on function public.place_order(uuid, uuid, integer, text, text, text, text, text, text) from public, anon;
grant execute on function public.place_order(uuid, uuid, integer, text, text, text, text, text, text) to authenticated;
drop function public.open_print_file(uuid), private.just_opened(text), private.may_open_print_file(uuid);
drop table public.print_file_opens;
