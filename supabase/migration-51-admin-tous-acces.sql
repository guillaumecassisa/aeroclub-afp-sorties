-- =====================================================================
--  Mise à jour n°51 : les administrateurs ont accès à tous les espaces
--  Ils avaient déjà la flotte (maintenance), la pédagogie et les REX ;
--  ils ont maintenant aussi la gestion du bar (ardoises de tous les membres,
--  relances, carte et prix, règlements), comme le trésorier.
--  Peut être exécutée plusieurs fois sans risque.
--  À exécuter dans Supabase > SQL Editor > New query > Run.
-- =====================================================================
create or replace function public.is_treasurer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select (is_treasurer or role = 'admin') and role <> 'pending'
                   from public.profiles where id = auth.uid()), false)
$$;
revoke execute on function public.is_treasurer() from public, anon;
grant execute on function public.is_treasurer() to authenticated;

select 'MISE A JOUR 51 OK' as resultat;
