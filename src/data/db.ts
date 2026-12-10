import Dexie, { type EntityTable } from 'dexie'
import { scale, type Macros } from '../domain/nutrition'
import type { WorkSet } from '../domain/training'
import type { Recurring } from '../domain/schedule'
import type { Profile } from '../domain/plan'

export interface BodyMetric {
  id: string
  localDate: string
  weightKg: number | null
  waistCm: number | null
  recordedAt: string
}

export type EventType = 'gym' | 'comida' | 'agua' | 'descanso' | 'trabajo' | 'otro'

export interface EventOverride {
  status?: 'hecho' | 'omitido'
  start?: string
  end?: string
}

/** Evento propio (único o semanal). Los cambios de un solo día van en `overrides[fecha]`. */
export interface CalendarEvent extends Recurring {
  id: string
  title: string
  type: EventType
  start: string // HH:MM local
  end: string
  routineId: string | null
  mealType: MealType | null
  overrides: Record<string, EventOverride>
  createdAt: string
}
import { SEED_EXERCISES } from './exercises'

export interface Exercise {
  id: string
  name: string
  muscle: string
  equipment: string
  /** Menor salto de carga disponible en esa máquina/barra (kg). */
  incrementKg: number
  custom: boolean
}

export interface RoutineItem {
  exerciseId: string
  sets: number
  repMin: number
  repMax: number
  restSec: number
  targetRir: number | null
}

export interface Routine {
  id: string
  name: string
  items: RoutineItem[]
  updatedAt: string
}

export interface SessionItem extends RoutineItem {
  name: string
  incrementKg: number
  workSets: WorkSet[]
}

export interface Session {
  id: string
  routineId: string | null
  name: string
  localDate: string
  startedAt: string
  endedAt: string | null
  status: 'activa' | 'terminada' | 'cancelada'
  items: SessionItem[]
  /** Fin del descanso en ms epoch; persiste para sobrevivir al cierre de la app. */
  restEndAt: number | null
}

export type MealType = 'desayuno' | 'almuerzo' | 'cena' | 'snack'
export const MEAL_TYPES: { id: MealType; label: string }[] = [
  { id: 'desayuno', label: 'Desayuno' },
  { id: 'almuerzo', label: 'Almuerzo' },
  { id: 'cena', label: 'Cena' },
  { id: 'snack', label: 'Snacks' },
]

/** Valores nutricionales por 100 g, tal como los ingresó el usuario. */
export interface Food extends Macros {
  id: string
  name: string
  brand?: string
  source: 'etiqueta' | 'personal' | 'receta' | 'referencia'
  createdAt: string
  /** Gramos de una porción (recetas). */
  servingG?: number
  recipe?: { items: { foodId: string; name: string; grams: number }[]; yieldG: number; servings: number }
}

/** Snapshot: editar el alimento después no cambia lo ya registrado. */
export interface MealItem extends Macros {
  id: string
  localDate: string
  mealType: MealType
  foodId: string
  foodName: string
  grams: number
  createdAt: string
}

export interface WaterLog {
  id: string
  localDate: string
  ml: number
  recordedAt: string
}

/** Una fila por día de inicio: las metas pasadas no cambian al configurar nuevas. */
export interface Goal {
  validFrom: string
  kcal: number | null
  protein_g: number | null
  carbs_g: number | null
  fat_g: number | null
  water_ml: number | null
}

export const db = new Dexie('smart-fitness') as Dexie & {
  foods: EntityTable<Food, 'id'>
  mealItems: EntityTable<MealItem, 'id'>
  waterLogs: EntityTable<WaterLog, 'id'>
  goals: EntityTable<Goal, 'validFrom'>
  exercises: EntityTable<Exercise, 'id'>
  routines: EntityTable<Routine, 'id'>
  sessions: EntityTable<Session, 'id'>
  events: EntityTable<CalendarEvent, 'id'>
  bodyMetrics: EntityTable<BodyMetric, 'id'>
  profile: EntityTable<Profile, 'id'>
}
db.version(1).stores({
  foods: 'id, name',
  mealItems: 'id, localDate',
  waterLogs: 'id, localDate',
  goals: 'validFrom',
})
// Biblioteca inicial: 'populate' en instalaciones nuevas, 'upgrade' en las que venían de v1.
db.version(2)
  .stores({
    exercises: 'id, name',
    routines: 'id, name',
    sessions: 'id, status, startedAt',
  })
  .upgrade((tx) => tx.table('exercises').bulkAdd(SEED_EXERCISES))
db.version(3).stores({ events: 'id, startDate' })
db.version(4).stores({ bodyMetrics: 'id, localDate' })
db.version(5).stores({ profile: 'id' })
db.on('populate', (tx) => tx.table('exercises').bulkAdd(SEED_EXERCISES))

export const goalFor = (date: string) => db.goals.where('validFrom').belowOrEqual(date).last()

export async function logFood(food: Food, grams: number, mealType: MealType, localDate: string) {
  const item: MealItem = {
    ...scale(food, grams),
    id: crypto.randomUUID(),
    localDate,
    mealType,
    foodId: food.id,
    foodName: food.brand ? `${food.name} (${food.brand})` : food.name,
    grams,
    createdAt: new Date().toISOString(),
  }
  await db.mealItems.add(item)
  return item
}

export const addWater = (ml: number, localDate: string) =>
  db.waterLogs.add({ id: crypto.randomUUID(), localDate, ml, recordedAt: new Date().toISOString() })

export async function exportAll() {
  const [foods, mealItems, waterLogs, goals, exercises, routines, sessions, events, bodyMetrics, profile] = await Promise.all([
    db.foods.toArray(),
    db.mealItems.toArray(),
    db.waterLogs.toArray(),
    db.goals.toArray(),
    db.exercises.where('id').noneOf(SEED_EXERCISES.map((e) => e.id)).toArray(),
    db.routines.toArray(),
    db.sessions.toArray(),
    db.events.toArray(),
    db.bodyMetrics.toArray(),
    db.profile.toArray(),
  ])
  return { schema_version: 5, exported_at: new Date().toISOString(), foods, mealItems, waterLogs, goals, exercises, routines, sessions, events, bodyMetrics, profile }
}
