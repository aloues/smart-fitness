// Agregados para Progreso. Funciones puras sobre fechas locales YYYY-MM-DD.
import { totalTonnage, type WorkSet } from './training'
import { toMin, weekday } from './schedule'

const dayNum = (date: string) => Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 86_400_000

/** Media móvil de los registros dentro de los `days` días anteriores (incluido el actual). */
export function movingAvg(points: { date: string; value: number }[], days = 7) {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date))
  return sorted.map((p) => {
    const win = sorted.filter((q) => dayNum(q.date) <= dayNum(p.date) && dayNum(q.date) > dayNum(p.date) - days)
    return { date: p.date, value: win.reduce((a, q) => a + q.value, 0) / win.length }
  })
}

/** Lunes de la semana (YYYY-MM-DD). */
export function weekStart(date: string) {
  const d = new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10) - weekday(date)))
  return d.toISOString().slice(0, 10)
}

type SessionLike = { localDate: string; items: { exerciseId: string; workSets: WorkSet[]; perSide?: boolean; assist?: boolean }[] }

/** Tonelaje y sesiones por semana para las últimas `weeks` semanas, terminando en la de `today`. Semanas sin datos = 0. */
export function weekly(sessions: SessionLike[], today: string, weeks = 8) {
  const last = weekStart(today)
  return Array.from({ length: weeks }, (_, i) => {
    const start = new Date(Date.parse(last) - (weeks - 1 - i) * 7 * 86_400_000).toISOString().slice(0, 10)
    const inWeek = sessions.filter((s) => weekStart(s.localDate) === start)
    return { week: start, sessions: inWeek.length, tonnage: inWeek.reduce((a, s) => a + totalTonnage(s.items), 0) }
  })
}

export type MuscleSets = { muscle: string; direct: number; support: number }
/** Series efectivas por músculo: directas (principal) y de apoyo (secundario). Es una referencia, no una medida de activación. */
export function setsByMuscle(sessions: Pick<SessionLike, 'items'>[], exerciseOf: (id: string) => { muscle: string; secondary?: string[] } | undefined): MuscleSets[] {
  const out = new Map<string, MuscleSets>()
  const add = (muscle: string, k: 'direct' | 'support', n: number) => {
    const m = out.get(muscle) ?? { muscle, direct: 0, support: 0 }
    m[k] += n
    out.set(muscle, m)
  }
  for (const s of sessions)
    for (const it of s.items) {
      const n = it.workSets.filter((w) => w.completedAt && w.type !== 'calentamiento').length
      if (!n) continue
      const ex = exerciseOf(it.exerciseId)
      add(ex?.muscle ?? 'Sin grupo', 'direct', n)
      for (const m of ex?.secondary ?? []) add(m, 'support', n)
    }
  return [...out.values()].sort((a, b) => b.direct - a.direct || b.support - a.support)
}

/** Nivel de color 0–4 según series por semana; las de apoyo valen la mitad (convención habitual, no una medida). */
export const muscleLevel = ({ direct, support }: Omit<MuscleSets, 'muscle'>, weeks = 1) => {
  const n = (direct + support / 2) / weeks
  return n <= 0 ? 0 : n < 5 ? 1 : n < 10 ? 2 : n < 20 ? 3 : 4
}

/** Promedio diario por nutriente, solo sobre días con algún dato conocido (ni un día sin registrar ni un dato desconocido valen 0). */
export function dailyAverage(items: { localDate: string; kcal: number | null; protein_g: number | null }[], dates: string[]) {
  const logged = dates.filter((d) => items.some((i) => i.localDate === d))
  const avg = (k: 'kcal' | 'protein_g') => {
    const known = items.filter((i) => i[k] != null && logged.includes(i.localDate))
    return known.length ? known.reduce((a, i) => a + i[k]!, 0) / new Set(known.map((i) => i.localDate)).size : null
  }
  return { loggedDays: logged.length, kcal: avg('kcal'), protein_g: avg('protein_g') }
}

/** Cuadrícula semanas × 7 días (lunes primero) con sesiones por día; días futuros = null. */
export function attendance(sessionDates: string[], today: string, weeks = 12) {
  const counts = new Map<string, number>()
  for (const d of sessionDates) counts.set(d, (counts.get(d) ?? 0) + 1)
  const firstMonday = Date.parse(weekStart(today)) - (weeks - 1) * 7 * 86_400_000
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = new Date(firstMonday + (w * 7 + d) * 86_400_000).toISOString().slice(0, 10)
      return { date, count: date > today ? null : (counts.get(date) ?? 0) }
    }),
  )
}

