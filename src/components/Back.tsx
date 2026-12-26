import { useLocation, useNavigate, type NavigateFunction } from 'react-router'
import { ChevronLeft } from 'lucide-react'

export const TABS = ['/', '/nutricion', '/entrenar', '/agenda', '/progreso']

/**
 * Vuelve a la pantalla anterior de la app; si se abrió directamente (un aviso, una recarga), va a `to`.
 * Se mira la posición que guarda el router y no `location.key`: la clave cambia al reemplazar la dirección, y entonces «atrás» sacaba de la app y quedaba la pantalla en negro.
 */
export const goBack = (navigate: NavigateFunction, to: string) => void ((window.history.state?.idx ?? 0) > 0 ? navigate(-1) : navigate(to, { replace: true }))

/** Volver, arriba a la izquierda: con la app instalada en iPhone no hay barra de Safari. `unsaved`: pregunta antes de perder cambios. */
export function Back({ unsaved }: { unsaved?: boolean }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const leave = () => {
    if (unsaved && !confirm('¿Salir sin guardar los cambios?')) return
    goBack(navigate, [...TABS.slice(1), '/ajustes/'].find((t) => pathname.startsWith(t))?.replace(/\/$/, '') ?? '/')
  }
  return (
    <button className="volver" onClick={leave}>
      <ChevronLeft size={22} aria-hidden /> Volver
    </button>
  )
}
