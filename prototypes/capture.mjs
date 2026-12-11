// Capturas y recorrido real de los prototipos: node prototypes/capture.mjs (con `npx vite --port 5199` corriendo)
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const base = process.env.BASE ?? 'http://localhost:5199/prototypes/'
const dir = '.playwright-mcp/prototipos'
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'chromium' })
const states = { hoy: '?v=hoy', mas: '?v=hoy&sheet=1', camara: '?v=camara', revisar: '?v=camara&c=revisar', sesion: '?v=sesion', descanso: '?v=sesion&rest=1' }
let bad = 0
for (const p of ['a', 'b'])
  for (const [scheme, width] of [['light', 390], ['dark', 390], ['light', 320], ['dark', 430]]) {
    const ctx = await browser.newContext({ viewport: { width, height: width === 320 ? 640 : 844 }, deviceScaleFactor: 2, colorScheme: scheme, hasTouch: true })
    const page = await ctx.newPage()
    page.on('pageerror', (e) => (bad++, console.log('ERROR', p, e.message)))
    for (const [n, q] of Object.entries(states)) {
      await page.goto(`${base}${p}.html${q}`)
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(700)
      // Nada se sale por los lados (salvo el plato, que va recortado a propósito).
      const out = await page.evaluate(() => [...document.querySelectorAll('#app button, #app h1, #app b, #app p')].filter((e) => { const r = e.getBoundingClientRect(); const a = document.getElementById('app').getBoundingClientRect(); return r.width && (r.right > a.right + 1 || r.left < a.left - 4) }).map((e) => e.textContent.trim().slice(0, 30)))
      if (out.length) (bad++, console.log('DESBORDE', p, n, width, out))
      await page.screenshot({ path: `${dir}/${p}-${n}-${width}-${scheme}.png` })
    }
    await ctx.close()
  }
// Recorrido: foto → corregir → guardar → Hoy cambia → deshacer; serie → descanso → Hoy conserva el reloj.
for (const p of ['a', 'b']) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, recordVideo: { dir, size: { width: 390, height: 844 } }, colorScheme: p === 'a' ? 'dark' : 'light' })
  const page = await ctx.newPage()
  const t = (a) => page.locator(`[data-a="${a}"]`).last().click({ timeout: 5000 }) // last: lo de encima (la hoja)
  const eq = (name, ok) => (ok ? console.log('ok', p, name) : (bad++, console.log('FALLA', p, name)))
  await page.goto(`${base}${p}.html`)
  await page.waitForTimeout(900)
  const kcal = () => page.locator('[data-k=kcal]').textContent()
  const before = await kcal()
  await t('mas'); await page.waitForTimeout(600)
  await t('ir:camara'); await page.waitForTimeout(700)
  await t('foto'); await page.waitForTimeout(1900)
  await t('gr:0:10'); await t('gr:0:10'); await page.waitForTimeout(700)
  await t('guardar'); await page.waitForTimeout(1200)
  const after = await kcal()
  eq('guardar comida baja lo restante', before !== after)
  await t('deshacer'); await page.waitForTimeout(800)
  eq('deshacer lo restaura', (await kcal()) === before)
  await t('ir:sesion'); await page.waitForTimeout(700)
  await t('serie:0'); await page.waitForTimeout(1600)
  await t('suma:30'); await page.waitForTimeout(400)
  eq('+30 s suma', /^3:2/.test(await page.locator('[data-t=rest]').first().textContent()))
  await t('pausa'); const x = await page.locator('[data-t=rest]').first().textContent(); await page.waitForTimeout(1300)
  eq('la pausa detiene el reloj', x === (await page.locator('[data-t=rest]').first().textContent()))
  await t('pausa'); await t('ir:hoy'); await page.waitForTimeout(1000)
  eq('el descanso sigue visible en Hoy', await page.locator('.mini [data-t=rest]').isVisible())
  const v = page.video()
  await ctx.close()
  await v.saveAs(`${dir}/recorrido-${p}.webm`)
}
await browser.close()
console.log(bad ? `${bad} problemas` : 'todo ok')
process.exit(bad ? 1 : 0)
