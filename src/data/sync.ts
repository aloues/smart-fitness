// Sincronización con la nube: el teléfono es la fuente principal (funciona sin internet);
// cada cambio local se anota en una "bandeja de salida" y se sube cuando hay sesión.
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import Dexie, { liveQuery, type Table } from 'dexie'
import { db, exportAll, LEGACY_OUTBOX, outboxVersion, pendingEntries, remoteTx, SYNCED } from './db'
import { SEED_EXERCISES } from './exercises'
import { CONSENTS, consentLog, hasAccepted, syncConsents, unsentConsents } from './consent'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
function authError(url: string) {
  const p = new URLSearchParams(url.slice(1))
  if (!p.has('error') && !p.has('error_code')) return null
  const code = p.get('error_code')
  if (code === 'signup_disabled') return 'El registro de cuentas nuevas está cerrado.'
  if (code === 'otp_expired') return 'Ese enlace ya se usó o venció. Pide uno nuevo con «Olvidé mi contraseña» o vuelve a crear tu cuenta.'
  return 'No se pudo completar el acceso. Inténtalo otra vez.'
}
/** Se volvió de un enlace del correo o de Google con un error. Se limpia antes de que el cliente y las rutas lean la dirección. */
export const deadLink = authError(location.hash || location.search)
if (deadLink) history.replaceState(null, '', location.pathname)
export const cloud: SupabaseClient | null = url && key ? createClient(url, key) : null

/** La sesión guardada en este teléfono, aunque su permiso haya vencido: sirve para abrir la app, no para hablar con la nube. */
export function storedSession(): Session | null {
  try {
    // Misma clave que arma supabase-js; al cerrar sesión, él mismo la borra.
    const s = JSON.parse(localStorage.getItem(`sb-${new URL(url!).hostname.split('.')[0]}-auth-token`) ?? 'null') as Session | null
    return s?.user?.id && s.refresh_token ? s : null
  } catch {
    return null
  }
}

// Recuperar la contraseña: lo decide Supabase al validar el enlace, no el texto de la dirección. Dura hasta que se cambia, aunque se recargue.
const RECOVERY = 'sf-recovery'
const recoverySubs = new Set<() => void>()
export const onRecovery = (l: () => void) => (recoverySubs.add(l), () => void recoverySubs.delete(l))
export const recoveryUid = () => sessionStorage.getItem(RECOVERY)
export const endRecovery = () => (sessionStorage.removeItem(RECOVERY), recoverySubs.forEach((l) => l()))
cloud?.auth.onAuthStateChange((ev, s) => {
  if (ev === 'PASSWORD_RECOVERY' && s) (sessionStorage.setItem(RECOVERY, s.user.id), recoverySubs.forEach((l) => l()))
})

type Tbl = (typeof SYNCED)[number]
type Row = { tbl: Tbl; id: string; data: unknown; updated_at?: string }

export const OWNER = 'sf-owner'
/** Cuenta que encendió los avisos en este teléfono (data/push). */
export const PUSH = 'sf-push'
const LINKED = 'sf-linked' // la primera vinculación terminó para esta cuenta
const FULL = 'sf-full-pull' // última relectura completa
const pullKey = (uid: string) => `sf-pull-${uid}`
const PAGE = 1000
const OVERLAP_MS = 2 * 60_000 // se vuelve a leer lo de los últimos 2 min por si una escritura confirmó tarde

export const pendingCount = () => pendingEntries().count()
const table = (t: Tbl) => db.table(t) as Table<Record<string, unknown>, string>

