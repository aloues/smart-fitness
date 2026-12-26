// La agenda como calendario al que se suscriben Google, Apple u Outlook. Se activa a mano: existe un enlace secreto y quien lo tiene ve títulos y horarios.
import { liveQuery } from 'dexie'
import { toIcs } from '../lib/ics'
import { db } from './db'
import { cloud, currentUid, syncNow, syncState } from './sync'

export const feedUrl = (key: string) => `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/calendar/${key}.ics`

const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone
/** La agenda de esta cuenta, ya al día: ni la de otra cuenta que use este teléfono, ni una a medio bajar. */
async function mine() {
  await syncNow()
  const uid = await currentUid()
  if (!uid || syncState().status !== 'al-dia') throw new Error('Tu agenda no está sincronizada. Revisa la conexión e inténtalo otra vez.')
  return { uid, events: await db.events.toArray() }
}

export async function readFeed(): Promise<string | null> {
  const { data, error } = await cloud!.from('calendar_feeds').select('key').maybeSingle()
  if (error) throw error
  return data?.key ?? null
}

export async function createFeed(): Promise<string> {
  const { events } = await mine()
  const { data, error } = await cloud!.from('calendar_feeds').insert({ ics: toIcs(events, new Date(), null, zone()) }).select('key').single()
  if (error?.code === '23505') { // otro teléfono lo creó antes
    const key = await readFeed()
    if (key) return key
  }
  if (error) throw error
  return data.key
}

export async function removeFeed() {
  const uid = await currentUid()
  const { error } = await cloud!.from('calendar_feeds').delete().eq('user_id', uid)
  if (error) throw error
}

let last = '' // lo último que subió este teléfono
let turn = Promise.resolve()
/** Sube la agenda si hay enlace. En fila, para que un cambio viejo no pise al nuevo. Sin señal se reintenta al volver. */
const refresh = () =>
  (turn = turn.then(async () => {
    try {
      if (!(await currentUid()) || !(await readFeed())) return
      const { uid, events } = await mine()
      const now = JSON.stringify([uid, zone(), events])
      if (now === last) return
      const { error } = await cloud!.from('calendar_feeds').update({ ics: toIcs(events, new Date(), null, zone()) }).eq('user_id', uid)
      if (error) throw error
      last = now
    } catch {
      last = ''
    }
  }))

export function startFeed() {
  if (!cloud) return
  let t: ReturnType<typeof setTimeout> | undefined
  const soon = () => (clearTimeout(t), (t = setTimeout(refresh, 3000)))
  liveQuery(() => db.events.toArray()).subscribe({ next: soon, error: () => undefined })
  addEventListener('online', soon)
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && soon())
}
