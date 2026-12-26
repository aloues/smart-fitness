import { expect, it } from 'vitest'
import type { Occurrence } from '../data/agenda'
import type { Session } from '../data/db'
import { isQuiet, planReminders } from './reminders'

const at = (s: string) => new Date(s).getTime()
const occ = (o: object, ev: object) => ({ date: '2026-12-24', start: '18:30', end: '19:30', status: 'planificado', auto: false, ...o, ev: { id: 'e', title: 'Pecho', type: 'gym', mealType: null, ...ev } }) as unknown as Occurrence
const day = (date: string, occurrences: Occurrence[] = [], eaten: never[] | ['desayuno'] = []) => ({ date, occurrences, eaten })

it('avisa antes de cada evento por hacer, no de lo hecho, lo pasado ni lo de todo el día', () => {
  const days = [day('2026-12-24', [occ({}, {}), occ({ status: 'hecho' }, { title: 'x' }), occ({ start: '08:00' }, { title: 'y' }), occ({}, { title: 'z', allDay: true }), occ({ start: '23:50' }, { type: 'otro', title: 'Dormir' })])]
  const r = planReminders({ now: at('2026-12-24T12:00'), days, lead: 15, meals: false })
  expect(r.map((x) => [x.title, x.at])).toEqual([['Pecho', at('2026-12-24T18:15')], ['Dormir', at('2026-12-24T23:35')]])
  expect(r[0]).toMatchObject({ body: 'Empieza a las 18:30, en 15 min. ¿Poco tiempo? Tienes una versión corta.', url: '#/entrenar' })
  expect(planReminders({ now: 0, days, lead: 0, meals: false })).toEqual([])
})
it('un evento recién pasada la medianoche no avisa el día anterior', () => {
  expect(planReminders({ now: 0, days: [day('2026-12-24', [occ({ start: '00:05' }, {})])], lead: 15, meals: false })[0].at).toBe(at('2026-12-24T00:00'))
})
it('pregunta solo por las comidas sin anotar, y no más allá de mañana', () => {
  const days = [day('2026-12-24', [], ['desayuno']), day('2026-12-25'), day('2026-12-26')]
  const r = planReminders({ now: at('2026-12-24T07:00'), days, lead: 15, meals: true })
  expect(r.map((x) => x.at)).toEqual(['24T15:00', '24T21:30', '25T10:00', '25T15:00', '25T21:30'].map((s) => at(`2026-12-${s}`)))
  expect(r.every((x) => /^#\/[A-Za-z0-9/?=&:_-]*$/.test(x.url))).toBe(true) // lo que admite la base
})
it('entreno olvidado: 45 min después de la última serie; no si se está corrigiendo uno pasado', () => {
  const active = { startedAt: '2026-12-24T18:00:00Z', endedAt: null, items: [{ workSets: [{ completedAt: '2026-12-24T18:20:00Z' }] }] } as unknown as Session
  const o = { now: Date.parse('2026-12-24T18:21:00Z'), days: [], lead: 15, meals: true }
  expect(planReminders({ ...o, active })[0].at).toBe(Date.parse('2026-12-24T19:05:00Z'))
  expect(planReminders({ ...o, active: { ...active, endedAt: '2026-12-24T19:00:00Z' } })).toEqual([])
})
it('entreno sin anotar: una pregunta media hora después de acabar, solo hoy y mañana, y no si ya hay uno abierto', () => {
  const days = ['24', '25', '26'].map((d) => day(`2026-12-${d}`, [occ({ date: `2026-12-${d}` }, {}), occ({ status: 'hecho' }, { title: 'x' })]))
  const o = { now: at('2026-12-24T12:00'), days, lead: 0, meals: false }
  expect(planReminders({ ...o, gym: true }).map((x) => [x.title, x.at])).toEqual([['¿Hiciste Pecho?', at('2026-12-24T20:00')], ['¿Hiciste Pecho?', at('2026-12-25T20:00')]])
  expect(planReminders(o)).toEqual([])
  // Si acaba casi a medianoche, la pregunta pasa al día siguiente, no se adelanta.
  expect(planReminders({ ...o, days: [day('2026-12-24', [occ({ end: '23:45' }, {})])], gym: true })[0].at).toBe(at('2026-12-25T00:15'))
  const active = { startedAt: '2026-12-24T18:40', localDate: '2026-12-24', endedAt: null, items: [] } as unknown as Session
  expect(planReminders({ ...o, gym: true, active }).map((x) => x.title)).toEqual(['¿Terminaste de entrenar?', '¿Hiciste Pecho?'])
})
it('nunca pasa del máximo que admite la base', () => {
  expect(planReminders({ now: 0, days: [day('2026-12-24', Array.from({ length: 300 }, () => occ({}, {})))], lead: 15, meals: true })).toHaveLength(98)
})
it('agua: solo si vas por debajo de lo que toca a esa hora; peso: lunes y jueves sin anotar', () => {
  const o = { now: at('2026-12-24T06:00'), lead: 0, meals: false } // jueves
  const days = [{ ...day('2026-12-24'), water: 1250 }, day('2026-12-26')]
  expect(planReminders({ ...o, days: days.slice(0, 1), waterGoal: 2500 }).map((x) => x.at)).toEqual([at('2026-12-24T18:30')])
  expect(planReminders({ ...o, days, waterGoal: 0 })).toEqual([])
  const week = Array.from({ length: 7 }, (_, i) => day(`2026-12-${24 + i}`))
  expect(planReminders({ ...o, days: week, weigh: true }).map((x) => x.at)).toEqual([at('2026-12-24T07:00'), at('2026-12-28T07:00')])
  expect(planReminders({ ...o, days: [{ ...week[0], weighed: true }], weigh: true })).toEqual([])
  for (const r of planReminders({ ...o, days: week, weigh: true, waterGoal: 2500 })) expect(r.url).toMatch(/^#\/[A-Za-z0-9/?=&:_-]*$/)
})
it('horas de silencio: callan las preguntas, no la agenda, y pueden cruzar la medianoche', () => {
  expect(['21:59', '22:00', '03:00', '06:59', '07:00'].map((h) => isQuiet(h, ['22:00', '07:00']))).toEqual([false, true, true, true, false])
  expect(['12:59', '13:00', '15:00'].map((h) => isQuiet(h, ['13:00', '15:00']))).toEqual([false, true, false])
  const days = [day('2026-12-24', [occ({ start: '21:45' }, { type: 'otro', title: 'Dormir' })])]
  expect(planReminders({ now: at('2026-12-24T12:00'), days, lead: 15, meals: true, quiet: ['21:00', '07:00'] }).map((x) => x.title)).toEqual(['¿Anotaste el almuerzo?', 'Dormir'])
})
