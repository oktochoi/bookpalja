-- Selling printed books: prices, payments and refunds. Until prices are set and selling is
-- switched on, orders are requests without an amount, as before.
--
-- Money is only believed from two sides: an admin who saw a bank transfer, and our own
-- server after it asked the payment company. The server proves itself with a key of its
-- own (docs/PAYMENTS.md), of which only the hash is here. It opens nothing but the two
-- functions below, unlike Supabase's secret key, which would open everything.

-- 1. What a book costs.
create table public.shop_settings (
  id boolean primary key default true check (id),
  selling boolean not null default false,
  book_won integer check (book_won between 100 and 1000000),
  base_pages integer not null default 8 check (base_pages between 4 and 200 and base_pages % 4 = 0),
  sheet_won integer not null default 0 check (sheet_won between 0 and 100000), -- for every 4 pages more
  shipping_won integer not null default 0 check (shipping_won between 0 and 100000),
  free_from_won integer check (free_from_won between 0 and 10000000),
  bank_account text not null default '' check (char_length(bank_account) <= 100),
  updated_at timestamptz not null default now(),
  constraint shop_selling_needs_price check (not selling or book_won is not null)
);
insert into public.shop_settings default values;
create trigger shop_settings_touch before update on public.shop_settings
  for each row execute function private.touch_updated_at();
alter table public.shop_settings enable row level security;
revoke all on public.shop_settings from anon, authenticated;
grant select, update (selling, book_won, base_pages, sheet_won, shipping_won, free_from_won, bank_account)
  on public.shop_settings to authenticated;
create policy "prices are for everyone signed in" on public.shop_settings for select to authenticated using (true);
create policy "admins set prices" on public.shop_settings
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

-- 2. Orders know what was charged for what, and whether it was paid.
alter table public.print_orders
  add column order_no text not null default to_char(now() at time zone 'Asia/Seoul', 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
  add column payment_way text not null default 'quote' check (payment_way in ('quote', 'transfer', 'card')),
  add column unit_won integer,
  add column shipping_won integer,
  add column paid_at timestamptz,
  add column refunded_won integer not null default 0 check (refunded_won >= 0),
  add column cancel_asked_at timestamptz,
  add column cancel_reason text not null default '' check (char_length(cancel_reason) <= 300),
  add constraint print_orders_paid_price check (paid_at is null or price_won is not null),
  add constraint print_orders_refund_limit check (refunded_won <= coalesce(price_won, 0));
create unique index print_orders_no_idx on public.print_orders (order_no);
alter table public.print_orders drop constraint print_orders_status_check;
alter table public.print_orders add constraint print_orders_status_check
  check (status in ('unpaid', 'requested', 'confirmed', 'printing', 'shipped', 'delivered', 'canceled'));

create table public.print_payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.print_orders (id) on delete restrict,
  payment_key text not null unique check (char_length(payment_key) between 1 and 200),
  amount_won integer not null check (amount_won > 0),
  -- confirming and refunding: asked, and the answer has not come yet.
  status text not null default 'confirming' check (status in ('confirming', 'done', 'failed', 'refunding', 'canceled')),
  method text not null default '',
  receipt_url text check (receipt_url ~ '^https://'),
  canceled_won integer not null default 0,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index print_payments_order_idx on public.print_payments (order_id, created_at desc);
-- One payment at a time, and never a second one for the same order.
create unique index print_payments_one_live_idx on public.print_payments (order_id) where status in ('confirming', 'done', 'refunding');
create trigger print_payments_touch before update on public.print_payments
  for each row execute function private.touch_updated_at();
alter table public.print_payments enable row level security;
revoke all on public.print_payments from anon, authenticated;
grant select on public.print_payments to authenticated;
create policy "payments of orders you can see" on public.print_payments
  for select to authenticated using (exists (select 1 from public.print_orders o where o.id = order_id));

-- 3. What happened to an order, and by whom. Nobody can change it.
create table public.print_order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.print_orders (id) on delete cascade,
  what text not null check (what in ('status', 'price', 'paid', 'refunded', 'cancel_asked')),
  detail text not null default '',
  actor_name text, -- null: the payment company told us
  created_at timestamptz not null default now()
);
create index print_order_events_order_idx on public.print_order_events (order_id, id);
alter table public.print_order_events enable row level security;
revoke all on public.print_order_events from anon, authenticated;
grant select on public.print_order_events to authenticated;
create policy "admins see what happened" on public.print_order_events
  for select to authenticated using ((select private.is_admin()));

