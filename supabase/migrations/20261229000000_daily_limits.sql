-- How much one person may add in 24 hours. The limits are far above ordinary use; they
-- keep one account from filling the storage or making the server draw PDFs all day.
-- They are here and not in the app because a browser can also talk to Supabase directly.
-- What was deleted since is not counted. Invitations need none: an album has one link,
-- 50 members and an owner who approves. Signing in is limited by Supabase itself.

-- PT429 reaches the browser as HTTP 429.
create function private.limit_per_day() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  person uuid := (to_jsonb(new) ->> tg_argv[0])::uuid;
  recent integer;
begin
  execute format('select count(*) from %I.%I where %I = $1 and created_at > now() - interval ''1 day''', tg_table_schema, tg_table_name, tg_argv[0])
    into recent using person;
  if recent >= tg_argv[1]::integer then
    raise exception 'daily limit' using errcode = 'PT429';
  end if;
  return new;
end;
$$;
revoke all on function private.limit_per_day() from public;

create trigger assets_per_day before insert on public.assets
  for each row execute function private.limit_per_day('uploader_id', '500');
create trigger memories_per_day before insert on public.memories
  for each row execute function private.limit_per_day('author_id', '500');
create trigger albums_per_day before insert on public.albums
  for each row execute function private.limit_per_day('owner_id', '30');
create trigger books_per_day before insert on public.books
  for each row execute function private.limit_per_day('creator_id', '50');
create trigger print_orders_per_day before insert on public.print_orders
  for each row execute function private.limit_per_day('orderer_id', '20');

create index assets_uploader_day_idx on public.assets (uploader_id, created_at desc);
drop index public.assets_uploader_id_idx; -- the new one begins with the same column

-- A print file can be sent without ordering, and is never deleted by its sender.
create function private.may_add_order_file() returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < 30 from storage.objects o
  where o.bucket_id = 'orders' and o.name like (select auth.uid())::text || '/%' and o.created_at > now() - interval '1 day';
$$;
revoke all on function private.may_add_order_file() from public;
grant execute on function private.may_add_order_file() to authenticated;
create policy "orders: not too many files a day" on storage.objects
  as restrictive for insert to authenticated
  with check (bucket_id <> 'orders' or private.may_add_order_file());
