import type { Exercise, Routine, Session } from '../../data/db'
import { estimateMin, isWarm } from '../../domain/training'
import { localDate } from '../../lib/dates'

/** Días desde la última vez, en palabras. */
export const ago = (date: string) => {
  const n = Math.round((Date.parse(localDate()) - Date.parse(date)) / 864e5)
  return n <= 0 ? 'hoy' : n === 1 ? 'ayer' : `hace ${n} días`
}

/** Lo que tardó la última vez; si nunca se hizo, una estimación. */
export const minutes = (r: Routine, last?: Session) => (last?.endedAt && !last.short ? Math.max(5, Math.round((Date.parse(last.endedAt) - Date.parse(last.startedAt)) / 3e5) * 5) : estimateMin(r.items))

export const facts = (r: Routine, last?: Session) =>
  `${r.items.length === 1 ? '1 ejercicio' : `${r.items.length} ejercicios`}, unos ${minutes(r, last)} min. ${last ? `Última vez, ${ago(last.localDate)}` : 'Aún sin hacer'}`

/** Peso de trabajo de la última vez que se hizo cada ejercicio; null si no se anotó. Las sesiones llegan de la más reciente a la más antigua; una semana suave no cuenta. */
export function lastWeights(done: Session[]) {
  const out = new Map<string, number | null>()
  for (const s of done)
    for (const i of s.easy ? [] : s.items) {
      const set = i.workSets.find((w) => w.completedAt && !isWarm(w))
      if (set && !out.has(i.exerciseId)) out.set(i.exerciseId, set.weightKg)
    }
  return out
}

/** Los músculos que más trabaja, en palabras: «Pecho, hombros y tríceps». */
export function focus(items: { exerciseId: string; sets: number }[], byId: Map<string, Exercise>) {
  const sets = new Map<string, number>()
  for (const i of items) {
    const m = byId.get(i.exerciseId)?.muscle
    if (m) sets.set(m, (sets.get(m) ?? 0) + i.sets)
  }
  const top = [...sets].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([m]) => m.toLowerCase())
  const text = new Intl.ListFormat('es').format(top)
  return text.charAt(0).toUpperCase() + text.slice(1)
}
