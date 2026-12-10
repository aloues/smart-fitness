// Sincronización con la nube: el teléfono es la fuente principal (funciona sin internet);
// cada cambio local se anota en una "bandeja de salida" y se sube cuando hay sesión.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import Dexie, { type Table, type Transaction } from 'dexie'
import { db } from './db'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
export const cloud: SupabaseClient | null = url && key ? createClient(url, key) : null

export const SYNCED = ['foods', 'mealItems', 'waterLogs', 'goals', 'exercises', 'routines', 'sessions', 'events', 'bodyMetrics', 'profile'] as const
type Tbl = (typeof SYNCED)[number]
type Row = { tbl: Tbl; id: string; data: unknown; updated_at?: string }

const OUTBOX = 'sf-outbox'
export const OWNER = 'sf-owner'
const LINKED = 'sf-linked' // la primera vinculación terminó para esta cuenta
const FULL = 'sf-full-pull' // última relectura completa
const pullKey = (uid: string) => `sf-pull-${uid}`
const PAGE = 1000
const OVERLAP_MS = 2 * 60_000 // se vuelve a leer lo de los últimos 2 min por si una escritura confirmó tarde

// Bandeja: "tabla|id" → versión única de la edición ("u:…" guardar, "d:…" borrar).
// Única para que otra pestaña no confunda una edición nueva con la que ya subió.
type Outbox = Record<string, string | number>
const readOutbox = (): Outbox => JSON.parse(localStorage.getItem(OUTBOX) ?? '{}')
const writeOutbox = (o: Outbox) => localStorage.setItem(OUTBOX, JSON.stringify(o))
export const pendingCount = () => Object.keys(readOutbox()).length
const version = (op: 'u' | 'd') => `${op}:${crypto.randomUUID()}`

// Transacciones que aplican lo descargado: sus cambios no se vuelven a subir.
const remoteTx = new WeakSet<Transaction>()
let onLocalChange: (() => void) | null = null

function enqueue(tx: Transaction, op: 'u' | 'd', tbl: Tbl, id: unknown, obj?: { custom?: boolean }) {
  if (remoteTx.has(tx) || id == null) return
  if (tbl === 'exercises' && obj && obj.custom === false) return // la biblioteca base ya viene en cada instalación
  const o = readOutbox()
  o[`${tbl}|${id}`] = version(op)
  writeOutbox(o)
  onLocalChange?.()
}

const table = (t: Tbl) => db.table(t) as Table<Record<string, unknown>, string>

for (const t of SYNCED) {
  const tb = table(t)
  const pk = tb.schema.primKey.keyPath as string
  tb.hook('creating', (_k, obj, tx) => enqueue(tx, 'u', t, obj[pk], obj))
  tb.hook('updating', (_m, k, obj, tx) => enqueue(tx, 'u', t, k, obj))
  tb.hook('deleting', (k, _obj, tx) => enqueue(tx, 'd', t, k))
}

/** Aplica lo descargado. Sin `force`, lo que tiene cambios locales pendientes se respeta (se subirá después). */
export async function applyRemote(rows: Row[], force = false) {
  await db.transaction('rw', SYNCED.map((t) => db.table(t)), async () => {
    remoteTx.add(Dexie.currentTransaction)
    const pending = force ? {} : readOutbox() // se lee dentro de la transacción: ve las ediciones ya anotadas
    for (const r of rows) {
      if (!SYNCED.includes(r.tbl) || pending[`${r.tbl}|${r.id}`]) continue
      const data = r.data as Record<string, unknown> | null
      const pk = table(r.tbl).schema.primKey.keyPath as string
      if (data == null) await table(r.tbl).delete(r.id)
      else if (String(data[pk]) === r.id) await table(r.tbl).put(data) // fila mal formada: se ignora en vez de bloquear la descarga
    }
  })
}

