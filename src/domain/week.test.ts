import { expect, it } from 'vitest'
import type { CalendarEvent, Routine } from '../data/db'
import { occursOn, weekday } from './schedule'
import { proposeWeek, replan, shorten, weekOf, type Days } from './week'

const TODAY = '2026-12-23' // miércoles
const ev = (id: string, weekdays: number[], extra: Partial<CalendarEvent> = {}): CalendarEvent => ({ id, title: id, type: 'gym', startDate: '2026-12-01', start: '18:30', end: '19:30', weekdays, until: null, routineId: 'a', mealType: null, overrides: {}, createdAt: '', ...extra })
const routines = new Set(['a', 'b'])
const make = (want: Days) => (d: number) => ev(`nuevo-${d}`, [d], { routineId: want[d], startDate: `2026-12-${23 + ((d - 2 + 7) % 7)}` })
const apply = (events: CalendarEvent[], want: Days, start?: string) => {
  const { put, add, remove } = replan(events, want, { from: TODAY, start, routines, make: make(want) })
  return [...events.filter((e) => !remove.includes(e.id)).map((e) => put.find((p) => p.id === e.id) ?? e), ...add]
}
const week = (a: string | null, ...rest: (string | null)[]): Days => Array.from({ length: 7 }, (_, i) => [a, ...rest][i] ?? null)

it('la semana guardada es la que se pidió y lo de antes no cambia', () => {
  const before = [ev('serie', [0, 2, 4]), ev('vieja', [5], { routineId: 'borrada' }), ev('yoga', [1], { routineId: null })]
  const want = week('a', null, 'b', null, null, 'b')
  const after = apply(before, want)
  expect(weekOf(after, routines, TODAY)!.days).toEqual(want)
  // Lunes 21: ya pasó y sigue teniendo su entreno, una sola vez.
  expect(after.filter((e) => occursOn(e, '2026-12-21')).map((e) => e.routineId)).toEqual(['a'])
  expect(after.filter((e) => occursOn(e, '2026-12-28')).map((e) => e.routineId)).toEqual(['a'])
  expect(after.filter((e) => occursOn(e, '2026-12-26')).map((e) => e.routineId)).toEqual(['b']) // la de una rutina borrada se va
  expect(after.some((e) => e.id === 'yoga' && !e.until)).toBe(true)
  expect(after.filter((e) => !e.until && e.id !== 'yoga').every((e) => e.weekdays.includes(weekday(e.startDate)))).toBe(true)
})

it('sin cambios no toca nada, y otra hora se aplica a todos los días', () => {
  const events = [ev('uno', [0]), ev('dos', [3], { routineId: 'b', start: '07:00' })]
  const now = weekOf(events, routines, TODAY)!
  expect(replan(events, now.days, { from: TODAY, routines, make: make(now.days) })).toEqual({ put: [], add: [], remove: [] })
  const { add, put } = replan(events, now.days, { from: TODAY, start: '07:00', routines, make: make(now.days) })
  expect([add.length, put.map((e) => [e.id, e.until])]).toEqual([1, [['uno', '2026-12-22']]])
  expect(weekOf([], routines, TODAY)).toBeNull()
})

it('dos rutinas el mismo día: pasar a la segunda no la duplica; una serie futura no se toca', () => {
  const events = [ev('A', [0], { start: '07:00' }), ev('B', [0], { routineId: 'b' }), ev('enero', [0], { routineId: 'b', start: '06:00', startDate: '2027-01-11' })]
  expect(weekOf(events, routines, TODAY)!.days[0]).toBe('a')
  const after = apply(events, week('b'))
  expect(after.filter((e) => occursOn(e, '2026-12-28')).map((e) => e.id)).toEqual(['B'])
  expect(after.find((e) => e.id === 'enero')).toEqual(events[2])
})

it('al cambiar la hora, lo que se saltó o se movió sigue saltado', () => {
  const { add } = replan([ev('uno', [2], { overrides: { '2026-12-16': { status: 'omitido' }, '2026-12-30': { status: 'omitido' } } })], week(null, null, 'a'), { from: TODAY, start: '07:00', routines, make: make(week(null, null, 'a')) })
  expect(add.map((e) => e.overrides)).toEqual([{ '2026-12-30': { status: 'omitido' } }])
})

it('propone las del programa en su día y reparte las propias', () => {
  const r = (id: string, program?: string) => ({ id, program, name: id, items: [], updatedAt: id }) as Routine
  expect(proposeWeek([r('x', 'p'), r('y')], () => 4)).toEqual(week(null, null, null, null, 'x'))
  expect(proposeWeek([r('2'), r('1'), r('3')], () => undefined)).toEqual(week('1', null, '2', null, '3'))
})

it('la versión corta deja 4 ejercicios y no deja una superserie a medias', () => {
  const items = Array.from({ length: 6 }, (_, i) => ({ sets: i ? 3 : 1, group: i > 2 && i < 5 ? 'g' : undefined }))
  expect(shorten(items)).toEqual([1, 2, 2, 2].map((sets) => ({ sets, group: undefined })))
})
