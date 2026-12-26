import type { CalendarEvent, EventType } from '../data/db'
import { occursOn, weekday } from '../domain/schedule'
import { localDate, shiftDate } from './dates'

const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']
const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n|\r/g, '\\n')
const OWN = '@smart-fitness'
const day = (date: string) => date.replace(/-/g, '')
const dt = (date: string, hhmm: string) => `${day(date)}T${hhmm.replace(':', '')}00`

/** Zona sin cambio de horario (Perú): se puede describir entera en el archivo. Las demás se nombran, y cada calendario las conoce. */
function fixedZone(tz: string, year: number) {
  const offset = (month: number) => (zoned(year, month, 1, 12, 0, tz).getTime() - Date.UTC(year, month - 1, 1, 12)) / -60_000
  const min = offset(1)
  if (min !== offset(7)) return []
  const abs = Math.abs(min)
  const text = `${min < 0 ? '-' : '+'}${String(Math.floor(abs / 60)).padStart(2, '0')}${String(abs % 60).padStart(2, '0')}`
  return ['BEGIN:VTIMEZONE', `TZID:${tz}`, 'BEGIN:STANDARD', 'DTSTART:19700101T000000', `TZOFFSETFROM:${text}`, `TZOFFSETTO:${text}`, 'END:STANDARD', 'END:VTIMEZONE']
}

/**
 * Exporta eventos propios a iCalendar (RFC 5545). Solo título y tipo: nada sensible.
 * Con `alarmMin`, cada evento con hora lleva un aviso: suena desde el calendario del teléfono aunque la app esté cerrada.
 * Con `tz` es un calendario para suscribirse: sin el tipo, con horas de esa zona y también los días movidos de hora.
 * shortcut: sin `tz`, horas "flotantes" (las del dispositivo que importa) y los días movidos no se exportan: al importarlos aquí se duplicarían.
 */
export function toIcs(events: CalendarEvent[], now = new Date(), alarmMin: number | null = null, tz?: string) {
  const utc = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
  const at = (name: string, ev: CalendarEvent, date: string, time: string) => (ev.allDay ? `${name};VALUE=DATE:${day(date)}` : `${name}${tz ? `;TZID=${tz}` : ''}:${dt(date, time)}`)
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Smart Fitness//ES', 'CALSCALE:GREGORIAN']
  if (tz) lines.push('X-WR-CALNAME:Smart Fitness', `X-WR-TIMEZONE:${tz}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H', ...fixedZone(tz, now.getUTCFullYear()))
  const add = (ev: CalendarEvent, date: string, start: string, end: string, extra: string[]) => {
    lines.push('BEGIN:VEVENT', `UID:${ev.id}${OWN}`, `DTSTAMP:${utc(now)}`, at('DTSTART', ev, date, start), ...(ev.allDay ? [] : [at('DTEND', ev, date, end)]), `SUMMARY:${esc(ev.title)}`, ...(tz ? [] : [`CATEGORIES:${ev.type}`]), ...extra)
    if (alarmMin != null && !ev.allDay) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(ev.title)}`, `TRIGGER:-PT${alarmMin}M`, 'END:VALARM')
    lines.push('END:VEVENT')
  }
  for (const ev of events) {
    if (!ev.weekdays.length) {
      const o = tz ? ev.overrides[ev.startDate] : undefined
      if (o?.status !== 'omitido') add(ev, ev.startDate, o?.start ?? ev.start, o?.end ?? ev.end, [])
      continue
    }
    // Los calendarios cuentan la fecha de inicio aunque no sea uno de los días elegidos: se empieza en la primera que sí toca.
    const first = tz ? Array.from({ length: 7 }, (_, i) => shiftDate(ev.startDate, i)).find((d) => occursOn(ev, d)) : ev.startDate
    if (!first) continue
    const until = ev.until && `;UNTIL=${ev.allDay ? day(ev.until) : tz ? utc(zoned(...(ev.until.split('-').map(Number) as [number, number, number]), 23, 59, tz)) : `${day(ev.until)}T235959`}`
    const days = Object.entries(ev.overrides).filter(([d]) => !tz || occursOn(ev, d))
    add(ev, first, ev.start, ev.end, [
      `RRULE:FREQ=WEEKLY;BYDAY=${ev.weekdays.map((d) => DAYS[d]).join(',')}${until ?? ''}`,
      ...days.filter(([, o]) => o.status === 'omitido').map(([d]) => at('EXDATE', ev, d, ev.start)),
    ])
    if (tz && !ev.allDay) for (const [d, o] of days) if (o.status !== 'omitido' && (o.start || o.end)) add(ev, d, o.start ?? ev.start, o.end ?? ev.end, [at('RECURRENCE-ID', ev, d, ev.start)])
  }
  lines.push('END:VCALENDAR')
  return lines.join('\r\n') + '\r\n'
}

