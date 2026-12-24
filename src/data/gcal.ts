// Copia la agenda a un calendario aparte, «Smart Fitness», dentro de Google Calendar. Solo de ida.
// El permiso (calendar.app.created) solo deja tocar calendarios creados por la app: no puede leer los demás.
import { occursOn } from '../domain/schedule'
import { shiftDate } from '../lib/dates'
import { db, prefs, type CalendarEvent } from './db'
import { cloud, deadLink } from './sync'
import { setPrefs } from './training'

const SCOPE = 'https://www.googleapis.com/auth/calendar.app.created'
const API = 'https://www.googleapis.com/calendar/v3/calendars'
const FLAG = 'sf-gcal' // se fue a Google a pedir el permiso y hay que seguir al volver
const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']

/** Cuenta que fue a pedir el permiso. */
export const gcalPending = () => sessionStorage.getItem(FLAG)
export const gcalDone = () => sessionStorage.removeItem(FLAG)

/** Google devuelve a la portada: si se fue desde la agenda, se vuelve a ella para terminar el envío. */
export function startGcal() {
  if (!gcalPending()) return
  if (deadLink) return gcalDone() // canceló en Google
  const { data } = cloud!.auth.onAuthStateChange((_e, s) => {
    if (!s?.provider_token) return
    // Eligió otra cuenta de Google: no se envía nada; la app ya protege los datos de este teléfono.
    if (s.user.id !== gcalPending()) return gcalDone()
    setTimeout(() => (data.subscription.unsubscribe(), (location.hash = '#/agenda')))
  })
}

/** Va a Google por el permiso y vuelve a la app, que termina el envío. */
export async function askGcal(uid: string, email?: string) {
  sessionStorage.setItem(FLAG, uid)
  const { error } = await cloud!.auth.signInWithOAuth({
    provider: 'google',
    options: { scopes: SCOPE, redirectTo: location.origin + location.pathname, queryParams: { include_granted_scopes: 'true', ...(email && { login_hint: email }) } },
  })
  if (error) throw (gcalDone(), error)
}

type GoogleEvent = { key: string; body: object }
/** Un evento propio en el formato de Google: la serie y, aparte, los días que se movieron de hora. */
export function toGoogle(ev: CalendarEvent, timeZone: string): GoogleEvent[] {
  const at = (d: string, t: string) => (ev.allDay ? { date: d } : { dateTime: `${d}T${t}:00`, timeZone })
  const day = (d: string) => d.replaceAll('-', '')
  const one = (d: string, start = ev.start, end = ev.end) => ({ summary: ev.title, start: at(d, start), end: ev.allDay ? { date: shiftDate(d, 1) } : at(d, end) })
  if (!ev.weekdays.length) {
    const o = ev.overrides[ev.startDate]
    return o?.status === 'omitido' ? [] : [{ key: ev.id, body: one(ev.startDate, o?.start, o?.end) }]
  }
  // Google cuenta la fecha de inicio aunque no sea uno de los días elegidos: se empieza en la primera que sí toca.
  const first = Array.from({ length: 7 }, (_, i) => shiftDate(ev.startDate, i)).find((d) => occursOn(ev, d))
  if (!first) return []
  const changed = Object.entries(ev.overrides).filter(([d, o]) => occursOn(ev, d) && (o.status === 'omitido' || o.start || o.end))
  const recurrence = [
    `RRULE:FREQ=WEEKLY;BYDAY=${ev.weekdays.map((d) => DAYS[d]).join(',')}${ev.until ? `;UNTIL=${ev.allDay ? day(ev.until) : new Date(`${ev.until}T23:59:59`).toISOString().replace(/[-:]|\.\d+/g, '')}` : ''}`,
    ...changed.map(([d]) => (ev.allDay ? `EXDATE;VALUE=DATE:${day(d)}` : `EXDATE;TZID=${timeZone}:${day(d)}T${ev.start.replace(':', '')}00`)),
  ]
  return [{ key: ev.id, body: { ...one(first), recurrence } }, ...changed.filter(([, o]) => o.status !== 'omitido').map(([d, o]) => ({ key: `${ev.id}|${d}`, body: one(d, o.start, o.end) }))]
}

class GoogleError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Google solo admite ids de 0-9 y a-v: el mismo evento da siempre el mismo id, así repetir no duplica. */
const idOf = async (id: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id)))].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('')

/** Deja el calendario de Google igual que la agenda. false = hace falta pedir el permiso. */
export async function sendToGcal(): Promise<number | false> {
  const token = (await cloud!.auth.getSession()).data.session?.provider_token
  if (!token) return false
  const call = async (path: string, method = 'GET', body?: object) => {
    const r = await fetch(API + path, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
    if (r.ok) return r.status === 204 ? null : r.json()
    const reason = JSON.stringify(await r.json().catch(() => ''))
    if (/accessNotConfigured|SERVICE_DISABLED/.test(reason)) throw new Error('Google Calendar aún no está habilitado para esta app. Avisa a quien la administra.')
    throw new GoogleError(r.status, r.status === 429 || /rateLimit/i.test(reason) ? 'Google pide esperar un poco. Inténtalo en un minuto.' : `Google Calendar no aceptó el envío (${r.status}).`)
  }
  try {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
    let cal = (await prefs.get('prefs'))?.gcalId
    const existing = new Set<string>() // solo los que puso la app: lo que la persona añada ahí a mano no se toca
    const list = async (id: string) => {
      let page = ''
      do {
        const r = await call(`/${encodeURIComponent(id)}/events?privateExtendedProperty=app%3Dsmart-fitness&maxResults=2500&fields=nextPageToken,items(id)${page && `&pageToken=${encodeURIComponent(page)}`}`)
        for (const e of r.items ?? []) existing.add(e.id)
        page = r.nextPageToken ?? ''
      } while (page)
    }
    // Si la persona lo borró en Google, se crea otro.
    if (cal) await list(cal).catch((e) => (e instanceof GoogleError && [404, 410].includes(e.status) ? (cal = undefined) : Promise.reject(e)))
    if (!cal) {
      cal = (await call('', 'POST', { summary: 'Smart Fitness', timeZone })).id as string
      const gcalId = cal
      await setPrefs(() => ({ gcalId }))
    }
    const path = `/${encodeURIComponent(cal)}/events`
    let sent = 0
    for (const e of (await db.events.toArray()).flatMap((ev) => toGoogle(ev, timeZone))) {
      const id = await idOf(e.key)
      const body = { ...e.body, extendedProperties: { private: { app: 'smart-fitness' } } }
      const put = () => call(`${path}/${id}`, 'PUT', { ...body, status: 'confirmed' })
      // 409: se había borrado en Google y el id sigue ocupado.
      if (existing.delete(id)) await put()
      else await call(path, 'POST', { id, ...body }).catch((e) => (e instanceof GoogleError && e.status === 409 ? put() : Promise.reject(e)))
      sent++
    }
    for (const id of existing) await call(`${path}/${id}`, 'DELETE')
    return sent
  } catch (e) {
    // 401: el permiso dura 1 h. 403: nunca se dio.
    if (e instanceof GoogleError && (e.status === 401 || (e.status === 403 && !e.message.includes('esperar')))) return false
    throw e
  }
}
