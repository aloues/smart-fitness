import { useRef, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { X } from 'lucide-react'
import { exportAll } from '../../data/db'
import { consentLog, recordConsent } from '../../data/consent'
import { cloud, exportMine, syncNow, wipeLocal } from '../../data/sync'
import { DeleteAccount } from '../Account'
import { localDate, longDate } from '../../lib/dates'
import { download } from '../../lib/download'
import { LEGAL, type LegalId } from './docs'

const IDS = Object.keys(LEGAL) as LegalId[]

function Doc({ id }: { id: LegalId }) {
  const { title, version, body: Body } = LEGAL[id]
  return (
    <article className="legal">
      <h1>{title}</h1>
      <p className="muted small">Versión del {longDate(version).replace(/^\S+ /, '')} de {version.slice(0, 4)}</p>
      <Body />
    </article>
  )
}

/** Página con dirección propia: se puede leer sin cuenta y sin haber aceptado nada. */
export function LegalPage() {
  const { doc } = useParams()
  const id = IDS.find((x) => x === doc)
  return (
    <main className="shell">
      <div className="onboarding">
        {id ? <Doc key={id} id={id} /> : <p className="notice">Ese documento no existe.</p>}
        <nav className="legal-links" aria-label="Documentos">
          {IDS.filter((x) => x !== id).map((x) => (
            <Link key={x} to={`/legal/${x}`}>
              {LEGAL[x].title}
            </Link>
          ))}
          <Link to="/">Volver a la app</Link>
        </nav>
      </div>
    </main>
  )
}

/** Enlace a un documento. Abre encima de la pantalla para no perder lo que ya se escribió en el formulario. */
export function LegalLink({ id, children }: { id: LegalId; children?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  return (
    <>
      <a href={`#/legal/${id}`} onClick={(e) => (e.preventDefault(), ref.current?.showModal())}>
        {children ?? LEGAL[id].title}
      </a>
      <dialog ref={ref} className="hoja lectura" aria-label={LEGAL[id].title} onClick={(e) => e.target === e.currentTarget && ref.current?.close()}>
        <button type="button" className="icon-btn lleno" aria-label="Cerrar" onClick={() => ref.current?.close()}>
          <X size={20} aria-hidden />
        </button>
        <Doc id={id} />
      </dialog>
    </>
  )
}

/** Las dos casillas, separadas y sin marcar de antemano, cada una con su documento al lado. */
export function ConsentBoxes({ value, onChange, optional }: { value: [boolean, boolean]; onChange: (v: [boolean, boolean]) => void; optional?: boolean }) {
  return (
    <fieldset className="consent">
      <legend className="sr-only">Aceptación de documentos</legend>
      <div>
        <label className="casilla">
          <input type="checkbox" required={!optional} checked={value[0]} onChange={(e) => onChange([e.target.checked, value[1]])} /> Acepto los términos y condiciones
        </label>
        <LegalLink id="terminos">Leer términos</LegalLink>
      </div>
      <div>
        <label className="casilla">
          <input type="checkbox" required={!optional} checked={value[1]} onChange={(e) => onChange([value[0], e.target.checked])} /> Acepto la política de privacidad, incluido el uso de mis datos de salud
        </label>
        <LegalLink id="privacidad">Leer política</LegalLink>
      </div>
    </fieldset>
  )
}

/** Para quien ya usaba la app o no pasa por el formulario de cuenta: nadie registra datos sin haber aceptado. */
export function ConsentGate({ uid, email, google }: { uid?: string; email?: string; google?: boolean }) {
  const [boxes, setBoxes] = useState<[boolean, boolean]>([false, false])
  const save = (all: object) => download(`smart-fitness-${localDate()}.json`, JSON.stringify({ aceptaciones: consentLog(), ...all }, null, 2), 'application/json')
  const before = consentLog().some((r) => r.doc === 'terminos' && r.uid === uid)
  return (
    <main className="shell">
      <form className="onboarding" onSubmit={(e) => (e.preventDefault(), recordConsent(['terminos', 'privacidad'], before ? 'casillas en el aviso de versión nueva' : 'casillas al abrir la app', uid), void syncNow())}>
        <h1>{before ? 'Actualizamos los documentos' : 'Antes de seguir'}</h1>
        <p className="muted">Smart Fitness guarda lo que comes, entrenas y pesas. Lee cómo se usan esos datos y marca cada casilla si estás de acuerdo.</p>
        <section className="card">
          <ConsentBoxes value={boxes} onChange={setBoxes} />
          <button className="btn primary block" disabled={!boxes[0] || !boxes[1]}>
            Aceptar y continuar
          </button>
        </section>
        <details className="card dia">
          <summary>No quiero aceptar</summary>
          <p className="muted small">Puedes llevarte lo que ya registraste y salir. No hace falta aceptar nada para borrar tus datos.</p>
          <div className="actions">
            <button type="button" className="btn" onClick={() => void exportMine().then(save, async () => confirm('No se pudo leer tu copia de la nube. ¿Descargar solo lo que hay en este dispositivo?') && save(await exportAll()))}>
              Descargar mis datos
            </button>
            <button
              type="button"
              className="btn danger"
              onClick={async () => {
                if (!confirm('Se borrará todo lo de este dispositivo. Lo que no esté respaldado en una cuenta o en una copia se pierde. ¿Borrar?')) return
                if (email) await cloud?.auth.signOut({ scope: 'local' })
                await wipeLocal()
              }}
            >
              Borrar de este dispositivo
            </button>
          </div>
        </details>
      </form>
      {uid && email && <DeleteAccount uid={uid} email={email} google={google} />}
    </main>
  )
}
