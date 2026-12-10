import { expect, it } from 'vitest'
import { toIcs } from './ics'

it('exporta evento semanal con RRULE, EXDATE y texto escapado', () => {
  const ics = toIcs(
    [
      {
        id: 'e1',
        title: 'Gym, push; pecho',
        type: 'gym',
        startDate: '2026-12-07',
        start: '18:30',
        end: '19:30',
        weekdays: [0, 2, 4],
        until: '2026-12-31',
        routineId: null,
        mealType: null,
        overrides: { '2026-12-09': { status: 'omitido' }, '2026-12-11': { start: '19:00' } },
        createdAt: '',
      },
    ],
    new Date('2026-12-09T12:00:00Z'),
  )
  expect(ics).toContain('DTSTART:20261207T183000\r\n')
  expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;UNTIL=20261231T235959\r\n')
  expect(ics).toContain('EXDATE:20261209T183000\r\n')
  expect(ics).toContain('SUMMARY:Gym\\, push\\; pecho\r\n')
  expect(ics).toContain('DTSTAMP:20261209T120000Z')
  expect(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
})
