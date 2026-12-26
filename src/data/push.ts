// Avisos con la app cerrada. El teléfono calcula los próximos y los sube; el servidor los envía a su hora (migración push).
import { liveQuery } from 'dexie'
import { planReminders } from '../domain/reminders'
import { localDate, shiftDate } from '../lib/dates'
import { occurrencesOn } from './agenda'
import { db, goalFor, prefs } from './db'
import { cloud, currentUid, PUSH, syncNow } from './sync'
import { activeSession } from './training'

const REST = 0
const TEST = 99
const DAYS = 7
export const LEAD = 15

/** En iPhone los avisos solo existen con la app instalada en la pantalla de inicio (iOS 16.4 o más). */
const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1)
const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

export type PushState = 'activo' | 'inactivo' | 'bloqueado' | 'instalar' | 'no-soportado'
export function pushState(): PushState {
  if (ios() && !installed()) return 'instalar'
  if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) return 'no-soportado'
  if (Notification.permission === 'denied') return 'bloqueado'
  return Notification.permission === 'granted' && localStorage.getItem(PUSH) ? 'activo' : 'inactivo'
}

const check = ({ error }: { error: unknown }) => {
  if (error) throw error
}

/** Guarda la dirección de este teléfono. Se repite al abrir la app: el sistema la cambia sin avisar. */
async function register(uid: string) {
  const reg = await navigator.serviceWorker.getRegistration()
  if (!reg) throw new Error('Recarga la app e inténtalo otra vez.')
  const save = async () => {
    let sub = await reg.pushManager.getSubscription()
    if (!sub) {
      const { data, error } = await cloud!.functions.invoke('send-push', { method: 'GET' })
      if (error || !data?.key) throw new Error('El servidor de avisos no respondió. Inténtalo más tarde.')
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: data.key })
    }
    const { endpoint, keys } = sub.toJSON()
    return cloud!.from('push_subs').upsert({ user_id: uid, endpoint, p256dh: keys!.p256dh, auth: keys!.auth })
  }
  const first = await save()
  if (first.error?.code !== '42501') return check(first)
  // Esa dirección quedó a nombre de quien usó antes este teléfono: se pide otra y la vieja deja de servir.
  await (await reg.pushManager.getSubscription())?.unsubscribe()
  check(await save())
}

/** Se llama desde un toque: el permiso va primero porque iOS solo lo pregunta en ese momento. */
export async function enablePush() {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('No diste permiso. Puedes cambiarlo en los ajustes del teléfono.')
  const uid = await currentUid()
  if (!uid) throw new Error('Entra con tu cuenta para activar los avisos.')
  await register(uid)
  localStorage.setItem(PUSH, uid)
  void rest()
  await refresh()
}

export async function disablePush() {
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()
  const uid = await currentUid()
  localStorage.removeItem(PUSH)
  if (sub) {
    await sub.unsubscribe()
    if (uid) check(await cloud!.from('push_subs').delete().eq('user_id', uid).eq('endpoint', sub.endpoint))
  }
}

/** Recorre el mismo camino que uno real: base, reloj, función y Apple o Google. */
export async function testPush() {
  const uid = await currentUid()
  if (!uid) throw new Error('Entra con tu cuenta.')
  check(await cloud!.from('push_jobs').upsert({ user_id: uid, slot: TEST, at: new Date(Date.now() + 10_000).toISOString(), title: 'Los avisos funcionan', body: 'Así te llegarán, también con la app cerrada.', url: '#/ajustes' }))
}

/** Cuenta de este teléfono si los avisos están encendidos y la sesión sigue siendo la misma. */
async function account() {
  const uid = localStorage.getItem(PUSH)
  return cloud && uid && pushState() === 'activo' && (await currentUid()) === uid ? uid : null
}

