\set ON_ERROR_STOP on
set client_min_messages = warning;
do $$
declare
  adm uuid := (select id from public.profiles where role = 'admin' limit 1);
  mbr uuid := (select id from public.profiles where role = 'member' and not is_treasurer limit 1);
begin
  perform set_config('request.jwt.claim.sub', adm::text, true);
  assert public.is_treasurer(), 'admin = accès bar';
  perform set_config('request.jwt.claim.sub', mbr::text, true);
  assert not public.is_treasurer(), 'membre sans accès bar';
end $$;
select 'TEST MIGRATION 51 OK';
