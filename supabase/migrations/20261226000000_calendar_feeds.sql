-- Aplicada al proyecto smart-fitness el 2026-12-26 con el MCP de Supabase.
-- La agenda como calendario al que se suscriben Google, Apple u Outlook. Solo existe si la persona la activa.
-- La app deja aquí el .ics ya hecho (títulos y horario) cada vez que cambia la agenda, y la función calendar lo entrega a quien traiga la clave.
create table public.calendar_feeds (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  -- 244 bits al azar, puestos por la base: la clave es la única protección del enlace.
  key text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') check (key ~ '^[0-9a-f]{64}$'),
  ics text not null check (length(ics) <= 2000000),
  -- Zona en que se leen las horas: la de cuando se creó. Abrir la app de viaje no mueve las citas.
  tz text not null check (tz ~ '^[A-Za-z0-9_+/-]{1,64}$'),
  -- Hasta qué cambio de la nube había visto el teléfono que lo escribió: uno atrasado no pisa al que va al día.
  seen timestamptz not null
);
alter table public.calendar_feeds enable row level security;
create policy "lo propio" on public.calendar_feeds for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.calendar_feeds from public, anon, authenticated, service_role;
-- La clave no se elige ni se cambia: para tener otra, se borra la fila y se crea de nuevo.
grant select, delete, insert (user_id, ics, tz, seen), update (ics, seen) on public.calendar_feeds to authenticated;
grant select (key, ics) on public.calendar_feeds to service_role;
