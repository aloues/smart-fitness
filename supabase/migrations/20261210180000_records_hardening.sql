-- Aplicada por el dueño desde el SQL Editor el 2026-12-10 (verificado: sin DELETE ni TRUNCATE para authenticated).
-- Endurece public.records tras la revisión de Codex (2026-12-10).
-- 1) Hora por fila (clock_timestamp) en vez de la del inicio de la transacción: menos empates en el cursor.
-- 2) Una fila no cambia de dueño, tabla ni id: los borrados se sincronizan con data = null.
create or replace function public.records_touch() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.user_id, new.tbl, new.id) is distinct from (old.user_id, old.tbl, old.id) then
    raise exception 'records: la clave no se puede cambiar';
  end if;
  new.updated_at := clock_timestamp();
  return new;
end $$;
revoke execute on function public.records_touch() from public, anon, authenticated;

-- 3) Sin borrado físico desde la app (dejaría a otros dispositivos sin enterarse) y permisos mínimos.
drop policy "borrar lo propio" on public.records;
revoke all on public.records from public, anon, authenticated;
grant select, insert, update on public.records to authenticated;
