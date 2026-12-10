import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { cloud } from '../data/sync'

/** Sesión actual: undefined mientras carga, null sin sesión (o sin nube configurada). */
export function useSession() {
  const [session, setSession] = useState<Session | null | undefined>(cloud ? undefined : null)
  useEffect(() => {
    if (!cloud) return
    // Una sola fuente: el evento INITIAL_SESSION llega al suscribirse y luego cada cambio, en orden.
    const { data } = cloud.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  return session
}
