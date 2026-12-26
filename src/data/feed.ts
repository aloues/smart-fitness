// La agenda como calendario al que se suscriben Google, Apple u Outlook. Se activa a mano: existe un enlace secreto y quien lo tiene ve títulos y horarios.
import { liveQuery } from 'dexie'
import { toIcs } from '../lib/ics'
import { db } from './db'
import { cloud, currentUid, OWNER, seenUntil, syncNow, syncState } from './sync'

export const feedUrl = (key: string) => `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/calendar/${key}.ics`

type Feed = { key: string; tz: string }
/** La agenda de esta cuenta, ya al día: ni la de otra cuenta que use este teléfono, ni una a medio bajar. */
async function mine() {
  await syncNow()
  const uid = await currentUid()
  // El estado puede ser aún el de la cuenta anterior: se mira de quién son los datos.
  if (!uid || localStorage.getItem(OWNER) !== uid || syncState().status !== 'al-dia') throw new Error('Tu agenda no está sincronizada. Revisa la conexión e inténtalo otra vez.')
  const seen = seenUntil(uid) // antes que la agenda: si entra algo entre medias, la marca se queda corta, nunca larga
  return { uid, seen, events: await db.events.toArray() }
}

export async function readFeed(): Promise<Feed | null> {
  const { data, error } = await cloud!.from('calendar_feeds').select('key,tz').maybeSingle()
  if (error) throw error
  return data
}

export async function createFeed(): Promise<Feed> {
  const { uid, seen, events } = await mine()
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  // Con el dueño escrito: si la sesión cambió a otra cuenta, la base lo rechaza.
  const { data, error } = await cloud!.from('calendar_feeds').insert({ user_id: uid, seen, tz, ics: toIcs(events, new Date(), null, tz) }).select('key,tz').single()
  if (error?.code === '23505') { // otro teléfono lo creó antes
    const other = await readFeed()
    if (other) return other
  }
  if (error) throw error
  return data
}

export async function removeFeed() {
  const uid = await currentUid()
  const { error } = await cloud!.from('calendar_feeds').delete().eq('user_id', uid)
  if (error) throw error
}

let last = '' // lo último que subió este teléfono
let turn = Promise.resolve()
let retry: ReturnType<typeof setTimeout> | undefined
/** Sube la agenda si hay enlace. En fila, para que un cambio viejo no pise al nuevo. Sin señal se reintenta al volver. */
const refresh = () =>
  (turn = turn.then(async () => {
    clearTimeout(retry)
    try {
      const feed = (await currentUid()) && (await readFeed())
      if (!feed) return
      const { uid, seen, events } = await mine()
      const now = JSON.stringify([feed.key, events])
      if (now === last) return
      const { error } = await cloud!.from('calendar_feeds').update({ seen, ics: toIcs(events, new Date(), null, feed.tz) }).eq('user_id', uid).eq('key', feed.key).lte('seen', seen)
      if (error) throw error
      last = now
    } catch {
      last = ''
      retry = setTimeout(refresh, 5 * 60_000)
    }
  }))

export function startFeed() {
  if (!cloud) return
  let t: ReturnType<typeof setTimeout> | undefined
  const soon = () => (clearTimeout(t), (t = setTimeout(refresh, 3000)))
  liveQuery(() => db.events.toArray()).subscribe({ next: soon, error: () => undefined })
  addEventListener('online', soon)
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && ((last = ''), soon())) // otro teléfono pudo cambiarlo
}
