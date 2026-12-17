-- =====================================================================
--  Mise à jour n°54 : stock du bar et boissons alcoolisées
--  - Chaque article peut avoir un stock, géré par le trésorier (et les administrateurs).
--  - Chaque consommation notée diminue le stock ; une consommation annulée le remet.
--  - Alerte quand il reste 20 % (arrondi) du stock après le dernier réapprovisionnement.
--  - « Boisson alcoolisée » : pictogramme différent sur la carte (bières…).
--  Peut être exécutée plusieurs fois sans risque.
--  À exécuter dans Supabase > SQL Editor > New query > Run.
-- =====================================================================
alter table public.bar_products
  add column if not exists stock          integer check (stock is null or stock >= 0),
  add column if not exists stock_full     integer check (stock_full is null or stock_full >= 0),
  add column if not exists stock_updated_at timestamptz,
  add column if not exists alcoholic      boolean not null default false;

-- Première installation : les bières et boissons alcoolisées connues sont repérées par leur nom
do $seed$ begin
  if not public._seed_once('bar-54-alcool') then return; end if;
  update public.bar_products set alcoholic = true
  where category = 'boissons'
    and lower(name) ~ '(bi[eè]re|desperados|brewdog|ipa|panach|heineken|kronenbourg|1664|leffe|grimbergen|pelforth|corona|blonde|ambr[ée]e|blanche|vin|ros[ée]|pastis|cidre|ricard|whisky|rhum|champagne|spritz|apéro|apero)'
    and lower(name) !~ '(tourtel|sans alcool|0[,.]0)';
end $seed$;

-- Stock : diminue à chaque consommation, revient si elle est annulée
create or replace function public._bar_stock_move()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.product_id is not null then
    update public.bar_products
      set stock = greatest(stock - new.quantity, 0)
      where id = new.product_id and stock is not null;
  elsif tg_op = 'DELETE' and old.product_id is not null then
    update public.bar_products
      set stock = stock + old.quantity
      where id = old.product_id and stock is not null;
  end if;
  return null;
end $$;
drop trigger if exists bar_consumptions_stock on public.bar_consumptions;
create trigger bar_consumptions_stock after insert or delete on public.bar_consumptions
  for each row execute function public._bar_stock_move();

-- Trésorier / administrateurs : réapprovisionner (+n) ou corriger après inventaire (= n)
create or replace function public.bar_set_stock(p_product uuid, p_mode text, p_qty integer)
returns void language plpgsql security definer set search_path = '' as $$
declare v integer;
begin
  if not public.is_treasurer() then
    raise exception 'Réservé au trésorier et aux administrateurs.';
  end if;
  if p_qty is null or p_qty < 0 or p_qty > 100000 then
    raise exception 'Quantité invalide.';
  end if;
  if p_mode = 'ajout' then
    update public.bar_products
      set stock = coalesce(stock, 0) + p_qty, stock_updated_at = now()
      where id = p_product returning stock into v;
    -- le niveau « plein » est celui atteint après le réapprovisionnement
    update public.bar_products set stock_full = v where id = p_product;
  elsif p_mode = 'inventaire' then
    update public.bar_products
      set stock = p_qty, stock_full = greatest(coalesce(stock_full, 0), p_qty), stock_updated_at = now()
      where id = p_product;
  elsif p_mode = 'aucun' then
    update public.bar_products set stock = null, stock_full = null, stock_updated_at = now() where id = p_product;
  else
    raise exception 'Mode inconnu.';
  end if;
  if not found then
    raise exception 'Article introuvable.';
  end if;
end $$;
revoke execute on function public.bar_set_stock(uuid, text, integer) from public, anon;
grant execute on function public.bar_set_stock(uuid, text, integer) to authenticated;

notify pgrst, 'reload schema';

select 'MISE A JOUR 54 OK' as resultat,
       (select count(*) from public.bar_products where alcoholic) as boissons_alcoolisees;
