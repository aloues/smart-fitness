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
  await page.goto('http://localhost:4175/#/ajustes')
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
  console.log('ok', type.name())
  await br.close()
}
await site.close()
process.exit(0)
