import { mealsDone } from '../domain/day'
import { occursOn, toHHMM, toMin } from '../domain/schedule'
import { estimateTdee } from '../domain/nutrition'
import { goalOn } from '../domain/plan'
import { weekStart } from '../domain/progress'
import { shiftDate } from '../lib/dates'
import { db, goalFor, type CalendarEvent, type EventOverride } from './db'

export type Status = 'planificado' | 'hecho' | 'omitido'
export interface Occurrence {
  ev: CalendarEvent
  date: string
  start: string
  end: string
  status: Status
  /** true si "hecho" viene de un registro real (sesión terminada o comida registrada). */
  auto: boolean
}

/** Eventos de varios días seguidos con su estado, por fecha. Gym y comidas se marcan hechos por lo registrado, nunca por estar planificados. */
export async function occurrencesIn(dates: string[]): Promise<Map<string, Occurrence[]>> {
  const span = [dates[0], dates[dates.length - 1], true, true] as const
  const [events, allSessions, allMeals] = await Promise.all([
    db.events.toArray(),
    db.sessions.where('localDate').between(...span).filter((s) => s.status === 'terminada').toArray(),
    db.mealItems.where('localDate').between(...span).toArray(),
  ])
  return new Map(dates.map((date) => {
    const sessions = allSessions.filter((s) => s.localDate === date)
    const today = events.filter((ev) => occursOn(ev, date))
    const eaten = mealsDone(today.flatMap((ev) => (ev.type === 'comida' && ev.mealType ? [{ id: ev.id, start: ev.overrides[date]?.start ?? ev.start, mealType: ev.mealType }] : [])), allMeals.filter((m) => m.localDate === date))
    const list = today.map((ev) => {
      const o = ev.overrides[date] ?? {}
      const auto = (ev.type === 'gym' && sessions.some((s) => !ev.routineId || s.routineId === ev.routineId)) || eaten.has(ev.id)
      return { ev, date, start: o.start ?? ev.start, end: o.end ?? ev.end, status: auto ? 'hecho' : (o.status ?? 'planificado'), auto } as Occurrence
    })
    return [date, list.sort((a, b) => a.start.localeCompare(b.start))]
  }))
}
export const occurrencesOn = async (date: string) => (await occurrencesIn([date])).get(date)!

/** Meta de un día, con los carbohidratos repartidos según los días de entreno de su semana: los de la agenda que no se omitieron y los que se entrenó. */
export async function dayGoal(date: string) {
  const goal = await goalFor(date)
  if (!goal?.swing) return goal && { ...goal, shift: 0 }
  const monday = weekStart(date)
  const [events, sessions, me] = await Promise.all([db.events.toArray(), db.sessions.where('localDate').between(monday, shiftDate(monday, 6), true, true).filter((s) => s.status !== 'cancelada').toArray(), db.profile.get('me')])
  const gym = Array.from({ length: 7 }, (_, i) => shiftDate(monday, i)).filter(
    (d) => sessions.some((s) => s.localDate === d) || events.some((ev) => ev.type === 'gym' && occursOn(ev, d) && ev.overrides[d]?.status !== 'omitido'),
  )
  const bmr = me && estimateTdee({ kg: me.weightKg, cm: me.heightCm, age: me.age, c: me.c, activity: me.activity })?.bmr
  // shortcut: si la agenda cambia, se reparte otra vez toda la semana, también lo ya pasado (decenas de kcal); guardar la meta de cada día si llega a molestar.
  return goalOn(goal, date, gym, bmr ?? 1200)
}

/** Entrenos de la semana de `date`: lo que se hizo y lo que la agenda tiene por hacer. Lo omitido no sale. */
export async function trainingWeek(date: string) {
  const monday = weekStart(date)
  const days = Array.from({ length: 7 }, (_, i) => shiftDate(monday, i))
  const [sessions, list] = await Promise.all([db.sessions.where('localDate').between(monday, days[6], true, true).filter((s) => s.status === 'terminada').toArray(), Promise.all(days.map(occurrencesOn))])
  const done = sessions.map((s) => ({ key: s.id, date: s.localDate, time: new Date(s.startedAt).toTimeString().slice(0, 5), allDay: false, name: s.name, done: true, sessionId: s.id as string | null, routineId: s.routineId, evId: null as string | null }))
  const planned = list.flat().flatMap((o) => (o.ev.type !== 'gym' || o.auto || o.status === 'omitido' ? [] : [{ key: `${o.ev.id}-${o.date}`, date: o.date, time: o.start, allDay: !!o.ev.allDay, name: o.ev.title, done: o.status === 'hecho', sessionId: null, routineId: o.ev.routineId, evId: o.ev.id }]))
  return [...done, ...planned].sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
}

/** El próximo entreno de la agenda después de `date`, dentro de una semana. */
export async function nextGym(date: string) {
  for (let i = 1; i <= 7; i++) {
    const hit = (await occurrencesOn(shiftDate(date, i))).find((o) => o.ev.type === 'gym' && o.status === 'planificado')
    if (hit) return hit
  }
  return null
}

/** A qué día pasar un entreno: el primero sin gimnasio de los próximos seis; si no hay, mañana. */
export async function freeDay(today: string) {
  for (let i = 1; i <= 6; i++) {
    const date = shiftDate(today, i)
    if (!(await occurrencesOn(date)).some((o) => o.ev.type === 'gym' && o.status !== 'omitido')) return { date, free: true }
  }
  return { date: shiftDate(today, 1), free: false }
}

/** Pasa a otro día solo esa vez; los demás días de la serie no cambian. Devuelve cómo deshacerlo. */
export const moveEvent = (id: string, date: string, to: string) =>
  db.transaction('rw', db.events, async () => {
    const ev = await db.events.get(id)
    const o = ev?.overrides[date]
    // Un doble toque no lo pasa dos veces.
    if (!ev || o?.status === 'omitido' || !occursOn(ev, date)) return () => undefined
    const once = { ...ev, start: o?.start ?? ev.start, end: o?.end ?? ev.end, startDate: to, weekdays: [], until: null, overrides: {} }
    if (!ev.weekdays.length) {
      await db.events.put(once)
      return () => db.events.put(ev)
    }
    const added = { ...once, id: crypto.randomUUID(), createdAt: new Date().toISOString() }
    await db.events.add(added)
    await setOverride(id, date, { status: 'omitido' })
    return () => db.transaction('rw', db.events, async () => {
      await db.events.delete(added.id)
      await setOverride(id, date, null)
      if (o) await setOverride(id, date, o)
    })
  })

export async function setOverride(id: string, date: string, patch: EventOverride | null) {
  const ev = await db.events.get(id)
  if (!ev) return
  const overrides = { ...ev.overrides }
  if (patch === null) delete overrides[date]
  else overrides[date] = { ...overrides[date], ...patch }
  await db.events.update(id, { overrides })
}

/** Pospone solo ese día, sin pasar de medianoche. */
export function postpone(o: Occurrence, minutes: number) {
  const len = toMin(o.end) - toMin(o.start)
  const start = Math.min(toMin(o.start) + minutes, 1439 - len)
  return changeDay(o, { start: toHHMM(start), end: toHHMM(start + len) })
}

/** Cambia solo ese día y devuelve cómo dejarlo igual que estaba. */
export async function changeDay(o: Occurrence, patch: EventOverride) {
  const before = (await db.events.get(o.ev.id))?.overrides[o.date]
  await setOverride(o.ev.id, o.date, patch)
  return async () => {
    await setOverride(o.ev.id, o.date, null)
    if (before) await setOverride(o.ev.id, o.date, before)
  }
}
