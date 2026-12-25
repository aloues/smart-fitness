// Semántica y fórmulas de entrenamiento (MASTER_PROMPT §5.1). Funciones puras.

export type SetType = 'calentamiento' | 'efectiva' | 'dropset' | 'fallo' | 'backoff'

export interface WorkSet {
  type: SetType
  weightKg: number | null
  reps: number | null
  rir: number | null
  completedAt: string | null
}

export const isWarm = (s: WorkSet) => s.type === 'calentamiento'
const counts = (s: WorkSet) => s.completedAt != null && !isWarm(s)
const loaded = (s: WorkSet): s is WorkSet & { weightKg: number; reps: number } => counts(s) && s.weightKg != null && s.weightKg > 0 && s.reps != null && s.reps > 0

/** Tonelaje externo: peso × reps de series completadas, sin calentamientos. */
export const tonnage = (sets: WorkSet[]) => sets.filter(loaded).reduce((a, s) => a + s.weightKg * s.reps, 0)

type Work = { exerciseId: string; workSets: WorkSet[]; perSide?: boolean; assist?: boolean }
/** Kilos movidos en un ejercicio: por lado cuenta los dos lados y la ayuda de una máquina no es carga. */
export const itemTonnage = (i: Omit<Work, 'exerciseId'>) => (i.assist ? 0 : tonnage(i.workSets) * (i.perSide ? 2 : 1))
export const totalTonnage = (items: Omit<Work, 'exerciseId'>[]) => items.reduce((a, i) => a + itemTonnage(i), 0)
/** Para mostrar: null si ninguna serie tiene carga anotada (peso vacío o máquina asistida). No es lo mismo que 0 kg. */
export const movedKg = (items: Omit<Work, 'exerciseId'>[]) =>
  items.some((i) => !i.assist && i.workSets.some((w) => counts(w) && w.weightKg != null && w.reps != null)) ? totalTonnage(items) : null

/**
 * Superserie: tras la serie de `cur`, a qué ejercicio del grupo se pasa y si toca descansar.
 * Se descansa solo al cerrar la ronda, es decir, cuando ya no queda nadie del grupo más adelante. null = no hay superserie o ya terminó.
 */
export function nextInGroup(items: { group?: string; workSets: WorkSet[] }[], cur: number) {
  const g = items[cur]?.group
  const members = g ? items.flatMap((x, i) => (x.group === g ? [i] : [])) : []
  if (members.length < 2) return null
  const open = members.filter((i) => items[i].workSets.some((w) => !w.completedAt))
  if (!open.length) return null
  const after = open.find((i) => i > cur)
  return after != null ? { to: after, rest: false } : { to: open[0], rest: true }
}

/** Une el ejercicio `i` con el anterior en una superserie, o lo separa si ya lo estaba. */
export function toggleGroup<T extends { group?: string }>(items: T[], i: number, id = crypto.randomUUID() as string) {
  if (i < 1) return items
  const joined = items[i].group && items[i].group === items[i - 1].group
  const old = items[i].group
  const group = joined ? id : (items[i - 1].group ?? old ?? id)
  // Al separar, lo que sigue se va con él: si no, los de los extremos quedarían unidos saltándose el medio.
  const out = items.map((x, j) => (joined ? j >= i && x.group === old : j === i || j === i - 1 || (!!old && x.group === old)) ? { ...x, group } : x)
  return out.map((x) => (x.group && out.filter((y) => y.group === x.group).length < 2 ? { ...x, group: undefined } : x))
}

/**
 * Minutos que suele llevar una rutina: 40 s por serie (el doble si es un lado a la vez), los descansos y 1 min para cambiar de ejercicio.
 * En superserie se descansa una vez por ronda, como en `nextInGroup`. shortcut: tiempo fijo por serie; usar la duración real cuando ya se hizo la rutina.
 */
export function estimateMin(items: { sets: number; restSec: number; group?: string; perSide?: boolean }[]) {
  const sec = items.reduce((a, it, i) => {
    const later = it.group ? items.slice(i + 1).filter((x) => x.group === it.group).map((x) => x.sets) : []
    return a + it.sets * (it.perSide ? 80 : 40) + Math.max(0, it.sets - Math.max(0, ...later)) * it.restSec + 60
  }, 0)
  // El último descanso no se hace: es el de quien cierra la última ronda, que en una superserie desigual no es el último de la lista.
  const tail = items.at(-1)
  const last = items.filter((x) => x === tail || (!!tail?.group && x.group === tail.group)).reduce<typeof tail>((a, x) => (a && a.sets > x.sets ? a : x), undefined)
  return Math.round((sec - (last ? last.restSec + 60 : 0)) / 60 / 5) * 5
}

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
  /** En máquina asistida progresar es usar menos ayuda. */
  assist?: boolean
}

/**
 * Doble progresión conservadora. Sube carga solo si TODAS las series efectivas de la última
 * sesión llegaron al tope de reps con el mismo peso y, si hay RIR objetivo, con RIR registrado
 * >= objetivo. Si faltan datos, no sugiere nada (null).
 */
