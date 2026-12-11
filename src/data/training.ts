import type { WorkSet } from '../domain/training'
import { localDate } from '../lib/dates'
import { db, prefs, type Exercise, type Prefs, type Routine, type RoutineItem, type Session, type SessionItem } from './db'

export const DEFAULT_ITEM: Omit<RoutineItem, 'exerciseId'> = { sets: 3, repMin: 8, repMax: 12, restSec: 180, targetRir: 2 }
export const REST_PRESETS = [60, 90, 120, 180, 240, 300]

/** Valores de un ejercicio nuevo, con el descanso elegido en Ajustes. */
export async function defaultItem() {
  const p = await prefs.get('prefs')
  return { ...DEFAULT_ITEM, ...(p?.restSec && { restSec: p.restSec }) }
}

/** Cambia una preferencia sin perder las demás. */
export const setPrefs = (p: Partial<Omit<Prefs, 'id'>>) => db.transaction('rw', db.profile, async () => void (await prefs.put({ ...(await prefs.get('prefs')), ...p, id: 'prefs' })))

export const activeSession = () => db.sessions.where('status').equals('activa').first()

/** Sesiones terminadas, de la más reciente a la más antigua. */
export const finishedSessions = () =>
  db.sessions
    .where('status')
    .equals('terminada')
    .toArray()
    .then((s) => s.sort((a, b) => b.startedAt.localeCompare(a.startedAt)))

/** Series de la última sesión terminada que incluyó el ejercicio. */
export async function lastSetsFor(exerciseId: string): Promise<WorkSet[] | null> {
  for (const s of await finishedSessions()) {
    const item = s.items.find((i) => i.exerciseId === exerciseId)
    if (item) return item.workSets.filter((w) => w.completedAt)
  }
  return null
}

/** Arma un ejercicio de sesión con pesos/reps precargados de la última vez (sin marcar como hechos). */
export async function sessionItem(ex: Exercise, plan: Omit<RoutineItem, 'exerciseId'>): Promise<SessionItem> {
  const last = (await lastSetsFor(ex.id))?.filter((w) => w.type !== 'calentamiento') ?? []
  const workSets: WorkSet[] = Array.from({ length: plan.sets }, (_, i) => {
    const prev = last[i] ?? last.at(-1)
    return { type: 'efectiva', weightKg: prev?.weightKg ?? null, reps: prev?.reps ?? null, rir: null, completedAt: null }
  })
  return { ...plan, exerciseId: ex.id, name: ex.name, incrementKg: ex.incrementKg, perSide: ex.perSide, assist: ex.assist, workSets }
}

/** Solo una sesión activa: si ya hay una, se devuelve esa. */
export async function startSession(routine: Routine | null): Promise<Session> {
  const current = await activeSession()
  if (current) return current
  const items: SessionItem[] = []
  for (const it of routine?.items ?? []) {
    const ex = await db.exercises.get(it.exerciseId)
    if (ex) items.push(await sessionItem(ex, it))
  }
  const session: Session = {
    id: crypto.randomUUID(),
    routineId: routine?.id ?? null,
    name: routine?.name ?? 'Entreno libre',
    localDate: localDate(),
    startedAt: new Date().toISOString(),
    endedAt: null,
    status: 'activa',
    items,
    restEndAt: null,
  }
  await db.sessions.add(session)
  return session
}

export const saveItems = (id: string, items: SessionItem[], restEndAt?: number | null) =>
  db.sessions.update(id, restEndAt === undefined ? { items } : { items, restEndAt, restPausedMs: null })

/** Cambia los ejercicios a partir de lo último guardado: dos toques seguidos no se pisan. */
export const patchItems = (id: string, fn: (items: SessionItem[]) => SessionItem[], restEndAt?: number | null) =>
  db.transaction('rw', db.sessions, async () => {
    const s = await db.sessions.get(id)
    if (s) await saveItems(id, fn(s.items), restEndAt)
  })

/** Cambia solo el descanso, leyendo lo último guardado: ni pisa series ni pierde toques seguidos. */
const changeRest = (id: string, fn: (s: Session) => void) => db.sessions.where('id').equals(id).modify(fn)

/** Pausa o reanuda el descanso; la hora de fin se recalcula, no se cuenta con un intervalo. */
export const toggleRest = (id: string, now = Date.now()) =>
  changeRest(id, (s) => {
    if (s.restPausedMs != null) Object.assign(s, { restEndAt: now + s.restPausedMs, restPausedMs: null })
    else if (s.restEndAt) Object.assign(s, { restEndAt: null, restPausedMs: Math.max(0, s.restEndAt - now) })
  })

/** Suma o resta tiempo, también en pausa. Si no queda nada, el descanso termina. */
export const shiftRest = (id: string, ms: number, now = Date.now()) =>
  changeRest(id, (s) => {
    if (s.restPausedMs != null) s.restPausedMs = s.restPausedMs + ms > 0 ? s.restPausedMs + ms : null
    else if (s.restEndAt) s.restEndAt = s.restEndAt + ms > now ? s.restEndAt + ms : null
  })

/** Termina el descanso. Con `seen` (al vencer solo) únicamente si sigue siendo ese: si ya empezó otro, continúa. */
export const endRest = (id: string, seen?: number | null) =>
  changeRest(id, (s) => {
    if (seen === undefined || s.restEndAt === seen) Object.assign(s, { restEndAt: null, restPausedMs: null })
  })

export const endSession = (id: string, status: 'terminada' | 'cancelada') =>
  db.sessions.update(id, { status, endedAt: new Date().toISOString(), restEndAt: null, restPausedMs: null })