const plan = async () => {
  const today = localDate()
  const dates = Array.from({ length: DAYS }, (_, i) => shiftDate(today, i))
  const [p, active, goal, days] = await Promise.all([
    prefs.get('prefs'),
    activeSession(),
    goalFor(today),
    Promise.all(
      dates.map(async (date) => ({
        date,
        occurrences: await occurrencesOn(date),
        eaten: (await db.mealItems.where('localDate').equals(date).toArray()).map((m) => m.mealType),
        water: (await db.waterLogs.where('localDate').equals(date).toArray()).reduce((a, w) => a + w.ml, 0),
        weighed: (await db.bodyMetrics.where('localDate').equals(date).toArray()).some((m) => m.weightKg != null),
      })),
    ),
  ])
  return planReminders({ now: Date.now(), days, lead: p?.pushAgenda === false ? 0 : LEAD, meals: p?.pushMeals ?? true, gym: p?.pushGym ?? true, waterGoal: p?.pushWater ? (goal?.water_ml ?? 0) : 0, weigh: p?.pushWeigh ?? true, quiet: p?.quiet, active })
}

let last = '' // lo último que subió este teléfono: solo se vuelve a subir si cambió
let turn = Promise.resolve()
/** Sube los próximos avisos. En fila: dos cambios seguidos no se cruzan. Sin señal se reintenta al volver. */
export const refresh = () =>
  (turn = turn.then(async () => {
    try {
      const uid = await account()
      if (!uid) return
      await syncNow() // con dos teléfonos, el que tiene la agenda vieja no debe pisar los avisos del otro
      const list = await plan()
      const key = JSON.stringify([uid, list])
      if (key === last) return
      if (list.length) check(await cloud!.from('push_jobs').upsert(list.map((r, i) => ({ user_id: uid, slot: i + 1, title: r.title, body: r.body, url: r.url, at: new Date(r.at).toISOString() }))))
      check(await cloud!.from('push_jobs').delete().eq('user_id', uid).gt('slot', list.length).lt('slot', TEST))
      last = key
    } catch {
      last = ''
    }
  }))

let restAt: number | null = null // lo que debería haber
let restSent: number | null | undefined // lo que hay en el servidor
let restTurn = Promise.resolve()
/** El descanso va aparte y sin espera: son segundos. En fila, y siempre con el último valor: cancelar no puede llegar antes que empezar. */
const rest = () =>
  (restTurn = restTurn.then(async () => {
    const at = restAt
    if (at === restSent) return
    try {
      const uid = await account()
      if (!uid) return
      if (at && at > Date.now()) check(await cloud!.from('push_jobs').upsert({ user_id: uid, slot: REST, at: new Date(at).toISOString(), title: 'Descanso terminado', body: 'Te toca la siguiente serie.', url: '#/entrenar/sesion' }))
      // Si venció solo no se borra: el aviso puede estar saliendo en este momento.
      else if (!at) check(await cloud!.from('push_jobs').delete().eq('user_id', uid).eq('slot', REST).gt('at', new Date(Date.now() + 1500).toISOString()))
      restSent = at
    } catch {
      restSent = undefined // sin señal: se intenta otra vez al volver
    }
  }))

export function startPush() {
  if (!cloud || !('serviceWorker' in navigator)) return
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (typeof e.data?.go === 'string' && e.data.go.startsWith('#/')) location.hash = e.data.go
  })
  let t: ReturnType<typeof setTimeout> | undefined
  liveQuery(plan).subscribe({ next: () => (clearTimeout(t), (t = setTimeout(refresh, 1500))), error: () => undefined })
  liveQuery(async () => {
    const [s, p] = await Promise.all([activeSession(), prefs.get('prefs')])
    return (p?.pushRest ?? true) ? (s?.restEndAt ?? null) : null
  }).subscribe({ next: (at) => ((restAt = at), void rest()), error: () => undefined })
  const back = async () => {
    if (document.visibilityState !== 'visible') return
    const uid = await account()
    if (uid) await register(uid).catch(() => undefined)
    last = '' // otro teléfono pudo cambiar lo que hay en el servidor
    void rest()
    void refresh()
  }
  cloud.auth.onAuthStateChange((ev) => void (ev === 'INITIAL_SESSION' && setTimeout(back)))
  addEventListener('online', () => void back())
  document.addEventListener('visibilitychange', () => void back())
}
