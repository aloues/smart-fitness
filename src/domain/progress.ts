// Agregados para Progreso. Funciones puras sobre fechas locales YYYY-MM-DD.
import { totalTonnage, type WorkSet } from './training'
import { weekday } from './schedule'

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
