// Qué avisos tocan. Funciones puras: el teléfono los calcula y el servidor solo los envía a su hora.
import type { Occurrence } from '../data/agenda'
import type { MealType, Session } from '../data/db'
import { lastActivity } from './training'
import { shiftDate } from '../lib/dates'
import { toHHMM, toMin, weekday } from './schedule'

export interface Reminder {
  at: number // ms
  title: string
  body: string
  url: string
}
export interface ReminderDay {
  date: string
  occurrences: Occurrence[]
  eaten: MealType[]
  water?: number // ml
  weighed?: boolean
}

/** Hora a la que se pregunta por una comida que no está anotada. */
const ASK: [MealType, string, string][] = [
  ['desayuno', '10:00', '¿Anotaste el desayuno?'],
  ['almuerzo', '15:00', '¿Anotaste el almuerzo?'],
  ['cena', '21:30', '¿Anotaste la cena?'],
]
/** Hora y parte de la meta de agua que ya debería ir. */
const DRINK: [string, number][] = [['11:00', 0.25], ['15:00', 0.5], ['18:30', 0.75]]
const WEIGH = '07:00'
const OPEN_MS = 45 * 60_000
/** Lugares 1 a 98 de la tabla push_jobs. */
export const MAX_REMINDERS = 98

/** ¿Cae en las horas de silencio? Pueden cruzar la medianoche. */
export const isQuiet = (hhmm: string, [from, to]: [string, string]) => (from <= to ? hhmm >= from && hhmm < to : hhmm >= from || hhmm < to)

/** Media hora después de la hora prevista de fin. */
const AFTER = 30

/** `lead`: minutos antes de cada evento; 0 = sin avisos de agenda. Solo devuelve lo que aún no pasa, por hora. */
export function planReminders(o: { now: number; days: ReminderDay[]; lead: number; meals: boolean; gym?: boolean; waterGoal?: number; weigh?: boolean; quiet?: [string, string]; active?: Session }): Reminder[] {
  const out: Reminder[] = []
  const when = (date: string, hhmm: string) => new Date(`${date}T${hhmm}`).getTime()
  // El silencio no calla lo que la persona puso a una hora: su agenda.
  const ask = (date: string, hhmm: string, r: Omit<Reminder, 'at'>) => (o.quiet && isQuiet(hhmm, o.quiet)) || out.push({ at: when(date, hhmm), ...r })
  o.days.forEach(({ date, occurrences, eaten, water = 0, weighed }, i) => {
    if (o.lead)
      for (const { ev, start, status } of occurrences) {
        if (ev.allDay || status !== 'planificado') continue
        const mins = Math.min(o.lead, toMin(start)) // uno de las 00:05 no avisa el día anterior
        const url = ev.type === 'gym' ? '#/entrenar' : ev.mealType ? `#/nutricion/agregar?comida=${ev.mealType}&fecha=${date}` : '#/agenda'
        out.push({ at: when(date, start) - mins * 60_000, title: ev.title.slice(0, 120) || 'Evento', body: mins ? `Empieza a las ${start}, en ${mins} min${ev.type === 'gym' ? '. ¿Poco tiempo? Tienes una versión corta.' : ''}` : `Empieza a las ${start}`, url })
      }
    // Un entreno que quedó sin anotar: una sola pregunta, y no si ya hay uno abierto (ese tiene su aviso).
    if (o.gym && i < 2 && !(o.active && !o.active.endedAt && o.active.localDate === date))
      for (const { ev, end, status } of occurrences)
        if (ev.type === 'gym' && !ev.allDay && status === 'planificado') ask(toMin(end) + AFTER < 1440 ? date : shiftDate(date, 1), toHHMM((toMin(end) + AFTER) % 1440), { title: `¿Hiciste ${ev.title}?`.slice(0, 120), body: 'Anótalo, haz la versión corta o pásalo a otro día.', url: '#/entrenar' })
    // Solo hoy y mañana: a quien dejó de abrir la app no se le insiste.
    if (o.meals && i < 2) for (const [meal, time, title] of ASK) if (!eaten.includes(meal)) ask(date, time, { title, body: 'Tócame para anotarla en un momento.', url: `#/nutricion/agregar?comida=${meal}&fecha=${date}` })
    if (o.waterGoal && i < 2) for (const [time, part] of DRINK) if (water < o.waterGoal * part) ask(date, time, { title: '¿Un vaso de agua?', body: 'Vas por debajo de tu meta de hoy. Tócame para anotarlo.', url: '#/' })
    // Lunes y jueves: dos pesajes por semana es lo que necesita la revisión semanal.
    if (o.weigh && !weighed && [0, 3].includes(weekday(date))) ask(date, WEIGH, { title: 'Hoy toca pesarte', body: 'En ayunas y después de ir al baño. Tócame para anotarlo.', url: '#/progreso' })
  })
  const open = o.active && !o.active.endedAt ? new Date(Date.parse(lastActivity(o.active)) + OPEN_MS) : null
  if (open && !(o.quiet && isQuiet(toHHMM(open.getHours() * 60 + open.getMinutes()), o.quiet))) out.push({ at: open.getTime(), title: '¿Terminaste de entrenar?', body: 'Tu entreno sigue abierto. Ciérralo para guardar bien el tiempo.', url: '#/entrenar/sesion' })
  return out
    .filter((r) => r.at > o.now)
    .sort((a, b) => a.at - b.at || a.title.localeCompare(b.title))
    .slice(0, MAX_REMINDERS)
}
