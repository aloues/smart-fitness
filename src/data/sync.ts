// Sincronización con la nube: el teléfono es la fuente principal (funciona sin internet);
// cada cambio local se anota en una "bandeja de salida" y se sube cuando hay sesión.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Table } from 'dexie'
import { db } from './db'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
export const cloud: SupabaseClient | null = url && key ? createClient(url, key) : null

export const SYNCED = ['foods', 'mealItems', 'waterLogs', 'goals', 'exercises', 'routines', 'sessions', 'events', 'bodyMetrics', 'profile'] as const
type Tbl = (typeof SYNCED)[number]
type Row = { tbl: Tbl; id: string; data: unknown; updated_at?: string }

const OUTBOX = 'sf-outbox'
const OWNER = 'sf-owner'
const pullKey = (uid: string) => `sf-pull-${uid}`

// Bandeja: "tabla|id" → contador de cambios (para no borrar una entrada que cambió mientras subía).
const readOutbox = (): Record<string, number> => JSON.parse(localStorage.getItem(OUTBOX) ?? '{}')
const writeOutbox = (o: Record<string, number>) => localStorage.setItem(OUTBOX, JSON.stringify(o))
export const pendingCount = () => Object.keys(readOutbox()).length

let applyingRemote = false
let onLocalChange: (() => void) | null = null

function enqueue(tbl: Tbl, id: unknown, obj?: { custom?: boolean }) {
  if (applyingRemote || id == null) return
  if (tbl === 'exercises' && obj && obj.custom === false) return // la biblioteca base ya viene en cada instalación
  const o = readOutbox()
  const k = `${tbl}|${id}`
  o[k] = (o[k] ?? 0) + 1
  writeOutbox(o)
  onLocalChange?.()
}

const table = (t: Tbl) => db.table(t) as Table<Record<string, unknown>, string>

for (const t of SYNCED) {
  const tb = table(t)
  const pk = tb.schema.primKey.keyPath as string
  tb.hook('creating', (_k, obj) => enqueue(t, obj[pk], obj))
  tb.hook('updating', (_m, k, obj) => enqueue(t, k, obj))
  tb.hook('deleting', (k) => enqueue(t, k))
}

/** Primera vez en este dispositivo con esta cuenta: sube todo lo que ya había. */
async function enqueueAll() {
  const o = readOutbox()
  for (const t of SYNCED) {
    const tb = table(t)
    const pk = tb.schema.primKey.keyPath as string
    for (const r of await tb.toArray()) if (!(t === 'exercises' && r.custom === false)) o[`${t}|${r[pk]}`] = (o[`${t}|${r[pk]}`] ?? 0) + 1
  }
  writeOutbox(o)
}

/** Aplica lo descargado; lo que tiene cambios locales pendientes se respeta (se subirá después). */
export async function applyRemote(rows: Row[]) {
  const pending = readOutbox()
  applyingRemote = true
  try {
    await db.transaction('rw', SYNCED.map((t) => db.table(t)), async () => {
      for (const r of rows) {
        if (!SYNCED.includes(r.tbl) || pending[`${r.tbl}|${r.id}`]) continue
        if (r.data == null) await table(r.tbl).delete(r.id)
        else await table(r.tbl).put(r.data as Record<string, unknown>)
      }
    })
  } finally {
    applyingRemote = false
  }
}

export type SyncState = { status: 'sin-cuenta' | 'sincronizando' | 'al-dia' | 'error' | 'otra-cuenta'; message?: string; at?: string }
let state: SyncState = { status: 'sin-cuenta' }
const listeners = new Set<(s: SyncState) => void>()
const setState = (s: SyncState) => ((state = s), listeners.forEach((l) => l(s)))
export const syncState = () => state
export const onSyncState = (l: (s: SyncState) => void) => (listeners.add(l), () => void listeners.delete(l))

let running: Promise<void> | null = null
export const syncNow = () => (running ??= doSync().finally(() => (running = null)))

async function doSync() {
  if (!cloud) return
  const { data } = await cloud.auth.getSession()
  const uid = data.session?.user.id
  if (!uid) return setState({ status: 'sin-cuenta' })
  const owner = localStorage.getItem(OWNER)
  if (owner && owner !== uid)
    return setState({ status: 'otra-cuenta', message: 'Este dispositivo tiene datos de otra cuenta. Exporta una copia y cierra esa sesión antes de usar esta.' })
  if (!owner) {
    await enqueueAll()
    localStorage.setItem(OWNER, uid)
  }
  setState({ status: 'sincronizando' })
  try {
    // Subir
    const snapshot = readOutbox()
    const keys = Object.keys(snapshot)
    for (let i = 0; i < keys.length; i += 200) {
      const batch: Row[] = []
      for (const k of keys.slice(i, i + 200)) {
        const [tbl, id] = k.split(/\|(.*)/s) as [Tbl, string]
        batch.push({ tbl, id, data: (await table(tbl).get(id)) ?? null })
      }
      const { error } = await cloud.from('records').upsert(batch.map((b) => ({ ...b, user_id: uid })))
      if (error) throw error
    }
    const now = readOutbox()
    for (const k of keys) if (now[k] === snapshot[k]) delete now[k]
    writeOutbox(now)

    // Bajar lo nuevo desde la última vez
    let since = localStorage.getItem(pullKey(uid)) ?? '1970-01-01T00:00:00Z'
    for (;;) {
      const { data: rows, error } = await cloud.from('records').select('tbl,id,data,updated_at').gt('updated_at', since).order('updated_at').limit(1000)
      if (error) throw error
      if (!rows.length) break
      await applyRemote(rows as Row[])
      since = rows.at(-1)!.updated_at as string
      localStorage.setItem(pullKey(uid), since)
      if (rows.length < 1000) break
    }
    setState({ status: 'al-dia', at: new Date().toISOString() })
  } catch (e) {
    setState({ status: 'error', message: e instanceof Error ? e.message : 'No se pudo sincronizar.' })
  }
}

/** Sincroniza al abrir, al volver la conexión, al salir de la app y unos segundos después de cada cambio. */
export function startSync() {
  if (!cloud) return
  let t: ReturnType<typeof setTimeout> | undefined
  onLocalChange = () => (clearTimeout(t), (t = setTimeout(syncNow, 3000)))
  cloud.auth.onAuthStateChange((ev) => {
    if (ev === 'SIGNED_IN' || ev === 'INITIAL_SESSION') void syncNow()
    if (ev === 'SIGNED_OUT') setState({ status: 'sin-cuenta' })
  })
  addEventListener('online', () => void syncNow())
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && void syncNow())
}
