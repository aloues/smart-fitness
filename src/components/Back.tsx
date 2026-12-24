import { useLocation, useNavigate } from 'react-router'
import { ChevronLeft } from 'lucide-react'

export const TABS = ['/', '/nutricion', '/entrenar', '/agenda', '/progreso']

/** Volver, arriba a la izquierda: con la app instalada en iPhone no hay barra de Safari. `unsaved`: pregunta antes de perder cambios. */
export function Back({ unsaved }: { unsaved?: boolean }) {
  const { key, pathname } = useLocation()
  const navigate = useNavigate()
  const leave = () => {
    if (unsaved && !confirm('¿Salir sin guardar los cambios?')) return
    // Abierta directamente (un aviso, una recarga): no hay a dónde volver, se va a su pestaña.
    if (key === 'default') navigate(TABS.slice(1).find((t) => pathname.startsWith(t)) ?? '/', { replace: true })
    else navigate(-1)
  }
  return (
    <button className="volver" onClick={leave}>
      <ChevronLeft size={22} aria-hidden /> Volver
    </button>
  )
}
