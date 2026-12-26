// Cuenta completa contra un Supabase simulado (nunca el real): entrar, aceptar, recuperar la contraseña y borrar la cuenta.
// Compila la versión con nube, así que también comprueba que la política de contenido deja hablar con ella.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium, webkit } from '@playwright/test'
import { build, preview } from 'vite'

const outDir = '.playwright-mcp/dist-nube'
Object.assign(process.env, { VITE_SUPABASE_URL: 'https://nube.prueba', VITE_SUPABASE_PUBLISHABLE_KEY: 'k' })
await build({ logLevel: 'error', build: { outDir, emptyOutDir: true } })
const site = await preview({ build: { outDir }, preview: { port: 4175, strictPort: true } })

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const jwt = (id) => `${b64({ alg: 'HS256' })}.${b64({ sub: id, exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated' })}.${b64('firma')}`
let providers = ['email']
const user = (id) => ({ id, email: `${id}@ejemplo.com`, aud: 'authenticated', app_metadata: { providers }, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' })
const sess = (id) => ({ access_token: jwt(id), refresh_token: 'r', token_type: 'bearer', expires_in: 3600, user: user(id) })
/** Avisos y Google Calendar, con el teléfono, el servidor de avisos y Google simulados. */
async function pushAndCalendar(br) {
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
  const jobs = new Map(), subs = [], consents = [], csp = [], google = new Map()
  let grant = false, calendars = 0, feed = null
  const googleUser = { ...user('ana'), app_metadata: { providers: ['google'] } }
  await ctx.route('https://nube.prueba/**', async (r) => {
    const q = r.request(), u = new URL(q.url()), p = u.pathname
    const send = (status, body) => r.fulfill({ status, headers: h, contentType: 'application/json', body: JSON.stringify(body) })
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: h })
    if (p.endsWith('/authorize')) {
      grant = (u.searchParams.get('scopes') ?? '').includes('calendar.app.created')
      return r.fulfill({ contentType: 'text/html', body: `<script>location.replace('http://localhost:4175/#access_token=${jwt('ana')}&refresh_token=r&expires_in=3600&token_type=bearer&provider_token=${grant ? 'permiso' : 'basico'}')</script>` })
    }
    if (p.endsWith('/user')) return send(200, googleUser)
    if (p.endsWith('/token')) return send(200, { ...sess('ana'), user: googleUser })
    if (p.endsWith('/send-push')) return send(200, { key: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM' })
    if (p.endsWith('/push_subs')) return q.method() === 'POST' ? (subs.push(JSON.parse(q.postData())), send(201, null)) : (subs.splice(0), send(200, null))
    if (p.endsWith('/push_jobs')) {
      if (q.method() === 'POST') for (const j of [JSON.parse(q.postData())].flat()) jobs.set(j.slot, j)
      else for (const slot of [...jobs.keys()]) if (u.searchParams.getAll('slot').every((f) => (f.startsWith('eq.') ? slot === +f.slice(3) : f.startsWith('gt.') ? slot > +f.slice(3) : slot < +f.slice(3)))) jobs.delete(slot)
      return send(201, null)
    }
    if (p.endsWith('/consents')) return q.method() === 'POST' ? (consents.push(...JSON.parse(q.postData())), send(201, null)) : send(200, consents.map(({ user_id, ...c }) => c))
    if (p.endsWith('/calendar_feeds')) {
      if (q.method() === 'POST') return (feed = { key: 'a'.repeat(64), ...JSON.parse(q.postData()) }), send(201, feed)
      if (q.method() === 'PATCH') return assert(u.searchParams.get('seen')?.startsWith('lte.')), Object.assign(feed, JSON.parse(q.postData())), send(200, null)
      if (q.method() === 'DELETE') return (feed = null), send(200, null)
      return send(200, feed ? [{ key: feed.key, tz: feed.tz }] : [])
    }
    return send(q.method() === 'POST' ? 201 : 200, q.method() === 'POST' ? null : [])
  })
  await ctx.route('https://www.googleapis.com/**', (r) => {
    const q = r.request(), p = new URL(q.url()).pathname, id = p.split('/events/')[1]
    const send = (status, body) => r.fulfill({ status, headers: h, contentType: 'application/json', body: JSON.stringify(body) })
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: h })
    if (q.headers().authorization !== 'Bearer permiso') return send(403, { error: { message: 'insufficient scopes' } })
    if (p.endsWith('/calendars')) return calendars++, send(200, { id: 'cal@group' })
    if (q.method() === 'DELETE') return google.delete(id), r.fulfill({ status: 204, headers: h })
    if (q.method() === 'GET') return send(200, { items: [...google].filter(([, e]) => e.extendedProperties?.private.app === 'smart-fitness').map(([id]) => ({ id })) })
    const ev = JSON.parse(q.postData())
    assert.match(id ?? ev.id, /^[0-9a-v]{5,}$/)
    if (!id && google.has(ev.id)) return send(409, {})
    google.set(id ?? ev.id, ev)
    return send(200, ev)
  })
  // Un teléfono que admite avisos y está sin preguntar.
  await ctx.addInitScript(() => {
    let sub = null
    const reg = { active: {}, waiting: null, addEventListener() {}, update: async () => {}, pushManager: { getSubscription: async () => sub, subscribe: async () => (sub = { endpoint: 'https://web.push.apple.com/x', unsubscribe: async () => ((sub = null), true), toJSON: () => ({ endpoint: 'https://web.push.apple.com/x', keys: { p256dh: 'p'.repeat(87), auth: 'a'.repeat(22) } }) }) } }
    const sw = Object.assign(new EventTarget(), { controller: null, ready: new Promise(() => {}), register: async () => reg, getRegistration: async () => reg })
    Object.defineProperty(navigator, 'serviceWorker', { value: sw, configurable: true })
    window.PushManager = class {}
    window.Notification = class { static get permission() { return localStorage.getItem('permiso') ?? 'default' } static async requestPermission() { localStorage.setItem('permiso', 'granted'); return 'granted' } }
  })
  const page = await ctx.newPage()
  page.on('console', (m) => /Content.Security|Refused/i.test(m.text()) && csp.push(m.text()))
  const until = async (what, f) => { for (let i = 0; i < 60; i++) { if (f()) return; await page.waitForTimeout(100) } assert.fail(what) }
  await page.goto('http://localhost:4175/')
  await page.getByRole('button', { name: 'Continuar con Google' }).click()
  await page.getByLabel(/Acepto los términos/).check()
  await page.getByLabel(/Acepto la política/).check()
  await page.getByRole('button', { name: 'Aceptar y continuar' }).click()
  await page.getByRole('button', { name: 'Omitir' }).click()
  // Una semana de entrenos en la agenda
  await page.goto('http://localhost:4175/#/entrenar/programa')
  await page.getByRole('button', { name: 'Añadir las 5 rutinas' }).click()
  await page.getByRole('button', { name: 'Guardar mi semana' }).click()
  await page.getByText('Semana guardada').waitFor()
  assert.equal(jobs.size, 0, 'sin activar los avisos no sube nada')

  await page.goto('http://localhost:4175/#/ajustes/avisos')
  await page.getByRole('button', { name: 'Activar avisos' }).click()
  await page.getByText('Avisos activados en este teléfono.').waitFor()
  await until('avisos subidos', () => [...jobs.values()].some((j) => j.title === 'Pechito'))
  assert.equal(subs.length, 1)
  assert([...jobs.values()].every((j) => Date.parse(j.at) > Date.now() && j.user_id === 'ana'))
  const all = jobs.size
  await page.screenshot({ path: `.playwright-mcp/e2e-shots/avisos-${br.browserType().name()}.png` })
  csp.splice(0) // en WebKit, la propia captura inyecta un estilo
  await page.getByLabel('Comidas sin anotar').click()
  await until('al quitar un tipo, bajan', () => jobs.size < all && ![...jobs.values()].some((j) => /Anotaste/.test(j.title)))
  await page.getByRole('button', { name: 'Probar' }).click()
  await until('aviso de prueba', () => jobs.has(99))
  // El descanso sube al instante y se retira al saltarlo
  await page.goto('http://localhost:4175/#/entrenar')
  await page.getByText('Hacer otra rutina').click()
  await page.getByRole('button', { name: 'Iniciar Pechito' }).click()
  await page.getByRole('button', { name: 'Marcar serie 1 como hecha' }).click()
  await until('descanso', () => jobs.has(0))
  assert(Math.abs(Date.parse(jobs.get(0).at) - Date.now() - 120_000) < 10_000, 'a la hora exacta en que acaba el descanso')
  assert([...jobs.values()].some((j) => /Terminaste/.test(j.title)) || (await page.waitForTimeout(2500), [...jobs.values()].some((j) => /Terminaste/.test(j.title))), 'aviso de entreno olvidado')
  await page.getByRole('button', { name: 'Saltar' }).click()
  await until('saltar lo retira', () => !jobs.has(0))
  await page.goto('http://localhost:4175/#/ajustes/avisos')
  await page.getByRole('button', { name: 'Apagar' }).click()
  await until('apagar borra el teléfono', () => subs.length === 0)

  // Google Calendar: va por el permiso, vuelve sola a la agenda y termina
  await page.goto('http://localhost:4175/#/agenda')
  await page.getByRole('button', { name: 'Google Calendar y otros calendarios' }).click()
  await page.getByRole('button', { name: 'Enviar a Google Calendar' }).click()
  await page.getByText('Listo: 5 eventos en Google Calendar.').waitFor()
  assert(grant && google.size === 5 && calendars === 1)
  google.set('0sobra', { extendedProperties: { private: { app: 'smart-fitness' } } })
  google.set('0cita', { summary: 'Dentista, puesta a mano' })
  await page.getByRole('button', { name: 'Actualizar Google Calendar' }).click()
  await until('repetir no duplica y quita lo que sobra', () => !google.has('0sobra'))
  assert(google.delete('0cita'), 'no borra lo que la persona puso a mano')
  assert(google.size === 5 && calendars === 1)
  // Enlace para suscribirse: se crea con la agenda, se actualiza solo al cambiarla y se desactiva
  await page.getByRole('button', { name: 'Crear mi enlace' }).click()
  assert.equal(await page.getByRole('link', { name: 'Añadir al calendario del iPhone' }).getAttribute('href'), `webcal://nube.prueba/functions/v1/calendar/${'a'.repeat(64)}.ics`)
  assert.equal(feed.ics.match(/BEGIN:VEVENT/g).length, 5)
  assert.equal(feed.user_id, 'ana')
  await page.screenshot({ path: `.playwright-mcp/e2e-shots/enlace-${br.browserType().name()}.png` })
  csp.splice(0)
  await page.goto('http://localhost:4175/#/agenda/evento/nuevo')
  await page.getByLabel('Título').fill('Clase nueva')
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await until('el cambio llega solo al enlace', () => feed.ics.includes('SUMMARY:Clase nueva'))
  await page.goto('http://localhost:4175/#/agenda')
  await page.getByRole('button', { name: 'Google Calendar y otros calendarios' }).click()
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Desactivar enlace' }).click()
  await page.getByRole('button', { name: 'Crear mi enlace' }).waitFor()
  assert.equal(feed, null)
  assert.deepEqual(csp, [])
  await ctx.close()
}

