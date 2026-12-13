-- =====================================================================
--  Mise à jour n°52 : suivi de fréquentation des pages (administrateurs)
--  Chaque page ouverte par un membre connecté est enregistrée avec le temps
--  passé dessus (onglet visible uniquement, 1 h maximum par page).
--  Seuls les administrateurs voient les statistiques, et seulement en
--  totaux (pages, vues, visiteurs, temps moyen) : jamais le détail par membre.
--  Les enregistrements de plus de 13 mois sont effacés automatiquement.
--  Peut être exécutée plusieurs fois sans risque.
--  À exécuter dans Supabase > SQL Editor > New query > Run.
-- =====================================================================
create table if not exists public.page_views (
  id          uuid primary key,
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  path        text not null check (length(path) between 1 and 120),
  started_at  timestamptz not null default now(),
  duration_s  integer not null default 0 check (duration_s between 0 and 3600)
);
create index if not exists page_views_started on public.page_views (started_at desc);

alter table public.page_views enable row level security;

-- Le membre enregistre ses propres visites (création puis mise à jour du temps passé, dans la journée)
drop policy if exists page_views_insert on public.page_views;
create policy page_views_insert on public.page_views for insert to authenticated
  with check (user_id = auth.uid() and public.is_approved() and started_at > now() - interval '5 minutes');
drop policy if exists page_views_update on public.page_views;
create policy page_views_update on public.page_views for update to authenticated
  using (user_id = auth.uid() and started_at > now() - interval '1 day')
  with check (user_id = auth.uid());
-- Personne ne lit les lignes directement : les administrateurs passent par page_stats()
grant insert, update on public.page_views to authenticated;
grant select (id, user_id, started_at) on public.page_views to authenticated;
drop policy if exists page_views_select on public.page_views;
create policy page_views_select on public.page_views for select to authenticated
  using (user_id = auth.uid());

-- Statistiques par page sur les p_days derniers jours (administrateurs)
create or replace function public.page_stats(p_days integer default 30)
returns table (path text, views bigint, visitors bigint, avg_duration_s integer, total_duration_s bigint)
language plpgsql security definer set search_path = ''
as $$
begin
  if public.app_role() is distinct from 'admin' then
    raise exception 'Statistiques réservées aux administrateurs.';
  end if;
  delete from public.page_views where started_at < now() - interval '13 months';
  return query
    select v.path, count(*), count(distinct v.user_id),
           coalesce(round(avg(v.duration_s) filter (where v.duration_s > 0)), 0)::integer,
           coalesce(sum(v.duration_s), 0)::bigint
    from public.page_views v
    where v.started_at >= now() - make_interval(days => greatest(1, least(p_days, 400)))
    group by v.path
    order by 2 desc, 1;
end $$;
revoke execute on function public.page_stats(integer) from public, anon;
grant execute on function public.page_stats(integer) to authenticated;

-- Fréquentation par jour (vues et visiteurs) sur la même période
create or replace function public.page_stats_daily(p_days integer default 30)
returns table (day date, views bigint, visitors bigint)
language plpgsql security definer set search_path = ''
as $$
begin
  if public.app_role() is distinct from 'admin' then
    raise exception 'Statistiques réservées aux administrateurs.';
  end if;
  return query
    select (v.started_at at time zone 'Europe/Paris')::date, count(*), count(distinct v.user_id)
    from public.page_views v
    where v.started_at >= now() - make_interval(days => greatest(1, least(p_days, 400)))
    group by 1 order by 1;
end $$;
revoke execute on function public.page_stats_daily(integer) from public, anon;
grant execute on function public.page_stats_daily(integer) to authenticated;

select 'MISE A JOUR 52 OK' as resultat,
       exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'page_views') as table_page_views;
