import { expect, it } from 'vitest'
import { weekday } from '../domain/schedule'
import { localDate, shiftDate } from './dates'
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

it('para suscribirse: zona, primer día que toca, días omitidos y movidos', async () => {
  const base = { id: 's', title: 'Gym', type: 'gym' as const, startDate: '2026-12-08', start: '18:30', end: '19:30', weekdays: [0, 2], until: '2026-12-30', routineId: null, mealType: null, createdAt: '' }
  const ics = toIcs([
    { ...base, overrides: { '2026-12-14': { status: 'omitido' }, '2026-12-16': { start: '20:00', end: '21:00' }, '2026-12-21': { status: 'hecho' }, '2026-12-15': { start: '07:00' } } },
    { ...base, id: 'u', weekdays: [], until: null, overrides: { '2026-12-08': { status: 'omitido' } } },
  ], new Date('2026-12-09T12:00:00Z'), null, 'America/Lima')
  expect(ics).toContain('TZOFFSETTO:-0500\r\n')
  expect(ics).toContain('DTSTART;TZID=America/Lima:20261209T183000\r\n') // el 8 es martes y no toca
  expect(ics).toContain('BYDAY=MO,WE;UNTIL=20261231T045900Z\r\nEXDATE;TZID=America/Lima:20261214T183000\r\n')
  expect(ics).toMatch(/DTSTART;TZID=America\/Lima:20261216T200000\r\n[^]*RECURRENCE-ID;TZID=America\/Lima:20261216T183000\r\n/)
  expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2)
  expect(ics).not.toContain('CATEGORIES')
  // Volver a importarlo no convierte el día movido en otro evento.
  const mine = toIcs([{ ...base, overrides: { '2026-12-16': { start: '20:00', end: '21:00' } } }], new Date(), null, Intl.DateTimeFormat().resolvedOptions().timeZone)
  const { events } = await fromIcs(mine, '2026-12-01')
  expect(events).toHaveLength(1)
  expect(events[0].overrides).toEqual({ '2026-12-16': { start: '20:00', end: '21:00' } })
  expect(toIcs([], new Date(), null, 'Europe/Madrid')).not.toContain('VTIMEZONE')
  expect(toIcs([], new Date(), null, 'Asia/Kolkata')).toContain('TZOFFSETTO:+0530')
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

it('series: avisa si la hora cambiaría durante el año o la zona no se conoce; entiende las de Outlook', async () => {
  const s = (tz: string, rule: string) => `UID:${tz}${rule}\nSUMMARY:${tz}\nDTSTART;TZID="${tz}":20261207T090000\nDTEND;TZID="${tz}":20261207T100000${rule}`
  const weekly = '\nRRULE:FREQ=WEEKLY'
  // Una zona que cambia de horario en otra fecha que la del dispositivo, y otra que nunca cambia.
  const r = await fromIcs(wrap(s('Australia/Lord_Howe', weekly), s('Zona Inventada', ''), s('SA Pacific Standard Time', '')), today)
  expect(r.skipped.map((x) => x.title)).toEqual(['Australia/Lord_Howe', 'Zona Inventada'])
  const lima = new Date('2026-12-07T14:00:00Z')
  expect(r.events[0]).toMatchObject({ startDate: localDate(lima), start: `${String(lima.getHours()).padStart(2, '0')}:${String(lima.getMinutes()).padStart(2, '0')}` })
})

it('cancelar un día sin DTSTART, límite con hora, fechas sueltas y cambios en adelante', async () => {
  const base = (uid: string, extra: string) => `UID:${uid}\nSUMMARY:${uid}\nDTSTART:20261207T090000\nDTEND:20261207T100000\n${extra}`
  const r = await fromIcs(
    wrap('UID:a\nRECURRENCE-ID:20261214T090000\nSTATUS:CANCELLED', base('a', 'RRULE:FREQ=WEEKLY;UNTIL=20261221T085959'), base('b', 'RDATE:20261216T090000'), 'UID:a\nRECURRENCE-ID;RANGE=THISANDFUTURE:20261221T090000\nSUMMARY:c\nDTSTART:20261221T110000', 'UID:d\nSUMMARY:d\nDTSTART:20261214T090000'),
    today,
  )
  expect(r.events[0]).toMatchObject({ title: 'a', until: '2026-12-20', overrides: { '2026-12-14': { status: 'omitido' } } })
  expect(r.omits).toEqual([{ id: r.events[0].id, date: '2026-12-14' }])
  expect(r.skipped.map((x) => x.title)).toEqual(['b', 'c'])
  expect(r.noEnd).toBe(1)
})

it('un día movido al pasado también se quita de la serie, y una serie corta detecta el cambio de hora', async () => {
  const r = await fromIcs(wrap('UID:a\nSUMMARY:a\nDTSTART:20261130T090000\nDTEND:20261130T100000\nRRULE:FREQ=WEEKLY', 'UID:a\nRECURRENCE-ID:20261214T090000\nSUMMARY:a2\nDTSTART:20261213T090000\nDTEND:20261213T100000', 'UID:b\nSUMMARY:b\nDTSTART;TZID=Australia/Lord_Howe:20270329T090000\nDTEND;TZID=Australia/Lord_Howe:20270329T100000\nRRULE:FREQ=WEEKLY;COUNT=3'), '2026-12-14')
  expect(r.events).toHaveLength(1)
  expect(r.events[0].overrides).toEqual({ '2026-12-14': { status: 'omitido' } })
  expect(r.skipped.map((s) => s.title)).toEqual(['b']) // allí el horario cambia el 4 de abril de 2027
})

it('con aviso, cada evento con hora lleva su alarma y la propia app lo vuelve a leer bien', async () => {
  const day = shiftDate(localDate(), 1)
  const ev = { id: 'a', title: 'Cena', type: 'comida' as const, startDate: day, start: '20:00', end: '20:30', weekdays: [], until: null, routineId: null, mealType: null, overrides: {}, createdAt: '' }
  const ics = toIcs([ev, { ...ev, id: 'b', allDay: true }], new Date(), 10)
  expect(ics.match(/BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Cena\r\nTRIGGER:-PT10M\r\nEND:VALARM/g)).toHaveLength(1)
  expect(toIcs([ev])).not.toContain('VALARM')
  expect((await fromIcs(ics)).events.map((e) => [e.title, e.start, e.end])).toContainEqual(['Cena', '20:00', '20:30'])
})
