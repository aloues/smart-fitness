// Recorre la app en Safari de verdad dentro del simulador de iPhone de Apple. Solo corre en macOS (ver .github/workflows/iphone.yml).
// Habla con safaridriver por WebDriver, sin dependencias. Las capturas son de la pantalla completa del teléfono.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'

const [, , udid, site = 'http://localhost:4174/'] = process.argv
const out = 'iphone-shots/'
mkdirSync(out, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const simctl = (...a) => execFileSync('xcrun', ['simctl', ...a], { encoding: 'utf8' })

let base = 'http://localhost:4444'
async function wd(method, path, body) {
  const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(180_000) })
  const { value } = await r.json()
  if (!r.ok) throw new Error(`${path}: ${value?.error} ${value?.message}`)
  return value
}
// En un Mac compartido, Safari puede tardar minutos en abrirse por primera vez.
simctl('launch', udid, 'com.apple.mobilesafari')
let session
for (let i = 1; !session; i++) {
  await sleep(20_000)
  try {
    session = await wd('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'Safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceUDID': udid } } })
  } catch (e) {
    if (i === 4) throw e
    console.log(`intento ${i}: ${e.message}`)
  }
}
const { sessionId, capabilities } = session
base += `/session/${sessionId}`
console.log('Safari', capabilities.browserVersion, 'en iOS', capabilities['safari:platformVersion'], capabilities['safari:deviceName'])

const js = (script, ...args) => wd('POST', '/execute/sync', { script, args })
const KEY = 'element-6066-11e4-a52e-4f735466cecf'
/** Primer elemento visible cuyo nombre accesible coincide, como lo diría un lector de pantalla. */
const find = (name, tag = 'a,button,input,select,summary') =>
  js(
    `const [name, tag] = arguments, re = new RegExp(name)
     const label = (e) => (e.getAttribute('aria-label') || (e.labels && e.labels[0] && e.labels[0].innerText) || e.innerText || e.placeholder || '').trim()
     return [...document.querySelectorAll(tag)].find((e) => re.test(label(e)) && (e.getClientRects().length || e.type === 'checkbox')) || null`,
    name, tag,
  )
async function until(what, f, ms = 30_000) {
  for (const end = Date.now() + ms; ; await sleep(150)) {
    const v = await f()
    if (v) return v
    if (Date.now() > end) {
      shot('fallo')
      assert.fail(`no apareció: ${what}\n${await js('return document.body.innerText.slice(0, 1500)')}`)
    }
  }
}
/** Toca con el dedo. Si Safari recibe el dedo pero no el clic (le pasa a safaridriver hasta en una página vacía), se completa y se cuenta. */
let helped = 0, taps = 0
async function press(el) {
  await js('window.clics = 0; if (!window.oye) { window.oye = true; addEventListener("click", () => window.clics++, true) }')
  await wd('POST', `/element/${el[KEY]}/click`, {})
  taps++
  for (let i = 0; i < 8; i++) {
    if (await js('return window.clics')) return true
    await sleep(200)
  }
  await js('arguments[0].click()', el)
  helped++
  return false
}
const tap = async (name, tag) => press(await until(name, () => find(name, tag)))
const see = (text) => until(text, () => js('return document.body.innerText.includes(arguments[0])', text))
const type = async (name, text) => {
  const found = await until(name, () => find(name, 'input'))
  const el = found[KEY]
  await press(found)
  await wd('POST', `/element/${el}/clear`, {})
  await wd('POST', `/element/${el}/value`, { text })
  await sleep(400)
  if ((await js('return arguments[0].value', found)) === text) return
  // Tampoco llegaron las teclas: se escribe como lo haría React con un teclado de verdad.
  helped++
  await js('const [e, v] = arguments; e.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, v); e.dispatchEvent(new Event("input", { bubbles: true }))', found, text)
}
let n = 0
function shot(name) {
  simctl('io', udid, 'screenshot', `${out}${String(++n).padStart(2, '0')}-${name}.png`)
}
const warnings = []
/** En cada parada: nada se sale por el lado, Safari no hizo zoom y los botones se pueden acertar con el dedo. */
async function look(name) {
  await sleep(500)
  shot(name)
  const r = await js(`
    const small = [...document.querySelectorAll('main a, main button, nav a, nav button, dialog[open] button')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && !e.closest('p, li p') && !e.matches('.link, [tabindex="-1"]') && (b.height < 40 || b.width < 36) }).map((e) => (e.getAttribute('aria-label') || e.innerText).trim().slice(0, 30) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height))
    return { over: document.documentElement.scrollWidth - innerWidth, zoom: visualViewport.scale, bad: /NaN|undefined|Invalid Date/.test(document.body.innerText), small: [...new Set(small)] }`)
  assert(r.over <= 0, `${name}: se sale ${r.over}px`)
  assert(Math.abs(r.zoom - 1) < 0.02, `${name}: Safari hizo zoom ${r.zoom}`)
  assert(!r.bad, `${name}: texto roto`)
  if (r.small.length) warnings.push(`${name}: botones pequeños: ${r.small.join(' | ')}`)
}
const go = async (hash) => (await js('location.hash = arguments[0]', hash), await sleep(600))
/** Arrastre real del dedo sobre un elemento. */
async function swipe(selector, dx, dy = 0) {
  const b = await js('const e = document.querySelector(arguments[0]); e.scrollIntoView({ block: "center" }); const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }', selector)
  const x = Math.round(b.x + b.w * 0.8), y = Math.round(b.y + b.h / 2)
  await wd('POST', '/actions', { actions: [{ type: 'pointer', id: 'dedo', parameters: { pointerType: 'touch' }, actions: [{ type: 'pointerMove', duration: 0, x, y }, { type: 'pointerDown', button: 0 }, { type: 'pointerMove', duration: 250, x: x + dx, y: y + dy }, { type: 'pointerUp', button: 0 }] }] })
}

try {
  // Control: la misma casilla en una página sin nada de la app. Si aquí tampoco llega el clic, el fallo es de la herramienta.
  await wd('POST', '/url', { url: `${site}control.html` })
  const finger = await tap('.', 'input')
  console.log('Control sin la app, el clic llega solo:', finger)
  await wd('POST', '/url', { url: site })
  await look('bienvenida')
  await tap('Acepto los términos')
  await tap('Acepto la política')
  await tap('Aceptar y continuar')
  await see('¿Cuál es tu objetivo?')
  await look('objetivo')
  await tap('.', '.choice')
  await until('fórmula', () => js('return document.querySelectorAll(".choice").length === 2'))
  await tap('.', '.choice')
  for (const v of ['28', '175', '78']) {
    const q = await until('pregunta', () => js('return document.querySelector(".ob-num h1")?.innerText'))
    await type('.', v)
    if (v === '28') await look('teclado')
    await tap('Continuar')
    await until('siguiente pregunta', () => js('return document.querySelector(".ob-num h1")?.innerText !== arguments[0]', q))
  }
  await see('¿Cuánto te mueves?')
  await tap('.', '.choice')
  await see('Tu plan inicial')
  await look('plan-inicial')
  await tap('^Empezar')
  await see('kcal te quedan')
  await look('hoy')

  // El aviso se quita con el dedo hacia arriba, mucho antes de sus 8 segundos
  await tap('^Añadir 250 ml de agua')
  const notice = () => js('return document.querySelectorAll(".aviso").length')
  await until('aviso', notice)
  if (finger) {
    await sleep(400)
    await swipe('.aviso', 0, -30)
    await sleep(700)
    assert((await notice()) === 0, 'el aviso no se quitó al deslizarlo')
  } else warnings.push('deslizar el aviso: SIN PROBAR')

  // La hoja de «+» se abre y se cierra
  await tap('^Registrar$', '.mas')
  await until('hoja', () => js('return !!document.querySelector("dialog[open]")'))
  await look('hoja')
  await tap('^Cerrar$', 'dialog[open] button')

  // Comer lo del plan, editar tocando y borrar deslizando
  await go('#/plan')
  await tap('^Registrar desayuno')
  await tap('^Quitar desayuno|^Registrar almuerzo')
  await look('plan')
  await go('#/nutricion')
  if (!(await find('^Editar '))) (await go('#/plan'), await tap('^Registrar desayuno'), await go('#/nutricion'))
  const count = () => js('return document.querySelectorAll("main .desliza").length')
  const before = await until('alimentos', count)
  await look('nutricion')
  // Si la herramienta no levanta el dedo, un arrastre la deja colgada.
  if (finger) await swipe('main .desliza-fila', -260)
  else {
    warnings.push('deslizar para borrar: SIN PROBAR; se borró desde su hoja')
    await tap('^Editar ')
    // La hoja tarda 0,3 s en subir: antes, el botón está fuera de la pantalla.
    await until('hoja quieta', () => js('const d = document.querySelector("dialog[open]"); return !!d && !d.getAnimations().length && d.getBoundingClientRect().bottom <= innerHeight + 1'))
    await tap('^Borrar', 'dialog[open] button')
  }
  await until('borrado', async () => (await count()) === before - 1)
  await tap('^Deshacer')
  await until('deshacer', async () => (await count()) === before)
  await tap('^Editar ')
  await until('hoja de edición', () => js('return !!document.querySelector("dialog[open]")'))
  await look('editar')
  await tap('^Más 10 gramos')
  await tap('^Guardar', 'dialog[open] button')

  // Entrenar
  await go('#/entrenar/programa')
  await tap('^Añadir las 5 rutinas')
  await see('Qué entrenas cada día')
  await look('elegir-dias')
  await tap('^Guardar mi semana')
  await see('Semana guardada')
  await go('#/entrenar')
  await see('Tu semana')
  await look('entrenar')
  // Lejos de las pestañas y del aviso, que tapan los bordes.
  await js('arguments[0].scrollIntoView({ block: "center" })', await until('otra rutina', () => find('^Hacer otra rutina', 'summary')))
  await tap('^Hacer otra rutina', 'summary')
  await tap('^Iniciar Pechito')
  await tap('^Marcar serie 1 como hecha')
  await until('descanso', () => js('return !!document.querySelector("[role=timer]")'))
  await look('descanso')
  // El descanso sigue la hora real. Salir a otra app no se puede probar aquí: safaridriver cierra la sesión.
  const left = () => js('return document.querySelector("[role=timer]").innerText.match(/(\\d+):(\\d\\d)/).slice(1).reduce((m, s) => m * 60 + +s, 0)')
  const t0 = Date.now(), l0 = await left()
  await sleep(5000)
  const off = l0 - (await left()) - (Date.now() - t0) / 1000
  assert(Math.abs(off) < 3, `el descanso se desvió ${off}s`)
  await wd('POST', '/refresh', {})
  await until('sesión tras recargar', () => find('^Desmarcar serie 1'))
  await look('tras-recargar')
  await tap('^Terminar sesión')
  await look('terminar')
  await tap('^Terminar sin ellas')
  await see('minutos')
  await look('resumen')
  for (const [hash, name] of [['#/agenda', 'agenda'], ['#/progreso', 'progreso'], ['#/ajustes', 'ajustes'], ['#/entrenar/ejercicios', 'ejercicios'], ['#/nutricion/agregar?modo=buscar', 'agregar']]) (await go(hash), await look(name))

  // Modo oscuro
  simctl('ui', udid, 'appearance', 'dark')
  for (const [hash, name] of [['#/', 'hoy-oscuro'], ['#/entrenar', 'entrenar-oscuro'], ['#/progreso', 'progreso-oscuro']]) (await go(hash), await look(name))
  console.log('ok: recorrido completo,', n, 'capturas')
} finally {
  console.log(`Toques: ${taps}, completados por el guion: ${helped}`)
  if (warnings.length) console.log('Avisos:\n' + warnings.join('\n'))
  await wd('DELETE', '').catch(() => {})
}
