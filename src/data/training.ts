import { weekStart } from '../domain/progress'
import { completeSet, ease, endTime, isWarm, nextInGroup, type WorkSet } from '../domain/training'
import { shorten } from '../domain/week'
import { localDate } from '../lib/dates'
import { db, prefs, type Exercise, type Prefs, type Routine, type RoutineItem, type Session, type SessionItem } from './db'

export const DEFAULT_ITEM: Omit<RoutineItem, 'exerciseId'> = { sets: 3, repMin: 8, repMax: 12, restSec: 180, targetRir: 2 }
/** Barra olímpica; si es otra, se elige en las opciones del ejercicio. */
export const BAR_KG = 20
export const REST_PRESETS = [60, 90, 120, 180, 240, 300]

/** Valores de un ejercicio nuevo, con el descanso elegido en Ajustes. */
export async function defaultItem() {
  const p = await prefs.get('prefs')
  return { ...DEFAULT_ITEM, ...(p?.restSec && { restSec: p.restSec }) }
}

/**
 * Cambia una preferencia sin perder las demás, ni lo que otra pestaña acabe de guardar.
 * `fn` corre más tarde: lo que venga de una casilla o lista se lee antes, porque React ya la habrá devuelto a su valor anterior.
 */
export const setPrefs = (fn: (p: Partial<Prefs>) => Partial<Prefs>) =>
  db.transaction('rw', db.profile, async () => {
    const p = (await prefs.get('prefs')) ?? {}
    await prefs.put({ ...p, ...fn(p), id: 'prefs' })
  })

export const activeSession = () => db.sessions.where('status').equals('activa').first()

/** Sesiones terminadas, de la más reciente a la más antigua. */
export const finishedSessions = () =>
  db.sessions
    .where('status')
    .equals('terminada')
    .toArray()
    .then((s) => s.sort((a, b) => b.startedAt.localeCompare(a.startedAt)))

/** Series de la última sesión terminada en que se trabajó el ejercicio: si solo se calentó, no cuenta. Una semana suave solo vale si no hay otra. */
export async function lastSetsFor(exerciseId: string, done?: Session[]): Promise<WorkSet[] | null> {
  const all = done ?? (await finishedSessions())
  for (const s of [...all.filter((x) => !x.easy), ...all.filter((x) => x.easy)]) {
    const item = s.items.find((i) => i.exerciseId === exerciseId && i.workSets.some((w) => w.completedAt && !isWarm(w)))
    if (item) return item.workSets.filter((w) => w.completedAt)
  }
  return null
}

/** El ejercicio en versión semana suave, sin bajar de lo que pesa su barra. */
export const easeFor = (item: SessionItem, ex: Exercise, p?: Prefs) => ease(item, ex.equipment === 'Barra' ? (p?.barKg?.[ex.id] ?? BAR_KG) : 0)

/** Arma un ejercicio de sesión con pesos/reps precargados de la última vez (sin marcar como hechos). */
export async function sessionItem(ex: Exercise, plan: Omit<RoutineItem, 'exerciseId'>, done?: Session[]): Promise<SessionItem> {
  const { weightKg: startKg = null, ...rest } = plan // el peso inicial es de este ejercicio: no pasa a otro al cambiarlo
  const last = (await lastSetsFor(ex.id, done))?.filter((w) => !isWarm(w)) ?? []
  const workSets: WorkSet[] = Array.from({ length: plan.sets }, (_, i) => {
    const prev = last[i] ?? last.at(-1)
    // La primera vez se proponen las repeticiones de la rutina, para marcar con un toque; el peso no se inventa.
    const start = prev ?? { weightKg: startKg, reps: plan.repMax }
    return { type: 'efectiva', weightKg: start.weightKg, reps: start.reps, rir: null, completedAt: null }
  })
  return { ...rest, exerciseId: ex.id, name: ex.name, incrementKg: ex.incrementKg, perSide: ex.perSide, assist: ex.assist, workSets }
}

/**
 * Solo una sesión activa: si ya hay una, se devuelve esa. Va en una transacción para que un doble toque no abra dos.
 * Con `past` se anota un entreno ya hecho: nace con su fin y con lo de la última vez marcado como hecho, para solo corregir lo que cambió.
 * Con `short`, la versión corta.
 */
