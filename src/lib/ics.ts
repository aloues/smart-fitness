import type { CalendarEvent, EventType } from '../data/db'
import { weekday } from '../domain/schedule'
import { localDate, shiftDate } from './dates'

const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']
const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n')
const OWN = '@smart-fitness'
const day = (date: string) => date.replace(/-/g, '')
const dt = (date: string, hhmm: string) => `${day(date)}T${hhmm.replace(':', '')}00`

/**
 * Exporta eventos propios a iCalendar (RFC 5545). Solo título y tipo: nada sensible.
 * shortcut: horas "flotantes" (hora local del dispositivo que importa) y los cambios de hora de un solo día
 * no se exportan (solo los omitidos, como EXDATE); usar TZID/RECURRENCE-ID si se comparte entre zonas.
 */
export function toIcs(events: CalendarEvent[], now = new Date()) {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Smart Fitness//ES', 'CALSCALE:GREGORIAN']
  for (const ev of events) {
    const when = ev.allDay ? [`DTSTART;VALUE=DATE:${day(ev.startDate)}`] : [`DTSTART:${dt(ev.startDate, ev.start)}`, `DTEND:${dt(ev.startDate, ev.end)}`]
    lines.push('BEGIN:VEVENT', `UID:${ev.id}${OWN}`, `DTSTAMP:${stamp}`, ...when, `SUMMARY:${esc(ev.title)}`, `CATEGORIES:${ev.type}`)
    if (ev.weekdays.length) {
      lines.push(`RRULE:FREQ=WEEKLY;BYDAY=${ev.weekdays.map((d) => DAYS[d]).join(',')}${ev.until ? `;UNTIL=${day(ev.until)}${ev.allDay ? '' : 'T235959'}` : ''}`)
      const skipped = Object.entries(ev.overrides).filter(([, o]) => o.status === 'omitido')
      for (const [date] of skipped) lines.push(ev.allDay ? `EXDATE;VALUE=DATE:${day(date)}` : `EXDATE:${dt(date, ev.start)}`)
    }
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.join('\r\n') + '\r\n'
}

// ---- Importar ----

type Prop = { params: string; value: string }
type Moment = { date: string; time: string | null }
export type IcsImport = { events: CalendarEvent[]; past: number; skipped: { title: string; why: string }[] }

const unesc = (s: string) => s.replace(/\\([\\;,nN])/g, (_, c: string) => (c === 'n' || c === 'N' ? ' ' : c))
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
const TYPES: EventType[] = ['gym', 'comida', 'agua', 'descanso', 'trabajo', 'otro']

/** Instante en que un reloj de la zona `tz` marca esa fecha y hora; se corrige dos veces por los cambios de horario. */
function zoned(y: number, m: number, d: number, h: number, mi: number, tz: string) {
  const want = Date.UTC(y, m - 1, d, h, mi)
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
  let t = want
  for (let i = 0; i < 2; i++) {
    const p = Object.fromEntries(f.formatToParts(t).map((x) => [x.type, Number(x.value)]))
    t += want - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute)
  }
  return new Date(t)
}

/** Fecha u hora de iCalendar en el reloj de este dispositivo. Sin zona (o con una desconocida) se toma tal cual. */
function moment({ params, value }: Prop): Moment | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z?))?$/.exec(value.trim())
  if (!m) return null
  const [y, mo, d, h, mi] = m.slice(1, 6).map(Number)
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null
  const date = `${m[1]}-${m[2]}-${m[3]}`
  if (m[4] == null) return { date, time: null }
  if (h > 23 || mi > 59) return null
  const tz = m[7] ? 'UTC' : /TZID="?([^":;]+)/i.exec(params)?.[1]
  if (tz)
    try {
      const at = zoned(y, mo, d, h, mi, tz)
      return { date: localDate(at), time: hhmm(at) }
    } catch {
      // Outlook usa nombres propios de zona que el navegador no conoce.
    }
  return { date, time: `${m[4]}:${m[5]}` }
}

const minutes = (iso: string) => {
  const m = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/.exec(iso)
  return m ? (Number(m[1] ?? 0) * 7 + Number(m[2] ?? 0)) * 1440 + Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0) : 0
}
const stamp = (x: Moment) => Date.parse(`${x.date}T${x.time ?? '00:00'}:00Z`) / 60_000

/** Id estable a partir del UID: importar dos veces el mismo archivo no duplica. */
async function idFor(uid: string) {
  if (uid.endsWith(OWN)) return uid.slice(0, -OWN.length).slice(0, 100)
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(uid))
  return `ics-${[...new Uint8Array(h)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('')}`
}

/**
 * Lee un .ics ajeno. El contenido son datos: solo se toman título, horario y repetición semanal o diaria.
 * Lo que no se puede representar bien se informa, no se aproxima.
 */
