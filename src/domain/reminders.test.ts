import { expect, it } from 'vitest'
import type { Occurrence } from '../data/agenda'
import type { Session } from '../data/db'
import { planReminders } from './reminders'

const at = (s: string) => new Date(s).getTime()
const occ = (o: object, ev: object) => ({ date: '2026-12-24', start: '18:30', end: '19:30', status: 'planificado', auto: false, ...o, ev: { id: 'e', title: 'Pecho', type: 'gym', mealType: null, ...ev } }) as unknown as Occurrence
const day = (date: string, occurrences: Occurrence[] = [], eaten: never[] | ['desayuno'] = []) => ({ date, occurrences, eaten })

it('avisa antes de cada evento por hacer, no de lo hecho, lo pasado ni lo de todo el día', () => {
  const days = [day('2026-12-24', [occ({}, {}), occ({ status: 'hecho' }, { title: 'x' }), occ({ start: '08:00' }, { title: 'y' }), occ({}, { title: 'z', allDay: true }), occ({ start: '23:50' }, { type: 'otro', title: 'Dormir' })])]
  const r = planReminders({ now: at('2026-12-24T12:00'), days, lead: 15, meals: false })
  expect(r.map((x) => [x.title, x.at])).toEqual([['Pecho', at('2026-12-24T18:15')], ['Dormir', at('2026-12-24T23:35')]])
  expect(r[0]).toMatchObject({ body: 'Empieza a las 18:30, en 15 min', url: '#/entrenar' })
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
it('nunca pasa del máximo que admite la base', () => {
  expect(planReminders({ now: 0, days: [day('2026-12-24', Array.from({ length: 300 }, () => occ({}, {})))], lead: 15, meals: true })).toHaveLength(98)
})
