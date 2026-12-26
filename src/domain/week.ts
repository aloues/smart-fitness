// La semana de entreno: qué rutina va cada día. Funciones puras; quien las usa guarda el resultado.
import type { CalendarEvent, Routine } from '../data/db'
import { shiftDate } from '../lib/dates'
import { weekday } from './schedule'

/** Siete lugares, lunes primero: el id de la rutina, o null si se descansa. */
export type Days = (string | null)[]
type Ids = { has: (id: string) => boolean }

/** Entrenos que se repiten cada semana y siguen vigentes, por hora. Los que empiezan más adelante no son esta semana: no se muestran ni se tocan. */
const weekly = (events: CalendarEvent[], from: string) =>
  events.filter((e) => e.type === 'gym' && e.routineId && e.weekdays.length && (!e.until || e.until >= from) && e.startDate <= shiftDate(from, 7)).sort((a, b) => a.start.localeCompare(b.start))

/** La semana que ya está en la agenda y su hora más usada; null si ninguna rutina tiene día. */
export function weekOf(events: CalendarEvent[], routines: Ids, today: string): { days: Days; start: string } | null {
  const live = weekly(events, today).filter((e) => routines.has(e.routineId!))
  const days = Array.from({ length: 7 }, (_, d) => live.find((e) => e.weekdays.includes(d))?.routineId ?? null)
  if (!live.length) return null
  const n = (h: string) => live.filter((e) => e.start === h).length
  return { days, start: live.reduce((a, e) => (n(e.start) > n(a) ? e.start : a), live[0].start) }
}

const SPREAD = [[], [0], [0, 3], [0, 2, 4], [0, 1, 3, 4], [0, 1, 2, 4, 5], [0, 1, 2, 3, 4, 5]]
/** Reparto propuesto: las del programa en su día; si no hay, las propias con descansos en medio. */
export function proposeWeek(routines: Routine[], programDay: (id: string) => number | undefined): Days {
  const days: Days = Array(7).fill(null)
  const listed = routines.flatMap((r) => (r.program && programDay(r.program) != null ? [[programDay(r.program)!, r.id] as const] : []))
  const own = [...routines].sort((a, b) => a.updatedAt.localeCompare(b.updatedAt)).slice(0, 6)
  for (const [d, id] of listed.length ? listed : own.map((r, i) => [SPREAD[own.length][i], r.id] as const)) days[d] = id
  return days
}

/**
 * Qué cambia en la agenda para que la semana sea `want` desde `from`. Lo anterior a esa fecha no se toca: lo que se hizo o faltó sigue ahí.
 * Un día que no cambia conserva su evento, salvo que se pida otra hora (`start`).
 */
export function replan(events: CalendarEvent[], want: Days, o: { from: string; start?: string; routines: Ids; make: (day: number) => CalendarEvent }) {
  const drop = new Map<CalendarEvent, number[]>()
  const add: CalendarEvent[] = []
  const live = weekly(events, o.from)
  want.forEach((id, d) => {
    const on = live.filter((e) => e.weekdays.includes(d))
    const cur = on.find((e) => o.routines.has(e.routineId!))
    if (cur && cur.routineId === id && (!o.start || cur.start === o.start)) return
    for (const e of on) if (e === cur || !o.routines.has(e.routineId!)) drop.set(e, [...(drop.get(e) ?? []), d])
    if (!id || on.some((e) => e !== cur && e.routineId === id)) return // ese día ya la tenía como segunda
    // Solo cambia la hora: lo que se saltó o se pasó a otro día sigue igual.
    const kept = cur?.routineId === id ? Object.fromEntries(Object.entries(cur.overrides).filter(([date]) => date >= o.from && weekday(date) === d)) : {}
    add.push({ ...o.make(d), overrides: kept })
  })
  const put: CalendarEvent[] = []
  const remove: string[] = []
  for (const [e, gone] of drop) {
    const weekdays = e.weekdays.filter((d) => !gone.includes(d))
    // Una serie arranca siempre en un día suyo: así otros calendarios la leen bien.
    const first = (date: string) => Array.from({ length: 7 }, (_, i) => shiftDate(date, i)).find((x) => weekdays.includes(weekday(x)))!
    if (e.startDate < o.from) {
      put.push({ ...e, until: shiftDate(o.from, -1) })
      if (weekdays.length) add.push({ ...e, id: crypto.randomUUID(), startDate: first(o.from), weekdays })
    } else if (weekdays.length) put.push({ ...e, startDate: first(e.startDate), weekdays })
    else remove.push(e.id)
  }
  return { put, add, remove }
}

/** Versión corta para un día sin tiempo o sin ganas: los primeros ejercicios, que son los que más pesan, con pocas series. */
export function shorten<T extends { sets: number; group?: string }>(items: T[], maxSets = 2): T[] {
  const cut = items.slice(0, 4).map((i) => ({ ...i, sets: Math.min(i.sets, maxSets) }))
  // Si su pareja de superserie quedó fuera, va suelto.
  return cut.map((i) => (i.group && cut.filter((x) => x.group === i.group).length < 2 ? { ...i, group: undefined } : i))
}