export async function fromIcs(text: string, today = localDate()): Promise<IcsImport> {
  if (text.length > 5_000_000) throw new Error('El archivo es demasiado grande (máximo 5 MB).')
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error('El archivo no es un calendario .ics.')
  const blocks = text.replace(/\r?\n[ \t]/g, '').split(/BEGIN:VEVENT\r?\n/i).slice(1, 3001)
  const out: IcsImport = { events: [], past: 0, skipped: [] }
  const byUid = new Map<string, CalendarEvent>()
  const changes: { uid: string; at: Moment }[] = []

  for (const block of blocks) {
    const props = new Map<string, Prop[]>()
    let inner = 0 // las alarmas van dentro del evento y traen sus propios campos
    for (const line of block.split(/END:VEVENT/i)[0].split(/\r?\n/)) {
      if (/^BEGIN:/i.test(line)) inner++
      else if (/^END:/i.test(line)) inner--
      else if (!inner) {
        const m = /^([A-Za-z-]+)((?:;[^:"]*(?:"[^"]*"[^:"]*)*)?):(.*)$/.exec(line)
        if (m) props.set(m[1].toUpperCase(), [...(props.get(m[1].toUpperCase()) ?? []), { params: m[2], value: m[3] }])
      }
    }
    const get = (k: string) => props.get(k)?.[0]
    const title = unesc(get('SUMMARY')?.value ?? '').trim().slice(0, 120) || 'Sin título'
    const skip = (why: string) => void out.skipped.push({ title, why })
    const start = get('DTSTART') && moment(get('DTSTART')!)
    if (!start) {
      skip('no tiene una fecha válida')
      continue
    }
    const uid = get('UID')?.value.trim() || `${title}|${start.date}|${start.time}`
    const original = get('RECURRENCE-ID') && moment(get('RECURRENCE-ID')!)
    if (original) changes.push({ uid, at: original })
    if (get('STATUS')?.value.toUpperCase() === 'CANCELLED') continue

    const allDay = start.time == null
    const endProp = get('DTEND')
    const length = endProp && moment(endProp) ? stamp(moment(endProp)!) - stamp(start) : get('DURATION') ? minutes(get('DURATION')!.value) : allDay ? 1440 : 60
    const end = stamp(start) + length
    const dayStart = Date.parse(`${start.date}T00:00:00Z`) / 60_000
    if (!allDay && (length <= 0 || end > dayStart + 1440)) {
      skip(length <= 0 ? 'no tiene duración' : 'pasa de medianoche')
      continue
    }
    let weekdays: number[] = []
    let until: string | null = null
    const rule = Object.fromEntries((get('RRULE')?.value.toUpperCase() ?? '').split(';').filter(Boolean).map((p) => p.split('=')))
    const days = Math.round(length / 1440)
    if (rule.FREQ) {
      const by: string[] = rule.BYDAY ? rule.BYDAY.split(',') : []
      const known = Object.keys(rule).every((k) => ['FREQ', 'BYDAY', 'UNTIL', 'COUNT', 'INTERVAL', 'WKST'].includes(k))
      if (!['WEEKLY', 'DAILY'].includes(rule.FREQ) || Number(rule.INTERVAL ?? 1) !== 1 || !known || by.some((d) => !DAYS.includes(d)) || (allDay && days > 1)) {
        skip('se repite de una forma que la agenda no maneja (solo cada día o cada semana)')
        continue
      }
      // Al pasar de zona horaria el evento puede caer en el día anterior o el siguiente.
      const raw = get('DTSTART')!.value
      const shift = (weekday(start.date) - weekday(`${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`) + 7) % 7
      weekdays = rule.FREQ === 'DAILY' && !by.length ? [0, 1, 2, 3, 4, 5, 6] : by.length ? by.map((d) => (DAYS.indexOf(d) + shift) % 7).sort() : [weekday(start.date)]
      if (rule.UNTIL) until = moment({ params: '', value: rule.UNTIL })?.date ?? null
      if (rule.COUNT) {
        let left = Math.min(Number(rule.COUNT) || 1, 2000)
        for (let d = start.date; ; d = shiftDate(d, 1)) if (weekdays.includes(weekday(d)) && --left <= 0) { until = d; break }
      }
    } else if (allDay && days > 1) {
      weekdays = [0, 1, 2, 3, 4, 5, 6]
      until = shiftDate(start.date, days - 1)
    }
    const last = weekdays.length ? until : start.date
    if (last && last < today) {
      out.past++
      continue
    }
    const type = TYPES.find((t) => t === get('CATEGORIES')?.value.trim().toLowerCase()) ?? 'otro'
    const overrides: CalendarEvent['overrides'] = {}
    for (const ex of props.get('EXDATE') ?? []) for (const v of ex.value.split(',')) { const m = moment({ params: ex.params, value: v }); if (m) overrides[m.date] = { status: 'omitido' } }
    const toTime = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
    const ev: CalendarEvent = {
      id: await idFor(original ? `${uid}|${original.date}` : uid),
      title, type, startDate: start.date, weekdays, until,
      start: start.time ?? '00:00',
      end: allDay ? '23:59' : toTime(Math.min(end - dayStart, 1439)),
      routineId: null, mealType: null, overrides, createdAt: new Date().toISOString(),
      ...(allDay && { allDay }),
    }
    if (!original) byUid.set(uid, ev)
    out.events.push(ev)
  }
  // Un día cambiado llega como evento aparte: en la serie ese día se omite para no verlo dos veces.
  for (const { uid, at } of changes) { const ev = byUid.get(uid); if (ev) ev.overrides[at.date] = { status: 'omitido' } }
  return out
}