export type SyncState = { status: 'sin-cuenta' | 'sincronizando' | 'al-dia' | 'error' | 'otra-cuenta'; message?: string; at?: string }
let state: SyncState = { status: 'sin-cuenta' }
const listeners = new Set<(s: SyncState) => void>()
const setState = (s: SyncState) => ((state = s), listeners.forEach((l) => l(s)))
export const syncState = () => state
export const onSyncState = (l: (s: SyncState) => void) => (listeners.add(l), () => void listeners.delete(l))

let running: Promise<void> | null = null
let again = false
/** Una sola pasada a la vez; si piden otra mientras corre, se hace otra al terminar. */
export function syncNow(): Promise<void> {
  if (running) return ((again = true), running)
  running = (async () => {
    do {
      again = false
      // Un solo ciclo entre pestañas del mismo navegador.
      await (navigator.locks ? navigator.locks.request('sf-sync', doSync) : doSync())
    } while (again)
  })().finally(() => (running = null))
  return running
}

class AccountChanged extends Error {}
async function currentUid() {
  const { data } = await cloud!.auth.getSession()
  return data.session?.user.id
}

/** Descarga desde `since` por páginas; corta si la sesión cambió de cuenta a mitad de camino. */
async function pull(uid: string, since: string, onPage: (rows: Row[]) => Promise<void>) {
  let from = new Date(Math.max(0, Date.parse(since) - OVERLAP_MS)).toISOString()
  for (;;) {
    const { data: rows, error } = await cloud!
      .from('records')
      .select('tbl,id,data,updated_at')
      .eq('user_id', uid)
      .gte('updated_at', from)
      .order('updated_at')
      .order('tbl')
      .order('id')
      .limit(PAGE)
    if (error) throw error
    if ((await currentUid()) !== uid) throw new AccountChanged()
    if (!rows.length) return
    await onPage(rows as Row[])
    const last = rows.at(-1)!.updated_at as string
    if (rows.length < PAGE) return
    // shortcut: con clock_timestamp() no hay 1000 filas con la misma hora; si pasara, se corta y se avisa.
    if (last === from) throw new Error('Demasiados cambios con la misma hora')
    from = last
  }
}

async function doSync() {
  if (!cloud) return
  const uid = await currentUid()
  if (!uid) return setState({ status: 'sin-cuenta' })
  const owner = localStorage.getItem(OWNER)
  if (owner && owner !== uid)
    return setState({ status: 'otra-cuenta', message: 'Este dispositivo tiene datos de otra cuenta.' })
  // El dueño se reserva antes de bajar nada: si algo falla a mitad, los datos ya tienen dueño.
  if (!owner) localStorage.setItem(OWNER, uid)
  // Dispositivos vinculados con la versión anterior (tenían dueño y cursor, pero no esta marca).
  else if (!localStorage.getItem(LINKED) && localStorage.getItem(pullKey(uid))) localStorage.setItem(LINKED, uid)
  setState({ status: 'sincronizando' })
  try {
    if (localStorage.getItem(LINKED) !== uid) await link(uid)
    await upload(uid)
    // Cada 7 días se relee todo: recupera cualquier fila que el cursor se haya saltado.
    const full = Date.now() - Number(localStorage.getItem(FULL) ?? 0) > 7 * 86_400_000
    let since = (!full && localStorage.getItem(pullKey(uid))) || '1970-01-01T00:00:00Z'
    await pull(uid, since, async (rows) => {
      await applyRemote(rows)
      since = rows.at(-1)!.updated_at as string
      if (since > (localStorage.getItem(pullKey(uid)) ?? '')) localStorage.setItem(pullKey(uid), since)
    })
    if (full) localStorage.setItem(FULL, String(Date.now()))
    setState({ status: 'al-dia', at: new Date().toISOString() })
  } catch (e) {
    if (e instanceof AccountChanged) return void (again = true)
    setState({ status: 'error', message: e instanceof Error ? e.message : 'No se pudo sincronizar.' })
  }
}

/**
 * Primera vez de esta cuenta en este dispositivo: primero baja lo que ya hay en la nube (gana la nube),
 * y luego anota para subir solo lo local que la nube no tenía.
 */
