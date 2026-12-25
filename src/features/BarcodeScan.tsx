import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ImageUp } from 'lucide-react'
import { db, type Food } from '../data/db'
import { lookupProduct } from '../data/products'
import { normalizeBarcode, type Product } from '../domain/barcode'
import { loadReader, readBarcode } from '../lib/readBarcode'

const EMPTY: Omit<Product, 'barcode'> = { name: '', brand: '', servingG: null, kcal: null, protein_g: null, carbs_g: null, fat_g: null }
type Props = { onFood: (f: Food) => void; onDraft: (p: Product, fromOff: boolean) => void; onBusy: (b: boolean) => void }

/** Escanear un producto: primero se busca entre los alimentos propios y luego en Open Food Facts. Nada se guarda sin revisarlo. */
export function BarcodeScan({ onFood, onDraft, onBusy }: Props) {
  const [code, setCode] = useState<string | null>(null)
  const [typed, setTyped] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [camera, setCamera] = useState<'abriendo' | 'lista' | 'sin permiso' | 'no hay' | 'sin lector'>('abriendo')
  const video = useRef<HTMLVideoElement>(null)
  // Solo cuenta el último intento: ni una foto lenta ni una pantalla ya cerrada abren otro producto.
  const attempt = useRef(0)
  const asking = useRef<AbortController>(undefined)
  const photo = useRef(false) // mientras se lee una foto, la cámara no confirma nada
  useEffect(
    () => () => {
      attempt.current++
      asking.current?.abort()
    },
    [],
  )

  async function search(c: string) {
    const me = ++attempt.current
    asking.current = new AbortController()
    setCode(c)
    setProblem(null)
    onBusy(true)
    try {
      const own = await db.foods.filter((f) => f.barcode === c).first()
      const product = own ? null : await lookupProduct(c, asking.current)
      if (me !== attempt.current) return
      if (own) return onFood(own)
      if (product) return onDraft(product, true)
      setProblem('Este producto no está en Open Food Facts. Copia su etiqueta una vez y la próxima lo reconocerá al instante.')
    } catch (e) {
      if (me === attempt.current) setProblem(`${e instanceof Error ? e.message : 'No se pudo buscar.'} Puedes copiar los datos de la etiqueta.`)
    } finally {
      onBusy(false)
    }
  }

  // Al salir de la app el teléfono corta la cámara y el video queda en negro: se suelta al irse y se abre otra vez al volver.
  const [visit, setVisit] = useState(0)
  useEffect(() => {
    const back = () => document.visibilityState === 'visible' && (setCamera('abriendo'), setVisit((n) => n + 1))
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [])

  useEffect(() => {
    if (code) return
    let stream: MediaStream | undefined
    let timer = 0
    let off = false
    const canvas = document.createElement('canvas')
    const stop = () => {
      off = true
      clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
      canvas.width = canvas.height = 0 // Safari no suelta solo la memoria del lienzo
    }
    const hide = () => document.visibilityState === 'hidden' && stop()
    const run = async () => {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } })
      const v = video.current
      if (off || !v) return stop()
      document.addEventListener('visibilitychange', hide) // después del permiso: la pregunta del sistema también oculta la página
      v.srcObject = stream
      await v.play()
      if (off) return
      await loadReader().catch(() => {
        throw new Error('lector')
      })
      if (off) return
      setCamera('lista')
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!
      let last: string | null = null
      const tick = async () => {
        const began = performance.now()
        if (v.videoWidth) {
          // Solo la franja del marco y a 800 px: leer el cuadro entero ocho veces por segundo trababa la pantalla.
          const [sw, sh] = [v.videoWidth * 0.9, v.videoHeight * 0.6]
          const k = Math.min(1, 800 / sw)
          canvas.width = Math.round(sw * k)
          canvas.height = Math.round(sh * k)
          ctx.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height)
          const seen = await readBarcode(ctx.getImageData(0, 0, canvas.width, canvas.height)).catch(() => null)
          if (off) return
          // Dos lecturas iguales seguidas: un código a medias puede parecer otro válido.
          if (seen && seen === last && !photo.current) return void (navigator.vibrate?.(60), search(seen))
          last = seen
        }
        // Descansa al menos el doble de lo que tardó: en un teléfono lento, la pantalla sigue respondiendo.
        timer = window.setTimeout(tick, Math.max(120, 2 * (performance.now() - began)))
      }
      void tick()
    }
    run().catch((e: unknown) => {
      if (!off) setCamera(e instanceof Error && e.message === 'lector' ? 'sin lector' : e instanceof Error && e.name === 'NotAllowedError' ? 'sin permiso' : 'no hay')
      stop()
    })
    return () => {
      document.removeEventListener('visibilitychange', hide)
      stop()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- la cámara depende solo de si ya hay un código y de volver a la app
  }, [code, visit])

  async function fromPhoto(f: File) {
    const me = ++attempt.current
    photo.current = true
    const seen = await readBarcode(f).catch(() => undefined)
    photo.current = false
    if (me !== attempt.current) return
    if (seen) void search(seen)
    else if (seen === undefined) setProblem('No pude leer esa foto. Prueba con otra o escribe los números.')
    else setProblem('No encontré un código en la foto. Acércate más, o escribe los números.')
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    const c = normalizeBarcode(typed)
    if (c) void search(c)
    else setProblem('Ese código no es válido. Revisa los 8, 12 o 13 números que están bajo las barras.')
  }
  const again = () => (attempt.current++, setCode(null), setProblem(null), setTyped(''), setCamera('abriendo'))

  if (code)
    return (
      <section className="card">
        <h2 className="num">{code}</h2>
        {problem ? (
          <>
            <p role="alert">{problem}</p>
            <div className="grid2">
              <button className="btn" onClick={again}>
                Escanear otro
              </button>
              <button className="btn primary" onClick={() => onDraft({ ...EMPTY, barcode: code }, false)}>
                Copiar etiqueta
              </button>
            </div>
          </>
        ) : (
          <p className="muted" role="status">
            Buscando el producto…
          </p>
        )}
      </section>
    )

  const blocked = {
    'sin permiso': 'La cámara está bloqueada para esta app. Actívala en los ajustes del navegador, toma una foto del código o escribe los números.',
    'no hay': 'No pude abrir la cámara. Toma una foto del código o escribe los números.',
    'sin lector': 'No se pudo descargar el lector de códigos. Revisa tu conexión o escribe los números.',
  }[camera as string]
  return (
    <>
      {blocked ? (
        <p className="notice">{blocked}</p>
      ) : (
        <div className="visor ancho-visor">
          <video ref={video} muted playsInline aria-label="Cámara para el código de barras" />
          <span className={`marco${camera === 'lista' ? ' scan' : ''}`} aria-hidden />
          <span className="visor-txt" role="status">
            {camera === 'lista' ? 'Centra las barras en el marco' : 'Abriendo la cámara…'}
          </span>
        </div>
      )}
      <form className="card" onSubmit={submit}>
        <div className="codigo">
          <label className="field">
            O escribe los números
            <input inputMode="numeric" enterKeyHint="search" maxLength={17} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="7 750000 000000" />
          </label>
          <button className="btn primary" disabled={!typed.trim()} aria-label="Buscar producto">
            Buscar
          </button>
        </div>
        {problem && (
          <p className="error" role="alert">
            {problem}
          </p>
        )}
        <label className="btn">
          <ImageUp size={20} aria-hidden /> Usar una foto del código
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void fromPhoto(f)
            }}
          />
        </label>
        <p className="muted small">La imagen no sale de tu teléfono. Solo se envía el número a Open Food Facts, una base pública de productos.</p>
      </form>
    </>
  )
}
