// Motor común de los dos prototipos. Datos DEMO; no toca la base real ni la nube.
export const fmt = (n) => Math.round(n).toLocaleString('es-PE')
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`
export const GOAL = { kcal: 2500, p: 140, c: 320, g: 75, agua: 2500 }
const ex = (name, muscle, kg, prev, bar, done = 0) => ({ name, muscle, bar, rest: 180, sets: [0, 1, 2].map((i) => ({ kg, reps: 11 - i, rir: i < done ? 2 : null, prev: `${prev} × ${11 - i}`, done: i < done })) })
export const S = {
  view: 'hoy', cam: 'visor', sheet: false, toast: null, cur: 0,
  log: [
    { h: '07:40', comida: 'Desayuno', n: 'Avena con plátano y huevos', kcal: 600, p: 29, c: 70, g: 22 },
    { h: '13:10', comida: 'Almuerzo', n: 'Arroz con pollo', kcal: 690, p: 42, c: 78, g: 22 },
  ],
  agua: 1000,
  foods: [
    { n: 'Pechuga a la plancha', gr: 150, kcal: 165, p: 31, c: 0, g: 3.6 },
    { n: 'Quinua cocida', gr: 160, kcal: 120, p: 4.4, c: 21.3, g: 1.9 },
    { n: 'Palta', gr: 60, kcal: 160, p: 2, c: 8.5, g: 14.7 },
  ],
  ex: [ex('Press de banca', 'Pecho', 60, '57.5', true), ex('Press inclinado', 'Pecho', 22, '20', false), ex('Press militar', 'Hombros', 35, '32.5', true), ex('Elevaciones laterales', 'Hombros', 9, '8', false), ex('Tríceps en polea', 'Tríceps', 30, '30', false)],
  start: Date.now() - 22 * 60e3, rest: null,
}
const KEYS = ['kcal', 'p', 'c', 'g']
const zero = () => ({ kcal: 0, p: 0, c: 0, g: 0 })
export const eaten = () => S.log.reduce((a, m) => (KEYS.forEach((k) => (a[k] += m[k])), a), zero())
export const plate = () => S.foods.reduce((a, f) => (KEYS.forEach((k) => (a[k] += (f[k] * f.gr) / 100)), a), zero())
const sets = () => S.ex.flatMap((e) => e.sets)
export const doneSets = () => sets().filter((s) => s.done).length
export const totalSets = () => sets().length
export const restLeft = () => (S.rest ? Math.max(0, (S.rest.paused ?? S.rest.end - Date.now()) / 1000) : 0)
export const perSide = (kg, bar = 20) => {
  let s = (kg - bar) / 2
  const o = []
  for (const d of [25, 20, 15, 10, 5, 2.5, 1.25]) while (s >= d) (o.push(d), (s -= d))
  return o
}
export const next = () => {
  const e = S.ex[S.cur]
  const i = e.sets.findIndex((s) => !s.done)
  return { e, i, s: e.sets[i] }
}

let draw, undo, toastTimer
const toast = (msg, fn) => {
  undo = fn
  S.toast = msg
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => ((S.toast = null), paint()), 5000)
}
const act = {
  ir: (v) => ((S.view = v), v === 'sesion' && (S.start ??= Date.now()), (S.sheet = false), v === 'camara' && (S.cam = 'visor')),
  mas: () => (S.sheet = !S.sheet),
  agua: () => ((S.agua += 250), (S.sheet = false), toast('250 ml de agua registrados', () => (S.agua -= 250))),
  foto: () => { S.cam = 'analizando'; setTimeout(() => S.view === 'camara' && ((S.cam = 'revisar'), paint()), 1100) },
  gr: (i, d) => (S.foods[i].gr = Math.max(10, S.foods[i].gr + +d)),
  guardar: () => {
    const m = { h: '17:50', comida: 'Merienda', n: 'Pollo, quinua y palta', ...plate() }
    S.log.push(m)
    S.view = 'hoy'
    toast('Merienda registrada', () => (S.log = S.log.filter((x) => x !== m)))
  },
  ej: (i) => (S.cur = +i),
  ajuste: (k, d) => { const { s } = next(); if (s) s[k] = Math.max(0, s[k] + +d) },
  rir: (v) => { const { s } = next(); if (s) s.rir = +v },
  serie: (i) => {
    const e = S.ex[S.cur]
    const s = e.sets[i]
    if (s.done) {
      // Desmarcar es corregir un registro: no toca el descanso en curso y se puede deshacer.
      s.done = false
      return toast(`Serie ${+i + 1} desmarcada`, () => (s.done = true))
    }
    s.done = true
    S.rest = { end: Date.now() + e.rest * 1000, total: e.rest, paused: null }
    if (s.done) navigator.vibrate?.(10)
    if (e.sets.every((x) => x.done) && S.cur < S.ex.length - 1) setTimeout(() => (S.cur++, paint()), 650)
  },
  suma: (d) => {
    if (!S.rest) return
    const ms = +d * 1000
    if (S.rest.paused != null) S.rest.paused = Math.max(0, S.rest.paused + ms)
    else S.rest.end += ms
    S.rest.total = Math.max(S.rest.total, restLeft())
  },
  pausa: () => { if (S.rest) S.rest = S.rest.paused != null ? { ...S.rest, end: Date.now() + S.rest.paused, paused: null } : { ...S.rest, paused: S.rest.end - Date.now() } },
  saltar: () => (S.rest = null),
  deshacer: () => (undo?.(), (S.toast = null)),
}

const calm = matchMedia('(prefers-reduced-motion: reduce)')
let lastView, wasSheet
export function paint() {
  const root = document.getElementById('app')
  const old = new Map([...root.querySelectorAll('[data-k]')].map((e) => [e.dataset.k, [e.style.getPropertyValue('--v'), +e.dataset.n]]))
  const focus = document.activeElement?.dataset?.a
  const top = root.querySelector('.scroll')?.scrollTop ?? 0
  const same = lastView === S.view + S.cam
  root.innerHTML = draw()
  root.firstElementChild.classList.toggle('enter', !same)
  lastView = S.view + S.cam
  const sc = root.querySelector('.scroll')
  if (sc && same) sc.scrollTop = top
  // Con la hoja abierta, el resto queda inerte: el foco entra en ella y vuelve al botón + al cerrar.
  root.firstElementChild.inert = S.sheet
  const target = S.sheet ? '.hoja button' : focus && `[data-a="${focus}"]`
  if (target) root.querySelector(target)?.focus({ preventScroll: true })
  else if (wasSheet) root.querySelector('[data-a=mas]')?.focus({ preventScroll: true })
  wasSheet = S.sheet
  if (calm.matches) return
  // Continuidad: cada medidor arranca desde su valor anterior, no desde cero.
  for (const e of root.querySelectorAll('[data-k]')) {
    const was = old.get(e.dataset.k)
    if (!was) continue
    const v = e.style.getPropertyValue('--v')
    if (v && was[0] && v !== was[0]) {
      e.style.setProperty('--v', was[0])
      e.getBoundingClientRect()
      e.style.setProperty('--v', v)
    }
    const n = +e.dataset.n
    if (e.dataset.n && was[1] !== n) {
      const t0 = performance.now()
      const step = (t) => {
        const x = Math.min(1, (t - t0) / 450)
        e.textContent = fmt(was[1] + (n - was[1]) * (1 - (1 - x) ** 3))
        if (x < 1 && e.isConnected) requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
    }
  }
}

export function start(fn) {
  draw = fn
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-a]')
    if (!b) return
    const [a, ...r] = b.dataset.a.split(':')
    act[a](...r)
    paint()
  })
  addEventListener('keydown', (e) => e.key === 'Escape' && S.sheet && ((S.sheet = false), paint()))
  // El tiempo se actualiza en su sitio: el reloj nunca redibuja la pantalla.
  setInterval(() => {
    if (S.rest && restLeft() <= 0) {
      S.rest = null
      navigator.vibrate?.([120, 60, 120])
      return paint()
    }
    const set = (k, f) => document.querySelectorAll(`[data-t=${k}]`).forEach(f)
    set('rest', (e) => (e.textContent = clock(Math.ceil(restLeft()))))
    set('bar', (e) => S.rest && e.style.setProperty('--r', restLeft() / S.rest.total))
    set('total', (e) => (e.textContent = clock((Date.now() - S.start) / 1000)))
  }, 250)
  // Estados directos para capturas: ?v=sesion&rest=1, ?v=camara&c=revisar, ?sheet=1
  const q = new URLSearchParams(location.search)
  S.view = q.get('v') ?? S.view
  S.cam = q.get('c') ?? S.cam
  S.sheet = q.has('sheet')
  // Entrando directo a la sesión se ve a mitad de camino; desde Hoy aún no empezó.
  if (S.view === 'sesion') S.ex[0].sets.slice(0, 2).forEach((s) => Object.assign(s, { done: true, rir: 2 }))
  else S.start = null
  if (q.has('rest')) S.rest = { end: Date.now() + 161e3, total: 180, paused: null }
  paint()
}

const P = { hoy: 'M3 11l9-8 9 8v10h-6v-6H9v6H3z', comida: 'M5 3v5a3 3 0 0 0 6 0V3M8 3v18M18 3q-4 3-4 10h4v8z', gym: 'M2 12h20M6 6v12M18 6v12M9 8v8M15 8v8', agenda: 'M4 5h16v16H4zM4 10h16M8 2v5M16 2v5', prog: 'M3 20h18M6 16v-5M12 16V5M18 16V9', mas: 'M12 5v14M5 12h14', ok: 'M5 13l4.5 4.5L19 7', camara: 'M3 7h4l2-3h6l2 3h4v13H3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', barra: 'M4 5v14M7 5v14M10 5v14M14 5v14M17 5v14M20 5v14', voz: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3', texto: 'M4 6h16M4 12h16M4 18h9', agua: 'M12 3q7 8 7 12a7 7 0 0 1-14 0q0-4 7-12z', atras: 'M15 5l-7 7 7 7', peso: 'M5 4h14l2 16H3zM9 9l3 3', pausa: 'M8 5v14M16 5v14', play: 'M7 4l13 8-13 8z', x: 'M6 6l12 12M18 6L6 18', bolsa: 'M4 8h16v12H4zM9 8V5h6v3' }
export const ic = (n, s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[n]}"/></svg>`
const granos = Array.from({ length: 60 }, (_, i) => `<circle cx="${108 + Math.cos(i * 2.4) * Math.sqrt(i) * 6.3}" cy="${132 + Math.sin(i * 2.4) * Math.sqrt(i) * 5.4}" r="2.4"/>`).join('')
/** Plato dibujado: ocupa el lugar de la foto del usuario (no es una foto). */
export const plato = `<svg class="plato" viewBox="0 0 300 300" role="img" aria-label="Ilustración de un plato: pollo, quinua y palta"><circle cx="150" cy="150" r="126" fill="#f3f1ec"/><circle cx="150" cy="150" r="98" fill="#e4e0d8"/><ellipse cx="108" cy="132" rx="58" ry="50" fill="#e7c98a"/><g fill="#c99d4f">${granos}</g><g transform="rotate(-18 186 176)"><path d="M130 178q20-42 72-34 50 8 44 36-8 34-60 30-52-2-56-32z" fill="#b8703a"/><path d="M130 178q20-42 72-34 50 8 44 36z" fill="#d18a4c"/><g stroke="#7d431f" stroke-width="6" stroke-linecap="round"><path d="M158 158l14 36M182 152l14 44M208 152l12 38"/></g></g><g fill="#9db54f" stroke="#4d6a1f" stroke-width="5"><path d="M166 74q40 0 56 40-30 6-56-40z"/><path d="M150 88q36 6 48 46-32 2-48-46z"/></g></svg>`
const TABS = [['hoy', 'Hoy', 'hoy'], ['camara', 'Nutrición', 'comida'], ['sesion', 'Entrenar', 'gym'], ['', 'Agenda', 'agenda'], ['', 'Progreso', 'prog']]
const off = 'disabled title="Fuera de este prototipo"'
export const tabs = () => `<nav class="tabs" aria-label="Principal">${TABS.map(([v, l, i]) => `<button ${v ? `data-a="ir:${v}"` : off} ${S.view === v ? 'aria-current="page"' : ''}>${ic(i)}<span>${l}</span></button>`).join('')}<button class="mas" data-a="mas" aria-label="Registrar">${ic('mas', 28)}</button></nav>`
const ACCIONES = [['ir:camara', 'camara', 'Foto'], ['', 'barra', 'Código'], ['', 'voz', 'Voz'], ['', 'texto', 'Texto'], ['agua', 'agua', 'Agua'], ['ir:sesion', 'gym', 'Entrenar'], ['', 'peso', 'Peso'], ['', 'agenda', 'Evento']]
export const overlays = () =>
  (S.sheet ? `<div class="velo" data-a="mas"></div><div class="hoja" role="dialog" aria-label="Registrar"><i class="asa"></i><div class="acciones">${ACCIONES.map(([a, i, l]) => `<button ${a ? `data-a="${a}"` : off}><span>${ic(i, 24)}</span>${l}</button>`).join('')}</div></div>` : '') +
  (S.toast ? `<div class="toast" role="status">${S.toast}<button data-a="deshacer">Deshacer</button></div>` : '')
