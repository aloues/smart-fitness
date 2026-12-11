import { useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigationType } from 'react-router'

const TABS = ['/', '/nutricion', '/entrenar', '/agenda', '/progreso']
const loading = () => document.querySelector('[data-carga]')
/** Espera a que la pantalla lea sus datos del teléfono, que tarda milésimas. Nunca más de 180 ms. */
const settled = () =>
  new Promise<void>((ok) => {
    if (!loading()) return ok()
    const end = () => (clearTimeout(t), seen.disconnect(), ok())
    const seen = new MutationObserver(() => !loading() && end())
    const t = setTimeout(end, 180)
    seen.observe(document.body, { childList: true, subtree: true, attributes: true })
  })

/**
 * La pantalla que se ve. Al entrar en un detalle se anima el cambio y el dibujo del ejercicio viaja hasta su ficha.
 * Las pestañas cambian al instante y «atrás» no se anima: el gesto de iOS ya trae su propio movimiento.
 */
export function useStage() {
  const next = useLocation()
  const push = useNavigationType() === 'PUSH'
  const [shown, setShown] = useState(next)
  const latest = useRef(next)
  useLayoutEffect(() => {
    latest.current = next
    if (next === shown) return
    const deeper = push && next.pathname !== shown.pathname && !TABS.includes(next.pathname)
    if (!deeper || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return setShown(next)
    const id = /^\/entrenar\/ejercicio\/(.+)$/.exec(next.pathname)?.[1]
    const thumb = id && document.querySelector<HTMLElement>(`main [data-ej="${CSS.escape(id)}"]`)
    if (thumb) thumb.style.viewTransitionName = 'dibujo'
    const change = document.startViewTransition(async () => {
      if (thumb) thumb.style.viewTransitionName = ''
      if (latest.current !== next) return // ya se fue a otra pantalla
      flushSync(() => setShown(next))
      await settled()
    })
    // Si otra navegación la interrumpe, el navegador rechaza estas promesas: no es un error.
    change.ready.catch(() => undefined)
    change.finished.catch(() => undefined)
  }, [next, shown, push])
  return shown
}