for (const type of [chromium, webkit]) {
  const br = await type.launch()
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  providers = ['email']
  const calls = [], consents = [], csp = []
  let failOthers = true
  const answer = async (r) => {
    const q = r.request(), u = new URL(q.url()), p = u.pathname, h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
    const send = (status, body) => r.fulfill({ status, headers: h, contentType: 'application/json', body: JSON.stringify(body) })
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: h })
    calls.push(`${q.method()} ${p}${u.searchParams.get('scope') ? ' ' + u.searchParams.get('scope') : ''}`)
    if (p.endsWith('/token')) return JSON.parse(q.postData()).password === 'mala' ? send(400, { code: 'invalid_credentials', message: 'Invalid login credentials' }) : send(200, sess('ana'))
    if (p.endsWith('/user')) return send(200, user('ana'))
    if (p.endsWith('/logout')) return u.searchParams.get('scope') === 'others' && failOthers ? ((failOthers = false), send(500, { message: 'x' })) : r.fulfill({ status: 204, headers: h })
    if (p.endsWith('/consents')) return q.method() === 'POST' ? (consents.push(...JSON.parse(q.postData())), send(201, null)) : send(200, consents.map(({ user_id, ...c }) => c))
    if (p.endsWith('/records')) return q.method() === 'POST' ? send(201, null) : send(200, [{ tbl: 'foods', id: 'nube', data: { id: 'nube', name: 'Papa', kcal: 80, protein_g: 2, carbs_g: 17, fat_g: 0, source: 'personal', createdAt: '' }, updated_at: '2026-01-01T00:00:00Z' }])
    return send(200, null)
  }
  await ctx.route('https://nube.prueba/**', answer)
  const page = await ctx.newPage()
  page.on('console', (m) => /Content.Security|Refused/i.test(m.text()) && csp.push(m.text()))
  let notice = ''
  page.on('dialog', (d) => ((notice = d.message()), d.accept()))
  const go = async (hash = '') => (await page.goto('about:blank'), await page.goto('http://localhost:4175/' + hash))
  await go()
  await page.getByRole('button', { name: 'Ya tengo cuenta' }).click()
  await page.getByLabel('Correo').fill('ana@ejemplo.com')
  await page.getByLabel('Contraseña').fill('mala')
  await page.getByLabel(/Acepto los términos/).check()
  await page.getByLabel(/Acepto la política/).check()
  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
  await page.getByText('Correo o contraseña incorrectos.').waitFor()
  assert.equal(await page.evaluate(() => localStorage.getItem('sf-consents')), null, 'un intento fallido no acepta')
  await page.getByLabel('Contraseña').fill('buena-clave-1')
  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
  await page.getByRole('heading', { name: '¿Cuál es tu objetivo?' }).waitFor()
  await page.waitForTimeout(800)
  assert.deepEqual(consents.map((c) => [c.doc, c.user_id]), [['terminos', 'ana'], ['privacidad', 'ana']])
  assert(calls.indexOf('POST /rest/v1/consents') < calls.findIndex((c) => c.endsWith('/records')), 'la aceptación va antes que los datos')
  assert(!csp.length)
  // quien no acepta puede entrar, y la app le pide decidir antes de seguir
  const other = await (await br.newContext({ serviceWorkers: 'block' })).newPage()
  const saved = consents.splice(0)
  await other.context().route('https://nube.prueba/**', (r) => answer(r))
  await other.goto('http://localhost:4175/')
  await other.getByRole('button', { name: 'Ya tengo cuenta' }).click()
  await other.getByLabel('Correo').fill('ana@ejemplo.com')
  await other.getByLabel('Contraseña').fill('buena-clave-1')
  await other.getByRole('button', { name: 'Iniciar sesión' }).click()
  await other.getByText('No quiero aceptar').click()
  const [file] = await Promise.all([other.waitForEvent('download'), other.getByRole('button', { name: 'Descargar mis datos' }).click()])
  assert.deepEqual(JSON.parse(await readFile(await file.path(), 'utf8')).foods.map((f) => f.id), ['nube'])
  assert.equal(consents.length, 0)
  consents.push(...saved)
  await other.context().close()
  // recuperar contraseña
  await go(`#access_token=${jwt('ana')}&refresh_token=r&expires_in=3600&token_type=bearer&type=recovery`)
  await page.getByRole('heading', { name: 'Elige una contraseña nueva' }).waitFor()
  await page.reload()
  await page.getByRole('heading', { name: 'Elige una contraseña nueva' }).waitFor()
  await page.getByLabel('Contraseña nueva').fill('otra-clave-larga')
  await page.getByRole('button', { name: 'Guardar contraseña' }).click()
  await page.getByRole('button', { name: 'Reintentar el cierre' }).click()
  await page.getByRole('heading', { name: '¿Cuál es tu objetivo?' }).waitFor()
  assert.equal(calls.filter((c) => c === 'PUT /auth/v1/user').length, 1, 'reintentar el cierre no cambia otra vez la contraseña')
  // enlace vencido con sesión abierta
  await go('#error=access_denied&error_code=otp_expired&error_description=x&type=recovery')
  await page.getByRole('heading', { name: '¿Cuál es tu objetivo?' }).waitFor()
  assert.match(notice, /venció/)
  await page.getByRole('button', { name: 'Omitir' }).click()
  await page.goto('http://localhost:4175/#/ajustes/privacidad')
  await page.getByText('Borrar mi cuenta y mis datos').click()
  await page.getByLabel(/Tu contraseña/).fill('mala')
  await page.getByRole('button', { name: 'Borrar para siempre' }).click()
  await page.getByText('Correo o contraseña incorrectos.').waitFor()
  assert(!calls.some((c) => c.includes('delete_my_account')), 'con la contraseña mal no se borra')
  await page.getByLabel(/Tu contraseña/).fill('buena-clave-1')
  await page.getByRole('button', { name: 'Borrar para siempre' }).click()
  await page.getByRole('heading', { name: 'Bienvenido a Smart Fitness' }).waitFor()
  assert(calls.some((c) => c.includes('delete_my_account')))
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), [], 'no queda nada en el dispositivo')
  // entrar con Google (simulado) y borrar la cuenta sin contraseña
  await ctx.route('https://nube.prueba/auth/v1/authorize**', (r) =>
    r.fulfill({ contentType: 'text/html', body: `<script>location.replace('http://localhost:4175/#access_token=${jwt('ana')}&refresh_token=r&expires_in=3600&token_type=bearer')</script>` }))
  providers = ['google']
  consents.length = 0
  await page.getByRole('button', { name: 'Continuar con Google' }).click()
  await page.getByRole('heading', { name: 'Antes de seguir' }).waitFor()
  const before = calls.filter((c) => c.includes('/token')).length
  await page.getByText('Borrar mi cuenta y mis datos').click()
  assert.equal(await page.getByLabel(/Tu contraseña/).count(), 0, 'a una cuenta de Google no se le pide contraseña')
  await page.getByRole('button', { name: 'Borrar para siempre' }).click()
  await page.getByRole('heading', { name: 'Bienvenido a Smart Fitness' }).waitFor()
  assert.equal(calls.filter((c) => c.includes('delete_my_account')).length, 2)
  assert.equal(calls.filter((c) => c.includes('/token')).length, before, 'no se intenta entrar con contraseña')
  assert.deepEqual(csp, [])
  await ctx.close()
  await pushAndCalendar(br)
  console.log('ok', type.name())
  await br.close()
}
await site.close()
process.exit(0)
