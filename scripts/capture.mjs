// Capturas de la app real con datos DEMO (nunca toca la nube). Uso: node scripts/capture.mjs <carpeta> [ancho] [claro|oscuro] [chromium|webkit]
// Requiere la app compilada sin nube y servida: ver docs/audit/BASELINE.md.
import { chromium, webkit } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const [out = 'actual', width = '390', theme = 'claro', engine = 'chromium'] = process.argv.slice(2)
const dir = `.playwright-mcp/${out}`
mkdirSync(dir, { recursive: true })
const base = process.env.BASE ?? 'http://localhost:4174/'
const browser = engine === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chromium' })
const page = await browser.newPage({ viewport: { width: +width, height: +width > 700 ? 900 : 844 }, deviceScaleFactor: 2, colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-PE', timezoneId: 'America/Lima', hasTouch: +width < 800 })
const errors = []
// Siempre a media tarde: así la línea del día tiene pasado, presente y futuro.
await page.clock.install({ time: new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' }) + 'T17:50:00-05:00') })
page.on('pageerror', (e) => errors.push(String(e)))
await page.addInitScript(() => localStorage.getItem('sf-consents') || localStorage.setItem('sf-consents', JSON.stringify(['terminos', 'privacidad', 'ia'].map((doc) => ({ id: crypto.randomUUID(), doc, version: doc === 'privacidad' ? '2026-12-24' : '2026-12-11', action: 'acepta', how: 'demo', accepted_at: new Date().toISOString() })))))
await page.goto(base)
await page.waitForTimeout(800)
await page.evaluate(async (sinSesion) => {
  const day = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }
  const open = indexedDB.open('smart-fitness')
  const db = await new Promise((r, j) => { open.onsuccess = () => r(open.result); open.onerror = () => j(open.error) })
  const put = (t, rows) => new Promise((r, j) => { const tx = db.transaction(t, 'readwrite'); rows.forEach((x) => tx.objectStore(t).put(x)); tx.oncomplete = r; tx.onerror = () => j(tx.error) })
  const id = () => crypto.randomUUID()
  await put('goals', [{ validFrom: day(60), kcal: 2500, protein_g: 140, carbs_g: 320, fat_g: 75, water_ml: 2500, swing: 200 }])
  const food = (fid, name, kcal, p, c, f, servingG) => ({ id: fid, name, kcal, protein_g: p, carbs_g: c, fat_g: f, source: servingG ? 'receta' : 'personal', servingG, createdAt: '' })
  await put('foods', [food('avena', 'Avena con plátano', 128, 4.4, 21, 2.8), food('huevos', 'Huevos revueltos', 158, 12.5, 1.7, 10.8), food('acp', 'Arroz con pollo', 160, 9.8, 18, 5.1, 430), food('lomo', 'Lomo saltado', 186, 10.7, 19, 6.7), food('quinua', 'Pollo con quinua', 163, 12.6, 15.8, 4.2), food('palta', 'Palta', 160, 2, 8.5, 14.7), food('yogur', 'Yogur griego natural', 73, 10, 3.9, 1.9)])
  const meal = (d, mealType, foodName, grams, kcal, p, c, f, time, foodId = 'demo') => ({ time, id: id(), localDate: day(d), mealType, foodId, foodName, grams, kcal, protein_g: p, carbs_g: c, fat_g: f, createdAt: new Date().toISOString() })
  const meals = [meal(0, 'desayuno', 'Avena con plátano', 320, 410, 14, 68, 9, '07:40', 'avena'), meal(0, 'desayuno', 'Huevos revueltos', 120, 190, 15, 2, 13, '07:40', 'huevos'), meal(0, 'almuerzo', 'Arroz con pollo', 430, 690, 42, 78, 22, '13:10', 'acp')]
  for (let d = 1; d < 28; d++) meals.push(meal(d, 'almuerzo', 'Lomo saltado', 780, 1680 + d * 9, 45, 80, 28, '13:20', 'lomo'), meal(d, 'cena', 'Pollo con quinua', 380, 620, 48, 60, 16, '20:30', 'quinua'))
  await put('mealItems', meals)
  await put('waterLogs', [0, 1, 2].map(() => ({ id: id(), localDate: day(0), ml: 250, recordedAt: new Date().toISOString() })))
  const ex = [['ex-press-banca', 'Press de banca', 60, 2.5], ['ex-press-inclinado-manc', 'Press inclinado con mancuernas', 22, 2], ['ex-press-militar', 'Press militar', 35, 2.5], ['ex-elev-laterales', 'Elevaciones laterales', 9, 1], ['ex-triceps-polea', 'Extensión de tríceps en polea', 30, 5]]
  const plan = (e) => ({ exerciseId: e[0], sets: 3, repMin: 8, repMax: 12, restSec: 180, targetRir: 2 })
  await put('routines', [{ id: 'r-push', name: 'Empuje', items: ex.map(plan), updatedAt: '' }, { id: 'r-pull', name: 'Tirón', items: [plan(['ex-jalon-pecho']), plan(['ex-remo-barra']), plan(['ex-curl-barra'])], updatedAt: '' }, { id: 'r-leg', name: 'Pierna', items: [plan(['ex-sentadilla']), plan(['ex-peso-muerto-rumano']), plan(['ex-pantorrilla'])], updatedAt: '' }])
  const ses = (d, rid, name, list, extra = {}) => { const s = new Date(Date.now() - d * 864e5 - 48 * 6e4); return { id: id(), routineId: rid, name, localDate: day(d), startedAt: s.toISOString(), endedAt: new Date(+s + 72 * 6e4).toISOString(), status: 'terminada', restEndAt: null, items: list.map((e, k) => ({ ...plan(e), name: e[1], incrementKg: e[3], workSets: [0, 1, 2].map((n) => ({ type: 'efectiva', weightKg: e[2] - Math.floor(d / 7) * e[3], reps: 11 - n, rir: 2, completedAt: s.toISOString() })) })), ...extra } }
  const pull = [['ex-jalon-pecho', 'Jalón al pecho', 55, 5], ['ex-remo-barra', 'Remo con barra', 50, 2.5], ['ex-curl-barra', 'Curl con barra', 25, 2.5]]
  const leg = [['ex-sentadilla', 'Sentadilla', 80, 5], ['ex-peso-muerto-rumano', 'Peso muerto rumano', 70, 5], ['ex-pantorrilla', 'Elevación de pantorrillas', 60, 5]]
  const list = []
  for (let w = 0; w < 8; w++) list.push(ses(w * 7 + 7, 'r-push', 'Empuje', ex), ses(w * 7 + 3, 'r-pull', 'Tirón', pull), ses(w * 7 + 1, 'r-leg', 'Pierna', leg))
  const act = ses(0, 'r-push', 'Empuje', ex, { status: 'activa', endedAt: null, restEndAt: Date.now() + 128000 })
  act.items.forEach((it, k) => it.workSets.forEach((s, n) => { if (k > 0 || n > 1) { s.completedAt = null; s.rir = null } }))
  await put('sessions', sinSesion ? list : [...list, act])
  const ev = (title, type, start, end, routineId = null, mealType = null) => ({ id: id(), title, type, start, end, startDate: day(30), endDate: null, weekdays: [0, 1, 2, 3, 4, 5, 6], routineId, mealType, overrides: {}, createdAt: '' })
  await put('events', [ev('Trabajo', 'trabajo', '09:00', '17:30'), ev('Merienda', 'comida', '17:45', '18:00', null, 'snack'), { ...ev('Gym · Empuje', 'gym', '18:30', '20:30', 'r-push'), weekdays: [0, 1, 3, 5, 6].map((n) => (n + (new Date().getDay() + 6)) % 7) }, ev('Cena', 'comida', '21:00', '21:30', null, 'cena')])
  await put('bodyMetrics', Array.from({ length: 12 }, (_, k) => ({ id: id(), localDate: day(k * 3), weightKg: 72.4 - k * 0.12 + (k % 3) * 0.25, waistCm: null, recordedAt: new Date().toISOString() })))
  await put('profile', [{ id: 'me', objective: 'perder', c: 5, age: 30, heightCm: 176, weightKg: 72, activity: 1.55, updatedAt: '' }])
  db.close()
}, !!process.env.SIN_SESION)
await page.reload()
await page.waitForTimeout(700)
// Con la ventana del alto del contenido, lo pegado abajo sale una sola vez y en su sitio.
async function shot(name) {
  const { width: w, height: h } = page.viewportSize()
  if (!process.env.FOLD) await page.setViewportSize({ width: w, height: Math.max(h, await page.evaluate(() => document.documentElement.scrollHeight)) })
  await page.waitForTimeout(150)
  await page.screenshot({ path: `${dir}/${name}-${width}-${theme}-${engine}.png` })
  await page.setViewportSize({ width: w, height: h })
}
const routes = (process.env.ROUTES ?? 'hoy=/,nutricion=/nutricion,agregar=/nutricion/agregar?comida=cena,entrenar=/entrenar,sesion=/entrenar/sesion,rutina=/entrenar/rutina/r-push,ejercicios=/entrenar/ejercicios,ejercicio=/entrenar/ejercicio/ex-press-banca,agenda=/agenda,evento=/agenda/evento/nuevo,progreso=/progreso,plan=/plan,ajustes=/ajustes').split(',')
for (const r of routes) {
  // `nombre=/ruta>Botón>Botón`: después de abrir la ruta toca esos botones o enlaces.
  const [name, rest] = r.split(/=(.*)/s)
  const [path, ...taps] = rest.split('>')
  await page.goto(`${base}#${path}`)
  await page.waitForTimeout(900)
  for (const t of taps) (await page.getByRole('button', { name: t }).or(page.getByRole('link', { name: t })).first().click(), await page.waitForTimeout(600))
  const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  await shot(name)
  if (await page.getByText('Página no encontrada').isVisible()) errors.push(`${name}: la ruta ${path} no existe`)
  if (taps.length) await page.reload() // cierra las hojas abiertas
  console.log(name, over > 0 ? `DESBORDE ${over}px` : 'ok')
}
// Recorridos: registrar un plato, entrenar y cerrar la sesión.
if (!process.env.ROUTES) {
  const tap = (role, name) => page.getByRole(role, { name }).first().click()
  process.env.FOLD = '1'
  await page.goto(`${base}#/`)
  await tap('button', 'Registrar')
  await page.waitForTimeout(450)
  await shot('flujo1-registrar')
  await tap('link', 'Buscar')
  await tap('button', /Poner Yogur griego/)
  await tap('button', /Poner Palta/)
  await shot('flujo2-buscar')
  await page.getByRole('button', { name: /2 alimentos/ }).click()
  await shot('flujo3-plato')
  await tap('button', /^Guardar /)
  await page.waitForTimeout(500)
  await shot('flujo4-guardado')
  await page.goto(`${base}#/entrenar`)
  if (process.env.SIN_SESION) await tap('button', 'Iniciar Empuje')
  else await tap('link', 'Continuar')
  await page.waitForTimeout(500)
  if (!process.env.SIN_SESION) await tap('button', 'Saltar')
  await page.waitForTimeout(400)
  await shot('flujo5-serie')
  await tap('button', /^Opciones de/)
  await page.waitForTimeout(450)
  await shot('flujo6-opciones')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /^Serie . hecha/ }).click()
  await page.waitForTimeout(400)
  await shot('flujo7-descanso')
  await tap('button', 'Saltar')
  await tap('button', 'Press militar')
  await tap('button', /^Añadir calentamiento/)
  await page.waitForTimeout(400)
  await shot('flujo7b-calentamiento')
  await tap('button', 'Terminar sesión')
  await page.waitForTimeout(400)
  await tap('button', 'Terminar sin ellas')
  await page.waitForTimeout(500)
  await shot('flujo8-resumen')
  await tap('button', 'Compartir')
  await page.locator('.tarjeta img').waitFor()
  await page.waitForTimeout(500)
  await shot('flujo8b-compartir')
  await page.keyboard.press('Escape')
  delete process.env.FOLD
  await page.goto(`${base}#/progreso?ver=entreno`)
  await tap('button', 'Recuperación')
  await page.waitForTimeout(300)
  await shot('flujo8c-recuperacion')
  await page.goto(`${base}#/plan`)
  await tap('button', 'Semana')
  await shot('flujo9-semana')
  await tap('button', 'Compras')
  await tap('checkbox', 'Huevo entero')
  await shot('flujo10-compras')
  await page.goto(`${base}#/agenda`)
  const d = await page.evaluate(() => new Date().toLocaleDateString('en-CA').replaceAll('-', ''))
  const ev = (uid, title, rest) => `BEGIN:VEVENT\nUID:${uid}\nSUMMARY:${title}\n${rest}\nEND:VEVENT\n`
  await page.getByRole('button', { name: 'Google Calendar y otros calendarios' }).click()
  await page.getByLabel('Elegir archivo .ics').setInputFiles({ name: 'c.ics', mimeType: 'text/calendar', buffer: Buffer.from(`BEGIN:VCALENDAR\n${ev(1, 'Feriado', `DTSTART;VALUE=DATE:${d}`)}${ev(2, 'Clase de inglés', `DTSTART:${d}T073000\nDTEND:${d}T083000\nRRULE:FREQ=WEEKLY`)}${ev(3, 'Pago de tarjeta', `DTSTART:${d}T100000\nRRULE:FREQ=MONTHLY`)}END:VCALENDAR`) })
  await page.getByText('2 eventos nuevos.').waitFor()
  await shot('flujo11-importar')
  await tap('button', 'Añadir a mi agenda')
  await page.waitForTimeout(400)
  await shot('flujo12-importado')
  console.log('recorridos ok')
}
if (errors.length) (console.log('ERRORES', errors), (process.exitCode = 1))
await browser.close()
