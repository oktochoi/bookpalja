-- Renaming books, print orders, and the people who handle them.

-- 1. A new title is not a new version of the pages, so an open editor keeps working.
create or replace function private.revise_book() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.document is distinct from old.document then
    new.revision = old.revision + 1;
  end if;
  new.updated_at = now();
  return new;
end;
$$;
grant update (title) on public.books to authenticated;

-- 2. Admins. Only someone with access to the database can add one; see docs/ADMIN.md.
create table private.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table private.admins enable row level security;
revoke all on private.admins from public, anon, authenticated;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.admins a where a.user_id = (select auth.uid()));
$$;
create function public.am_i_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin();
$$;

-- 3. Orders. An order keeps its own print file (bucket "orders", <orderer>/<order>.pdf),
-- so changing or deleting the book later does not touch it, and admins never need the album.
create table public.print_orders (
  id uuid primary key,
  orderer_id uuid references public.profiles (id) on delete set null,
  orderer_name text not null,
  book_id uuid references public.books (id) on delete set null,
  book_title text not null,
  page_count integer not null,
  file_path text not null unique,
  quantity integer not null check (quantity between 1 and 100),
  recipient text not null check (char_length(btrim(recipient)) between 1 and 30),
  phone text not null check (phone ~ '^0[0-9]{8,10}$'),
  postcode text not null check (postcode ~ '^[0-9]{5}$'),
  address text not null check (char_length(btrim(address)) between 1 and 120),
  address_detail text not null default '' check (char_length(address_detail) <= 80),
  request_note text not null default '' check (char_length(request_note) <= 300),
  status text not null default 'requested'
    check (status in ('requested', 'confirmed', 'printing', 'shipped', 'delivered', 'canceled')),
  -- Filled in by an admin and shown to the orderer.
  price_won integer check (price_won between 0 and 10000000),
  tracking text not null default '' check (char_length(tracking) <= 60),
  message text not null default '' check (char_length(message) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index print_orders_status_idx on public.print_orders (status, created_at desc);
create index print_orders_orderer_idx on public.print_orders (orderer_id, created_at desc);
create index print_orders_book_idx on public.print_orders (book_id);
create trigger print_orders_touch before update on public.print_orders
  for each row execute function private.touch_updated_at();

alter table public.print_orders enable row level security;
revoke all on public.print_orders from anon, authenticated;
grant select, update (status, price_won, tracking, message) on public.print_orders to authenticated;
create policy "see own orders, all as admin" on public.print_orders
  for select to authenticated using (orderer_id = (select auth.uid()) or (select private.is_admin()));
create policy "admins handle orders" on public.print_orders
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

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

-- Only until an admin has confirmed it. False when it was too late.
create function public.cancel_order(target_order uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.print_orders o set status = 'canceled'
  where o.id = target_order and o.orderer_id = (select auth.uid()) and o.status = 'requested';
  return found;
end;
$$;

-- 4. Print files.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('orders', 'orders', false, 52428800, array['application/pdf']);

create function private.is_loose_order_file(file_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select split_part(file_name, '/', 1) = (select auth.uid())::text
    and split_part(file_name, '/', 2) ~ '^[0-9a-f-]{36}\.pdf$'
    and split_part(file_name, '/', 3) = ''
    and not exists (select 1 from public.print_orders o where o.file_path = file_name);
$$;

create policy "orders: read own files, all as admin" on storage.objects
  for select to authenticated
  using (bucket_id = 'orders' and (split_part(name, '/', 1) = (select auth.uid())::text or (select private.is_admin())));
create policy "orders: add a file before ordering" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'orders' and private.is_loose_order_file(name)
    and not coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false)
  );
create policy "orders: replace a file before ordering" on storage.objects
  for delete to authenticated
  using (bucket_id = 'orders' and private.is_loose_order_file(name));

revoke all on function private.is_admin(), private.is_loose_order_file(text) from public;
grant execute on function private.is_admin(), private.is_loose_order_file(text) to authenticated;
revoke all on function
  public.am_i_admin(), public.cancel_order(uuid),
  public.place_order(uuid, uuid, integer, text, text, text, text, text, text)
  from public, anon;
grant execute on function
  public.am_i_admin(), public.cancel_order(uuid),
  public.place_order(uuid, uuid, integer, text, text, text, text, text, text)
  to authenticated;
