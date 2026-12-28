-- Photos can be taken out of a memory and added to it. All of an edit in one call, so that
-- it happens as a whole or not at all. Without this an edit changes everything but the photos.

-- `seen`: the revision that was edited. Null when it is no longer that one.
create function public.change_memory(
  target_memory uuid, seen integer, asset_ids uuid[], caption text, occurred_on date,
  visibility text, digital_consent boolean, print_consent boolean, gift_consent boolean default null
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  memory public.memories;
  usable integer;
  result integer;
begin
  select * into memory from public.memories m where m.id = target_memory and m.author_id = me for update;
  if not found or not private.is_approved_member(memory.album_id) then
    raise exception 'not your memory' using errcode = '42501';
  end if;
  if memory.revision is distinct from seen then
    return null;
  end if;
  if asset_ids is null or cardinality(asset_ids) > 10 then
    raise exception 'bad photo list' using errcode = '22023';
  end if;
  -- One's own finished uploads of this album that are in no other memory. Twice the same one is one too few.
  select count(*) into usable from public.assets a
  where a.id = any (asset_ids) and a.album_id = memory.album_id and a.uploader_id = me and a.status = 'ready'
    and not exists (select 1 from public.memory_assets ma where ma.asset_id = a.id and ma.memory_id <> memory.id);
  if usable <> cardinality(asset_ids) then
    raise exception 'photo not available' using errcode = '22023';
  end if;

  delete from public.memory_assets ma where ma.memory_id = memory.id;
  insert into public.memory_assets (memory_id, asset_id, album_id, position)
  select memory.id, photo.id, memory.album_id, photo.place - 1
  from unnest(asset_ids) with ordinality as photo (id, place);
  -- The trigger refuses a memory with neither photos nor words, and counts the revision.
  update public.memories m set
    caption = change_memory.caption, occurred_on = change_memory.occurred_on, visibility = change_memory.visibility,
    digital_consent = change_memory.digital_consent, print_consent = change_memory.print_consent,
    gift_consent = coalesce(change_memory.gift_consent, m.gift_consent)
  where m.id = memory.id returning m.revision into result;
  return result;
end;
$$;
revoke all on function public.change_memory(uuid, integer, uuid[], text, date, text, boolean, boolean, boolean) from public, anon;
grant execute on function public.change_memory(uuid, integer, uuid[], text, date, text, boolean, boolean, boolean) to authenticated;
