// Registro de aceptaciones: qué documento, qué versión, cuándo y con qué gesto. Solo se añade, nunca se edita.
// Vive en el dispositivo y, si hay cuenta, se copia a la tabla `consents`, que tampoco deja cambiarlo.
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

/** Vale solo la última respuesta sobre la versión vigente. */
export const hasConsent = (doc: ConsentDoc) => {
  const last = consentLog().findLast((r) => r.doc === doc)
  return last?.action === 'acepta' && last.version === VERSIONS[doc]
}
export const hasAccepted = () => hasConsent('terminos') && hasConsent('privacidad')

export function recordConsent(docs: ConsentDoc[], how: string, action: ConsentRecord['action'] = 'acepta') {
  const accepted_at = new Date().toISOString()
  write([...consentLog(), ...docs.map((doc) => ({ id: crypto.randomUUID(), doc, version: VERSIONS[doc], action, how, accepted_at }))])
}

export const useConsentLog = () => useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), consentLog)

/** Sube lo que falte. Repetirlo no duplica: el id lo pone el dispositivo. */
export async function uploadConsents(client: SupabaseClient, user_id: string) {
  const pending = consentLog().filter((r) => !r.sent)
  if (!pending.length) return
  const { error } = await client.from('consents').upsert(
    pending.map(({ sent: _sent, ...r }) => ({ ...r, user_id })),
    { onConflict: 'id', ignoreDuplicates: true },
  )
  if (error) throw error
  const done = new Set(pending.map((r) => r.id))
  write(consentLog().map((r) => (done.has(r.id) ? { ...r, sent: true } : r)))
}