create function private.note_order() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  who text := (select p.display_name from public.profiles p where p.id = (select auth.uid()));
begin
  if tg_op = 'INSERT' then
    insert into public.print_order_events (order_id, what, detail, actor_name) values (new.id, 'status', new.status, who);
    return new;
  end if;
  if new.price_won is distinct from old.price_won then
    insert into public.print_order_events (order_id, what, detail, actor_name) values (new.id, 'price', coalesce(new.price_won::text, ''), who);
  end if;
  if new.paid_at is distinct from old.paid_at then
    insert into public.print_order_events (order_id, what, detail, actor_name) values (new.id, 'paid', new.payment_way, who);
  end if;
  if new.refunded_won <> old.refunded_won then
    insert into public.print_order_events (order_id, what, detail, actor_name) values (new.id, 'refunded', (new.refunded_won - old.refunded_won)::text, who);
  end if;
  if new.cancel_asked_at is distinct from old.cancel_asked_at then
    insert into public.print_order_events (order_id, what, actor_name) values (new.id, 'cancel_asked', who);
  end if;
  if new.status <> old.status then
    insert into public.print_order_events (order_id, what, detail, actor_name) values (new.id, 'status', new.status, who);
  end if;
  return new;
end;
$$;
create trigger print_orders_note after insert or update on public.print_orders
  for each row execute function private.note_order();

-- 4. Rules that hold for everyone, admins included. PT409 reaches the browser as HTTP 409.
create function private.guard_order() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  waiting boolean := exists (select 1 from public.print_payments p where p.order_id = new.id and p.status in ('confirming', 'refunding'));
begin
  if new.price_won is distinct from old.price_won and (old.paid_at is not null or old.payment_way <> 'quote' or waiting) then
    raise exception 'price is fixed' using errcode = 'PT409';
  end if;
  if new.status = old.status then
    return new;
  end if;
  if old.status = 'canceled' then
    raise exception 'already canceled' using errcode = 'PT409';
  end if;
  if waiting then
    raise exception 'payment in progress' using errcode = 'PT409';
  end if;
  if new.status = 'canceled' then
    if new.paid_at is not null and new.refunded_won < new.price_won then
      raise exception 'refund first' using errcode = 'PT409';
    end if;
  elsif new.status = 'unpaid' or (new.payment_way <> 'quote' and new.paid_at is null) then
    raise exception 'not paid' using errcode = 'PT409';
  end if;
  return new;
end;
$$;
create trigger print_orders_guard before update on public.print_orders
  for each row execute function private.guard_order();

-- 5. Ordering at the price of the moment. `expected_won` is what the person saw.
create function private.book_won(shop public.shop_settings, pages integer) returns integer
language sql immutable set search_path = '' as $$
  select shop.book_won + (greatest(pages - shop.base_pages, 0) + 3) / 4 * shop.sheet_won;
