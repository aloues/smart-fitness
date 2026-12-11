// Semántica y fórmulas de entrenamiento (MASTER_PROMPT §5.1). Funciones puras.

export type SetType = 'calentamiento' | 'efectiva' | 'dropset' | 'fallo' | 'backoff'

export interface WorkSet {
  type: SetType
  weightKg: number | null
  reps: number | null
  rir: number | null
  completedAt: string | null
}

const counts = (s: WorkSet) => s.completedAt != null && s.type !== 'calentamiento'
const loaded = (s: WorkSet): s is WorkSet & { weightKg: number; reps: number } => counts(s) && s.weightKg != null && s.weightKg > 0 && s.reps != null && s.reps > 0

/** Tonelaje externo: peso × reps de series completadas, sin calentamientos. */
export const tonnage = (sets: WorkSet[]) => sets.filter(loaded).reduce((a, s) => a + s.weightKg * s.reps, 0)

/** e1RM (Epley). 1 rep = carga real; solo 1–10 reps. Es estimación, no un test de máximo. */
export function e1rm(weightKg: number | null, reps: number | null) {
  if (weightKg == null || reps == null || weightKg <= 0 || reps < 1 || reps > 10) return null
  return reps === 1 ? weightKg : weightKg * (1 + reps / 30)
}

export function bestE1rm(sets: WorkSet[]) {
  const vals = sets.filter(loaded).map((s) => e1rm(s.weightKg, s.reps)).filter((v): v is number => v != null)
  return vals.length ? Math.max(...vals) : null
}

export interface ProgressionRule {
  repMax: number
  targetRir: number | null
  incrementKg: number
}

/**
 * Doble progresión conservadora. Sube carga solo si TODAS las series efectivas de la última
 * sesión llegaron al tope de reps con el mismo peso y, si hay RIR objetivo, con RIR registrado
 * >= objetivo. Si faltan datos, no sugiere nada (null).
 */
export function suggestNext(lastSessionSets: WorkSet[], rule: ProgressionRule) {
  const work = lastSessionSets.filter(loaded)
  if (!work.length || rule.incrementKg <= 0) return null
  const w = work[0].weightKg
  if (work.some((s) => s.weightKg !== w)) return null
  if (rule.targetRir != null && work.some((s) => s.rir == null)) return null
  const hitTop = work.every((s) => s.reps >= rule.repMax && (rule.targetRir == null || s.rir! >= rule.targetRir))
  return hitTop
    ? { weightKg: w + rule.incrementKg, reason: `Todas las series llegaron a ${rule.repMax} reps con ${w} kg.` }
    : { weightKg: w, reason: `Mantén ${w} kg hasta completar ${rule.repMax} reps en todas las series.` }
}

/** Temporizador por marca de tiempo: sigue siendo correcto aunque la app se suspenda. */
export const restRemaining = (endAt: number, now = Date.now()) => Math.max(0, Math.ceil((endAt - now) / 1000))

/**
 * Discos por lado para llegar a `totalKg` con una barra de `barKg`. Greedy con los discos disponibles
 * (sirve para juegos estándar). `remainder` > 0 = no se puede exacto con esos discos.
 */
export function platesPerSide(totalKg: number, barKg = 20, plates = [25, 20, 15, 10, 5, 2.5, 1.25]) {
  let side = (totalKg - barKg) / 2
  if (side < 0) return null
  const out: number[] = []
  for (const p of plates)
    while (side >= p - 1e-9) {
      out.push(p)
      side -= p
    }
  return { perSide: out, remainder: Math.round(side * 2 * 100) / 100 }
}

/** Mejor peso logrado por número de repeticiones (series efectivas completadas). */
export function repRecords(sets: WorkSet[]) {
  const best = new Map<number, number>()
  for (const s of sets.filter(loaded)) if ((best.get(s.reps) ?? 0) < s.weightKg) best.set(s.reps, s.weightKg)
  return [...best].sort((a, b) => a[0] - b[0])
}

/** Marca la serie `i` como hecha; las siguientes vacías copian su peso y repeticiones (marcar = 1 toque). */
export const completeSet = (sets: WorkSet[], i: number, p: Partial<WorkSet>, at: string) => {
  const done = { ...sets[i], ...p, completedAt: at }
  return sets.map((x, j) => (j === i ? done : j > i && !x.completedAt && x.weightKg == null && x.reps == null ? { ...x, weightKg: done.weightKg, reps: done.reps } : x))
}

/** Ejercicios cuyo máximo estimado superó todo lo anterior. La primera vez no cuenta: no hay con qué comparar. */
export function sessionRecords(items: { exerciseId: string; name: string; workSets: WorkSet[] }[], before: { exerciseId: string; workSets: WorkSet[] }[]) {
  return items.flatMap((i) => {
    const now = bestE1rm(i.workSets)
    const old = bestE1rm(before.filter((b) => b.exerciseId === i.exerciseId).flatMap((b) => b.workSets))
    return now != null && old != null && now > old + 0.01 ? [{ name: i.name, now, before: old }] : []
  })
}
