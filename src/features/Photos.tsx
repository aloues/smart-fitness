import { useEffect, useState, type ChangeEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Download, Trash2 } from 'lucide-react'
import { toast } from '../components/Toast'
import { db, type Photo } from '../data/db'
import { localDate, longDate } from '../lib/dates'
import { download } from '../lib/download'
import { shrinkPhoto } from '../lib/image'

const VIEWS = { frente: 'Frente', lado: 'Lado', espalda: 'Espalda' }
const label = (p: Photo) => `${longDate(p.localDate)} de ${p.localDate.slice(0, 4)}`

/** Fotos privadas para comparar dos fechas. Van en su propia pantalla: Progreso se puede abrir delante de otros. */
export function Photos() {
  const today = localDate()
  const [view, setView] = useState<Photo['view']>('frente')
  const [date, setDate] = useState(today)
  const [pick, setPick] = useState<{ a?: string; b?: string }>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const all = useLiveQuery(() => db.photos.orderBy('localDate').toArray())
  if (!all) return <p className="muted" data-carga>Cargando…</p>
  const list = all.filter((p) => p.view === view)
  // Sin elegir nada se comparan la primera y la última.
  const a = list.find((p) => p.id === pick.a) ?? list[0]
  const b = list.find((p) => p.id === pick.b) ?? list.at(-1)

  async function add(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    setError('')
    setBusy(true)
    try {
      const photo: Photo = { id: crypto.randomUUID(), localDate: date, view, jpeg: await shrinkPhoto(file, 1280, 0.8), createdAt: new Date().toISOString() }
      await db.photos.add(photo)
      setPick({})
      // Pide al navegador que no borre estos datos si falta espacio: no hay otra copia.
      void navigator.storage?.persist?.()
      toast('Foto guardada en este dispositivo', () => db.photos.delete(photo.id))
    } catch {
      setError('No se pudo guardar la foto. Puede que falte espacio o que el formato no se pueda leer.')
    } finally {
      setBusy(false)
    }
  }
  async function remove(p: Photo) {
    await db.photos.delete(p.id)
    toast('Foto eliminada', () => db.photos.put(p))
  }

  return (
    <>
      <header className="page-head">
        <h1>Fotos de progreso</h1>
      </header>
      <section className="card">
        <p>
          <b>Solo están en este dispositivo.</b> No se suben a la nube ni van en la copia de Ajustes. Si cierras sesión o borras la app, se pierden: guarda aparte las que te importen.
        </p>
      </section>

      <div className="segmented" role="group" aria-label="Posición">
        {(Object.keys(VIEWS) as Photo['view'][]).map((v) => (
          <button key={v} aria-pressed={view === v} onClick={() => (setView(v), setPick({}))}>
            {VIEWS[v]}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <p className="notice">Aún no hay fotos de {VIEWS[view].toLowerCase()}. Con la misma luz y a la misma distancia se compara mejor.</p>
      ) : (
        <section className="card" aria-label="Comparar">
          <div className="compara">
            <Frame photo={a!} list={list} name={list.length > 1 ? 'Antes' : 'Foto'} onPick={(id) => setPick({ ...pick, a: id })} onRemove={remove} />
            {list.length > 1 && <Frame photo={b!} list={list} name="Después" onPick={(id) => setPick({ ...pick, b: id })} onRemove={remove} />}
          </div>
        </section>
      )}

      <section className="card">
        <h2>Añadir foto de {VIEWS[view].toLowerCase()}</h2>
        <label className="field">
          Fecha
          <input type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </label>
        <label className="btn primary">
          {busy ? 'Guardando…' : 'Elegir o tomar foto'}
          <input className="sr-only" type="file" accept="image/*" disabled={busy} onChange={add} />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </section>
    </>
  )
}

function Frame({ photo, list, name, onPick, onRemove }: { photo: Photo; list: Photo[]; name: string; onPick: (id: string) => void; onRemove: (p: Photo) => void }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    const u = URL.createObjectURL(new Blob([photo.jpeg], { type: 'image/jpeg' }))
    setUrl(u)
    return () => URL.revokeObjectURL(u)
    // El id basta: una foto guardada no cambia, y cada lectura de la base trae bytes nuevos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo.id])
  return (
    <figure>
      <img src={url} alt={`${name}: ${VIEWS[photo.view].toLowerCase()}, ${label(photo)}`} />
      <label className="field">
        {name}
        <select value={photo.id} onChange={(e) => onPick(e.target.value)}>
          {list.map((p) => (
            <option key={p.id} value={p.id}>
              {p.localDate.split('-').reverse().join('/')}
            </option>
          ))}
        </select>
      </label>
      <span className="row-actions">
        <button className="icon-btn lleno" aria-label={`Guardar aparte la foto del ${label(photo)}`} onClick={() => download(`progreso-${photo.view}-${photo.localDate}.jpg`, photo.jpeg, 'image/jpeg')}>
          <Download size={18} aria-hidden />
        </button>
        <button className="icon-btn lleno" aria-label={`Eliminar la foto del ${label(photo)}`} onClick={() => onRemove(photo)}>
          <Trash2 size={18} aria-hidden />
        </button>
      </span>
    </figure>
  )
}
