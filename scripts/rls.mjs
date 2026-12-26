// Aplica todas las migraciones en una base de prueba en memoria y ataca como otra cuenta y como visitante.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

const db = new PGlite()
// Lo que Supabase trae puesto. Los permisos por defecto son los suyos: abiertos, para que olvidar un «revoke» se note.
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; create schema extensions; create schema vault; create schema net; create schema cron;
  create table auth.users (id uuid primary key);
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
  grant usage on schema public, auth to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  create table vault.decrypted_secrets (name text, decrypted_secret text);
  create function vault.create_secret(s text, n text) returns void language sql as $$ insert into vault.decrypted_secrets values (n, s) $$;
  create table net.calls (url text, headers jsonb);
  create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 2000) returns bigint language sql as $$ insert into net.calls values (url, headers); select 1::bigint $$;
  create table cron.job (name text, schedule text, command text);
  create function cron.schedule(n text, s text, c text) returns bigint language sql as $$ insert into cron.job values (n, s, c); select 1::bigint $$;
`)
const dir = 'supabase/migrations/'
for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(dir + f, 'utf8').replace(/^create extension.*$/gm, ''))

const [ana, beto] = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222']
await db.query('insert into auth.users values ($1), ($2)', [ana, beto])
const as = (role, uid, sql, args = []) =>
  db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [uid ? JSON.stringify({ sub: uid, role }) : ''])
    await tx.exec(`set local role ${role}`)
    return tx.query(sql, args)
  })
let n = 0
const ok = (cond, msg) => (n++, assert(cond, msg))
const denied = async (what, ...a) => (n++, await assert.rejects(as(...a), /permission denied|row-level security|violates|vuelve a identificarte/, `debía negarse: ${what}`))

// 1. Toda tabla pública, también las que se creen mañana, lleva reglas por fila; el visitante no puede nada en ninguna.
const tables = (await db.query(`select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r','p','v','m')`)).rows
for (const t of tables) {
  ok(t.relrowsecurity, `${t.relname} sin reglas por fila`)
  for (const sql of [`select * from ${t.relname}`, `insert into ${t.relname} default values`, `delete from ${t.relname}`, `truncate ${t.relname}`]) await denied(`visitante: ${sql}`, 'anon', null, sql)
  await denied(`cuenta: truncate ${t.relname}`, 'authenticated', ana, `truncate ${t.relname}`)
}
// 2. Funciones: el visitante ninguna; una cuenta, solo borrar la suya.
const fns = (await db.query(`select proname, has_function_privilege('anon', oid, 'execute') a, has_function_privilege('authenticated', oid, 'execute') u from pg_proc where pronamespace in ('public'::regnamespace, 'private'::regnamespace)`)).rows
assert.deepEqual(fns.filter((f) => f.a).map((f) => f.proname), [])
assert.deepEqual(fns.filter((f) => f.u).map((f) => f.proname), ['delete_my_account'])

// 3. Datos: sin aceptar no se guarda; nadie lee, cambia, borra ni escribe a nombre de otro.
const rec = `insert into records (user_id, tbl, id, data) values ($1, 'foods', 'x', '{}')`
await denied('guardar sin aceptar', 'authenticated', ana, rec, [ana])
const accept = `insert into consents (id, user_id, doc, version, action, how, accepted_at) select gen_random_uuid(), $1, d, '2026-01-01', 'acepta', 'prueba', now() from unnest(array['terminos','privacidad']) d`
const job = `insert into push_jobs (user_id, slot, at, title) values ($1, $2, now() + interval '5 seconds', 'Pecho')`
const sub = (host) => `insert into push_subs (user_id, endpoint, p256dh, auth) values ($1::uuid, 'https://${host}/' || left($1::uuid::text, 8), repeat('a', 87), repeat('b', 22))`
for (const u of [ana, beto]) {
  await as('authenticated', u, accept, [u])
  await as('authenticated', u, rec, [u])
  await as('authenticated', u, job, [u, 1])
  await as('authenticated', u, sub('web.push.apple.com'), [u])
  await as('authenticated', u, `insert into calendar_feeds (ics, tz, seen) values ('BEGIN:VCALENDAR', 'America/Lima', now())`)
}
await denied('datos a nombre de otro', 'authenticated', beto, rec.replace("'x'", "'y'"), [ana])
await denied('aceptación a nombre de otro', 'authenticated', beto, accept, [ana])
await denied('aviso a nombre de otro', 'authenticated', beto, job, [ana, 2])
await denied('quedarse con el teléfono de otra cuenta', 'authenticated', beto, `insert into push_subs (user_id, endpoint, p256dh, auth) select $1, 'https://web.push.apple.com/11111111', repeat('c', 87), repeat('d', 22) on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`, [beto])
await denied('teléfono a nombre de otro', 'authenticated', beto, sub('fcm.googleapis.com'), [ana])
for (const t of ['records', 'consents', 'push_subs', 'push_jobs', 'calendar_feeds']) {
  const { rows } = await as('authenticated', beto, `select user_id from ${t}`)
  ok(rows.length && rows.every((r) => r.user_id === beto), `${t}: ve filas ajenas`)
}
ok((await as('authenticated', beto, `update records set data = '{"robo":1}' where user_id = $1`, [ana])).affectedRows === 0)
for (const t of ['push_subs', 'push_jobs', 'calendar_feeds']) ok((await as('authenticated', beto, `delete from ${t} where user_id = $1`, [ana])).affectedRows === 0)
for (const u of ['key', 'user_id', 'tz']) await denied(`calendario: cambiar ${u}`, 'authenticated', beto, `update calendar_feeds set ${u} = ${u}`)
await denied('calendario a nombre de otro', 'authenticated', beto, `insert into calendar_feeds (user_id, ics, tz, seen) values ($1, '', 'UTC', now())`, [ana])
await denied('calendario con clave elegida', 'authenticated', beto, `insert into calendar_feeds (key, ics, tz, seen) values (repeat('a', 64), '', 'UTC', now())`)
ok((await as('authenticated', beto, `update calendar_feeds set ics = 'x' where user_id = $1`, [ana])).affectedRows === 0)
await denied('el servidor solo lee calendarios', 'service_role', null, `update calendar_feeds set ics = 'x'`)
const keys = (await db.query('select key from calendar_feeds')).rows.map((r) => r.key)
ok(new Set(keys).size === 2 && keys.every((k) => /^[0-9a-f]{64}$/.test(k)))
ok((await as('service_role', null, 'select ics from calendar_feeds where key = $1', [keys[0]])).rows.length === 1)
await denied('regalar una fila', 'authenticated', beto, `update push_jobs set user_id = $1, slot = 5`, [ana])
await denied('borrar físicamente', 'authenticated', beto, `delete from records`)
await denied('cambiar una aceptación', 'authenticated', beto, `update consents set action = 'retira'`)
await denied('ver el uso de la IA', 'authenticated', beto, `select * from ai_usage`)

