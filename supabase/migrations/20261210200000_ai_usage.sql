-- Tope diario de análisis con IA por usuario (el cupo gratis de Gemini es compartido por los 3).
-- Solo la Edge Function (clave secreta) la usa: RLS activo y sin políticas = la app no la toca.
create table public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  n int not null default 0 check (n >= 0),
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from public, anon, authenticated;

-- Suma 1 de forma atómica si no pasó el tope. Devuelve el nuevo total, o null si ya llegó al tope.
create function public.ai_take(p_user uuid, p_cap int) returns int
language sql security invoker set search_path = '' as $$
  insert into public.ai_usage as u (user_id, day, n) values (p_user, (now() at time zone 'America/Lima')::date, 1)
  on conflict (user_id, day) do update set n = u.n + 1 where u.n < p_cap
  returning n;
$$;
revoke execute on function public.ai_take(uuid, int) from public, anon, authenticated;
grant execute on function public.ai_take(uuid, int) to service_role;
