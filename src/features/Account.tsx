import { useEffect, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Cloud, CloudOff, RefreshCw } from 'lucide-react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { useSession } from './useSession'
import { db } from '../data/db'
import { setAiConsent } from '../data/ai'
import { hasConsent, recordConsent, useConsentLog, VERSIONS } from '../data/consent'
import { ConsentBoxes, LegalLink } from './legal/Legal'
import { cloud, deleteAccount, isolatedSession, onlyGoogle, onSyncState, pendingCount, signInWithGoogle, signOutAndWipe, syncNow, syncState, type SyncState } from '../data/sync'

function useSyncState() {
  const [s, set] = useState<SyncState>(syncState)
  useEffect(() => onSyncState(set), [])
  return s
}

const ERRORS: Record<string, string> = {
  'Invalid login credentials': 'Correo o contraseña incorrectos.',
  'Email not confirmed': 'Primero confirma tu correo con el enlace que te enviamos.',
  'User already registered': 'Ese correo ya tiene cuenta. Inicia sesión.',
  'New password should be different from the old password.': 'Elige una contraseña distinta de la anterior.',
}
const MIN = 10
const say = (e: unknown) => (e instanceof Error ? (ERRORS[e.message] ?? e.message) : 'No se pudo completar. Inténtalo otra vez.')

/** Formulario de acceso con correo y contraseña. `onSkip` permite seguir sin cuenta (solo en este dispositivo). */
export function AuthForm({ onSkip }: { onSkip?: () => void }) {
  const [mode, setMode] = useState<'entrar' | 'crear' | 'olvide'>('crear')
  const [boxes, setBoxes] = useState<[boolean, boolean]>([false, false])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ error?: string; info?: string }>({})

  const ready = boxes[0] && boxes[1]

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!cloud) return
    setBusy(true)
    setMsg({})
    const redirect = location.origin + location.pathname
    if (mode === 'olvide') {
      const { error } = await cloud.auth.resetPasswordForEmail(email, { redirectTo: redirect })
      setBusy(false)
      // El mismo mensaje exista o no la cuenta: así nadie averigua quién la tiene.
      return setMsg(error ? { error: say(error) } : { info: `Si ${email} tiene cuenta, en unos minutos llegará un enlace para elegir otra contraseña.` })
    }
    const { data, error } =
      mode === 'crear'
        ? await cloud.auth.signUp({ email, password, options: { emailRedirectTo: redirect, data: { terminos: VERSIONS.terminos, privacidad: VERSIONS.privacidad } } })
        : await cloud.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (error) return setMsg({ error: say(error) })
    // Se anota solo cuando ya se sabe de qué cuenta es: si el acceso falla, no queda a nombre de nadie.
    if (ready) recordConsent(['terminos', 'privacidad'], mode === 'crear' ? 'casillas al crear la cuenta' : 'casillas al iniciar sesión', data.user?.id)
    void syncNow()
    if (mode === 'crear' && !data.session) setMsg({ info: `Te enviamos un correo a ${email}. Abre el enlace para confirmar y luego inicia sesión aquí.` })
  }

  async function google() {
    const { error } = await signInWithGoogle()
    if (error) setMsg({ error: say(error) })
  }

  return (
    <form className="card" onSubmit={submit}>
      <div className="segmented" role="group" aria-label="Tipo de acceso">
        <button type="button" aria-pressed={mode === 'crear'} onClick={() => setMode('crear')}>
          Crear cuenta
        </button>
        <button type="button" aria-pressed={mode === 'entrar'} onClick={() => setMode('entrar')}>
          Ya tengo cuenta
        </button>
      </div>
      {mode !== 'olvide' && (
        <>
          {/* Los documentos se aceptan al volver, ya con la cuenta conocida. */}
          <button type="button" className="btn block" onClick={() => void google()}>
            Continuar con Google
          </button>
          <p className="muted small">O con tu correo:</p>
        </>
      )}
      <label className="field">
        Correo
        <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value.trim())} />
      </label>
      {mode !== 'olvide' && (
        <label className="field">
          Contraseña
          <input
            type="password"
            autoComplete={mode === 'crear' ? 'new-password' : 'current-password'}
            required
            minLength={mode === 'crear' ? MIN : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby={mode === 'crear' ? 'pw-hint' : undefined}
          />
        </label>
      )}
      {mode === 'crear' && (
        <p id="pw-hint" className="muted small">
          Mínimo {MIN} caracteres. Que no sea la de otro sitio.
        </p>
      )}
      {mode !== 'olvide' && <ConsentBoxes value={boxes} onChange={setBoxes} optional={mode === 'entrar'} />}
      {mode === 'entrar' && <p className="muted small">Si no aceptas, igual puedes entrar para descargar tus datos o borrar tu cuenta.</p>}
      {msg.error && (
        <p className="error" role="alert">
          {msg.error}
        </p>
      )}
      {msg.info && (
        <p className="notice" role="status">
          {msg.info}
        </p>
      )}
      <button className="btn primary block" disabled={busy || (mode === 'crear' && !ready)}>
        {busy ? 'Un momento…' : mode === 'crear' ? 'Crear cuenta' : mode === 'entrar' ? 'Iniciar sesión' : 'Enviarme el enlace'}
      </button>
      {mode === 'entrar' && (
        <button type="button" className="link" onClick={() => (setMode('olvide'), setMsg({}))}>
          Olvidé mi contraseña
        </button>
      )}
      {onSkip && mode !== 'olvide' && (
        <button type="button" className="btn ghost" disabled={!ready} onClick={() => (recordConsent(['terminos', 'privacidad'], 'casillas al usar sin cuenta'), onSkip())}>
          Usar sin cuenta (solo en este dispositivo)
        </button>
      )}
    </form>
  )
}

