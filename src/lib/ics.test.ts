import { expect, it } from 'vitest'
import { weekday } from '../domain/schedule'
import { localDate } from './dates'
import { fromIcs, toIcs } from './ics'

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

const wrap = (...ev: string[]) => `BEGIN:VCALENDAR\r\n${ev.map((e) => `BEGIN:VEVENT\r\n${e.replace(/\n/g, '\r\n')}\r\nEND:VEVENT`).join('\r\n')}\r\nEND:VCALENDAR\r\n`
const today = '2026-12-01'

it('importa lo que exportó, con el mismo id, y sus días omitidos', async () => {
  const ev = { id: 'e1', title: 'Gym, push; pecho \\n', type: 'gym' as const, startDate: '2026-12-07', start: '18:30', end: '19:30', weekdays: [0, 2], until: '2026-12-31', routineId: null, mealType: null, overrides: { '2026-12-09': { status: 'omitido' as const } }, createdAt: '' }
  const [back] = (await fromIcs(toIcs([ev, { ...ev, id: 'e2', allDay: true, start: '00:00', end: '23:59' }]), today)).events
  expect(back).toMatchObject({ ...ev, createdAt: expect.any(String) })
})

it('convierte zonas horarias al reloj del dispositivo, también si cambia el día', async () => {
  const local = (iso: string) => { const d = new Date(iso); return [localDate(d), `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`] }
  const { events } = await fromIcs(wrap('UID:a\nSUMMARY:Utc\nDTSTART:20261210T150000Z\nDTEND:20261210T153000Z', 'UID:b\nSUMMARY:NY\nDTSTART;TZID=America/New_York:20270710T090000\nDURATION:PT30M', 'UID:c\nSUMMARY:Tokio\nDTSTART;TZID=Asia/Tokyo:20261210T080000\nDURATION:PT30M\nRRULE:FREQ=WEEKLY;BYDAY=TH'), today)
  expect(events.map((e) => [e.startDate, e.start])).toEqual([local('2026-12-10T15:00:00Z'), local('2027-07-10T13:00:00Z'), local('2026-12-09T23:00:00Z')])
  expect(events[2].weekdays).toEqual([weekday(events[2].startDate)])
})

it('todo el día, varios días, repetición con COUNT y día cambiado', async () => {
  const { events } = await fromIcs(wrap('UID:v\nSUMMARY:Viaje\nDTSTART;VALUE=DATE:20261220\nDTEND;VALUE=DATE:20261223', 'UID:s\nSUMMARY:Clase\nDTSTART:20261207T100000\nDTEND:20261207T110000\nRRULE:FREQ=WEEKLY;COUNT=3\nBEGIN:VALARM\nSUMMARY:no soy el título\nEND:VALARM', 'UID:s\nRECURRENCE-ID:20261214T100000\nSUMMARY:Clase movida\nDTSTART:20261215T100000\nDTEND:20261215T110000'), today)
  expect(events[0]).toMatchObject({ allDay: true, startDate: '2026-12-20', until: '2026-12-22' })
  expect(events[1]).toMatchObject({ title: 'Clase', weekdays: [0], until: '2026-12-21', overrides: { '2026-12-14': { status: 'omitido' } } })
  expect(events[2]).toMatchObject({ title: 'Clase movida', startDate: '2026-12-15', weekdays: [] })
  expect(new Set(events.map((e) => e.id)).size).toBe(3)
})

it('informa lo que no puede representar, deja fuera lo pasado y rechaza otros archivos', async () => {
  const r = await fromIcs(wrap('UID:1\nSUMMARY:Mensual\nDTSTART:20261210T100000\nRRULE:FREQ=MONTHLY', 'UID:2\nSUMMARY:Noche\nDTSTART:20261210T230000\nDTEND:20261211T010000', 'UID:3\nSUMMARY:Viejo\nDTSTART:20200101T100000', 'UID:4\nSUMMARY:Roto\nDTSTART:ayer'), today)
  expect(r.events).toEqual([])
  expect(r.past).toBe(1)
  expect(r.skipped.map((s) => s.title)).toEqual(['Mensual', 'Noche', 'Roto'])
  await expect(fromIcs('hola')).rejects.toThrow('no es un calendario')
})
