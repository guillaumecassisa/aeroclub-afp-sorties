\set ON_ERROR_STOP on
set client_min_messages = warning;
do $$
declare
  adm uuid := (select id from public.profiles where role = 'admin' limit 1);
  mbr uuid := (select id from public.profiles where role = 'member' limit 1);
  o_past uuid; o_future uuid; ok boolean;
begin
  assert adm is not null and mbr is not null, 'profils de test';
  select id into o_future from public.outings where status <> 'cancelled' and departure_at > now() limit 1;
  select id into o_past from public.outings where id <> coalesce(o_future, gen_random_uuid()) limit 1;
  update public.outings set status = 'cancelled' where id = o_past;

  -- un membre ne peut pas supprimer
  perform set_config('request.jwt.claim.sub', mbr::text, true);
  ok := false;
  begin perform public.delete_outing(o_past); exception when others then ok := sqlerrm like '%administrateur%'; end;
  assert ok, 'membre refusé';

  -- un admin ne supprime pas un événement à venir non annulé
  perform set_config('request.jwt.claim.sub', adm::text, true);
  if o_future is not null then
    ok := false;
    begin perform public.delete_outing(o_future); exception when others then ok := sqlerrm like '%Annulez%'; end;
    assert ok, 'à venir refusé';
  end if;

  -- un admin supprime un événement annulé, avec ses inscriptions
  perform public.delete_outing(o_past);
  assert not exists (select 1 from public.outings where id = o_past), 'supprimé';
  assert not exists (select 1 from public.registrations where outing_id = o_past), 'inscriptions supprimées';
end $$;
select 'TEST MIGRATION 50 OK';
