-- =====================================================================
--  Mise à jour n°53 : désactiver / réactiver un membre (administrateurs)
--  Par exemple quand la cotisation n'est pas à jour : le membre perd l'accès
--  à l'espace membre (il retrouve la page « en attente de validation »).
--  Son rôle et ses fonctions sont gardés de côté et lui sont rendus à la
--  réactivation. Ses données (carnet, bar, inscriptions…) ne sont pas touchées.
--  Peut être exécutée plusieurs fois sans risque.
--  À exécuter dans Supabase > SQL Editor > New query > Run.
-- =====================================================================
alter table public.profiles
  add column if not exists deactivated_at   timestamptz,
  add column if not exists deactivated_role public.user_role;

create or replace function public.set_member_active(p_user uuid, p_active boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare p record;
begin
  if public.app_role() is distinct from 'admin' then
    raise exception 'Action réservée aux administrateurs.';
  end if;
  if p_user = auth.uid() then
    raise exception 'Tu ne peux pas désactiver ton propre compte.';
  end if;
  select role, deactivated_at into p from public.profiles where id = p_user for update;
  if not found then
    raise exception 'Membre introuvable.';
  end if;

  if not p_active then
    if p.deactivated_at is not null then return; end if;
    if p.role = 'pending' then
      raise exception 'Ce compte n''est pas encore validé.';
    end if;
    if p.role = 'admin' and (select count(*) from public.profiles where role = 'admin') <= 1 then
      raise exception 'Impossible de désactiver le dernier administrateur.';
    end if;
    update public.profiles
      set deactivated_role = role, role = 'pending', deactivated_at = now()
      where id = p_user;
  else
    if p.deactivated_at is null then return; end if;
    update public.profiles
      set role = coalesce(deactivated_role, 'member'), deactivated_role = null, deactivated_at = null
      where id = p_user;
  end if;
end $$;
revoke execute on function public.set_member_active(uuid, boolean) from public, anon;
grant execute on function public.set_member_active(uuid, boolean) to authenticated;

-- La validation classique d'un compte en attente efface aussi une éventuelle désactivation
create or replace function public._clear_deactivation()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.role <> 'pending' and old.role = 'pending' and new.deactivated_at is not null
     and new.deactivated_at = old.deactivated_at then
    new.deactivated_at := null;
    new.deactivated_role := null;
  end if;
  return new;
end $$;
drop trigger if exists profiles_clear_deactivation on public.profiles;
create trigger profiles_clear_deactivation before update of role on public.profiles
  for each row execute function public._clear_deactivation();

select 'MISE A JOUR 53 OK' as resultat,
       exists (select 1 from pg_proc where proname = 'set_member_active') as fonction_set_member_active;