// ---- Importar ----

type Prop = { params: string; value: string }
type Moment = { date: string; time: string | null; sec?: string }
export type IcsImport = {
  events: CalendarEvent[]
  past: number
  skipped: { title: string; why: string }[]
  /** Días que una serie no tiene (cancelados o movidos): también sirven si la serie ya estaba guardada. */
  omits: { id: string; date: string }[]
  /** Cuántos no traen hora de fin y se guardan con 1 hora. */
  noEnd: number
}

const unesc = (s: string) => s.replace(/\\([\\;,nN])/g, (_, c: string) => (c === 'n' || c === 'N' ? ' ' : c))
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
const TYPES: EventType[] = ['gym', 'comida', 'agua', 'descanso', 'trabajo', 'otro']

/** Nombres de zona que usa Outlook → los del navegador. Solo los más probables aquí; el resto se avisa. */
const OUTLOOK: Record<string, string> = {
  'SA Pacific Standard Time': 'America/Lima', 'SA Western Standard Time': 'America/La_Paz', 'Pacific SA Standard Time': 'America/Santiago', 'Argentina Standard Time': 'America/Argentina/Buenos_Aires',
  'E. South America Standard Time': 'America/Sao_Paulo', 'Central America Standard Time': 'America/Guatemala', 'Central Standard Time (Mexico)': 'America/Mexico_City',
  'Eastern Standard Time': 'America/New_York', 'Central Standard Time': 'America/Chicago', 'Mountain Standard Time': 'America/Denver', 'Pacific Standard Time': 'America/Los_Angeles',
  'GMT Standard Time': 'Europe/London', 'Romance Standard Time': 'Europe/Madrid', 'W. Europe Standard Time': 'Europe/Berlin', 'Tokyo Standard Time': 'Asia/Tokyo', 'China Standard Time': 'Asia/Shanghai',
}
/** Zona de una propiedad: undefined = hora local sin zona; null = zona desconocida. */
function zoneOf({ params, value }: Prop): string | undefined | null {
  if (value.trim().endsWith('Z')) return 'UTC'
  const id = /TZID=(?:"([^"]+)"|([^;:]+))/i.exec(params)
  if (!id) return undefined
  const name = (id[1] ?? id[2]).trim()
  const tz = OUTLOOK[name] ?? /[A-Za-z]+\/[A-Za-z_]+(?:\/[A-Za-z_]+)?$/.exec(name)?.[0] ?? name
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return tz
  } catch {
    return null
  }
}

const clocks = new Map<string, Intl.DateTimeFormat>() // crear uno por cita sería lento en calendarios grandes
/** Instante en que un reloj de la zona `tz` marca esa fecha y hora; se corrige dos veces por los cambios de horario. */
function zoned(y: number, m: number, d: number, h: number, mi: number, tz: string) {
  const want = Date.UTC(y, m - 1, d, h, mi)
  const f = clocks.get(tz) ?? new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
  clocks.set(tz, f)
  let t = want
  for (let i = 0; i < 2; i++) {
    const p = Object.fromEntries(f.formatToParts(t).map((x) => [x.type, Number(x.value)]))
    t += want - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute)
  }
  return new Date(t)
}

