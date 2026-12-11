// Leer el historial que exportan Hevy y Strong (G-18). Funciones puras: no guardan nada.
// Las columnas se buscan por nombre: cambian de orden y de unidad según la versión y los ajustes de cada app.
import type { SetType } from './training'

export interface CsvSet {
  type: SetType
  /** En la unidad del archivo; `unit` dice cuál, si la trae. */
  weight: number | null
  reps: number
  rir: number | null
}
export interface CsvWorkout {
  /** Reconoce el entreno al importar otra vez: la app, su inicio y (Hevy, que no da segundos) su fin. Sin el título, que se puede renombrar. */
  key: string
  name: string
  date: string // YYYY-MM-DD, tal como lo escribió la otra app
  time: string // HH:MM
  minutes: number | null
  items: { name: string; sets: CsvSet[]; group?: string }[]
}
export interface CsvImport {
  app: 'Hevy' | 'Strong'
  /** null = el archivo no lo dice y hay que preguntar. */
  unit: 'kg' | 'lb' | null
  workouts: CsvWorkout[]
  /** Ejercicios medidos solo por tiempo o distancia: la app todavía no los registra. */
  timed: string[]
  /** Filas sin fecha o ejercicio legibles. */
  bad: number
}

/** CSV con comillas, saltos de línea dentro de un campo y separador «,» o «;». */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '').replaceAll('\0', '') // la nube rechaza el carácter nulo
  const head = src.slice(0, src.search(/[\r\n]|$/))
  const sep = head.split(';').length > head.split(',').length ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i <= src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c === undefined) throw new Error('El archivo está cortado o dañado.')
      if (c !== '"') cell += c
      else if (src[i + 1] === '"') (cell += src[i++])
      else quoted = false
    } else if (c === '"') quoted = true
    else if (c === sep || c === '\n' || c === undefined) {
      row.push(cell.trim())
      cell = ''
      if (c === sep) continue
      if (row.some(Boolean)) rows.push(row)
      row = []
    } else cell += c
  }
  return rows
}

/** Límites para que un archivo raro no supere lo que la nube acepta por registro: trabaría toda la sincronización. */
const MAX_NAME = 100
const MAX_SETS = 100
const short = (s: string) => [...s].slice(0, MAX_NAME).join('')