/** Aplica lo descargado. Sin `force`, lo que tiene cambios locales pendientes se respeta (se subirá después). */
export async function applyRemote(rows: Row[], force = false) {
  await db.transaction('rw', [...SYNCED, db.outbox], async () => {
    remoteTx.add(Dexie.currentTransaction.idbtrans)
    for (const r of rows) {
      const key = `${r.tbl}|${r.id}`
      if (!SYNCED.includes(r.tbl) || (!force && await db.outbox.get(key))) continue
      const data = r.data as Record<string, unknown> | null
      const pk = table(r.tbl).schema.primKey.keyPath as string
      if (data == null) await table(r.tbl).delete(r.id)
      else if (String(data[pk]) === r.id) await table(r.tbl).put(data)
      else continue
      if (force) await db.outbox.delete(key)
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
/** Último cambio de la nube que este teléfono ya tiene. */
export const seenUntil = (uid: string) => localStorage.getItem(pullKey(uid)) ?? '1970-01-01T00:00:00Z'
export async function currentUid(client = cloud!) {
  const { data } = await client.auth.getSession()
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
  try {
    // Las aceptaciones van antes que los datos que autorizan. Sin una vigente de esta cuenta, no se sube ni se baja nada más.
    await syncConsents(cloud, uid)
    if (!hasAccepted(uid)) return setState({ status: 'sin-cuenta' })
    // La reserva en IndexedDB también protege navegadores sin Web Locks.
    const owner = await db.transaction('rw', db.outbox, async () => {
      const owner = (await db.outbox.get('|owner'))?.version ?? localStorage.getItem(OWNER) ?? uid
      await db.outbox.put({ key: '|owner', version: owner })
      return owner
    })
    if (owner !== uid)
      return setState({ status: 'otra-cuenta', message: 'Este dispositivo tiene datos de otra cuenta.' })
    localStorage.setItem(OWNER, uid)
    if (!localStorage.getItem(LINKED) && localStorage.getItem(pullKey(uid))) localStorage.setItem(LINKED, uid)
    setState({ status: 'sincronizando' })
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
  await db.transaction('rw', [...SYNCED, db.outbox], async () => {
    for (const t of SYNCED) {
      const tb = table(t)
      const pk = tb.schema.primKey.keyPath as string
      for (const row of await tb.toArray()) {
        const key = `${t}|${row[pk]}`
        if (!remote.has(key) && !(t === 'exercises' && row.custom === false) && !(await db.outbox.get(key))) {
          await db.outbox.add({ key, version: outboxVersion('u') })
        }
      }
    }
  })
  if (last) localStorage.setItem(pullKey(uid), last)
  localStorage.setItem(FULL, String(Date.now()))
  localStorage.setItem(LINKED, uid)
}

const BATCH_ROWS = 200
const BATCH_BYTES = 500_000
const encoder = new TextEncoder()
const seedIds = new Set(SEED_EXERCISES.map(({ id }) => id))

export async function upload(uid: string, client = cloud!) {
  const snapshot = await pendingEntries().toArray()
  for (let i = 0; i < snapshot.length; i += BATCH_ROWS) {
    const chunk = snapshot.slice(i, i + BATCH_ROWS)
    const records = await db.transaction('r', [...SYNCED, db.outbox], async () => {
      const current = await db.outbox.bulkGet(chunk.map((entry) => entry.key))
      return Promise.all(chunk.map(async (entry, index) => {
        if (current[index]?.version !== entry.version) return null
        const separator = entry.key.indexOf('|')
        const tbl = entry.key.slice(0, separator) as Tbl
        const id = entry.key.slice(separator + 1)
        const row = await table(tbl).get(id)
        const isDelete = typeof entry.version === 'number' || entry.version.startsWith('d:')
        const data = row || isDelete ? { tbl, id, data: row ?? null, user_id: uid } : null
        return { entry, data: tbl === 'exercises' && (row?.custom === false || (!row && seedIds.has(id))) ? null : data }
      }))
    })
    let batch: (Row & { user_id: string })[] = []
    let confirmed: typeof chunk = []
    let bytes = 2
    async function flush() {
      if (batch.length) {
        if ((await currentUid(client)) !== uid) throw new AccountChanged()
        const { error } = await client.from('records').upsert(batch)
        if (error) throw error
      }
      await db.transaction('rw', db.outbox, async () => {
        const keys = confirmed.map((entry) => entry.key)
        const current = await db.outbox.bulkGet(keys)
        await db.outbox.bulkDelete(keys.filter((_, index) => current[index]?.version === confirmed[index].version))
      })
      batch = []
      confirmed = []
      bytes = 2
    }
    for (const record of records) {
      if (!record) continue
      const { entry, data } = record
      if (data) {
        const size = encoder.encode(JSON.stringify(data)).length
        if (batch.length && bytes + 1 + size > BATCH_BYTES) await flush()
        bytes += size + (batch.length ? 1 : 0)
        batch.push(data)
      }
      confirmed.push(entry)
    }
    if (confirmed.length) await flush()
  }
}

/**
 * Cierra la sesión solo en este dispositivo y borra sus datos locales (ya están en la nube),
 * para que la siguiente persona no vea ni suba datos ajenos. Pregunta antes si algo se perdería:
 * cambios que no se pudieron subir o fotos de progreso, que no están en la nube.
 */
export async function signOutAndWipe(confirmLoss: (pending: number, photos: number) => boolean) {
  if (!cloud) return
  await syncNow()
  const uid = await currentUid()
  const pending = (await pendingCount()) + (uid ? unsentConsents(uid).length : 0)
  const photos = await db.photos.count()
  if ((pending || photos) && !confirmLoss(pending, photos)) return
  await cloud.auth.signOut({ scope: 'local' })
  await wipeLocal()
}

/** Cliente suelto, sin guardar sesión: lo que haga otra pestaña con su cuenta no cambia a quién se aplica. */
const isolated = () => createClient(url!, key!, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'sf-suelto' } })

/** La sesión de `uid`, en un cliente suelto. */
export async function isolatedSession(uid: string) {
  const { session } = (await cloud!.auth.getSession()).data
  if (session?.user.id !== uid) throw new Error('La cuenta cambió en otra pestaña. Recarga e inténtalo otra vez.')
  const client = isolated()
  const { error } = await client.auth.setSession(session)
  if (error) throw error
  return client
}

/** Quien se registró con Google no tiene contraseña que escribir. */
export const onlyGoogle = (u?: { app_metadata: { providers?: string[] } }) => !!u?.app_metadata.providers && !u.app_metadata.providers.includes('email')

/** Lleva a Google y vuelve con la sesión abierta. `email` preselecciona la cuenta al confirmar un borrado. */
export const signInWithGoogle = (email?: string) =>
  cloud!.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account', ...(email && { login_hint: email }) } },
  })

/**
 * Borra la cuenta y todo lo que hay en la nube. Pide la contraseña otra vez y el servidor lo comprueba:
 * una sesión abierta en un teléfono ajeno no basta. Sin contraseña (cuenta de Google), vale haber entrado con Google hace menos de 5 min.
 */
export async function deleteAccount(uid: string, email: string, password?: string) {
  let once: SupabaseClient
  if (password === undefined) once = await isolatedSession(uid)
  else {
    once = isolated()
    const { data, error } = await once.auth.signInWithPassword({ email, password })
    if (error) throw error
    if (data.user.id !== uid) throw new Error('La cuenta cambió en otra pestaña. Recarga e inténtalo otra vez.')
  }
  const { error: failed } = await once.rpc('delete_my_account')
  if (failed) {
    // Solo se cierra la sesión creada aquí: cerrar la prestada sacaría a la persona de la app.
    if (password !== undefined) await once.auth.signOut({ scope: 'local' }).catch(() => {})
    else if (failed.code === '42501') throw new Error('Primero pulsa «Confirmar con Google» y borra antes de 5 minutos.')
    throw failed
  }
  const clean = async () => {
    const now = await currentUid()
    const owner = localStorage.getItem(OWNER)
    if ((now && now !== uid) || (owner && owner !== uid)) return location.reload() // lo de este dispositivo es de otra persona
    await cloud!.auth.signOut({ scope: 'local' }).catch(() => {}) // la cuenta ya no existe
    await wipeLocal()
  }
  // El mismo turno que la sincronización: otra pestaña no puede vincular su cuenta a mitad de la limpieza.
  await (navigator.locks ? navigator.locks.request('sf-sync', clean) : clean())
}

/**
 * Copia de todo lo propio, también lo que solo está en la nube. Es para quien no acepta los documentos:
 * puede llevarse sus datos sin que nada se guarde en este dispositivo.
 */
export async function exportMine() {
  const [copy, waiting] = await db.transaction('r', [...SYNCED, db.outbox], async () => [await exportAll(), new Set(await db.outbox.toCollection().primaryKeys())] as const)
  const out = { ...copy, aceptaciones: consentLog() } as Record<string, unknown>
  const uid = cloud && (await currentUid())
  if (uid)
    await pull(uid, '1970-01-01T00:00:00Z', async (rows) => {
      for (const r of rows) {
        if (!SYNCED.includes(r.tbl) || waiting.has(`${r.tbl}|${r.id}`)) continue
        const pk = table(r.tbl).schema.primKey.keyPath as string
        const rest = (out[r.tbl] as Record<string, unknown>[]).filter((x) => x[pk] !== r.id)
        out[r.tbl] = r.data == null ? rest : [...rest, r.data]
      }
    })
  return out
}

/** Borra la base local y la bandeja; la app se recarga vacía (con la biblioteca base). */
export async function wipeLocal() {
  // Los avisos de quien se va no deben llegar a este teléfono: sin esta dirección, el servidor la descarta solo.
  await navigator.serviceWorker?.getRegistration().then((r) => r?.pushManager?.getSubscription()).then((s) => s?.unsubscribe()).catch(() => undefined)
  await db.delete() // el dueño se suelta solo cuando ya no quedan datos
  // Las aceptaciones son de la persona que se va: la siguiente da las suyas y empieza por la bienvenida.
  for (const k of Object.keys(localStorage)) if ([LEGACY_OUTBOX, LINKED, FULL, OWNER, PUSH, CONSENTS, 'sf-ai-consent', 'sf-auth', 'sf-onboarding'].includes(k) || k.startsWith('sf-pull-')) localStorage.removeItem(k)
  location.reload()
}

/** Sincroniza al abrir, al volver la conexión, al salir y volver a la app y unos segundos después de cada cambio. */
export function startSync() {
  if (!cloud) return
  let t: ReturnType<typeof setTimeout> | undefined
  liveQuery(() => pendingEntries().toArray()).subscribe({
    next(entries) {
      if (entries.length) {
        clearTimeout(t)
        t = setTimeout(syncNow, 3000)
      }
    },
    error(error: unknown) {
      setState({ status: 'error', message: error instanceof Error ? error.message : 'No se pudo leer la bandeja.' })
    },
  })
  cloud.auth.onAuthStateChange((ev) => {
    if (ev === 'SIGNED_IN' || ev === 'INITIAL_SESSION') setTimeout(syncNow) // fuera del callback de auth, que no debe esperar
    if (ev === 'SIGNED_OUT') setState({ status: 'sin-cuenta' })
  })
  addEventListener('online', () => void syncNow())
  document.addEventListener('visibilitychange', () => void syncNow())
}
