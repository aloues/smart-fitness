import { useLayoutEffect, useRef, type MouseEvent, type PointerEvent, type RefObject } from 'react'

/**
 * Deslizar de lado para pasar al anterior o al siguiente. El contenido sigue al dedo; al soltar pasa si recorrió el 25 % del ancho o si fue rápido.
 * `at` es lo que se ve: cuando cambia por un gesto, lo nuevo entra por el lado que toca. El elemento necesita `touch-action: pan-y`.
 */
export function useSideSwipe(ref: RefObject<HTMLElement | null>, at: string, onMove: (n: -1 | 1) => void) {
  const drag = useRef<{ id: number; x: number; y: number; t: number; dx: number; on: boolean } | null>(null)
  const dropped = useRef(-Infinity)
  const went = useRef<-1 | 1 | 0>(0)
  const place = (x: number | null) => {
    const el = ref.current
    if (!el) return
    el.style.transition = x == null ? '' : 'none'
    el.style.transform = x == null ? '' : `translateX(${x}px)`
  }
  useLayoutEffect(() => {
    const n = went.current
    went.current = 0
    if (!n) return
    const el = ref.current!
    el.style.transition = 'none'
    el.style.transform = ''
    void el.offsetWidth // que la vuelta al centro no se anime
    el.style.transition = ''
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) el.animate?.([{ transform: `translateX(${n * 32}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'cubic-bezier(.23, 1, .32, 1)' })
  }, [at, ref])
  const end = (e: PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    // Con movimiento, aunque no sea de lado, el clic que llega al soltar no es un toque.
    if (d.on || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) dropped.current = e.timeStamp
    if (!d.on) return
    const far = Math.abs(d.dx)
    if (e.type !== 'pointercancel' && (far > (ref.current?.offsetWidth ?? 320) * 0.25 || (far > 24 && far / Math.max(1, e.timeStamp - d.t) > 0.5))) {
      went.current = d.dx < 0 ? 1 : -1
      onMove(went.current)
    } else place(null)
  }
  return {
    onPointerDown(e: PointerEvent) {
      if (!e.isPrimary || e.button) return
      dropped.current = -Infinity
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, dx: 0, on: false }
    },
    onPointerMove(e: PointerEvent) {
      const d = drag.current
      if (!d || d.id !== e.pointerId) return
      const dx = e.clientX - d.x
      if (!d.on) {
        if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(e.clientY - d.y) * 1.5) return
        d.on = true
        e.currentTarget.setPointerCapture?.(e.pointerId)
      }
      d.dx = dx
      place(dx)
    },
    onPointerUp: end,
    onPointerCancel: end,
    onPointerLeave: end,
    onClickCapture(e: MouseEvent) {
      if (e.timeStamp - dropped.current < 300) e.stopPropagation()
      dropped.current = -Infinity
    },
  }
}
