// Metas según objetivo y plan de comidas a partir de un catálogo. Todo es estimación inicial.
import { estimateTdee, type Macros } from './nutrition'

export type Objective = 'perder' | 'mantener' | 'ganar'
export const OBJECTIVES: { id: Objective; label: string; hint: string }[] = [
  { id: 'perder', label: 'Bajar grasa', hint: '≈20 % menos que tu mantenimiento' },
  { id: 'mantener', label: 'Mantenerme', hint: 'Comer lo que gastas' },
  { id: 'ganar', label: 'Ganar músculo', hint: '≈10 % más que tu mantenimiento' },
]

export interface Profile {
  id: 'me'
  objective: Objective
  c: 5 | -161
  age: number
  heightCm: number
  weightKg: number
  activity: number
  updatedAt: string
}

const KCAL_FACTOR: Record<Objective, number> = { perder: 0.8, mantener: 1, ganar: 1.1 }
const PROTEIN_PER_KG: Record<Objective, number> = { perder: 2.0, mantener: 1.6, ganar: 1.8 }
const r10 = (n: number) => Math.round(n / 10) * 10

/** Metas diarias: kcal por objetivo (nunca bajo el metabolismo basal), proteína g/kg, grasa 25 %, resto carbohidratos. */
export function goalsFor(p: Omit<Profile, 'id' | 'updatedAt'>) {
  const est = estimateTdee({ kg: p.weightKg, cm: p.heightCm, age: p.age, c: p.c, activity: p.activity })
  if (!est) return null
  const kcal = r10(Math.max(est.bmr, est.tdee * KCAL_FACTOR[p.objective]))
  const protein_g = Math.round(PROTEIN_PER_KG[p.objective] * p.weightKg)
  const fat_g = Math.round((kcal * 0.25) / 9)
  const carbs_g = Math.max(0, Math.round((kcal - protein_g * 4 - fat_g * 9) / 4))
  return { kcal, protein_g, carbs_g, fat_g, water_ml: Math.round((35 * p.weightKg) / 50) * 50, tdee: r10(est.tdee) }
}

type Swinging = { kcal: number | null; carbs_g: number | null; swing?: number }
/**
 * Meta de un día: más carbohidratos si se entrena y menos si se descansa. `swing` es la diferencia de kcal entre un día y otro;
 * se reparte para que la semana sume lo mismo. `gym` son los días de entreno de esa semana. Un día de descanso conserva al menos la mitad de sus carbohidratos
 * y no baja de `floor` (lo que gasta el cuerpo en reposo).
 */
export function goalOn<T extends Swinging>(goal: T, date: string, gym: string[], floor = 0): T & { shift: number } {
  const t = gym.length
  if (!goal.swing || !goal.kcal || !goal.carbs_g || !t || t >= 7) return { ...goal, shift: 0 }
  const swing = Math.max(0, Math.min(goal.swing, (goal.carbs_g * 2 * 7) / t, ((goal.kcal - floor) * 7) / t))
  const shift = r10((swing * (gym.includes(date) ? 7 - t : -t)) / 7) || 0 // sin el cero negativo
  return { ...goal, kcal: goal.kcal + shift, carbs_g: Math.round(goal.carbs_g + shift / 4), shift }
}

// ---- Plan de comidas ----

export type PlanFood = Macros & { id: string; name: string; kcal: number; protein_g: number; carbs_g: number; fat_g: number }
/**
 * Rol en la comida: P/C/F se ajustan para cubrir proteína, carbohidratos y grasa; 'fijo' usa g. Con dos del mismo rol, el segundo pone lo que no alcanza el primero.
 * `step`: lo mínimo que se puede servir de más o de menos (un huevo, una rebanada). `min` y `max`: lo normal en un plato. `extra`: completa lo que falta y se omite si es poco o si la persona no lo come.
 */
export type Slot = { food: string; role: 'P' | 'C' | 'F' | 'fijo'; g?: number; step?: number; min?: number; max?: number; extra?: boolean }
export type PlanItem = { food: PlanFood; grams: number }

