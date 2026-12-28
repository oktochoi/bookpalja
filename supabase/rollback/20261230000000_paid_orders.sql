-- 되돌리기용 파일. 새로 적용할 때 쓰는 파일은 supabase/migrations/에 있다.
-- 정말 되돌리려면 아래 stop 한 줄을 지우고 실행한다.
do $stop$ begin raise exception '되돌리기용 파일이라 멈췄습니다. 바뀐 것은 없습니다. 적용하려면 supabase/migrations/의 같은 이름 파일을 실행하세요.'; end $stop$;

-- Takes back 20261230000000_paid_orders.sql. Orders stay, but what was paid, refunded and
-- charged for what is lost with the columns and tables. Refuses while a payment is open.
do $check$ begin
  if exists (select 1 from public.print_payments where status in ('confirming', 'refunding')) then
    raise exception '답을 기다리는 결제가 있어 멈췄습니다. 관리자 화면에서 먼저 확인하세요.';
  end if;
end $check$;
drop function public.begin_payment(text, uuid, text, integer);
drop function public.record_payment(text, text, uuid, integer, text, text, text, timestamptz, integer);
drop function public.begin_refund(uuid);
drop function public.mark_paid(uuid);
drop function public.mark_refunded(uuid);
drop function public.ask_to_cancel(uuid, text);
drop function public.buy_book(uuid, uuid, integer, text, text, text, text, text, text, uuid, text, integer);
drop trigger print_orders_guard on public.print_orders;
drop trigger print_orders_note on public.print_orders;
drop function private.guard_order();
drop function private.note_order();
drop function private.is_our_server(text);
drop table private.server_keys;
drop table public.print_order_events;
drop table public.print_payments;
update public.print_orders set status = 'canceled' where status = 'unpaid';
drop index public.print_orders_no_idx;
alter table public.print_orders
  drop constraint print_orders_status_check, drop constraint print_orders_paid_price, drop constraint print_orders_refund_limit,
  drop column order_no, drop column payment_way, drop column unit_won, drop column shipping_won, drop column paid_at,
  drop column refunded_won, drop column cancel_asked_at, drop column cancel_reason;
alter table public.print_orders add constraint print_orders_status_check
  check (status in ('requested', 'confirmed', 'printing', 'shipped', 'delivered', 'canceled'));
create or replace function public.place_order(
  order_id uuid, target_book uuid, quantity integer, recipient text, phone text,
  postcode text, address text, address_detail text, request_note text, print_file uuid
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  book public.books;
  file text := me::text || '/' || print_file::text || '.pdf';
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
create or replace function public.cancel_order(target_order uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.print_orders o set status = 'canceled'
  where o.id = target_order and o.orderer_id = (select auth.uid()) and o.status = 'requested';
  return found;
end;
$$;
drop function private.add_order(uuid, uuid, integer, text, text, text, text, text, text, uuid, text, integer);
drop function private.book_won(public.shop_settings, integer);
drop table public.shop_settings;
