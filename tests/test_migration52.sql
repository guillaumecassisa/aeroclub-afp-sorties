\set ON_ERROR_STOP on
set client_min_messages = warning;
do $$
declare
  adm uuid := (select id from public.profiles where role = 'admin' limit 1);
  mbr uuid := (select id from public.profiles where role = 'member' limit 1);
  ok boolean; n bigint;
begin
  insert into public.page_views (id, user_id, path, duration_s) values
    (gen_random_uuid(), mbr, '/sorties', 30), (gen_random_uuid(), mbr, '/sorties', 90), (gen_random_uuid(), adm, '/bar', 0);
  perform set_config('request.jwt.claim.sub', mbr::text, true);
  ok := false;
  begin perform * from public.page_stats(30); exception when others then ok := sqlerrm like '%administrateurs%'; end;
  assert ok, 'membre refusé';
  perform set_config('request.jwt.claim.sub', adm::text, true);
  select views into n from public.page_stats(30) where path = '/sorties';
  assert n = 2, 'vues /sorties';
  assert (select avg_duration_s from public.page_stats(30) where path = '/sorties') = 60, 'temps moyen';
  assert (select avg_duration_s from public.page_stats(30) where path = '/bar') = 0, 'durée nulle ignorée';
  assert exists (select 1 from public.page_stats_daily(30)), 'par jour';
end $$;
select 'TEST MIGRATION 52 OK';
