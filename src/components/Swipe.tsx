import { useLayoutEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { Trash2 } from 'lucide-react'

const OPEN = 88

/**
 * Fila que se desliza a la izquierda para borrar: un tramo corto deja a la vista «Borrar» y uno largo borra directo.
 * Es un atajo del dedo; quien la usa debe ofrecer también un botón (teclado, lector de pantalla, ratón) y poder deshacer.
 */
export function Swipe({ onDelete, className, children }: { onDelete: () => unknown; className?: string; children: ReactNode }) {
  const front = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number; x: number; y: number; from: number; at: number; t: number; on: boolean } | null>(null)
  const rest = useRef(0) // dónde quedó la fila: 0 cerrada, -OPEN abierta
  const erasing = useRef(false)
  const swallow = useRef(false) // al soltar un arrastre llega un clic que no se quiso dar

  const place = (x: number, ease = true) => {
    const el = front.current!
    el.style.transition = ease ? '' : 'none'
    el.style.transform = x ? `translateX(${x}px)` : ''
    el.parentElement!.classList.toggle('movida', x !== 0)
  }
  const settle = (x: number) => ((rest.current = x), place(x))

  // Si la lista no lleva identidad por fila (las series), aquí ya hay otra: aparece en su sitio, sin deslizarse.
  useLayoutEffect(() => {
    if (!erasing.current) return
    erasing.current = false
    rest.current = 0
    place(0, false)
  }, [children])

  function down(e: PointerEvent) {
    if (e.pointerType === 'mouse' || !e.isPrimary) return
    swallow.current = false
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: rest.current, at: rest.current, t: e.timeStamp, on: false }
  }
  function move(e: PointerEvent) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return // un segundo dedo no cuenta
    const dx = e.clientX - d.x
    if (!d.on) {
      if (Math.abs(e.clientY - d.y) > 10) return void (drag.current = null) // está bajando la lista
      if (Math.abs(dx) < 10) return
      d.on = true
      front.current!.setPointerCapture?.(e.pointerId)
    }
    d.at = Math.min(0, d.from + dx)
    place(d.at, false)
  }
  function up(e: PointerEvent) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    if (!d.on) return
    swallow.current = true
    const width = front.current!.offsetWidth || 320
    const speed = (e.clientX - d.x) / Math.max(1, e.timeStamp - d.t) // px por ms
    if (e.type === 'pointercancel') return settle(d.from)
    if (d.at < -width * 0.5 || (speed < -0.9 && d.at < -OPEN)) return erase()
    settle(d.at < -OPEN / 2 && speed < 0.3 ? -OPEN : 0)
  }
  function erase() {
    erasing.current = true
    place(-(front.current!.offsetWidth || 320))
    // Si el borrado se cancela o se deshace, la fila sigue montada y vuelve a su sitio.
    void Promise.resolve(onDelete()).finally(() => setTimeout(() => front.current && settle(0), 400))
  }

  return (
    <div className="desliza">
      <button className="desliza-borrar" tabIndex={-1} aria-hidden onClick={erase}>
        <Trash2 size={20} /> Borrar
      </button>
      <div
        ref={front}
        className={`desliza-fila${className ? ` ${className}` : ''}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClickCapture={(e) => {
          if (!swallow.current && !rest.current) return
          // Tocar una fila abierta la cierra, sin activar lo que hay debajo del dedo.
          e.preventDefault()
          e.stopPropagation()
          if (!swallow.current) settle(0)
          swallow.current = false
        }}
      >
        {children}
      </div>
    </div>
  )
}
