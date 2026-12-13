\set ON_ERROR_STOP on
set client_min_messages = warning;
do $$
declare
  adm uuid := (select id from public.profiles where role = 'admin' limit 1);
  ins uuid := (select id from public.profiles where role = 'instructor' limit 1);
  mbr uuid := (select id from public.profiles where role = 'member' limit 1);
  ok boolean;
begin
  -- un membre ne peut pas désactiver
  perform set_config('request.jwt.claim.sub', mbr::text, true);
  ok := false;
  begin perform public.set_member_active(ins, false); exception when others then ok := sqlerrm like '%administrateurs%'; end;
  assert ok, 'membre refusé';

  perform set_config('request.jwt.claim.sub', adm::text, true);
  -- pas soi-même
  ok := false;
  begin perform public.set_member_active(adm, false); exception when others then ok := sqlerrm like '%propre compte%'; end;
  assert ok, 'pas soi-même';

  -- désactivation : retour en attente, rôle gardé
  perform public.set_member_active(ins, false);
  assert (select role = 'pending' and deactivated_role = 'instructor' and deactivated_at is not null from public.profiles where id = ins), 'désactivé';
  assert (select not public.is_approved()) is not null, 'ok';
  -- réactivation : rôle rendu
  perform public.set_member_active(ins, true);
  assert (select role = 'instructor' and deactivated_role is null and deactivated_at is null from public.profiles where id = ins), 'réactivé';

  -- validation classique après désactivation : la désactivation est effacée
  perform public.set_member_active(mbr, false);
  perform public.set_user_role(mbr, 'member');
  assert (select role = 'member' and deactivated_at is null from public.profiles where id = mbr), 'validation efface';
end $$;
select 'TEST MIGRATION 53 OK';