/** Fecha u hora de iCalendar en el reloj de este dispositivo. Sin zona se toma tal cual; con una desconocida, null. */
function moment(prop: Prop): Moment | null {
  const { value } = prop
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z?))?$/.exec(value.trim())
  if (!m) return null
  const [y, mo, d, h, mi] = m.slice(1, 6).map(Number)
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null
  const date = `${m[1]}-${m[2]}-${m[3]}`
  if (m[4] == null) return { date, time: null }
  if (h > 23 || mi > 59) return null
  const tz = zoneOf(prop)
  if (tz === null) return null
  if (tz) {
    const at = zoned(y, mo, d, h, mi, tz)
    return { date: localDate(at), time: hhmm(at), sec: m[6] }
  }
  return { date, time: `${m[4]}:${m[5]}`, sec: m[6] }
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
  const out: IcsImport = { events: [], past: 0, skipped: [], omits: [], noEnd: 0 }
  const byId = new Map<string, CalendarEvent>()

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
    const startProp = get('DTSTART')
    const start = startProp && moment(startProp)
    const uid = get('UID')?.value.trim() || `${title}|${startProp?.value}`
    const cancelled = get('STATUS')?.value.toUpperCase() === 'CANCELLED'
    const changed = get('RECURRENCE-ID')
    const original = changed && moment(changed)
    if (changed && (!original || /RANGE=/i.test(changed.params))) {
      skip(original ? 'cambia una serie desde un día en adelante' : 'cambia un día de una serie, pero no se entiende cuál')
      continue
    }
    if (!cancelled && !start) {
      skip(startProp && zoneOf(startProp) === null ? 'usa una zona horaria que no reconozco' : 'no tiene una fecha válida')
      continue
    }
    const omit = async () => void (original && out.omits.push({ id: await idFor(uid), date: original.date }))
    if (cancelled) {
      await omit()
      continue
    }
    if (!start) continue // ya descartado arriba; solo para el tipo
    if (get('RDATE')) {
      skip('tiene fechas sueltas adicionales')
      continue
    }

    const allDay = start.time == null
    const endProp = get('DTEND')
    const length = endProp && moment(endProp) ? stamp(moment(endProp)!) - stamp(start) : get('DURATION') ? minutes(get('DURATION')!.value) : allDay ? 1440 : 60
    const guessed = !allDay && !endProp && !get('DURATION')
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
      if (!['WEEKLY', 'DAILY'].includes(rule.FREQ) || Number(rule.INTERVAL ?? 1) !== 1 || !known || by.some((d) => !DAYS.includes(d)) || (allDay && days > 1) || Number(rule.COUNT ?? 1) > 2000) {
        skip('se repite de una forma que la agenda no maneja (solo cada día o cada semana)')
        continue
      }
      // Al pasar de zona horaria el evento puede caer en el día anterior o el siguiente.
      const raw = get('DTSTART')!.value
      const shift = (weekday(start.date) - weekday(`${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`) + 7) % 7
      weekdays = rule.FREQ === 'DAILY' && !by.length ? [0, 1, 2, 3, 4, 5, 6] : by.length ? by.map((d) => (DAYS.indexOf(d) + shift) % 7).sort() : [weekday(start.date)]
      if (rule.UNTIL) {
        const u = moment({ params: '', value: rule.UNTIL })
        // Un límite con hora puede caer antes de la cita de ese día.
        until = u && (u.time && start.time && u.time + u.sec < start.time + start.sec ? shiftDate(u.date, -1) : u.date)
      }
      if (rule.COUNT) {
        let left = Number(rule.COUNT) || 1
        for (let d = start.date; ; d = shiftDate(d, 1)) if (weekdays.includes(weekday(d)) && --left <= 0) { until = d; break }
      }
      // Si la otra zona cambia de horario y aquí no, la cita se movería de hora a mitad de serie.
      const base = `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`
      let drifts = false
      for (let n = 1; !allDay && !drifts && n <= 366; n++) {
        const d = shiftDate(base, n)
        const at = moment({ params: startProp!.params, value: d.replace(/-/g, '') + raw.slice(8) })!
        if (until && at.date > until) break
        drifts = weekdays.includes(weekday(at.date)) && (at.time !== start.time || (weekday(at.date) - weekday(d) + 7) % 7 !== shift)
      }
      if (drifts) {
        skip('se repite en otra zona horaria y su hora cambia durante el año')
        continue
      }
    } else if (allDay && days > 1) {
      weekdays = [0, 1, 2, 3, 4, 5, 6]
      until = shiftDate(start.date, days - 1)
    }
    // Un día movido de una serie nuestra (el enlace propio) es un cambio de ese día, no otro evento.
    const own = original && uid.endsWith(OWN) && byId.get(await idFor(uid))
    // Un día cambiado llega como evento aparte: en la serie ese día se omite, aunque el nuevo día ya haya pasado.
    if (!own) await omit()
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
    if (own) {
      own.overrides[original.date] = { start: ev.start, end: ev.end }
      continue
    }
    if (!original) byId.set(ev.id, ev)
    if (guessed) out.noEnd++
    out.events.push(ev)
  }
  for (const { id, date } of out.omits) { const ev = byId.get(id); if (ev) ev.overrides[date] = { status: 'omitido' } }
  return out
}