export const MEAL_SHARE = { desayuno: 0.25, almuerzo: 0.35, cena: 0.25, snack: 0.15 } as const

const KEY = { P: 'protein_g', C: 'carbs_g', F: 'fat_g' } as const

/** Cantidad de cada alimento para acercarse a la meta de la comida, en porciones que se pueden servir. */
export function solveMeal(slots: Slot[], catalog: Record<string, PlanFood>, target: { protein_g: number; carbs_g: number; fat_g: number }): PlanItem[] {
  const step = (s: Slot) => s.step ?? 5
  const g = slots.map((s) => (s.role === 'fijo' ? Math.round((s.g ?? 100) / step(s)) * step(s) : 0))
  const fixed = slots.map((s) => s.role === 'fijo')
  const solve = () => {
    for (let it = 0; it < 6; it++) {
      slots.forEach((s, i) => {
        if (s.role === 'fijo' || fixed[i]) return
        const k = KEY[s.role]
        const others = slots.reduce((a, o, j) => (j === i || (j > i && o.role === s.role && !fixed[j]) ? a : a + (catalog[o.food][k] * g[j]) / 100), 0)
        g[i] = Math.min(s.max ?? 600, Math.max(s.extra ? 0 : (s.min ?? 0), catalog[s.food][k] > 0 ? ((target[k] - others) * 100) / catalog[s.food][k] : 0)) // corregido a cero no cubre nada
      })
    }
  }
  // Primero se redondea lo que va por piezas grandes; lo que se sirve a gusto corrige después la diferencia.
  const order = slots.map((_, i) => i).filter((i) => !fixed[i]).sort((a, b) => step(slots[b]) * catalog[slots[b].food].kcal - step(slots[a]) * catalog[slots[a].food].kcal)
  for (const i of order) {
    solve()
    const s = slots[i]
    const least = s.extra ? (s.min ?? 0) : 0
    // Un extra pequeño se sirve entero o no se sirve: lo que quede más cerca.
    g[i] = g[i] < least ? (g[i] >= least / 2 ? least : 0) : Math.round(g[i] / step(s)) * step(s)
    fixed[i] = true
  }
  return slots.map((s, i) => ({ food: catalog[s.food], grams: Math.round(g[i] * 10) / 10 })).filter((x) => x.grams > 0)
}

export function totals(items: PlanItem[]) {
  const t = { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 }
  for (const { food, grams } of items) for (const k of Object.keys(t) as (keyof typeof t)[]) t[k] += (food[k] * grams) / 100
  return t
}

// ---- Semana y compras ----

type Goal3 = { protein_g: number; carbs_g: number; fat_g: number }
type MealId = keyof typeof MEAL_SHARE
/** Cambia de opción cada día para no repetir siempre lo mismo. */
const dayIndex = (date: string) => Math.floor(Date.parse(date) / 86_400_000)

/** Comida planificada de un día. `pick` es la opción elegida; si lleva algo que la persona no come se pasa a la siguiente. null = ninguna sirve. */
export function planMeal(meal: MealId, date: string, goal: Goal3, templates: Record<MealId, Slot[][]>, catalog: Record<string, PlanFood>, pick?: number, avoid: string[] = []) {
  const options = templates[meal]
  const from = pick ?? dayIndex(date)
  const v = options.map((_, i) => (from + i) % options.length).find((i) => !options[i].some((s) => !s.extra && avoid.includes(s.food)))
  if (v === undefined) return null
  const share = MEAL_SHARE[meal]
  const items = solveMeal(options[v].filter((s) => !avoid.includes(s.food)), catalog, { protein_g: goal.protein_g * share, carbs_g: goal.carbs_g * share, fat_g: goal.fat_g * share })
  return { v, items, t: totals(items) }
}

/** Suma lo que se necesita de cada alimento, en gramos. */
export function shopping(items: PlanItem[]) {
  const out = new Map<string, PlanItem>()
  for (const { food, grams } of items) out.set(food.id, { food, grams: (out.get(food.id)?.grams ?? 0) + grams })
  return [...out.values()]
}
