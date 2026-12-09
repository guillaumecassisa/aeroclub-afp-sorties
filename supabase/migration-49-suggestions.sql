-- =====================================================================
--  Mise à jour n°49 : boîte à idées (suggestions d'amélioration)
--  Chaque membre validé envoie ses suggestions depuis le bouton « Une idée ? ».
--  Il ne voit que les siennes ; les administrateurs les voient toutes et
--  changent leur statut (nouvelle, à l'étude, réalisée, écartée).
--  Peut être exécutée plusieurs fois sans risque.
--  À exécuter dans Supabase > SQL Editor > New query > Run.
-- =====================================================================
create table if not exists public.suggestions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  category    text not null default 'idee' check (category in ('idee', 'bug', 'autre')),
  message     text not null check (length(message) between 3 and 2000),
  page        text check (page is null or length(page) <= 200),
  status      text not null default 'nouvelle' check (status in ('nouvelle', 'etude', 'faite', 'ecartee')),
  admin_note  text check (admin_note is null or length(admin_note) <= 1000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists suggestions_created on public.suggestions (created_at desc);

alter table public.suggestions enable row level security;

drop policy if exists suggestions_select on public.suggestions;
create policy suggestions_select on public.suggestions for select to authenticated
  using ((user_id = auth.uid() and public.is_approved()) or public.app_role() = 'admin');

drop policy if exists suggestions_insert on public.suggestions;
create policy suggestions_insert on public.suggestions for insert to authenticated
  with check (user_id = auth.uid() and public.is_approved() and status = 'nouvelle' and admin_note is null);

drop policy if exists suggestions_update on public.suggestions;
create policy suggestions_update on public.suggestions for update to authenticated
  using (public.app_role() = 'admin') with check (public.app_role() = 'admin');

drop policy if exists suggestions_delete on public.suggestions;
create policy suggestions_delete on public.suggestions for delete to authenticated
  using (public.app_role() = 'admin');

grant select, insert, update, delete on public.suggestions to authenticated;

select 'MISE A JOUR 49 OK' as resultat,
       exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'suggestions') as table_suggestions;
