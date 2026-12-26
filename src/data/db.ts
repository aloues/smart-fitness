import Dexie, { type DBCoreMutateResponse, type DBCoreTransaction, type EntityTable } from 'dexie'
import { scale, type Nutrients } from '../domain/nutrition'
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
  /** Ocupa el día entero: se muestra, pero no cruza con nada ni quita huecos. */
  allDay?: boolean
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
  /** Músculos que ayudan: cuentan como apoyo, aparte de las series directas. */
  secondary?: string[]
  /** Se hace un lado a la vez: las repeticiones son por lado. */
  perSide?: boolean
  /** La máquina ayuda: el peso anotado es la ayuda, no la carga. */
  assist?: boolean
}

export interface RoutineItem {
  exerciseId: string
  sets: number
  repMin: number
  repMax: number
  restSec: number
  targetRir: number | null
  /** Peso con el que empezar la primera vez; después manda lo que se hizo. */
  weightKg?: number | null
  /** Ejercicios con el mismo grupo se alternan como superserie. */
  group?: string
}

export interface Routine {
  id: string
  name: string
  items: RoutineItem[]
  updatedAt: string
  /** De qué día de «Rutinas listas» se copió: así no se ofrece dos veces. */
  program?: string
}

export interface SessionItem extends RoutineItem {
  name: string
  incrementKg: number
  perSide?: boolean
  assist?: boolean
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
  /** Milisegundos que quedaban al pausar; mientras está en pausa restEndAt es null. */
  restPausedMs?: number | null
  /** Se hizo en una semana suave: no sirve de referencia para los pesos de la próxima. */
  easy?: true
  /** Se hizo la versión corta: su duración no sirve para estimar la rutina completa. */
  short?: true
  /** Vino de Hevy o Strong: su clave allí, para no traerla dos veces. El id es propio: deshacer en un teléfono no borra lo de otro. */
  imported?: string
}

/** Preferencias: una fila propia en `profile`, así se sincroniza sin tabla nueva. */
export interface Prefs {
  id: 'prefs'
  restSec?: number
  /** Peso de la barra por ejercicio, si no es la de 20 kg. */
  barKg?: Record<string, number>
  /** Avisar con sonido al acabar el descanso. Sin dato, sí. */
  sound?: boolean
  /** Avisos con la app cerrada. Sin dato, sí. */
  pushRest?: boolean
  pushAgenda?: boolean
  pushGym?: boolean
  pushMeals?: boolean
  pushWeigh?: boolean
  /** Sin dato, no: tres avisos al día solo para quien los pide. */
  pushWater?: boolean
  /** Horas en que no se pregunta nada: [desde, hasta]. */
  quiet?: [string, string]
  /** Respuesta a la propuesta de semana suave: su lunes, y si se aceptó. */
  easyWeek?: { monday: string; on: boolean }
  /** Calendario que la app creó en Google Calendar. */
  gcalId?: string
  /** Alimentos del plan que no come: se saltan las opciones que los llevan. */
  avoid?: string[]
}

/** Nota propia de un ejercicio: altura del asiento, agarre… Una fila por ejercicio: dos teléfonos no se pisan. */
export interface Note {
  id: `nota:${string}` // nota:<ejercicio>
  text: string
}

/** Comida que se repite: sus alimentos con los valores de cuando se guardó. Una fila por favorita. */
export interface Favorite {
  id: `fav:${string}`
  name: string
  items: ({ foodId: string; name: string; grams: number } & Nutrients)[] // valores por 100 g
  createdAt: string
}

/** Opción elegida para una comida de un día. Una fila por elección: dos teléfonos no se pisan. */
export interface PlanPick {
  id: `plan:${string}:${string}` // plan:<fecha>:<comida>
  v: number
}

/** Cuánto se compró de un alimento para una semana. */
export interface Bought {
  id: `compra:${string}:${string}` // compra:<lunes>:<alimento>
  grams: number
}

/** Respuesta a la revisión semanal; queda como historial de por qué cambió una meta. */
export interface CheckInLog {
  id: `revision-${string}`
  accepted: boolean
  delta: number
  pct: number
  at: string
}

