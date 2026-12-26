import { useEffect, useState } from 'react'
import { Copy } from 'lucide-react'
import { toast } from '../../components/Toast'
import { createFeed, feedUrl, readFeed, removeFeed } from '../../data/feed'
import { cloud } from '../../data/sync'
import { useSession } from '../useSession'

/** Un enlace que Google, Apple u Outlook vuelven a leer solos: la agenda llega sin enviarla a mano. */
export function Subscribe() {
  const uid = useSession()?.user.id
  const [feed, setFeed] = useState<Awaited<ReturnType<typeof readFeed>>>() // undefined: aún no se sabe
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let on = true
    if (uid) readFeed().then((f) => on && setFeed(f), () => on && setError('Sin conexión no se puede ver tu enlace.'))
    return () => void (on = false)
  }, [uid])
  if (!cloud) return null

  const run = async (fn: typeof readFeed) => {
    setBusy(true)
    setError('')
    try {
      setFeed(await fn())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo completar. Inténtalo otra vez.')
    }
    setBusy(false)
  }
  const url = feed && feedUrl(feed.key)
  return (
    <section className="card">
      <h2>Tu agenda, siempre al día en tu calendario</h2>
      {!uid ? (
        <p className="muted small">Entra con tu cuenta para crear tu enlace.</p>
      ) : url ? (
        <>
          <a className="btn primary" href={url.replace(/^https?:/, 'webcal:')}>
            Añadir al calendario del iPhone
          </a>
          <button key="copiar" className="btn" onClick={() => void navigator.clipboard.writeText(url).then(() => toast('Enlace copiado'), () => setError('No se pudo copiar. Mantén pulsado el enlace de abajo.'))}>
            <Copy size={18} aria-hidden /> Copiar enlace
          </button>
          <details>
            <summary>Ponerlo en Google Calendar</summary>
            <ol className="muted small">
              <li>Copia el enlace y ábrelo en una computadora: la app de Google Calendar del teléfono no permite añadirlo.</li>
              <li>
                Entra a <a href="https://calendar.google.com/calendar/r/settings/addbyurl" target="_blank" rel="noreferrer">Google Calendar, «Desde URL»</a>.
              </li>
              <li>Pega el enlace y pulsa «Añadir calendario». Después aparece también en tu teléfono.</li>
            </ol>
            <p className="muted small enlace">{url}</p>
          </details>
          <p className="muted small">Cada calendario decide cuándo vuelve a leerlo. Google puede tardar hasta un día. Las horas son las de {feed.tz.replace(/^.*\//, '').replace(/_/g, ' ')}. Quien tenga el enlace ve los títulos y horarios de tu agenda: no lo compartas.</p>
          <button className="btn ghost" disabled={busy} onClick={() => confirm('El enlace dejará de funcionar y tus calendarios ya no recibirán cambios. Si lo activas otra vez, será un enlace distinto. ¿Desactivar?') && void run(async () => (await removeFeed(), null))}>
            Desactivar enlace
          </button>
        </>
      ) : (
        <>
          <p className="muted small">Crea un enlace secreto que Google Calendar, Apple u Outlook leen solos cada cierto tiempo. Lleva solo títulos y horarios. Lo que cambies aquí llega allá; lo que cambies allá no llega aquí.</p>
          <button className="btn primary" disabled={busy || feed === undefined} onClick={() => void run(createFeed)}>
            {busy ? 'Creando…' : 'Crear mi enlace'}
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </section>
  )
}
