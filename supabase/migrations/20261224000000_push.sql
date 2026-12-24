-- Aplicada al proyecto smart-fitness el 2026-12-24 con el MCP de Supabase. Avisos con la app cerrada.
-- El teléfono calcula sus próximos avisos y los deja aquí; cada 10 s la base mira si toca alguno y llama a la función send-push,
-- que lo toma hasta 20 s antes, espera a la hora exacta y lo envía.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Un teléfono que acepta avisos. La dirección la da Apple, Google, Mozilla o Microsoft: solo se admiten las suyas,
-- porque el servidor va a llamar a esa dirección.
create table public.push_subs (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Un teléfono es de una sola cuenta: quien entra después no puede recibir los avisos de quien se fue.
  endpoint text primary key check (length(endpoint) <= 1000 and endpoint ~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)/'),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,40}$'),
  created_at timestamptz not null default now()
);
create index push_subs_user on public.push_subs (user_id);

-- Lugar 0: fin del descanso. 1 a 98: agenda y comidas. 99: aviso de prueba. Así nadie puede guardar más de 100.
create table public.push_jobs (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  slot smallint not null check (slot between 0 and 99),
  at timestamptz not null,
  title text not null check (length(title) between 1 and 120),
  body text not null default '' check (length(body) <= 200),
  url text not null default '#/' check (url ~ '^#/[A-Za-z0-9/?=&:_-]*$' and length(url) <= 200),
  sent_at timestamptz,
  primary key (user_id, slot)
);
create index push_jobs_due on public.push_jobs (at) where sent_at is null;

alter table public.push_subs enable row level security;
alter table public.push_jobs enable row level security;
create policy "lo propio" on public.push_subs for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "lo propio" on public.push_jobs for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.push_subs, public.push_jobs from public, anon, authenticated;
grant select, insert, update, delete on public.push_subs to authenticated;
grant select, delete on public.push_jobs to authenticated;
-- sent_at queda fuera: lo pone el servidor.
grant insert (user_id, slot, at, title, body, url), update (user_id, slot, at, title, body, url) on public.push_jobs to authenticated;
grant select, delete on public.push_subs to service_role;
grant select, update on public.push_jobs to service_role;

-- Un aviso que cambia de hora se vuelve a enviar; si se guarda igual, no se repite.
create function public.push_rearm() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.at is distinct from old.at then new.sent_at := null; end if;
  return new;
end $$;
create trigger push_rearm before update on public.push_jobs for each row execute function public.push_rearm();
revoke execute on function public.push_rearm() from public, anon, authenticated;

-- Toma los avisos que tocan. Es atómico: dos llamadas a la vez no envían el mismo. Lo que se pasó por más de 5 min (el descanso, 20 s) ya no se envía.
-- Si la entrega falla, la función vuelve a poner sent_at en null y se intenta en la siguiente vuelta.
create function public.push_claim(p_ahead int) returns table (user_id uuid, slot smallint, at timestamptz, title text, body text, url text)
language sql security invoker set search_path = '' as $$
  update public.push_jobs j set sent_at = clock_timestamp()
  where j.sent_at is null and j.at <= now() + make_interval(secs => p_ahead) and j.at > now() - case when j.slot = 0 then interval '20 seconds' else interval '5 minutes' end
  returning j.user_id, j.slot, j.at, j.title, j.body, j.url;
$$;
revoke execute on function public.push_claim(int) from public, anon, authenticated;
grant execute on function public.push_claim(int) to service_role;

-- La clave con la que la base se identifica ante la función nace aquí, en Vault: nadie la ve ni la copia.
select vault.create_secret(gen_random_uuid()::text || gen_random_uuid()::text, 'push_cron');
create function public.push_ok(p_secret text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'push_cron' and decrypted_secret = p_secret);
$$;
revoke execute on function public.push_ok(text) from public, anon, authenticated;
grant execute on function public.push_ok(text) to service_role;

-- Solo llama a la función cuando hay algo que enviar: el resto del tiempo no gasta nada del plan gratis.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create function private.push_tick() returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if exists (select 1 from public.push_jobs where sent_at is null and at <= now() + interval '20 seconds' and at > now() - case when slot = 0 then interval '20 seconds' else interval '5 minutes' end) then
    perform net.http_post(
      url := 'https://kyiusdsmmjcsfmlgkdoq.supabase.co/functions/v1/send-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron')),
      body := '{}'::jsonb,
      timeout_milliseconds := 60000
    );
  end if;
end $$;
revoke execute on function private.push_tick() from public, anon, authenticated;

select cron.schedule('avisos', '10 seconds', 'select private.push_tick()');
-- El historial del reloj crece 8640 filas al día: se guarda solo un día.
select cron.schedule('avisos-limpieza', '17 8 * * *', $$delete from cron.job_run_details where end_time < now() - interval '1 day'$$);