/** Contraseña nueva tras abrir el enlace del correo. */
export function NewPassword({ uid, onDone }: { uid: string; onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState<SupabaseClient | null>(null) // la contraseña ya cambió; falta cerrar las otras sesiones
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const client = saved ?? (await isolatedSession(uid))
      if (!saved) {
        const { error } = await client.auth.updateUser({ password })
        if (error) throw error
        setSaved(client)
      }
      const { error } = await client.auth.signOut({ scope: 'others' }) // quien tuviera la contraseña anterior queda fuera
      if (error) return setError('Tu contraseña ya cambió, pero no se pudo cerrar la sesión en tus otros dispositivos.')
      onDone()
    } catch (err) {
      setError(say(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="card" onSubmit={submit}>
      <label className="field">
        Contraseña nueva
        <input type="password" autoComplete="new-password" required minLength={MIN} disabled={!!saved} value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby="np-hint" />
      </label>
      <p id="np-hint" className="muted small">
        Mínimo {MIN} caracteres. Se cerrará la sesión en tus otros dispositivos; puede tardar hasta una hora.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="btn primary block" disabled={busy}>
        {busy ? 'Un momento…' : saved ? 'Reintentar el cierre' : 'Guardar contraseña'}
      </button>
      <button type="button" className="btn ghost" onClick={onDone}>
        {saved ? 'Seguir sin cerrarlas' : 'Dejar la contraseña como está'}
      </button>
    </form>
  )
}

/** Borrado definitivo de la cuenta y de todo lo que hay en la nube. */
export function DeleteAccount({ uid, email, google }: { uid: string; email: string; google?: boolean }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!confirm('Se borrarán para siempre tu cuenta, todos tus registros y lo guardado en este dispositivo. No se puede deshacer. ¿Borrar?')) return
    setBusy(true)
    setError('')
    try {
      await deleteAccount(uid, email, google ? undefined : password)
    } catch (err) {
      setError(say(err))
      setBusy(false)
    }
  }
  return (
    <details className="card dia">
      <summary>Borrar mi cuenta y mis datos</summary>
      <form className="pila" onSubmit={submit}>
        <p className="muted small">Se borra todo de la nube y de este dispositivo. Si usas otros, cierra sesión en ellos también. Antes puedes descargar una copia.</p>
        {google ? (
          <>
            <p className="muted small">Confirma que eres tú. Al volver de Google, abre esto otra vez y borra antes de 5 minutos.</p>
            <button type="button" className="btn" onClick={() => void signInWithGoogle(email)}>
              Confirmar con Google
            </button>
          </>
        ) : (
          <label className="field">
            Tu contraseña, para confirmar
            <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="btn danger" disabled={busy || (!google && !password)}>
          {busy ? 'Borrando…' : 'Borrar para siempre'}
        </button>
      </form>
    </details>
  )
}

/** Una cuenta recién creada está vacía. Si la persona ya tenía datos, entró con otro correo: se dice antes de que empiece de cero. */
export function NewAccount() {
  const session = useSession()
  const sync = useSyncState()
  const empty = useLiveQuery(async () => !(await Promise.all([db.mealItems.count(), db.sessions.count(), db.routines.count()])).some(Boolean))
  if (!session || !empty || sync.status !== 'al-dia') return null
  return (
    <div className="notice pila">
      <p>
        Entraste con <b>{session.user.email}</b> y esta cuenta aún no tiene datos. Si ya usabas la app, es probable que fuera con otro correo.
      </p>
      <button className="btn" onClick={() => void signOutAndWipe(() => confirm('Hay cambios de este dispositivo que no se pudieron subir y se perderán. ¿Salir igual?')).catch(() => alert('No se pudo salir. Inténtalo de nuevo.'))}>
        Entrar con otro correo
      </button>
    </div>
  )
}

/** Tarjeta de Ajustes: estado de la cuenta y de la sincronización. */
export function AccountCard() {
  const session = useSession()
  const sync = useSyncState()
  const pending = useLiveQuery(pendingCount)
  if (!cloud)
    return (
      <section className="card">
        <h2>Cuenta</h2>
        <p className="muted small">Esta versión no tiene la nube configurada: los datos viven solo en este dispositivo.</p>
      </section>
    )
  if (session === undefined) return null
  if (!session)
    return (
      <section className="card" aria-label="Cuenta">
        <h2>Cuenta</h2>
        <p className="muted small">Con una cuenta, tus datos se respaldan y los ves en otros dispositivos.</p>
        <AuthForm />
      </section>
    )

  return (
    <section className="card" aria-label="Cuenta">
      <h2>Cuenta</h2>
      <p>{session.user.email}</p>
      <p className="sync-line" role="status">
        {sync.status === 'error' || sync.status === 'otra-cuenta' ? <CloudOff size={18} aria-hidden /> : <Cloud size={18} aria-hidden />}
        {sync.status === 'sincronizando'
          ? 'Sincronizando…'
          : sync.status === 'al-dia'
            ? `Respaldado${sync.at ? ` a las ${new Date(sync.at).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}` : ''}${pending ? ` · ${pending} cambios por subir` : ''}`
            : sync.status === 'error'
              ? `No se pudo sincronizar (${sync.message}). Se reintentará solo.`
              : sync.status === 'otra-cuenta'
                ? sync.message
                : 'Conectando…'}
      </p>
      <div className="actions">
        <button className="btn ghost" onClick={() => void syncNow()}>
          <RefreshCw size={18} aria-hidden /> Sincronizar ahora
        </button>
        <button
          className="btn"
          onClick={() =>
            void signOutAndWipe((n, photos) => confirm(`${n ? `Hay ${n} cambios que no se pudieron subir y se perderán. ` : ''}${photos ? `Se borrarán tus fotos de progreso (${photos}): solo están en este dispositivo. ` : ''}¿Cerrar sesión igual?`)).catch(() =>
              alert('No se pudo cerrar la sesión. Inténtalo de nuevo.'),
            )
          }
        >
          Cerrar sesión
        </button>
      </div>
      <p className="muted small">Al cerrar sesión se sube lo pendiente y se borran los datos de este dispositivo; vuelven al entrar. Las fotos de progreso no vuelven: no están en la nube.</p>
    </section>
  )
}

const DOC: Record<string, string> = { terminos: 'Términos y condiciones', privacidad: 'Política de privacidad', ia: 'Uso de inteligencia artificial' }

/** Ajustes: documentos, historial de aceptaciones, permiso de IA y borrado de la cuenta. */
export function PrivacyCard() {
  const session = useSession()
  const uid = session?.user.id
  const log = useConsentLog().filter((r) => r.uid === uid)
  const when = (iso: string) => new Date(iso).toLocaleString('es-PE', { dateStyle: 'medium', timeStyle: 'short' })
  return (
    <>
      <section className="card" aria-label="Privacidad y documentos">
        <h2>Privacidad y documentos</h2>
        <nav className="legal-links" aria-label="Documentos">
          <LegalLink id="terminos" />
          <LegalLink id="privacidad" />
          <LegalLink id="cookies" />
          <LegalLink id="reembolsos" />
        </nav>
        {uid && hasConsent('ia', uid) && (
          <div className="list-row">
            <span>Puedes usar fotos y textos con inteligencia artificial.</span>
            <button className="btn" onClick={() => (setAiConsent(uid, false), void syncNow())}>
              Retirar permiso
            </button>
          </div>
        )}
        <details>
          <summary>Lo que aceptaste</summary>
          <ul className="list holgada">
            {log.reverse().map((r) => (
              <li key={r.id}>
                <b>{r.action === 'acepta' ? 'Aceptaste' : 'Retiraste'}: {DOC[r.doc]}</b>
                <br />
                <span className="muted small">
                  {when(r.accepted_at)}, versión {r.version}, {r.how}. {r.sent ? 'Guardado en tu cuenta.' : 'Guardado en este dispositivo.'}
                </span>
              </li>
            ))}
          </ul>
        </details>
      </section>
      {session?.user.email && <DeleteAccount uid={session.user.id} email={session.user.email} google={onlyGoogle(session.user)} />}
    </>
  )
}
