-- 되돌리기용 파일. 새로 적용할 때 쓰는 파일은 supabase/migrations/에 있다.
-- 정말 되돌리려면 아래 stop 한 줄을 지우고 실행한다.
do $stop$ begin raise exception '되돌리기용 파일이라 멈췄습니다. 바뀐 것은 없습니다. 적용하려면 supabase/migrations/의 같은 이름 파일을 실행하세요.'; end $stop$;

-- Takes back 20261231000000_people.sql. Closed accounts do not come back. The app from
-- before does not open short links, so they are taken away; owners make new ones.
delete from public.album_invites where link is not null;
drop function public.delete_account();
drop function public.close_account();
drop policy "photos: delete what you leave behind" on storage.objects;
drop policy "photos: see what you leave behind" on storage.objects;
drop function private.is_discarded_file(text);
drop table private.discarded_photos;
drop policy "hear news about yourself" on realtime.messages;
drop trigger album_members_announce on public.album_members;
drop function private.announce_member();
create or replace function public.create_invite(target_album uuid) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  -- Two random UUIDs carry 244 random bits.
  token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not private.is_album_owner(target_album) then
    raise exception 'only the owner invites' using errcode = '42501';
  end if;
  insert into public.album_invites (album_id, token_hash)
  values (target_album, private.invite_hash(token))
  on conflict (album_id) do update
    set token_hash = excluded.token_hash, created_at = now(), expires_at = excluded.expires_at;
  return token;
end;
$$;
drop function private.short_token();
alter table public.album_invites drop column link;