export function suggestNext(lastSessionSets: WorkSet[], rule: ProgressionRule) {
  // Con ayuda, 0 kg es un dato: se hizo sin ayuda.
  if (rule.assist && lastSessionSets.some((s) => counts(s) && (s.weightKg == null || !s.reps))) return null
  const work = rule.assist ? lastSessionSets.filter((s): s is WorkSet & { weightKg: number; reps: number } => counts(s) && s.weightKg != null && !!s.reps) : lastSessionSets.filter(loaded)
  if (!work.length || rule.incrementKg <= 0) return null
  const w = work[0].weightKg
  if (work.some((s) => s.weightKg !== w)) return null
  if (rule.targetRir != null && work.some((s) => s.rir == null)) return null
  const hitTop = work.every((s) => s.reps >= rule.repMax && (rule.targetRir == null || s.rir! >= rule.targetRir))
  const next = rule.assist ? Math.max(0, w - rule.incrementKg) : w + rule.incrementKg
  return hitTop
    ? { weightKg: next, reason: `Todas las series llegaron a ${rule.repMax} reps con ${w} kg.` }
    : { weightKg: w, reason: `Mantén ${w} kg hasta completar ${rule.repMax} reps en todas las series.` }
}

type Timed = { startedAt: string; endedAt: string | null; items: { workSets: WorkSet[] }[] }
/** Cuándo se hizo lo último: la serie más reciente o, si no hay ninguna, el inicio. */
export const lastActivity = (s: Timed) => s.items.flatMap((i) => i.workSets).reduce((a, w) => (w.completedAt && w.completedAt > a ? w.completedAt : a), s.startedAt)
/** Nadie descansa 2 horas: el entreno se terminó y se olvidó cerrarlo. Los que ya tienen fin se están anotando o corrigiendo. */
export const leftOpen = (s: Timed, now = Date.now()) => !s.endedAt && now - Date.parse(lastActivity(s)) > 2 * 3_600_000
/** Hora de fin: la que ya tenía, la de la última serie si se quedó abierto, o ahora. Así un olvido no cuenta como 20 horas de gimnasio. */
export const endTime = (s: Timed, now = Date.now()) => s.endedAt ?? (leftOpen(s, now) ? lastActivity(s) : new Date(now).toISOString())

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

/** Marca la serie `i` como hecha; las siguientes que aún no tienen peso copian su peso y repeticiones (marcar = 1 toque). Sin peso (dominadas), conservan sus repeticiones. */
export const completeSet = (sets: WorkSet[], i: number, p: Partial<WorkSet>, at: string) => {
  const done = { ...sets[i], ...p, completedAt: at }
  return sets.map((x, j) => (j === i ? done : j > i && !x.completedAt && isWarm(x) === isWarm(done) && x.weightKg == null && (x.reps == null || done.weightKg != null) ? { ...x, weightKg: done.weightKg, reps: done.reps } : x))
}

/** Ejercicios cuyo máximo estimado superó todo lo anterior. La primera vez no cuenta: no hay con qué comparar. */
export function sessionRecords(items: (Work & { name: string })[], before: Work[]) {
  return items.flatMap((i) => {
    if (i.assist) return []
    const now = bestE1rm(i.workSets)
    const old = bestE1rm(before.filter((b) => b.exerciseId === i.exerciseId).flatMap((b) => b.workSets))
    return now != null && old != null && now > old + 0.01 ? [{ name: i.name, now, before: old }] : []
  })
}

const r2 = (n: number) => Math.round(n * 100) / 100
/**
 * Calentamiento hasta `kg`: la barra sola y luego cerca del 50, 70 y 85 %, con menos repeticiones cada vez. Es una regla habitual de gimnasio, no una prescripción.
 * Redondea hacia abajo a lo que se puede cargar: con barra, el par de discos más chico (2,5 kg); si no, el salto del ejercicio.
 * Se salta el paso que apenas cambia respecto del anterior (menos del 10 % del peso de trabajo).
 */
export function warmups(kg: number, step: number, barKg?: number): WorkSet[] {
  const [base, jump] = barKg != null ? [barKg, 2.5] : [0, step > 0 ? step : 2.5]
  const out: WorkSet[] = []
  for (const [share, reps] of [[0, 10], [0.5, 8], [0.7, 5], [0.85, 3]]) {
    const w = r2(base + Math.max(0, Math.floor((kg * share - base) / jump + 1e-9)) * jump)
    if (w > 0 && w < kg && (!out.length || w - out.at(-1)!.weightKg! >= kg * 0.1)) out.push({ type: 'calentamiento', weightKg: w, reps, rir: null, completedAt: null })
  }
  return out
}

/** Nombre de cada serie: las de calentamiento se cuentan aparte, así la primera efectiva siempre es la 1. */
export const setName = (sets: WorkSet[], i: number) => `${isWarm(sets[i]) ? 'calentamiento' : 'serie'} ${sets.slice(0, i + 1).filter((w) => isWarm(w) === isWarm(sets[i])).length}`

type Load = { sets: number; incrementKg: number; assist?: boolean; workSets: WorkSet[] }
/** Semana suave: la mitad de las series (hacia arriba) y cerca de 10 % menos de peso. La ayuda de una máquina no se toca: bajarla sería más difícil. `minKg`: lo que pesa la barra sola. */
export function ease<T extends Load>(item: T, minKg = 0): T {
  const sets = Math.ceil(item.sets / 2)
  const step = item.incrementKg || 2.5
  const lighter = (kg: number) => Math.max(Math.min(kg, Math.max(step, minKg)), r2(Math.floor((kg * 0.9) / step + 1e-9) * step))
  return { ...item, sets, workSets: item.workSets.slice(0, sets).map((w) => (item.assist || !w.weightKg ? w : { ...w, weightKg: lighter(w.weightKg) })) }
}
