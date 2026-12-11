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
page.on('pageerror', (e) => errors.push(String(e)))
await page.goto(base)
await page.waitForTimeout(800)
await page.evaluate(async () => {
  const day = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }
  const open = indexedDB.open('smart-fitness')
  const db = await new Promise((r, j) => { open.onsuccess = () => r(open.result); open.onerror = () => j(open.error) })
  const put = (t, rows) => new Promise((r, j) => { const tx = db.transaction(t, 'readwrite'); rows.forEach((x) => tx.objectStore(t).put(x)); tx.oncomplete = r; tx.onerror = () => j(tx.error) })
  const id = () => crypto.randomUUID()
  await put('goals', [{ validFrom: day(60), kcal: 2500, protein_g: 140, carbs_g: 320, fat_g: 75, water_ml: 2500 }])
  const meal = (d, mealType, foodName, grams, kcal, p, c, f) => ({ id: id(), localDate: day(d), mealType, foodId: 'demo', foodName, grams, kcal, protein_g: p, carbs_g: c, fat_g: f, createdAt: new Date().toISOString() })
  const meals = [meal(0, 'desayuno', 'Avena con plátano', 320, 410, 14, 68, 9), meal(0, 'desayuno', 'Huevos revueltos', 120, 190, 15, 2, 13), meal(0, 'almuerzo', 'Arroz con pollo', 430, 690, 42, 78, 22)]
  for (let d = 1; d < 14; d++) meals.push(meal(d, 'almuerzo', 'Lomo saltado', 420, 780 + d * 9, 45, 80, 28), meal(d, 'cena', 'Pollo con quinua', 380, 620, 48, 60, 16))
  await put('mealItems', meals)
  await put('waterLogs', [0, 1, 2].map(() => ({ id: id(), localDate: day(0), ml: 250, recordedAt: new Date().toISOString() })))
  const ex = [['ex-press-banca', 'Press de banca', 60, 2.5], ['ex-press-inclinado-manc', 'Press inclinado con mancuernas', 22, 2], ['ex-press-militar', 'Press militar', 35, 2.5], ['ex-elev-laterales', 'Elevaciones laterales', 9, 1], ['ex-triceps-polea', 'Extensión de tríceps en polea', 30, 5]]
  const plan = (e) => ({ exerciseId: e[0], sets: 3, repMin: 8, repMax: 12, restSec: 180, targetRir: 2 })
  await put('routines', [{ id: 'r-push', name: 'Empuje', items: ex.map(plan), updatedAt: '' }, { id: 'r-pull', name: 'Tirón', items: [plan(['ex-jalon-pecho']), plan(['ex-remo-barra']), plan(['ex-curl-barra'])], updatedAt: '' }, { id: 'r-leg', name: 'Pierna', items: [plan(['ex-sentadilla']), plan(['ex-peso-muerto-rumano']), plan(['ex-pantorrilla'])], updatedAt: '' }])
  const ses = (d, rid, name, list, extra = {}) => { const s = new Date(Date.now() - d * 864e5 - 48 * 6e4); return { id: id(), routineId: rid, name, localDate: day(d), startedAt: s.toISOString(), endedAt: new Date(+s + 72 * 6e4).toISOString(), status: 'terminada', restEndAt: null, items: list.map((e, k) => ({ ...plan(e), name: e[1], incrementKg: e[3], workSets: [0, 1, 2].map((n) => ({ type: 'efectiva', weightKg: e[2] - Math.floor(d / 7) * e[3], reps: 11 - n, rir: 2, completedAt: s.toISOString() })) })), ...extra } }
  const pull = [['ex-jalon-pecho', 'Jalón al pecho', 55, 5], ['ex-remo-barra', 'Remo con barra', 50, 2.5], ['ex-curl-barra', 'Curl con barra', 25, 2.5]]
  const leg = [['ex-sentadilla', 'Sentadilla', 80, 5], ['ex-peso-muerto-rumano', 'Peso muerto rumano', 70, 5], ['ex-pantorrilla', 'Elevación de pantorrillas', 60, 5]]
  const list = []
  for (let w = 0; w < 6; w++) list.push(ses(w * 7 + 7, 'r-push', 'Empuje', ex), ses(w * 7 + 3, 'r-pull', 'Tirón', pull), ses(w * 7 + 1, 'r-leg', 'Pierna', leg))
  const act = ses(0, 'r-push', 'Empuje', ex, { status: 'activa', endedAt: null, restEndAt: Date.now() + 128000 })
  act.items.forEach((it, k) => it.workSets.forEach((s, n) => { if (k > 0 || n > 1) { s.completedAt = null; s.rir = null } }))
  await put('sessions', [...list, act])
  const ev = (title, type, start, end, routineId = null, mealType = null) => ({ id: id(), title, type, start, end, startDate: day(30), endDate: null, weekdays: [0, 1, 2, 3, 4, 5, 6], routineId, mealType, overrides: {}, createdAt: '' })
  await put('events', [ev('Trabajo', 'trabajo', '09:00', '17:30'), ev('Merienda', 'comida', '17:45', '18:00', null, 'snack'), ev('Gym · Empuje', 'gym', '18:30', '20:30', 'r-push'), ev('Cena', 'comida', '21:00', '21:30', null, 'cena')])
  await put('bodyMetrics', Array.from({ length: 12 }, (_, k) => ({ id: id(), localDate: day(k * 3), weightKg: 72.4 - k * 0.12 + (k % 3) * 0.25, waistCm: null, recordedAt: new Date().toISOString() })))
  db.close()
})
await page.reload()
await page.waitForTimeout(700)
const routes = (process.env.ROUTES ?? 'hoy=/,nutricion=/nutricion,agregar=/nutricion/agregar?comida=cena,entrenar=/entrenar,sesion=/entrenar/sesion,rutina=/entrenar/rutina/r-push,ejercicios=/entrenar/ejercicios,ejercicio=/entrenar/ejercicio/ex-press-banca,agenda=/agenda,evento=/agenda/evento/nuevo,progreso=/progreso,plan=/plan,ajustes=/ajustes').split(',')
for (const r of routes) {
  const [name, path] = r.split(/=(.*)/s)
  await page.goto(`${base}#${path}`)
  await page.waitForTimeout(900)
  const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  await page.screenshot({ path: `${dir}/${name}-${width}-${theme}-${engine}.png`, fullPage: !process.env.FOLD })
  if (await page.getByText('Página no encontrada').isVisible()) errors.push(`${name}: la ruta ${path} no existe`)
  console.log(name, over > 0 ? `DESBORDE ${over}px` : 'ok')
}
if (errors.length) (console.log('ERRORES', errors), (process.exitCode = 1))
await browser.close()
