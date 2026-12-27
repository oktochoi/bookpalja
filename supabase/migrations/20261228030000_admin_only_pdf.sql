-- PDFs are for the people who handle orders. Whoever orders hands in the print
-- file but cannot read it back; an admin gets it for an order that is not
-- canceled, and every time is written down before the file is given out.

-- 1. Who opened which file.
create table public.print_file_opens (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.print_orders (id) on delete cascade,
  opened_by uuid references public.profiles (id) on delete set null,
  opener_name text not null,
  opened_at timestamptz not null default now()
);
create index print_file_opens_order_idx on public.print_file_opens (order_id, opened_at desc);
create index print_file_opens_person_idx on public.print_file_opens (opened_by);
alter table public.print_file_opens enable row level security;
revoke all on public.print_file_opens from anon, authenticated;
grant select on public.print_file_opens to authenticated;
create policy "admins see who opened files" on public.print_file_opens
  for select to authenticated using ((select private.is_admin()));

-- 2. The one place that decides who may have the PDF of an order. When e-books
-- are sold, a check of the purchase goes here.
create function private.may_open_print_file(target_order uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin()
    and exists (select 1 from public.print_orders o where o.id = target_order and o.status <> 'canceled');
$$;

create function public.open_print_file(target_order uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.may_open_print_file(target_order) then
    raise exception 'not for you' using errcode = '42501';
  end if;
  insert into public.print_file_opens (order_id, opened_by, opener_name)
  select target_order, p.id, p.display_name from public.profiles p where p.id = (select auth.uid());
  return (select o.file_path from public.print_orders o where o.id = target_order);
end;
$$;

-- 3. Storage gives a file out only right after it was written down.
create function private.just_opened(file_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.print_orders o join public.print_file_opens l on l.order_id = o.id
    where o.file_path = file_name and l.opened_by = (select auth.uid()) and l.opened_at > now() - interval '1 minute'
      and private.may_open_print_file(o.id)
  );
$$;
drop policy "orders: read own files, all as admin" on storage.objects;
create policy "orders: read a file just opened" on storage.objects
  for select to authenticated using (bucket_id = 'orders' and private.just_opened(name));
-- Taking a file away needs the right to read it, so a new try uses a new name instead.
drop policy "orders: replace a file before ordering" on storage.objects;

-- 4. The file has a name of its own instead of that of the order.
drop function public.place_order(uuid, uuid, integer, text, text, text, text, text, text);
create function public.place_order(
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

revoke all on function private.may_open_print_file(uuid), private.just_opened(text) from public;
grant execute on function private.just_opened(text) to authenticated;
revoke all on function
  public.open_print_file(uuid),
  public.place_order(uuid, uuid, integer, text, text, text, text, text, text, uuid)
  from public, anon;
grant execute on function
  public.open_print_file(uuid),
  public.place_order(uuid, uuid, integer, text, text, text, text, text, text, uuid)
  to authenticated;
