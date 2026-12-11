import { useEffect } from 'react'

/** Mantiene la pantalla encendida mientras se entrena. Si el teléfono no lo permite, no pasa nada. */
export function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined
    let gone = false
    // El sistema suelta el bloqueo al cambiar de app: se pide otra vez al volver.
    const ask = async () => {
      if (gone || document.visibilityState !== 'visible') return
      const got = await navigator.wakeLock?.request('screen').catch(() => undefined) // batería baja o sin permiso
      if (gone) void got?.release()
      else lock = got
    }
    void ask()
    document.addEventListener('visibilitychange', ask)
    return () => {
      gone = true
      document.removeEventListener('visibilitychange', ask)
      void lock?.release()
    }
  }, [])
}
