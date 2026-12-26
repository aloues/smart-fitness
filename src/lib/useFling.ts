import { useRef, type MouseEvent, type PointerEvent, type RefObject } from 'react'

/**
 * Arrastrar en vertical para cerrar: el elemento sigue al dedo y, al soltar, se va si pasó el 40 % de su alto o si fue un gesto rápido.
 * `dir`: -1 se cierra hacia arriba, 1 hacia abajo. Hacia el otro lado ofrece resistencia.
 */
export function useFling(ref: RefObject<HTMLElement | null>, dir: -1 | 1, onClose: () => void, onHold?: (held: boolean) => void) {
  const drag = useRef<{ id: number; y: number; t: number; dy: number; on: boolean } | null>(null)
  const dropped = useRef(-Infinity) // cuándo terminó el último arrastre
  const place = (y: number | null) => {
    const el = ref.current
    if (!el) return
    el.style.transition = y == null ? '' : 'none'
    el.style.transform = y == null ? '' : `translateY(${y}px)`
  }
  const end = (e: PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    if (d.on) dropped.current = e.timeStamp
    const far = d.dy * dir
    const out = d.on && e.type !== 'pointercancel' && (far > (ref.current?.offsetHeight ?? 0) * 0.4 || (far > 8 && far / Math.max(1, e.timeStamp - d.t) > 0.5))
    place(null) // desde donde quedó, la transición termina el viaje
    onHold?.(false)
    if (out) onClose()
  }
  return {
    onPointerDown(e: PointerEvent) {
      if (!e.isPrimary || e.button) return
      drag.current = { id: e.pointerId, y: e.clientY, t: e.timeStamp, dy: 0, on: false }
      dropped.current = -Infinity
      onHold?.(true)
    },
    onPointerMove(e: PointerEvent) {
      const d = drag.current
      if (!d || d.id !== e.pointerId) return
      const dy = e.clientY - d.y
      if (!d.on) {
        if (Math.abs(dy) < 6) return
        d.on = true
        e.currentTarget.setPointerCapture?.(e.pointerId)
      }
      d.dy = dy
      place(dy * dir > 0 ? dy : dy * 0.2)
    },
    onPointerUp: end,
    onPointerCancel: end,
    onPointerLeave: end, // el ratón puede salir antes de que empiece el arrastre
    // El navegador suele lanzar un clic al soltar: ese no cuenta como toque. No siempre llega, por eso caduca y no se come el siguiente.
    onClickCapture(e: MouseEvent) {
      if (e.timeStamp - dropped.current < 300) e.stopPropagation()
      dropped.current = -Infinity
    },
  }
}
