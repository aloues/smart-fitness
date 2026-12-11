import { mealsDone } from '../domain/day'
import { occursOn, toHHMM, toMin } from '../domain/schedule'
import { db, type CalendarEvent, type EventOverride } from './db'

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

/** Eventos de un día con su estado. Gym y comidas se marcan hechos por lo registrado, nunca por estar planificados. */
export async function occurrencesOn(date: string): Promise<Occurrence[]> {
  const [events, sessions, meals] = await Promise.all([
    db.events.toArray(),
    db.sessions.where('status').equals('terminada').filter((s) => s.localDate === date).toArray(),
    db.mealItems.where('localDate').equals(date).toArray(),
  ])
  const today = events.filter((ev) => occursOn(ev, date))
  const eaten = mealsDone(today.flatMap((ev) => (ev.type === 'comida' && ev.mealType ? [{ id: ev.id, start: ev.overrides[date]?.start ?? ev.start, mealType: ev.mealType }] : [])), meals)
  return today
    .map((ev) => {
      const o = ev.overrides[date] ?? {}
      const auto =
        (ev.type === 'gym' && sessions.some((s) => !ev.routineId || s.routineId === ev.routineId)) ||
        eaten.has(ev.id)
      return { ev, date, start: o.start ?? ev.start, end: o.end ?? ev.end, status: auto ? 'hecho' : (o.status ?? 'planificado'), auto } as Occurrence
    })
    .sort((a, b) => a.start.localeCompare(b.start))
}

/** Cuántos eventos tiene cada día. */
export async function countsOn(dates: string[]) {
  const events = await db.events.toArray()
  return new Map(dates.map((d) => [d, events.filter((ev) => occursOn(ev, d)).length]))
}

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
  return setOverride(o.ev.id, o.date, { start: toHHMM(start), end: toHHMM(start + len) })
}
