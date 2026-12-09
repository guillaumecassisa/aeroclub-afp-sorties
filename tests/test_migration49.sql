\set ON_ERROR_STOP on
set client_min_messages = warning;
do $$
begin
  assert exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'suggestions'), 'table suggestions';
  assert (select relrowsecurity from pg_class where oid = 'public.suggestions'::regclass), 'RLS active';
  assert (select count(*) from pg_policies where schemaname = 'public' and tablename = 'suggestions') = 4, '4 règles';
end $$;
select 'TEST MIGRATION 49 OK';
