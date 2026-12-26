import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { useFling } from '../lib/useFling'

/** Hoja inferior que se abre al montarse y se cierra arrastrando su cabecera hacia abajo. `children` recibe cómo cerrarla; `onClose` llega cuando ya bajó. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: (close: () => void) => ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (ref.current!.open) return
    ref.current!.showModal()
    ref.current!.focus() // si no, el foco cae en la «X» y se ve su anillo
  }, [])
  const close = () => ref.current?.close()
  const fling = useFling(ref, 1, close)
  return (
    <dialog ref={ref} tabIndex={-1} className="hoja" aria-label={title} onClose={() => setTimeout(onClose, 250)} onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="hoja-cab" {...fling}>
        <h2>{title}</h2>
        <button className="icon-btn lleno" aria-label="Cerrar" onClick={close}>
          <X size={20} aria-hidden />
        </button>
      </div>
      {children(close)}
    </dialog>
  )
}