export const startSession = (routine: Routine | null, past?: { start: Date; minutes: number } | null, short = false): Promise<Session> =>
  db.transaction('rw', db.sessions, db.exercises, db.profile, async () => {
    const current = await activeSession()
    if (current) return current
    const start = past?.start ?? new Date()
    const startedAt = start.toISOString()
    const done = (await finishedSessions()).filter((s) => s.startedAt < startedAt) // un entreno pasado no se llena con pesos posteriores
    const p = await prefs.get('prefs')
    const week = p?.easyWeek
    const easy = !!week?.on && week.monday === weekStart(localDate(start))
    const items: SessionItem[] = []
    const list = routine?.items ?? []
    for (const it of short ? shorten(list, easy ? undefined : 2) : list) {
      const ex = await db.exercises.get(it.exerciseId)
      if (!ex) continue
      const item = await sessionItem(ex, it, done)
      items.push(easy ? easeFor(item, ex, p) : item)
    }
    const session: Session = {
      id: crypto.randomUUID(),
      routineId: routine?.id ?? null,
      name: routine?.name ?? 'Entreno libre',
      localDate: localDate(start),
      startedAt,
      endedAt: past ? new Date(start.getTime() + past.minutes * 60_000).toISOString() : null,
      status: 'activa',
      items: past ? markAll(items, startedAt) : items,
      restEndAt: null,
      ...(easy && { easy }),
      ...(short && { short: true as const }),
    }
    await db.sessions.add(session)
    return session
  })

/** Da por hechas las series que faltan y ya tienen repeticiones. Las que no, quedan sin hacer: no se inventan. */
const markAll = (items: SessionItem[], at: string) => items.map((i) => ({ ...i, workSets: i.workSets.map((w) => (w.completedAt || !w.reps ? w : { ...w, completedAt: at })) }))

export const saveItems = (id: string, items: SessionItem[], restEndAt?: number | null) =>
  db.sessions.update(id, restEndAt === undefined ? { items } : { items, restEndAt, restPausedMs: null })

/** Cambia los ejercicios a partir de lo último guardado: dos toques seguidos no se pisan. */
export const patchItems = (id: string, fn: (items: SessionItem[]) => SessionItem[], restEndAt?: number | null) =>
  db.transaction('rw', db.sessions, async () => {
    const s = await db.sessions.get(id)
    if (s) await saveItems(id, fn(s.items), restEndAt)
  })

/**
 * Marca una serie como hecha y pone el descanso que toca, sobre lo último guardado: un doble toque no la repite.
 * Devuelve a qué ejercicio de la superserie pasar, o null.
 */
export const finishSet = (id: string, locate: (items: SessionItem[]) => number, i: number, p: Partial<WorkSet>, now = Date.now()) =>
  db.transaction('rw', db.sessions, async () => {
    const s = await db.sessions.get(id)
    const at = s ? locate(s.items) : -1
    const set = s?.items[at]?.workSets[i]
    if (s?.status !== 'activa' || !set || set.completedAt) return null
    const items = s.items.map((x, j) => (j === at ? { ...x, workSets: completeSet(x.workSets, i, p, s.endedAt ?? new Date(now).toISOString()) } : x))
    const warm = isWarm(set)
    const hop = warm ? null : nextInGroup(items, at) // en superserie se descansa solo al cerrar la ronda
    const over = items.every((x) => x.workSets.every((w) => w.completedAt))
    await saveItems(id, items, warm ? undefined : over || s.endedAt || hop?.rest === false ? null : now + items[at].restSec * 1000)
    return hop && hop.to !== at ? hop.to : null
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

/** Cierra la sesión. Con `all`, antes marca como hechas las series que se olvidaron. */
export const endSession = (id: string, status: 'terminada' | 'cancelada', all = false) =>
  db.transaction('rw', db.sessions, async () => {
    const s = await db.sessions.get(id)
    if (!s) return
    const endedAt = endTime(s)
    await db.sessions.update(id, { status, endedAt, restEndAt: null, restPausedMs: null, ...(all && { items: markAll(s.items, endedAt) }) })
  })

/** Vuelve a abrir un entreno terminado para corregirlo; conserva su fecha y su duración. false = hay otro en curso. */
export const reopenSession = (id: string) =>
  db.transaction('rw', db.sessions, async () => {
    if (await activeSession()) return false
    await db.sessions.update(id, { status: 'activa' })
    return true
  })