/** Foto de progreso. Vive solo en este dispositivo: no está en SYNCED, así que ni sube a la nube ni va en la copia. */
export interface Photo {
  id: string
  localDate: string
  view: 'frente' | 'lado' | 'espalda'
  /** JPEG ya reducido y sin metadatos. Bytes y no Blob: Safari ha perdido Blobs guardados en IndexedDB. */
  jpeg: Uint8Array<ArrayBuffer>
  createdAt: string
}

export type MealType = 'desayuno' | 'almuerzo' | 'cena' | 'snack'
export const MEAL_TYPES: { id: MealType; label: string }[] = [
  { id: 'desayuno', label: 'Desayuno' },
  { id: 'almuerzo', label: 'Almuerzo' },
  { id: 'cena', label: 'Cena' },
  { id: 'snack', label: 'Snacks' },
]

/** Valores nutricionales por 100 g, tal como los ingresó el usuario. */
export interface Food extends Nutrients {
  id: string
  name: string
  brand?: string
  source: 'etiqueta' | 'personal' | 'receta' | 'referencia' | 'openfoodfacts'
  /** EAN-13, EAN-8 o UPC normalizado (ver domain/barcode). */
  barcode?: string
  createdAt: string
  /** Gramos de una porción (recetas). */
  servingG?: number
  recipe?: { items: { foodId: string; name: string; grams: number }[]; yieldG: number; servings: number; weighed?: boolean }
}

/** Snapshot: editar el alimento después no cambia lo ya registrado. */
export interface MealItem extends Nutrients {
  id: string
  localDate: string
  mealType: MealType
  foodId: string
  foodName: string
  grams: number
  /** Hora en que se comió (HH:MM). Sin ella se usa la del registro, si fue el mismo día. */
  time?: string
  /** Vino de «Registrar» en el plan: evita anotarla dos veces. */
  plan?: true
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
  /** Diferencia de kcal, en carbohidratos, entre un día de entreno y uno de descanso. Lo demás de la meta es el promedio de la semana. */
  swing?: number
}

export const SYNCED = ['foods', 'mealItems', 'waterLogs', 'goals', 'exercises', 'routines', 'sessions', 'events', 'bodyMetrics', 'profile'] as const
export const LEGACY_OUTBOX = 'sf-outbox'
export const outboxVersion = (op: 'u' | 'd') => `${op}:${crypto.randomUUID()}`
export const remoteTx = new WeakSet<DBCoreTransaction>()
type OutboxEntry = { key: string; version: string | number }

