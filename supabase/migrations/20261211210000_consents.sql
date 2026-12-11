-- Registro de aceptaciones (Ley 29733, reglamento DS 016-2024-JUS art. 9: la prueba del consentimiento es de quien trata los datos).
-- Solo se añade: la app no puede cambiar ni borrar una aceptación. Retirar un permiso es otra fila, con action = 'retira'.
create table public.consents (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  doc text not null check (doc in ('terminos', 'privacidad', 'ia')),
  version text not null check (version ~ '^\d{4}-\d{2}-\d{2}$'),
  action text not null check (action in ('acepta', 'retira')),
  how text not null check (length(how) between 1 and 80),
  accepted_at timestamptz not null, -- reloj del teléfono: puede aceptar sin conexión
  recorded_at timestamptz not null default clock_timestamp() -- reloj del servidor
);
create index consents_user on public.consents (user_id, accepted_at);
alter table public.consents enable row level security;

create policy "leer lo propio" on public.consents for select to authenticated using ((select auth.uid()) = user_id);
create policy "crear lo propio" on public.consents for insert to authenticated with check ((select auth.uid()) = user_id);

revoke all on public.consents from public, anon, authenticated;
grant select on public.consents to authenticated;
-- recorded_at queda fuera a propósito: la hora del servidor no la puede poner el teléfono.
grant select on public.consents to service_role; -- analyze-meal comprueba el permiso de IA
grant insert (id, user_id, doc, version, action, how, accepted_at) on public.consents to authenticated;

-- Sin haber aceptado no se guarda nada, tampoco desde una versión vieja de la app que siga abierta.
-- Leer sí se puede: es el derecho de acceso de quien no acepta. La versión vigente la exige la app.
drop policy "crear lo propio" on public.records;
drop policy "editar lo propio" on public.records;
create policy "crear lo propio" on public.records for insert to authenticated with check (
  (select auth.uid()) = user_id
  and (select count(distinct doc) from public.consents c where c.user_id = auth.uid() and c.doc in ('terminos', 'privacidad') and c.action = 'acepta') = 2
);
create policy "editar lo propio" on public.records for update to authenticated using ((select auth.uid()) = user_id) with check (
  (select auth.uid()) = user_id
  and (select count(distinct doc) from public.consents c where c.user_id = auth.uid() and c.doc in ('terminos', 'privacidad') and c.action = 'acepta') = 2
);

-- Derecho de cancelación: la persona borra su cuenta y, en cascada, todos sus datos.
-- Exige haber escrito la contraseña en el último minuto: una sesión abierta en un teléfono ajeno no basta.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  signed_in bigint;
begin
  if auth.uid() is null then
    raise exception 'sin sesión' using errcode = '42501';
  end if;
  select max((m ->> 'timestamp')::bigint) into signed_in
  from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) m
  where m ->> 'method' = 'password';
  if signed_in is null or signed_in < extract(epoch from now()) - 60 then
    raise exception 'vuelve a escribir tu contraseña' using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
