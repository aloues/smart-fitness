// La línea del día: junta lo comido, lo entrenado y lo planificado en un solo orden. Funciones puras.
import type { Occurrence } from '../data/agenda'
import type { Food, MealItem, MealType, Session } from '../data/db'
import { localDate } from '../lib/dates'
import { toHHMM, toMin } from './schedule'

/** Hora habitual de cada comida: solo ordena lo que no tiene hora conocida, nunca se muestra como dato. */
const USUAL: Record<MealType, number> = { desayuno: 480, almuerzo: 780, snack: 1020, cena: 1200 }

/** Comida que toca según la hora. */
export const mealByHour = (h: number): MealType => (h < 11 ? 'desayuno' : h < 16 ? 'almuerzo' : h < 19 ? 'snack' : 'cena')

export type Entry =
  | { kind: 'comida'; key: string; at: number; time: string | null; mealType: MealType; items: MealItem[] }
  | { kind: 'falta'; key: string; at: number; mealType: MealType }
  | { kind: 'sesion'; key: string; at: number; time: string; end: string | null; session: Session }
  | { kind: 'evento'; key: string; at: number; time: string; end: string; occ: Occurrence }
  | { kind: 'ahora'; key: string; at: number; time: string }

const hhmm = (iso: string) => {
  const d = new Date(iso)
  return toHHMM(d.getHours() * 60 + d.getMinutes())
}

/** Hora en que se comió: la indicada o, si se anotó ese mismo día, la del registro. null = no se sabe. */
export const mealTime = (i: MealItem) => i.time ?? (i.createdAt && localDate(new Date(i.createdAt)) === i.localDate ? hhmm(i.createdAt) : null)

/** Un plato por comida; los snacks se separan por hora porque puede haber varios. */
export function groupMeals(items: MealItem[]) {
  const groups = new Map<string, Extract<Entry, { kind: 'comida' }>>()
  for (const i of items) {
    const time = mealTime(i)
    const key = i.mealType === 'snack' ? `snack-${time}` : i.mealType
    const g = groups.get(key) ?? { kind: 'comida', key, at: 0, time: null, mealType: i.mealType, items: [] }
    g.items.push(i)
    if (time && (!g.time || time < g.time)) g.time = time
    g.at = g.time ? toMin(g.time) : USUAL[i.mealType]
    groups.set(key, g)
  }
  return [...groups.values()].sort((a, b) => a.at - b.at)
}

/**
 * Qué comidas planificadas ya se cumplieron con lo registrado. De snacks puede haber varios al día:
 * cada uno registrado cumple solo el planificado más cercano a su hora.
 */
export function mealsDone(planned: { id: string; start: string; mealType: MealType }[], meals: MealItem[]) {
  const done = new Set(planned.filter((p) => p.mealType !== 'snack' && meals.some((m) => m.mealType === p.mealType)).map((p) => p.id))
  const free = planned.filter((p) => p.mealType === 'snack').sort((a, b) => a.start.localeCompare(b.start))
  for (const g of groupMeals(meals.filter((m) => m.mealType === 'snack'))) {
    const i = g.time ? free.reduce((best, p, n) => (Math.abs(toMin(p.start) - g.at) < Math.abs(toMin(free[best].start) - g.at) ? n : best), 0) : 0
    const [hit] = free.splice(i, 1)
    if (hit) done.add(hit.id)
  }
  return done
}