async function link(uid: string) {
  const remote = new Set<string>()
  let last = ''
  await pull(uid, '1970-01-01T00:00:00Z', async (rows) => {
    await applyRemote(rows, true)
    for (const r of rows) remote.add(`${r.tbl}|${r.id}`)
    last = rows.at(-1)!.updated_at as string
  })
  const local = new Set<string>()
  for (const t of SYNCED) {
    const tb = table(t)
    const pk = tb.schema.primKey.keyPath as string
    for (const r of await tb.toArray()) if (!(t === 'exercises' && r.custom === false)) local.add(`${t}|${r[pk]}`)
  }
  // Leer y escribir la bandeja sin esperas en medio: no se pierde una edición hecha durante el inventario.
  // Lo que la nube ya tenía ganó al aplicarse arriba, así que su pendiente local se descarta.
  const o = readOutbox()
  for (const k of Object.keys(o)) if (remote.has(k)) delete o[k]
  for (const k of local) if (!remote.has(k)) o[k] ??= version('u')
  writeOutbox(o)
  if (last) localStorage.setItem(pullKey(uid), last)
  localStorage.setItem(FULL, String(Date.now()))
  localStorage.setItem(LINKED, uid)
}

async function upload(uid: string) {
  const snapshot = readOutbox()
  const keys = Object.keys(snapshot)
  for (let i = 0; i < keys.length; i += 200) {
    const chunk = keys.slice(i, i + 200)
    const batch: Row[] = []
    for (const k of chunk) {
      const [tbl, id] = k.split(/\|(.*)/s) as [Tbl, string]
      const row = await table(tbl).get(id)
      const isDelete = typeof snapshot[k] === 'number' || String(snapshot[k]).startsWith('d:')
      // Guardado que no existe: la transacción local se abortó; se descarta en vez de volverlo borrado remoto.
      if (row || isDelete) batch.push({ tbl, id, data: row ?? null })
    }
    if (batch.length) {
      const { error } = await cloud!.from('records').upsert(batch.map((b) => ({ ...b, user_id: uid })))
      if (error) throw error
    }
    // Se confirma por lote: si falla el siguiente, este no se vuelve a subir.
    const now = readOutbox()
    for (const k of chunk) if (now[k] === snapshot[k]) delete now[k]
    writeOutbox(now)
  }
}

/**
 * Cierra la sesión solo en este dispositivo y borra sus datos locales (ya están en la nube),
 * para que la siguiente persona no vea ni suba datos ajenos. Devuelve los cambios que no se pudieron subir.
 */
export async function signOutAndWipe(confirmLoss: (pending: number) => boolean) {
  if (!cloud) return
  await syncNow()
  const pending = pendingCount()
  if (pending && !confirmLoss(pending)) return
  await cloud.auth.signOut({ scope: 'local' })
  await wipeLocal()
}

/** Borra la base local y la bandeja; la app se recarga vacía (con la biblioteca base). */
export async function wipeLocal() {
  await db.delete() // el dueño se suelta solo cuando ya no quedan datos
  for (const k of Object.keys(localStorage)) if ([OUTBOX, LINKED, FULL, OWNER].includes(k) || k.startsWith('sf-pull-')) localStorage.removeItem(k)
  location.reload()
}

/** Sincroniza al abrir, al volver la conexión, al salir y volver a la app y unos segundos después de cada cambio. */
export function startSync() {
  if (!cloud) return
  let t: ReturnType<typeof setTimeout> | undefined
  onLocalChange = () => (clearTimeout(t), (t = setTimeout(syncNow, 3000)))
  cloud.auth.onAuthStateChange((ev) => {
    if (ev === 'SIGNED_IN' || ev === 'INITIAL_SESSION') setTimeout(syncNow) // fuera del callback de auth, que no debe esperar
    if (ev === 'SIGNED_OUT') setState({ status: 'sin-cuenta' })
  })
  addEventListener('online', () => void syncNow())
  document.addEventListener('visibilitychange', () => void syncNow())
}
