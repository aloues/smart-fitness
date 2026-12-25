// Qué avisos tocan. Funciones puras: el teléfono los calcula y el servidor solo los envía a su hora.
import type { Occurrence } from '../data/agenda'
import type { MealType, Session } from '../data/db'
import { lastActivity } from './training'
import { toMin } from './schedule'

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
}

/** Hora a la que se pregunta por una comida que no está anotada. */
const ASK: [MealType, string, string][] = [
  ['desayuno', '10:00', '¿Anotaste el desayuno?'],
  ['almuerzo', '15:00', '¿Anotaste el almuerzo?'],
  ['cena', '21:30', '¿Anotaste la cena?'],
]
const OPEN_MS = 45 * 60_000
/** Lugares 1 a 98 de la tabla push_jobs. */
export const MAX_REMINDERS = 98

/** `lead`: minutos antes de cada evento; 0 = sin avisos de agenda. Solo devuelve lo que aún no pasa, por hora. */
export function planReminders(o: { now: number; days: ReminderDay[]; lead: number; meals: boolean; active?: Session }): Reminder[] {
  const out: Reminder[] = []
  const when = (date: string, hhmm: string) => new Date(`${date}T${hhmm}`).getTime()
  o.days.forEach(({ date, occurrences, eaten }, i) => {
    if (o.lead)
      for (const { ev, start, status } of occurrences) {
        if (ev.allDay || status !== 'planificado') continue
        const mins = Math.min(o.lead, toMin(start)) // uno de las 00:05 no avisa el día anterior
        const url = ev.type === 'gym' ? '#/entrenar' : ev.mealType ? `#/nutricion/agregar?comida=${ev.mealType}&fecha=${date}` : '#/agenda'
        out.push({ at: when(date, start) - mins * 60_000, title: ev.title.slice(0, 120) || 'Evento', body: mins ? `Empieza a las ${start}, en ${mins} min` : `Empieza a las ${start}`, url })
      }
    // Solo hoy y mañana: a quien dejó de abrir la app no se le insiste.
    if (o.meals && i < 2) for (const [meal, time, title] of ASK) if (!eaten.includes(meal)) out.push({ at: when(date, time), title, body: 'Tócame para anotarla en un momento.', url: `#/nutricion/agregar?comida=${meal}&fecha=${date}` })
  })
  if (o.active && !o.active.endedAt) out.push({ at: Date.parse(lastActivity(o.active)) + OPEN_MS, title: '¿Terminaste de entrenar?', body: 'Tu entreno sigue abierto. Ciérralo para guardar bien el tiempo.', url: '#/entrenar/sesion' })
  return out
    .filter((r) => r.at > o.now)
    .sort((a, b) => a.at - b.at || a.title.localeCompare(b.title))
    .slice(0, MAX_REMINDERS)
}
