-- Aplicada al proyecto smart-fitness (kyiusdsmmjcsfmlgkdoq) el 2026-12-10 con el MCP de Supabase.
-- Respaldo y sincronización: una fila por registro local (tabla + id), datos en JSON.
-- data = null marca un borrado (para que otros dispositivos también lo borren).
create table public.records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tbl text not null check (tbl in ('foods','mealItems','waterLogs','goals','exercises','routines','sessions','events','bodyMetrics','profile')),
  id text not null check (length(id) between 1 and 100),
  data jsonb check (data is null or pg_column_size(data) < 262144),
  updated_at timestamptz not null default now(),
  primary key (user_id, tbl, id)
);
create index records_user_updated on public.records (user_id, updated_at);

-- La hora la pone el servidor: los relojes de los teléfonos no son fiables para saber qué falta descargar.
create function public.records_touch() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger records_touch before insert or update on public.records
  for each row execute function public.records_touch();

alter table public.records enable row level security;

create policy "leer lo propio" on public.records for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "crear lo propio" on public.records for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "editar lo propio" on public.records for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "borrar lo propio" on public.records for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.records from anon;
grant select, insert, update, delete on public.records to authenticated;
revoke execute on function public.records_touch() from public, anon, authenticated;
