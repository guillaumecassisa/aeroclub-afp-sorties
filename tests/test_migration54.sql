\set ON_ERROR_STOP on
set client_min_messages = warning;
do $$
declare
  tre uuid := (select id from public.profiles where role = 'admin' limit 1);
  mbr uuid := (select id from public.profiles where role = 'member' and not is_treasurer limit 1);
  p uuid; c uuid; ok boolean;
begin
  select id into p from public.bar_products where active order by position limit 1;
  -- un membre ne gère pas le stock
  perform set_config('request.jwt.claim.sub', mbr::text, true);
  ok := false;
  begin perform public.bar_set_stock(p, 'ajout', 10); exception when others then ok := sqlerrm like '%trésorier%'; end;
  assert ok, 'membre refusé';

  -- réappro par un admin : stock 10, plein 10
  perform set_config('request.jwt.claim.sub', tre::text, true);
  perform public.bar_set_stock(p, 'ajout', 10);
  assert (select stock = 10 and stock_full = 10 from public.bar_products where id = p), 'réappro';

  -- une consommation de 3 : stock 7 ; annulée : stock 10
  insert into public.bar_consumptions (user_id, product_id, product_name, unit_price_cents, quantity)
    values (mbr, p, 'test', 100, 3) returning id into c;
  assert (select stock from public.bar_products where id = p) = 7, 'conso diminue';
  delete from public.bar_consumptions where id = c;
  assert (select stock from public.bar_products where id = p) = 10, 'annulation remet';

  -- jamais négatif
  insert into public.bar_consumptions (user_id, product_id, product_name, unit_price_cents, quantity)
    values (mbr, p, 'test', 100, 15);
  assert (select stock from public.bar_products where id = p) = 0, 'plancher 0';

  -- inventaire
  perform public.bar_set_stock(p, 'inventaire', 4);
  assert (select stock = 4 and stock_full = 10 from public.bar_products where id = p), 'inventaire';
  -- sans suivi
  perform public.bar_set_stock(p, 'aucun', 0);
  assert (select stock is null from public.bar_products where id = p), 'sans suivi';
end $$;
select 'TEST MIGRATION 54 OK';
