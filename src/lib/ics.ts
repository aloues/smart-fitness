import type { CalendarEvent } from '../data/db'

const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']
const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n')
const dt = (date: string, hhmm: string) => `${date.replace(/-/g, '')}T${hhmm.replace(':', '')}00`

/**
 * Exporta eventos propios a iCalendar (RFC 5545). Solo título y tipo: nada sensible.
 * shortcut: horas "flotantes" (hora local del dispositivo que importa) y los cambios de hora de un solo día
 * no se exportan (solo los omitidos, como EXDATE); usar TZID/RECURRENCE-ID si se comparte entre zonas.
 */
export function toIcs(events: CalendarEvent[], now = new Date()) {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Smart Fitness//ES', 'CALSCALE:GREGORIAN']
  for (const ev of events) {
    lines.push('BEGIN:VEVENT', `UID:${ev.id}@smart-fitness`, `DTSTAMP:${stamp}`, `DTSTART:${dt(ev.startDate, ev.start)}`, `DTEND:${dt(ev.startDate, ev.end)}`, `SUMMARY:${esc(ev.title)}`, `CATEGORIES:${ev.type}`)
    if (ev.weekdays.length) {
      lines.push(`RRULE:FREQ=WEEKLY;BYDAY=${ev.weekdays.map((d) => DAYS[d]).join(',')}${ev.until ? `;UNTIL=${ev.until.replace(/-/g, '')}T235959` : ''}`)
      const skipped = Object.entries(ev.overrides).filter(([, o]) => o.status === 'omitido')
      for (const [date] of skipped) lines.push(`EXDATE:${dt(date, ev.start)}`)
    }
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.join('\r\n') + '\r\n'
}
