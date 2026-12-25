import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { cloud, storedSession } from '../data/sync'

/**
 * Sesión actual: undefined mientras carga, null sin sesión (o sin nube configurada).
 * Se parte de la guardada en el teléfono: sin señal y con el permiso vencido (cada hora), Supabase reintenta unos 30 s
 * y luego dice «sin sesión» aunque la conserve. Eso dejaba la pantalla vacía y después pedía entrar otra vez.
 */
export function useSession() {
  const [session, setSession] = useState<Session | null | undefined>(() => (cloud ? (storedSession() ?? undefined) : null))
  useEffect(() => {
    if (!cloud) return
    // Una sola fuente: el evento INITIAL_SESSION llega al suscribirse y luego cada cambio, en orden. Si la sesión murió de verdad, ya no está guardada.
    const { data } = cloud.auth.onAuthStateChange((_e, s) => setSession(s ?? storedSession()))
    return () => data.subscription.unsubscribe()
  }, [])
  return session
}
