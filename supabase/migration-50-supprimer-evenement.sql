-- =====================================================================
--  Mise à jour n°50 : suppression définitive d'un événement par un administrateur
--  Réservée aux administrateurs, et seulement pour un événement passé ou annulé
--  (un événement à venir s'annule d'abord, pour que les inscrits soient prévenus).
--  Les inscriptions et les avions de l'événement sont supprimés avec lui.
--  Peut être exécutée plusieurs fois sans risque.
--  À exécuter dans Supabase > SQL Editor > New query > Run.
-- =====================================================================
create or replace function public.delete_outing(p_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare o record;
begin
  if public.app_role() is distinct from 'admin' then
    raise exception 'Seul un administrateur peut supprimer un événement.';
  end if;
  select status, departure_at into o from public.outings where id = p_id;
  if not found then
    raise exception 'Événement introuvable.';
  end if;
  if o.status <> 'cancelled' and (o.departure_at is null or o.departure_at > now()) then
    raise exception 'Annulez d''abord l''événement (les inscrits sont prévenus), puis supprimez-le.';
  end if;
  delete from public.outings where id = p_id;
end $$;
revoke execute on function public.delete_outing(uuid) from public, anon;
grant execute on function public.delete_outing(uuid) to authenticated;

select 'MISE A JOUR 50 OK' as resultat,
       exists (select 1 from pg_proc where proname = 'delete_outing') as fonction_delete_outing;