const HOUR = 3_600_000
type Trained = Pick<SessionLike, 'items'> & { startedAt: string; endedAt: string | null }
export type Recovery = { muscle: string; pct: number; hours: number }
/**
 * Cuánto se ha recuperado cada músculo, de 0 a 100. Regla orientativa, no una medida del cuerpo: 6 series o más lo dejan en 0 y vuelve
 * en línea recta en 36 h más 4 h por serie, 96 h como mucho (3 series, 2 días). Las de apoyo valen la mitad. Solo salen los que aún no llegan a 100.
 */
export function recovery(sessions: Trained[], exerciseOf: Parameters<typeof setsByMuscle>[1], now = Date.now()): Recovery[] {
  const out = new Map<string, { tired: number; hours: number }>()
  for (const s of sessions) {
    const ago = (now - Date.parse(s.endedAt ?? s.startedAt)) / HOUR
    if (ago < 0 || ago >= 96) continue
    for (const { muscle, direct, support } of setsByMuscle([s], exerciseOf)) {
      const n = direct + support / 2
      const need = Math.min(96, 36 + 4 * n)
      if (muscle === 'Sin grupo' || ago >= need) continue
      const m = out.get(muscle) ?? { tired: 0, hours: 0 }
      out.set(muscle, { tired: m.tired + Math.min(1, n / 6) * (1 - ago / need), hours: Math.max(m.hours, need - ago) })
    }
  }
  return [...out]
    .map(([muscle, m]) => ({ muscle, pct: Math.round(Math.max(0, 1 - m.tired) * 20) * 5, hours: Math.ceil(m.hours) }))
    .filter((m) => m.pct < 100)
    .sort((a, b) => a.pct - b.pct || a.muscle.localeCompare(b.muscle))
}

/** Nivel de color 0–4 para el mapa: 0 = listo. */
export const tiredLevel = (pct: number) => (pct >= 100 ? 0 : pct >= 75 ? 1 : pct >= 50 ? 2 : pct >= 25 ? 3 : 4)
/** Por debajo de esto se avisa antes de entrenar ese músculo. */
export const TIRED = 60

/** Desde cuántas semanas fuertes seguidas se propone una suave. Es una pauta común de entrenadores (cada 4 a 8), no una norma. */
export const EASY_AFTER = 6
/** Semanas fuertes seguidas justo antes de la actual: 2 días o más y al menos el 60 % de las series de una semana normal suya. */
export function hardWeeks(sessions: (SessionLike & { easy?: boolean })[], today: string) {
  const weeks = Array.from({ length: 12 }, (_, i) => {
    const start = new Date(Date.parse(weekStart(today)) - (i + 1) * 7 * 86_400_000).toISOString().slice(0, 10)
    const mine = sessions.filter((s) => weekStart(s.localDate) === start)
    const sets = setsByMuscle(mine, () => undefined).reduce((a, m) => a + m.direct, 0)
    return { sets, days: new Set(mine.map((s) => s.localDate)).size, easy: mine.some((s) => s.easy) }
  })
  const usual = weeks.map((w) => w.sets).filter(Boolean).sort((a, b) => a - b)
  const normal = usual[Math.floor(usual.length / 2)] ?? 0
  const stop = weeks.findIndex((w) => w.easy || w.days < 2 || w.sets < normal * 0.6)
  return stop < 0 ? weeks.length : stop
}

type Planned<T> = { ev: { type: T; allDay?: boolean }; status: 'planificado' | 'hecho' | 'omitido'; start: string; end: string }
/** Lo planeado frente a lo hecho, por tipo. Un tipo que nunca se marca (el trabajo, por ejemplo) no sale: no es un incumplimiento, solo no se lleva la cuenta. */
export function planVsDone<T extends string>(list: Planned<T>[]) {
  const out = new Map<T, { type: T; planned: number; done: number; minutes: number }>()
  for (const o of list) {
    const r = out.get(o.ev.type) ?? { type: o.ev.type, planned: 0, done: 0, minutes: 0 }
    r.planned++
    if (o.status === 'hecho') {
      r.done++
      if (!o.ev.allDay) r.minutes += Math.max(0, toMin(o.end) - toMin(o.start))
    }
    out.set(o.ev.type, r)
  }
  return [...out.values()].filter((r) => r.done || r.type === 'gym' || r.type === 'comida').sort((a, b) => b.planned - a.planned)
}
