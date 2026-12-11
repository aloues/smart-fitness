import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Camera } from 'lucide-react'
import { analyzeMeal, setAiConsent, takePhoto } from '../data/ai'
import { hasConsent, useConsentLog } from '../data/consent'
import { cloud } from '../data/sync'
import type { AiItem } from '../domain/aiMeal'
import { compressPhoto } from '../lib/image'
import { useSession } from './useSession'

/** Reconocer una comida con foto o texto: la IA propone alimentos para el plato y la persona corrige antes de guardar. */
export function AiMeal({ mode, onItems, onBusy }: { mode: 'foto' | 'texto'; onItems: (items: AiItem[]) => void; onBusy: (b: boolean) => void }) {
  const session = useSession()
  useConsentLog()
  const consent = hasConsent('ia', session?.user.id)
  const [text, setText] = useState('')
  const [preview, setPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [found, setFound] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [last, setLast] = useState<File | null>(null)

  async function analyze(photo: File | null) {
    setBusy(true)
    onBusy(true)
    setError(null)
    setFound(0)
    setLast(photo)
    if (photo) setPreview(URL.createObjectURL(photo))
    try {
      const items = await analyzeMeal(photo ? { image: await compressPhoto(photo) } : { text: text.trim() })
      if (!items.length) return setError(photo ? 'No reconocí alimentos en la foto. Prueba otra o descríbelo con palabras.' : 'No reconocí alimentos. Escríbelo con más detalle.')
      setFound(items.length)
      setText('')
      onItems(items)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo analizar.')
    } finally {
      setBusy(false)
      onBusy(false)
    }
  }

  const ready = mode === 'foto' && !!cloud && !!session && consent
  // La foto tomada desde «Registrar» llega aquí; si falta cuenta o permiso, espera a que se den.
  useEffect(() => {
    if (!ready) return
    const photo = takePhoto()
    // eslint-disable-next-line react-hooks/set-state-in-effect -- es una entrada externa, una sola vez
    if (photo) void analyze(photo)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready])
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])

  if (session === undefined) return null
  if (!cloud || !session)
    return (
      <Gate title="Necesitas tu cuenta para esto">
        <p className="muted">La foto y el texto se reconocen en internet. Inicia sesión una vez y queda listo; mientras tanto, puedes buscar o crear alimentos.</p>
        <Link className="btn primary" to="/ajustes">
          Iniciar sesión
        </Link>
      </Gate>
    )
  if (!consent)
    return (
      <Gate title="Antes de usar la IA">
        <AiConsent uid={session.user.id} />
      </Gate>
    )

  const problem = error && (
    <div className="notice" role="alert">
      <p className="error">{error}</p>
      {last && (
        <button className="link" onClick={() => void analyze(last)}>
          Reintentar con la misma foto
        </button>
      )}
    </div>
  )

  if (mode === 'texto')
    return (
      <form className="card" onSubmit={(e) => (e.preventDefault(), void analyze(null))}>
        <label className="field">
          Describe lo que comiste
          <textarea rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder="Lomo saltado con arroz y un vaso de chicha" />
        </label>
        <p className="muted small">También puedes dictarlo con el micrófono de tu teclado.</p>
        <button className="btn primary block" disabled={busy || !text.trim()}>
          {busy ? 'Buscando alimentos…' : 'Reconocer alimentos'}
        </button>
        {problem}
      </form>
    )
  return (
    <>
      <label className="visor">
        {preview && <img src={preview} alt="Foto de tu comida" />}
        <span className={`marco${busy ? ' scan' : ''}`} aria-hidden />
        <input
          type="file"
          accept="image/*"
          capture="environment"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void analyze(f)
          }}
        />
        {preview ? (
          <span className="visor-txt" role="status">
            {busy ? 'Buscando alimentos…' : found ? `${found} en tu plato. Toca para otra foto` : 'Toca para repetir la foto'}
          </span>
        ) : (
          <span>
            <span className="disp">
              <Camera size={30} aria-hidden />
            </span>
            Tomar foto del plato
          </span>
        )}
      </label>
      {problem}
    </>
  )
}

/** Permiso para enviar fotos o texto a Google. Se pide una sola vez, antes del primer envío. */
export const AiConsent = ({ uid, onAccept }: { uid: string; onAccept?: () => void }) => (
  <>
    <p>
      Un sistema de inteligencia artificial propone los alimentos, y puede equivocarse: tú revisas todo antes de guardar. La foto (reducida y sin ubicación) o el texto se envían a Google, en Estados Unidos.
      En su plan gratis, <strong>Google puede usarlos para mejorar sus productos y una persona puede verlos</strong>. Smart Fitness no los guarda.
    </p>
    <p>Manda solo comida o etiquetas: nada de personas, documentos ni datos de salud. Es opcional y puedes retirar el permiso en Ajustes.</p>
    <button type="button" className="btn primary" onClick={() => (setAiConsent(uid, true), onAccept?.())}>
      Acepto, usar IA
    </button>
  </>
)

const Gate = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="card">
    <h2>{title}</h2>
    {children}
  </section>
)
