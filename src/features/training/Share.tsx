import { useEffect, useRef, useState } from 'react'
import { Download, Share2, X } from 'lucide-react'
import { download } from '../../lib/download'
import { shareCard, type Card } from '../../lib/shareCard'

/** Primero se ve la imagen y luego se comparte: nada sale del teléfono sin que la persona elija dónde. */
export function Share({ card }: { card: Card }) {
  const sheet = useRef<HTMLDialogElement>(null)
  const [image, setImage] = useState<{ file: File; url: string } | null>(null)
  const [error, setError] = useState('')
  const turn = useRef(0) // si se cierra o se abre otra vez, la imagen anterior ya no vale
  useEffect(() => () => void turn.current++, [])
  useEffect(() => () => void (image && URL.revokeObjectURL(image.url)), [image])
  const canShare = !!image && !!navigator.canShare?.({ files: [image.file] })

  async function open() {
    sheet.current?.showModal()
    setError('')
    const mine = ++turn.current
    try {
      const file = new File([await shareCard(card)], 'entreno.png', { type: 'image/png' })
      if (mine === turn.current) setImage({ file, url: URL.createObjectURL(file) })
    } catch {
      if (mine === turn.current) setError('No se pudo crear la imagen en este dispositivo.')
    }
  }
  async function send() {
    try {
      await navigator.share({ files: [image!.file] })
    } catch (e) {
      // Cerrar el menú de compartir no es un error.
      if ((e as Error).name !== 'AbortError') setError('No se pudo compartir. Prueba a guardar la imagen.')
    }
  }

  return (
    <>
      <button className="btn" onClick={() => void open()}>
        <Share2 size={18} aria-hidden /> Compartir
      </button>
      <dialog ref={sheet} className="hoja" aria-labelledby="compartir-t" onClose={() => (turn.current++, setImage(null))} onClick={(e) => e.target === e.currentTarget && sheet.current?.close()}>
        <div className="hoja-cab">
          <h2 id="compartir-t">Tu entreno en una imagen</h2>
          <button className="icon-btn lleno" aria-label="Cerrar" onClick={() => sheet.current?.close()}>
            <X size={20} aria-hidden />
          </button>
        </div>
        <div className="tarjeta">{image && <img src={image.url} alt={`${card.title}, ${card.date}: ${card.stats.map((s) => `${s.value} ${s.label}`).join(', ')}`} />}</div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="grid2" style={{ marginTop: 14 }}>
          <button className="btn" disabled={!image} onClick={() => image && download('entreno.png', image.file, 'image/png')}>
            <Download size={18} aria-hidden /> Guardar
          </button>
          <button className="btn primary" disabled={!canShare} onClick={() => void send()}>
            <Share2 size={18} aria-hidden /> Enviar
          </button>
        </div>
      </dialog>
    </>
  )
}