export function createDb() {
  const db = new Dexie('smart-fitness') as Dexie & {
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
    outbox: EntityTable<OutboxEntry, 'key'>
    photos: EntityTable<Photo, 'id'>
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
  db.version(6).stores({ outbox: 'key' })
  // La biblioteca creció y ahora trae músculos de apoyo; lo creado por la persona no se toca.
  db.version(7).upgrade((tx) => tx.table('exercises').bulkPut(SEED_EXERCISES))
  db.version(8).upgrade((tx) => tx.table('exercises').bulkPut(SEED_EXERCISES)) // 60 → 114 ejercicios
  db.version(9).stores({ photos: 'id, localDate' })
  db.version(10).stores({ sessions: 'id, status, startedAt, localDate' }) // buscar por día sin leer todos los entrenos
  db.on('populate', (tx) => tx.table('exercises').bulkAdd(SEED_EXERCISES))

  db.use({
    stack: 'dbcore',
    name: 'transactional-outbox',
    create(core) {
      const writes = new WeakMap<DBCoreTransaction, Promise<DBCoreMutateResponse>>()
      return {
        ...core,
        transaction(stores, mode, options) {
          // Se amplía la transacción nativa sin cambiar las tablas que declaró el llamador en Dexie.
          const needsOutbox = mode === 'readwrite' && !stores.includes('outbox') && SYNCED.some((t) => stores.includes(t))
          return core.transaction(needsOutbox ? [...stores, 'outbox'] : stores, mode, options)
        },
        table(name) {
          const table = core.table(name)
          if (!SYNCED.some((t) => t === name)) return table
          return {
            ...table,
            mutate(req) {
              // Las escrituras de esquema y las descargas no son ediciones locales.
              if ((req.trans as IDBTransaction).mode !== 'readwrite' || remoteTx.has(req.trans)) return table.mutate(req)
              // Una lectura previa a un borrado debe quedar junto al borrado, incluso con Promise.all.
              const previous = writes.get(req.trans)
              const write = () => {
                const deleting = req.type === 'delete' || req.type === 'deleteRange'
                const primaryKey = table.schema.primaryKey
                const exercise = name === 'exercises'
                const before = req.type === 'deleteRange'
                  ? table.query({ trans: req.trans, query: { index: primaryKey, range: req.range }, values: exercise }).then(({ result }) => result)
                  : req.type === 'delete' && exercise
                    ? table.getMany({ trans: req.trans, keys: req.keys })
                    : null
                const mutate = (rows: unknown[]) => table.mutate(req).then((result) => {
                  if (req.type === 'deleteRange' && result.numFailures) return result
                  const keys = req.type === 'deleteRange'
                    ? rows.map((value) => exercise ? primaryKey.extractKey!(value) : value)
                    : req.type === 'delete' ? req.keys : (result.results ?? [])
                  const values = keys.flatMap((id, i) => {
                    const row = deleting ? rows[i] : req.type === 'add' || req.type === 'put' ? req.values[i] : undefined
                    return i in result.failures || (exercise && row?.custom === false)
                      ? []
                      : [{ key: `${name}|${id}`, version: outboxVersion(deleting ? 'd' : 'u') }]
                  })
                  if (!values.length) return result
                  return core.table('outbox').mutate({ type: 'put', trans: req.trans, values }).then((written) => {
                    if (written.numFailures) throw Object.values(written.failures)[0]
                    return result
                  })
                })
                return before ? before.then(mutate) : mutate([])
              }
              // Las promesas de Dexie conservan el contexto de la transacción entre solicitudes.
              const pending = (previous ? previous.then(write) : write()).catch((error: unknown) => {
                // Una excepción en un lote puede dejar solicitudes ya emitidas.
                try {
                  req.trans.abort()
                } catch {
                  // La transacción ya terminó.
                }
                throw error
              })
              writes.set(req.trans, pending)
              return pending
            },
          }
        },
      }
    },
  })

  db.on('ready', async () => {
    const legacy = localStorage.getItem(LEGACY_OUTBOX)
    if (legacy === null) return
    await db.transaction('rw', db.outbox, async () => {
      if (await db.outbox.get('|legacy')) return
      const entries = Object.entries(JSON.parse(legacy) as Record<string, string | number>)
      for (const [key, version] of entries) {
        if (SYNCED.some((t) => key.startsWith(`${t}|`)) && !(await db.outbox.get(key))) {
          await db.outbox.add({ key, version })
        }
      }
      // La marca evita reimportar si se cierra la pestaña entre la confirmación y la limpieza.
      await db.outbox.add({ key: '|legacy', version: 1 })
    })
    if (localStorage.getItem(LEGACY_OUTBOX) === legacy) localStorage.removeItem(LEGACY_OUTBOX)
  }, true)
  return db
}

export const db = createDb()
export const prefs = db.table<Prefs, 'prefs'>('profile')
export const notes = db.table<Note, string>('profile')
export const favorites = db.table<Favorite, string>('profile')
export const planPicks = db.table<PlanPick, string>('profile')
export const boughtItems = db.table<Bought, string>('profile')
export const checkIns = db.table<CheckInLog, string>('profile')
// Las claves que empiezan con «|» guardan metadatos y quedan fuera de la cola.
export const pendingEntries = () => db.outbox.where('key').below('|')

/** La meta tal como se guardó. Para mostrar la de un día, `dayGoal` en data/agenda. */
export const goalFor = (date: string) => db.goals.where('validFrom').belowOrEqual(date).last()

/** Nombre con su marca, como se lee en el diario. */
export const foodLabel = (f: Food) => (f.brand ? `${f.name} (${f.brand})` : f.name)

export async function logFood(food: Food, grams: number, mealType: MealType, localDate: string, extra?: Pick<MealItem, 'plan'>) {
  const item: MealItem = {
    ...scale(food, grams),
    ...extra,
    id: crypto.randomUUID(),
    localDate,
    mealType,
    foodId: food.id,
    foodName: foodLabel(food),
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
