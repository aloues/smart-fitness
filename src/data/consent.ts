// Registro de aceptaciones: qué documento, qué versión, cuándo y con qué gesto. Solo se añade, nunca se edita.
// Vive en el dispositivo y, si hay cuenta, se iguala con la tabla `consents`, que tampoco deja cambiarlo.
import { useSyncExternalStore } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'

/** Al cambiar el texto de un documento se sube su fecha aquí, y la app vuelve a pedir la aceptación. */
export const VERSIONS = { terminos: '2026-12-11', privacidad: '2026-12-11', ia: '2026-12-11' } as const
export type ConsentDoc = keyof typeof VERSIONS
export interface ConsentRecord {
  id: string
  doc: ConsentDoc
  version: string
  action: 'acepta' | 'retira'
  how: string
  accepted_at: string
  /** Cuenta que aceptó. Sin ella, la aceptación es de quien usa este dispositivo sin cuenta, y nunca pasa a una cuenta. */
  uid?: string
  sent?: true
}

export const CONSENTS = 'sf-consents'
const subs = new Set<() => void>()
let raw: string | null = null
let cache: ConsentRecord[] = []
export function consentLog(): ConsentRecord[] {
  const now = localStorage.getItem(CONSENTS)
  if (now !== raw) {
    raw = now
    try {
      const list: unknown = JSON.parse(now ?? '[]')
      cache = Array.isArray(list) ? list : []
    } catch {
      cache = [] // ilegible: se vuelve a pedir, nunca se da por aceptado
    }
  }
  return cache
}
const write = (list: ConsentRecord[]) => (localStorage.setItem(CONSENTS, JSON.stringify(list)), subs.forEach((f) => f()))

/** Vale solo la última respuesta de esa cuenta (o de quien no tiene) sobre la versión vigente. */
export const hasConsent = (doc: ConsentDoc, uid?: string) => {
  const last = consentLog().findLast((r) => r.doc === doc && r.uid === uid)
  return last?.action === 'acepta' && last.version === VERSIONS[doc]
}
export const hasAccepted = (uid?: string) => hasConsent('terminos', uid) && hasConsent('privacidad', uid)

export function recordConsent(docs: ConsentDoc[], how: string, uid?: string, action: ConsentRecord['action'] = 'acepta') {
  const accepted_at = new Date().toISOString()
  write([...consentLog(), ...docs.map((doc) => ({ id: crypto.randomUUID(), doc, version: VERSIONS[doc], action, how, accepted_at, ...(uid && { uid }) }))])
}

// «storage» avisa de lo que se acepta o retira en otra pestaña.
const subscribe = (f: () => void) => (subs.add(f), addEventListener('storage', f), () => (subs.delete(f), removeEventListener('storage', f)))
export const useConsentLog = () => useSyncExternalStore(subscribe, consentLog)

export const unsentConsents = (uid: string) => consentLog().filter((r) => r.uid === uid && !r.sent)

/** Sube lo que falte y trae lo aceptado o retirado en otros dispositivos. Repetirlo no duplica: el id lo pone el dispositivo. */
export async function syncConsents(client: SupabaseClient, uid: string) {
  // El orden lo da el servidor: los relojes de dos teléfonos no sirven para saber cuál respuesta fue la última.
  const list = async () => {
    const { data, error } = await client.from('consents').select('id,doc,version,action,how,accepted_at').eq('user_id', uid).order('recorded_at')
    if (error) throw error
    return data
  }
  const offlineYes = (r: ConsentRecord) => r.uid === uid && !r.sent && r.doc === 'ia' && r.action === 'acepta'
  if (consentLog().some(offlineYes)) {
    // Un «sí» a la IA guardado sin conexión no revive un permiso que se retiró después en otro teléfono: se descarta y se vuelve a pedir.
    const here = new Set(consentLog().map((r) => r.id))
    if ((await list()).some((r) => r.doc === 'ia' && r.action === 'retira' && !here.has(r.id))) write(consentLog().filter((r) => !offlineYes(r)))
  }
  const pending = unsentConsents(uid)
  if (pending.length) {
    const { error } = await client.from('consents').upsert(
      pending.map(({ id, doc, version, action, how, accepted_at }) => ({ id, doc, version, action, how, accepted_at, user_id: uid })),
      { onConflict: 'id', ignoreDuplicates: true },
    )
    if (error) throw error
  }
  const data = await list()
  const known = new Set(data.map((r) => r.id))
  const rest = consentLog().filter((r) => !known.has(r.id))
  if (rest.some((r) => r.uid === uid && r.sent)) return // respuesta atrasada: otra consulta ya trajo algo más nuevo
  write([...rest.filter((r) => r.uid !== uid), ...data.map((r) => ({ ...r, uid, sent: true }) as ConsentRecord), ...rest.filter((r) => r.uid === uid)])
}
