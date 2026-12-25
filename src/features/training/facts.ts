import type { Routine, Session } from '../../data/db'
import { estimateMin, isWarm } from '../../domain/training'
import { localDate } from '../../lib/dates'

/** Días desde la última vez, en palabras. */
export const ago = (date: string) => {
  const n = Math.round((Date.parse(localDate()) - Date.parse(date)) / 864e5)
  return n <= 0 ? 'hoy' : n === 1 ? 'ayer' : `hace ${n} días`
}

/** Lo que tardó la última vez; si nunca se hizo, una estimación. */
export const minutes = (r: Routine, last?: Session) => (last?.endedAt ? Math.max(5, Math.round((Date.parse(last.endedAt) - Date.parse(last.startedAt)) / 3e5) * 5) : estimateMin(r.items))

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
