// Agenda: lógica pura en minutos del día local (MASTER_PROMPT §6). Nunca mueve eventos: solo propone.

export const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}
export const toHHMM = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

/** 0 = lunes … 6 = domingo. */
export function weekday(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  return (new Date(y, m - 1, d).getDay() + 6) % 7
}

export interface Recurring {
  startDate: string
  weekdays: number[] // vacío = solo startDate
  until: string | null
}
export const occursOn = (ev: Recurring, date: string) =>
  ev.weekdays.length === 0 ? ev.startDate === date : date >= ev.startDate && (!ev.until || date <= ev.until) && ev.weekdays.includes(weekday(date))

export type Interval = { start: number; end: number }
export const overlaps = (a: Interval, b: Interval) => a.start < b.end && b.start < a.end

/** Índices de intervalos que se cruzan con algún otro. */
export function conflicts(list: Interval[]) {
  const out = new Set<number>()
  list.forEach((a, i) => list.forEach((b, j) => i < j && overlaps(a, b) && (out.add(i), out.add(j))))
  return out
}

/**
 * Hasta `max` huecos de `duration` min dentro de [from, to], dejando `buffer` min antes y después
 * de lo ocupado. Prefiere el primero tras `notBefore` (p. ej. la hora actual).
 */
export function freeSlots(busy: Interval[], o: { from: number; to: number; duration: number; buffer: number; notBefore?: number; max?: number }) {
  const blocks = busy.map((b) => ({ start: b.start - o.buffer, end: b.end + o.buffer })).sort((a, b) => a.start - b.start)
  const out: Interval[] = []
  let t = Math.max(o.from, o.notBefore ?? o.from)
  t = Math.ceil(t / 15) * 15 // propuestas en múltiplos de 15 min
  const max = o.max ?? 3
  for (const b of [...blocks, { start: o.to, end: o.to }]) {
    const limit = Math.min(b.start, o.to)
    for (let s = t; s + o.duration <= limit && out.length < max; s += o.duration) out.push({ start: s, end: s + o.duration })
    t = Math.max(t, Math.ceil(b.end / 15) * 15)
  }
  return out
}