export function dayLine(o: { meals: MealItem[]; sessions: Session[]; occurrences: Occurrence[]; nowMin: number | null }): Entry[] {
  const eaten = new Set(o.meals.map((m) => m.mealType))
  const out: Entry[] = [...groupMeals(o.meals)]
  for (const s of o.sessions) {
    const time = hhmm(s.startedAt)
    out.push({ kind: 'sesion', key: s.id, at: toMin(time), time, end: s.endedAt && hhmm(s.endedAt), session: s })
  }
  const planned = new Set<MealType>()
  const active = o.sessions.find((s) => s.status === 'activa')
  for (const occ of o.occurrences) {
    const { ev } = occ
    if (ev.type === 'comida' && ev.mealType) {
      if (occ.auto) continue // ya está en la línea como comida real
      planned.add(ev.mealType)
    }
    if (ev.type === 'gym' && (occ.auto || (active && (!ev.routineId || ev.routineId === active.routineId)))) continue
    out.push({ kind: 'evento', key: ev.id, at: toMin(occ.start), time: occ.start, end: occ.end, occ })
  }
  for (const mealType of ['desayuno', 'almuerzo', 'cena'] as const)
    if (!eaten.has(mealType) && !planned.has(mealType)) out.push({ kind: 'falta', key: `falta-${mealType}`, at: USUAL[mealType], mealType })
  if (o.nowMin != null) out.push({ kind: 'ahora', key: 'ahora', at: o.nowMin + 0.5, time: toHHMM(o.nowMin) })
  return out.sort((a, b) => a.at - b.at)
}

/** Qué quedó sin anotar en un día ya pasado. Las comidas solo se preguntan si ese día se registró alguna: si no, es que no se quiso llevar la cuenta. */
export function forgotten(line: Entry[]) {
  const gym = line.find((e): e is Extract<Entry, { kind: 'evento' }> => e.kind === 'evento' && e.occ.ev.type === 'gym' && e.occ.status === 'planificado')?.occ
  const some = line.some((e) => e.kind === 'comida')
  const meals = line.flatMap((e) => (!some ? [] : e.kind === 'falta' ? [e.mealType] : e.kind === 'evento' && e.occ.status === 'planificado' && e.occ.ev.mealType ? [e.occ.ev.mealType] : []))
  return { gym, meals: [...new Set(meals)] }
}

/** Lo siguiente con acción propia (entrenar o comer) que aún no termina. */
export const nextUp = (line: Entry[], nowMin: number) =>
  line.find((e): e is Extract<Entry, { kind: 'evento' }> => e.kind === 'evento' && e.occ.status === 'planificado' && (e.occ.ev.type === 'gym' || !!e.occ.ev.mealType) && toMin(e.end) >= nowMin)

/**
 * Qué comida ya registrada antes acerca más a la proteína que falta sin pasarse de la energía que queda.
 * Solo usa lo que la persona come de verdad; si no hay nada que encaje, no inventa.
 */
export function proteinIdea(missing: number, kcalLeft: number | null, history: MealItem[]) {
  if (missing < 10) return null
  let best: MealItem | null = null
  for (const i of history) {
    if (i.protein_g == null || i.protein_g < 10 || i.kcal == null || (kcalLeft != null && i.kcal > kcalLeft)) continue
    const [a, b] = [Math.min(i.protein_g, missing), best ? Math.min(best.protein_g!, missing) : 0]
    if (a > b || (a === b && i.kcal < best!.kcal!)) best = i
  }
  return best
}

/** Alimentos en el orden en que se van a necesitar: los habituales de esa comida, luego los últimos usados. */
export function rankFoods(foods: Food[], history: MealItem[], mealType: MealType) {
  const use = new Map<string, { here: number; last: string; grams: number }>()
  for (const i of history) {
    const u = use.get(i.foodId) ?? { here: 0, last: '', grams: i.grams }
    if (i.mealType === mealType) u.here++
    if (i.createdAt >= u.last) Object.assign(u, { last: i.createdAt, grams: i.grams })
    use.set(i.foodId, u)
  }
  return foods
    .map((food) => ({ food, use: use.get(food.id) }))
    .sort((a, b) => (b.use?.here ?? 0) - (a.use?.here ?? 0) || (b.use?.last ?? '').localeCompare(a.use?.last ?? '') || a.food.name.localeCompare(b.food.name))
    .map(({ food, use }) => ({ food, grams: use?.grams ?? Math.round(food.servingG ?? 100), used: !!use, usual: (use?.here ?? 0) > 1 }))
}
