import { useRegisterSW } from 'virtual:pwa-register/react'

/** Aviso de versión nueva: el usuario decide cuándo actualizar (no interrumpe una sesión de gym). */
export function UpdateBanner() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW()
  if (!needRefresh) return null
  return (
    <div className="notice update" role="status">
      <span>Hay una versión nueva de la app. Lo que tienes en curso se conserva.</span>
      <span className="row-actions">
        <button className="btn ghost" onClick={() => setNeedRefresh(false)}>
          Luego
        </button>
        <button className="btn primary" onClick={() => updateServiceWorker(true)}>
          Actualizar
        </button>
      </span>
    </div>
  )
}
