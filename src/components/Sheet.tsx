import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

/** Hoja inferior que se abre al montarse. `children` recibe cómo cerrarla; `onClose` llega cuando ya bajó. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: (close: () => void) => ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!ref.current!.open) ref.current!.showModal()
  }, [])
  const close = () => ref.current?.close()
  return (
    <dialog ref={ref} className="hoja" aria-label={title} onClose={() => setTimeout(onClose, 250)} onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="hoja-cab">
        <h2>{title}</h2>
        <button className="icon-btn lleno" aria-label="Cerrar" onClick={close}>
          <X size={20} aria-hidden />
        </button>
      </div>
      {children(close)}
    </dialog>
  )
}
