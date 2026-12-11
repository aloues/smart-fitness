-- Cuentas de Google: no tienen contraseña, así que para borrar vale haber entrado con Google en los últimos 5 minutos
-- (hay que ir a Google, volver y llegar hasta Ajustes). Con contraseña sigue siendo 1 minuto. Los permisos de la función no cambian.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'sin sesión' using errcode = '42501';
  end if;
  if not exists (
    select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) m
    where (m ->> 'method' = 'password' and (m ->> 'timestamp')::bigint >= extract(epoch from now()) - 60)
       or (m ->> 'method' = 'oauth' and (m ->> 'timestamp')::bigint >= extract(epoch from now()) - 300)
  ) then
    raise exception 'vuelve a identificarte' using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
end $$;