// 4. Avisos: solo a servicios de avisos conocidos, máximo 100, y el servidor no abre direcciones raras.
for (const h of ['evil.com', 'fcm.googleapis.com.evil.com', 'localhost', '169.254.169.254', 'evil.com/push.apple.com', 'x@evil.com#push.apple.com', 'evilpush.apple.com.pe']) await denied(`dirección ${h}`, 'authenticated', ana, sub(h), [ana])
await denied('aviso 101', 'authenticated', ana, job, [ana, 100])
await denied('marcar enviado', 'authenticated', ana, `update push_jobs set sent_at = now()`)
for (const u of ['https://evil.com', 'javascript:alert(1)', '#//evil.com" onload="']) await denied(`enlace ${u}`, 'authenticated', ana, `update push_jobs set url = $1`, [u])

// 5. Reloj: llama solo si toca algo, toma cada aviso una vez y no manda los viejos.
await db.query('select private.push_tick()')
const { rows: calls } = await db.query('select headers from net.calls')
ok(calls.length === 1)
const secret = calls[0].headers['x-push-secret']
ok((await as('service_role', null, 'select push_ok($1) ok', [secret])).rows[0].ok === true)
ok((await as('service_role', null, 'select push_ok($1) ok', [''])).rows[0].ok === false)
const claim = async () => (await as('service_role', null, 'select * from push_claim(20)')).rows.length
ok((await claim()) === 2)
ok((await claim()) === 0, 'se tomó dos veces')
await db.query('select private.push_tick()')
ok((await db.query('select 1 from net.calls')).rows.length === 1, 'llamó sin nada que enviar')
// Guardarlo igual no lo repite; con otra hora, sí se envía.
const up = `insert into push_jobs (user_id, slot, at, title) values ($1, 1, $2, 'Pecho') on conflict (user_id, slot) do update set user_id = excluded.user_id, slot = excluded.slot, at = excluded.at, title = excluded.title`
const { rows: [{ at }] } = await db.query('select at::text from push_jobs where user_id = $1', [ana])
await as('authenticated', ana, up, [ana, at])
ok((await claim()) === 0)
await as('authenticated', ana, up, [ana, new Date(Date.now() + 9000).toISOString()])
ok((await claim()) === 1)
await as('authenticated', ana, up, [ana, new Date(Date.now() - 600_000).toISOString()])
ok((await claim()) === 0, 'mandó uno de hace 10 min')
// Entrega fallida: la función lo devuelve y sale en la siguiente vuelta. Un descanso de hace 1 min ya no sirve; un evento, sí.
const late = new Date(Date.now() - 60_000).toISOString()
await as('authenticated', ana, up, [ana, late])
ok((await claim()) === 1)
await as('service_role', null, 'update push_jobs set sent_at = null where user_id = $1', [ana])
ok((await claim()) === 1)
await as('authenticated', ana, up.replace('$1, 1,', '$1, 0,'), [ana, late])
ok((await claim()) === 0, 'mandó un descanso viejo')

// 6. Borrar la cuenta exige haberse identificado hace poco y se lleva todo, solo lo suyo.
await denied('borrar con sesión vieja', 'authenticated', ana, 'select delete_my_account()')
await db.transaction(async (tx) => {
  await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: ana, amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }] })])
  await tx.exec('set local role authenticated; select public.delete_my_account()')
})
for (const t of ['records', 'consents', 'push_subs', 'push_jobs', 'calendar_feeds']) {
  const { rows } = await db.query(`select distinct user_id from ${t}`)
  ok(rows.length === 1 && rows[0].user_id === beto, `${t}: el borrado no fue exacto`)
}
console.log(`ok: ${n} comprobaciones en ${tables.length} tablas`)
