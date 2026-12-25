import { expect, it } from 'vitest'
import type { CalendarEvent } from './db'
import { toGoogle } from './gcal'

const ev = (o: Partial<CalendarEvent>): CalendarEvent => ({ id: 'e', title: 'Pecho', type: 'gym', startDate: '2026-12-24', start: '18:30', end: '19:30', weekdays: [], until: null, routineId: null, mealType: null, overrides: {}, createdAt: '', ...o })
const tz = 'America/Lima'

it('evento único y de todo el día (Google no incluye el día final); omitido no se envía y movido va a su hora', () => {
  expect(toGoogle(ev({}), tz)).toEqual([{ key: 'e', body: { summary: 'Pecho', start: { dateTime: '2026-12-24T18:30:00', timeZone: tz }, end: { dateTime: '2026-12-24T19:30:00', timeZone: tz } } }])
  expect(toGoogle(ev({ allDay: true, startDate: '2026-12-31' }), tz)[0].body).toMatchObject({ start: { date: '2026-12-31' }, end: { date: '2027-01-01' } })
  expect(toGoogle(ev({ overrides: { '2026-12-24': { status: 'omitido' } } }), tz)).toEqual([])
  expect(toGoogle(ev({ overrides: { '2026-12-24': { start: '20:00', end: '21:00' } } }), tz)[0].body).toMatchObject({ start: { dateTime: '2026-12-24T20:00:00' } })
})
it('semanal: empieza en el primer día que toca; lo omitido sale de la serie y lo movido va aparte', () => {
  // El 24-12-2026 es jueves; toca lunes y viernes.
  const [serie, ...rest] = toGoogle(ev({ weekdays: [0, 4], until: '2027-01-31', overrides: { '2026-12-28': { status: 'omitido' }, '2027-01-01': { start: '19:00', end: '20:00' }, '2027-01-04': { status: 'hecho' } } }), tz)
  const body = serie.body as { start: object; recurrence: string[] }
  expect(body.start).toMatchObject({ dateTime: '2026-12-25T18:30:00' })
  expect(body.recurrence[0]).toMatch(/^RRULE:FREQ=WEEKLY;BYDAY=MO,FR;UNTIL=2027\d{4}T\d{6}Z$/)
  expect(body.recurrence.slice(1)).toEqual(['EXDATE;TZID=America/Lima:20261228T183000', 'EXDATE;TZID=America/Lima:20270101T183000'])
  expect(rest).toEqual([{ key: 'e|2027-01-01', body: { summary: 'Pecho', start: { dateTime: '2027-01-01T19:00:00', timeZone: tz }, end: { dateTime: '2027-01-01T20:00:00', timeZone: tz } } }])
  expect(toGoogle(ev({ weekdays: [0], until: '2026-12-25' }), tz)).toEqual([])
})