const num = (s: string | undefined) => {
  if (!s) return null
  const n = Number(s.replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : null
}

const MONTHS = ['jan|ene', 'feb', 'mar', 'apr|abr', 'may', 'jun', 'jul', 'aug|ago', 'sep|set', 'oct', 'nov', 'dec|dic'].map((m) => new RegExp(`^(${m})`, 'i'))
const two = (n: number | string) => String(n).padStart(2, '0')

/** «2025-03-28 17:29:00», «28 Mar 2025, 17:29» o «Mar 28, 2025, 5:29 PM». Otras formas, como 03/04/2025, son ambiguas: null. */
export function parseWhen(s: string): { date: string; time: string } | null {
  const clock = /(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*([ap])?/i.exec(s)
  if (!clock) return null
  const hour = clock[3] ? (+clock[1] % 12) + (clock[3].toLowerCase() === 'p' ? 12 : 0) : +clock[1]
  const day = s.slice(0, clock.index)
  const iso = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(day)
  const word = /\p{L}{3,}/u.exec(day)?.[0]
  const nums = day.match(/\d+/g) ?? []
  const y = iso ? +iso[1] : +(nums.find((n) => n.length === 4) ?? NaN)
  const m = iso ? +iso[2] : word ? MONTHS.findIndex((r) => r.test(word)) + 1 : 0
  const d = iso ? +iso[3] : +(nums.find((n) => n.length < 3) ?? NaN)
  const real = new Date(y, m - 1, d)
  if (!(y > 1970) || m < 1 || real.getMonth() !== m - 1 || real.getDate() !== d || hour > 23 || +clock[2] > 59) return null
  return { date: `${y}-${two(m)}-${two(d)}`, time: `${two(hour)}:${clock[2]}` }
}

/** «1h 5m», «65m», «3900s» o segundos. */
function minutesOf(s: string | undefined) {
  if (!s) return null
  const part = (u: string) => +(new RegExp(`(\\d+)\\s*${u}`, 'i').exec(s)?.[1] ?? 0)
  const min = /^\d+$/.test(s) ? +s / 60 : part('h') * 60 + part('m') + part('s') / 60
  return min > 0 ? Math.round(min) : null
}

const TYPES: Record<string, SetType> = { warmup: 'calentamiento', w: 'calentamiento', dropset: 'dropset', d: 'dropset', failure: 'fallo', f: 'fallo' }

/** Lanza un mensaje para la persona si el archivo no es de Hevy ni de Strong. */
export function readWorkouts(text: string): CsvImport {
  const [head = [], ...rows] = parseCsv(text)
  const cols = head.map((h) => h.toLowerCase())
  const at = (...names: string[]) => cols.findIndex((c) => names.includes(c))
  const hevy = at('exercise_title') >= 0 && at('start_time') >= 0
  if (!hevy && !(at('exercise name') >= 0 && at('date') >= 0 && at('set order') >= 0)) throw new Error('No parece un historial de Hevy ni de Strong. Elige el archivo .csv que exporta la app, sin cambiarlo.')
  const c = hevy
    ? { date: at('start_time'), end: at('end_time'), title: at('title'), ex: at('exercise_title'), type: at('set_type'), reps: at('reps'), rpe: at('rpe'), group: at('superset_id'), secs: at('duration_seconds') }
    : { date: at('date'), end: at('duration', 'duration (sec)', 'workout duration'), title: at('workout name'), ex: at('exercise name'), type: at('set order'), reps: at('reps'), rpe: at('rpe'), group: -1, secs: at('seconds') }
  const weight = cols.findIndex((h) => /^weight(?!.*unit)/.test(h))
  const unitCol = at('weight unit')
  const said = `${cols[weight] ?? ''} ${rows[0]?.[unitCol] ?? ''}`
  const unit = /lb/i.test(said) ? 'lb' : /kg/i.test(said) ? 'kg' : null

  const byStart = new Map<string, CsvWorkout>()
  const [seen, counted] = [new Set<string>(), new Set<string>()]
  let bad = 0
  for (const r of rows) {
    const kind = (r[c.type] ?? '').toLowerCase()
    if (!hevy && /rest|note/.test(kind)) continue // Strong mezcla descansos y notas con las series
    const when = parseWhen(r[c.date] ?? '')
    const name = short(r[c.ex] ?? '')
    if (!when || !name) {
      bad++
      continue
    }
    seen.add(name)
    const reps = num(r[c.reps])
    if (!reps || !Number.isInteger(reps)) continue
    counted.add(name)
    const title = short(r[c.title] || 'Entreno')
    const start = `${r[c.date]}|${hevy ? r[c.end] : ''}|${title}`
    let w = byStart.get(start)
    if (!w) {
      const end = hevy ? parseWhen(r[c.end] ?? '') : null
      const span = end ? (Date.parse(`${end.date}T${end.time}`) - Date.parse(`${when.date}T${when.time}`)) / 6e4 : null
      const key = `${hevy ? 'hevy' : 'strong'} ${short(r[c.date])}${end ? ` a ${end.date} ${end.time}` : ''}`
      byStart.set(start, (w = { key, name: title, ...when, minutes: hevy ? (span && span > 0 ? span : null) : minutesOf(r[c.end]), items: [] }))
    }
    if (w.items.reduce((n, i) => n + i.sets.length, 0) >= MAX_SETS) {
      bad++
      continue
    }
    const group = short(r[c.group] ?? '') || undefined
    let item = w.items.find((i) => i.name === name && i.group === group)
    if (!item) w.items.push((item = { name, sets: [], ...(group && { group }) }))
    const rpe = num(r[c.rpe])
    item.sets.push({ type: TYPES[kind] ?? 'efectiva', weight: num(r[weight]), reps, rir: rpe != null && rpe >= 5 && rpe <= 10 ? Math.round(10 - rpe) : null })
  }
  // Si aun así dos coinciden, se numeran: cada uno necesita su propio id.
  const times = new Map<string, number>()
  for (const w of byStart.values()) {
    const n = (times.get(w.key) ?? 0) + 1
    times.set(w.key, n)
    if (n > 1) w.key += ` #${n}`
  }
  return { app: hevy ? 'Hevy' : 'Strong', unit, workouts: [...byStart.values()], timed: [...seen].filter((n) => !counted.has(n)), bad }
}