$$;
-- The one way an order comes into being. Null payment_way: a request without an amount.
create function private.add_order(
  order_id uuid, target_book uuid, quantity integer, recipient text, phone text,
  postcode text, address text, address_detail text, request_note text, print_file uuid,
  payment_way text, expected_won integer
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  book public.books;
  file text := me::text || '/' || print_file::text || '.pdf';
  pages integer;
  shop public.shop_settings;
  unit integer;
  shipping integer;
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
  -- One at a time per person, so the limit below holds. What is paid waits for us, not for them.
  perform 1 from public.profiles p where p.id = me for update;
  if (select count(*) from public.print_orders o where o.orderer_id = me and o.status in ('unpaid', 'requested') and o.paid_at is null) >= 5 then
    raise exception 'too many open orders' using errcode = '54000';
  end if;
  pages := (book.document ->> 'pageCount')::integer;
  if payment_way is not null then
    -- Prices stand still until this order is written.
    select * into shop from public.shop_settings for share;
    if not shop.selling or payment_way not in ('card', 'transfer') or (payment_way = 'transfer' and btrim(shop.bank_account) = '') then
      raise exception 'not selling' using errcode = 'PT409';
    end if;
    unit := private.book_won(shop, pages);
    shipping := case when unit * quantity >= shop.free_from_won then 0 else shop.shipping_won end;
    if unit * quantity + shipping is distinct from expected_won then
      raise exception 'price changed' using errcode = 'PT409';
    end if;
  end if;
  insert into public.print_orders (
    id, orderer_id, orderer_name, book_id, book_title, page_count, file_path,
    quantity, recipient, phone, postcode, address, address_detail, request_note,
    status, payment_way, unit_won, shipping_won, price_won
  )
  select
    order_id, me, p.display_name, book.id, book.title, pages, file,
    add_order.quantity, add_order.recipient, add_order.phone, add_order.postcode,
    add_order.address, add_order.address_detail, add_order.request_note,
    case when add_order.payment_way is null then 'requested' else 'unpaid' end, coalesce(add_order.payment_way, 'quote'),
    unit, shipping, case when add_order.payment_way is not null then expected_won end
  from public.profiles p where p.id = me;
end;
$$;
create or replace function public.place_order(
  order_id uuid, target_book uuid, quantity integer, recipient text, phone text,
  postcode text, address text, address_detail text, request_note text, print_file uuid
) returns void
language sql security definer set search_path = '' as $$
  select private.add_order(order_id, target_book, quantity, recipient, phone, postcode, address, address_detail, request_note, print_file, null, null);
$$;
create function public.buy_book(
  order_id uuid, target_book uuid, quantity integer, recipient text, phone text,
  postcode text, address text, address_detail text, request_note text, print_file uuid,
  payment_way text, expected_won integer
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.add_order(order_id, target_book, quantity, recipient, phone, postcode, address, address_detail, request_note, print_file, coalesce(payment_way, ''), expected_won);
end;
$$;

-- 6. Canceling: at once while nothing was paid; what was paid is refunded first.
create or replace function public.cancel_order(target_order uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.print_orders o where o.id = target_order and o.orderer_id = (select auth.uid()) for update;
  update public.print_orders o set status = 'canceled'
  where o.id = target_order and o.orderer_id = (select auth.uid()) and o.status in ('unpaid', 'requested') and o.paid_at is null
    and not exists (select 1 from public.print_payments p where p.order_id = o.id and p.status in ('confirming', 'refunding'));
  return found;
end;
$$;
create function public.ask_to_cancel(target_order uuid, reason text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.print_orders o set cancel_asked_at = coalesce(o.cancel_asked_at, now()), cancel_reason = btrim(reason)
  where o.id = target_order and o.orderer_id = (select auth.uid()) and o.paid_at is not null and o.status in ('requested', 'confirmed');
  return found;
end;
$$;

-- 7. Bank transfers, by an admin who looked at the account.
create function public.mark_paid(target_order uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'not for you' using errcode = '42501';
  end if;
  perform 1 from public.print_orders o where o.id = target_order for update;
  update public.print_orders o
  set paid_at = now(), payment_way = 'transfer', status = case when o.status = 'unpaid' then 'requested' else o.status end
  where o.id = target_order and o.paid_at is null and o.price_won > 0 and o.status <> 'canceled'
    and not exists (select 1 from public.print_payments p where p.order_id = o.id and p.status in ('confirming', 'done', 'refunding'));
  return found;
end;
$$;
create function public.mark_refunded(target_order uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'not for you' using errcode = '42501';
  end if;
  update public.print_orders o set refunded_won = o.price_won, status = 'canceled'
  where o.id = target_order and o.paid_at is not null and o.payment_way = 'transfer' and o.status <> 'canceled';
  return found;
end;
$$;

-- 8. Payments through the payment company.
create table private.server_keys (hash text primary key, created_at timestamptz not null default now());
alter table private.server_keys enable row level security;
revoke all on private.server_keys from public, anon, authenticated;
create function private.is_our_server(server_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.server_keys k where k.hash = encode(sha256(convert_to(server_key, 'UTF8')), 'hex'));
$$;

-- Before the company is told to take the money. From here on the order can neither be
-- canceled nor change its price until the answer is written down.
-- go: ask now. done: already paid. busy: another payment is being answered. no: nothing to pay.
create function public.begin_payment(server_key text, target_order uuid, payment_key text, amount integer) returns text
language plpgsql security definer set search_path = '' as $$
declare
  o public.print_orders;
  live public.print_payments;
begin
  if not private.is_our_server(server_key) then
    raise exception 'not our server' using errcode = '42501';
  end if;
  select * into o from public.print_orders x where x.id = target_order and x.orderer_id = (select auth.uid()) for update;
  if not found or o.status = 'canceled' or o.price_won is null or o.price_won <> amount then
    return 'no';
  end if;
  select * into live from public.print_payments p where p.order_id = o.id and p.status in ('confirming', 'done', 'refunding');
  if found then
    return case when live.payment_key <> begin_payment.payment_key then case when o.paid_at is null then 'busy' else 'done' end
      when live.status = 'confirming' then 'go' else 'done' end;
  end if;
  if o.paid_at is not null then
    return 'done';
  end if;
  -- A key that failed before stays failed; paying again brings a new one.
  if exists (select 1 from public.print_payments p where p.payment_key = begin_payment.payment_key) then
    return 'no';
  end if;
  insert into public.print_payments (order_id, payment_key, amount_won) values (o.id, begin_payment.payment_key, amount);
  return 'go';
end;
$$;

-- What the company says about a payment, as often as it says it. False: not one of ours.
create function public.record_payment(
  server_key text, payment_key text, target_order uuid, amount integer, state text,
  method text, receipt_url text, approved_at timestamptz, canceled integer
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  p public.print_payments;
  back integer;
begin
  if not private.is_our_server(server_key) then
    raise exception 'not our server' using errcode = '42501';
  end if;
  if state not in ('done', 'failed') then
    raise exception 'unknown state' using errcode = '22023';
  end if;
  perform 1 from public.print_orders o where o.id = target_order for update;
  select * into p from public.print_payments x where x.payment_key = record_payment.payment_key and x.order_id = target_order for update;
  if not found then
    return false;
  end if;
  if p.amount_won <> amount then
    raise exception 'other amount' using errcode = '22023';
  end if;
  -- What was taken or given back does not become undone by a late message.
  if state = 'failed' then
    update public.print_payments x set status = 'failed' where x.id = p.id and x.status = 'confirming';
    return true;
  end if;
  back := greatest(p.canceled_won, least(coalesce(canceled, 0), amount));
  update public.print_payments x
  set status = case when back >= amount then 'canceled' else 'done' end, canceled_won = back,
    method = coalesce(record_payment.method, ''), receipt_url = record_payment.receipt_url, approved_at = coalesce(record_payment.approved_at, x.approved_at, now())
  where x.id = p.id;
  update public.print_orders o
  set paid_at = coalesce(o.paid_at, record_payment.approved_at, now()), payment_way = 'card', refunded_won = back,
    status = case when back >= amount then 'canceled' when o.status = 'unpaid' then 'requested' else o.status end
  where o.id = target_order and (o.paid_at is null or o.refunded_won <> back);
  return true;
end;
$$;

-- An admin at any time, and the orderer until the order is confirmed. Asking again after a
-- lost answer gives the same payment, which the company refunds only once.
create function public.begin_refund(target_order uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p public.print_payments;
begin
  perform 1 from public.print_orders o
  where o.id = target_order and o.paid_at is not null and o.status <> 'canceled'
    and (private.is_admin() or (o.orderer_id = (select auth.uid()) and o.status = 'requested'))
  for update;
  if not found then
    return null;
  end if;
  update public.print_payments x set status = 'refunding'
  where x.order_id = target_order and x.status in ('done', 'refunding') returning * into p;
  if not found then
    return null;
  end if;
  return jsonb_build_object('payment_id', p.id, 'payment_key', p.payment_key, 'amount', p.amount_won);
end;
$$;

-- 9. Who may call what.
revoke all on function
  private.note_order(), private.guard_order(), private.book_won(public.shop_settings, integer), private.is_our_server(text),
  private.add_order(uuid, uuid, integer, text, text, text, text, text, text, uuid, text, integer)
  from public;
revoke all on function
  public.buy_book(uuid, uuid, integer, text, text, text, text, text, text, uuid, text, integer),
  public.ask_to_cancel(uuid, text), public.mark_paid(uuid), public.mark_refunded(uuid), public.begin_refund(uuid),
  public.begin_payment(text, uuid, text, integer),
  public.record_payment(text, text, uuid, integer, text, text, text, timestamptz, integer)
  from public, anon;
grant execute on function
  public.buy_book(uuid, uuid, integer, text, text, text, text, text, text, uuid, text, integer),
  public.ask_to_cancel(uuid, text), public.mark_paid(uuid), public.mark_refunded(uuid), public.begin_refund(uuid),
  public.begin_payment(text, uuid, text, integer),
  public.record_payment(text, text, uuid, integer, text, text, text, timestamptz, integer)
  to authenticated;
-- The payment company's message comes without anyone signed in; the server key is what counts.
grant execute on function public.record_payment(text, text, uuid, integer, text, text, text, timestamptz, integer) to anon;
