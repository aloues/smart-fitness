import { useEffect, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Cloud, CloudOff, RefreshCw } from 'lucide-react'
import { useSession } from './useSession'
import { cloud, onSyncState, pendingCount, signOutAndWipe, syncNow, syncState, type SyncState } from '../data/sync'

function useSyncState() {
  const [s, set] = useState<SyncState>(syncState)
  useEffect(() => onSyncState(set), [])
  return s
}

const ERRORS: Record<string, string> = {
  'Invalid login credentials': 'Correo o contraseña incorrectos.',
  'Email not confirmed': 'Primero confirma tu correo con el enlace que te enviamos.',
  'User already registered': 'Ese correo ya tiene cuenta. Inicia sesión.',
}

/** Formulario de acceso con correo y contraseña. `onSkip` permite seguir sin cuenta (solo en este dispositivo). */
export function AuthForm({ onSkip }: { onSkip?: () => void }) {
  const [mode, setMode] = useState<'entrar' | 'crear'>('crear')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ error?: string; info?: string }>({})

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!cloud) return
    setBusy(true)
    setMsg({})
    const redirect = location.origin + location.pathname
    const { data, error } =
      mode === 'crear'
        ? await cloud.auth.signUp({ email, password, options: { emailRedirectTo: redirect } })
        : await cloud.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (error) return setMsg({ error: ERRORS[error.message] ?? error.message })
    if (mode === 'crear' && !data.session) setMsg({ info: `Te enviamos un correo a ${email}. Abre el enlace para confirmar y luego inicia sesión aquí.` })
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
      <label className="field">
        Correo
        <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value.trim())} />
      </label>
      <label className="field">
        Contraseña
        <input
          type="password"
          autoComplete={mode === 'crear' ? 'new-password' : 'current-password'}
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-describedby="pw-hint"
        />
      </label>
      {mode === 'crear' && (
        <p id="pw-hint" className="muted small">
          Mínimo 8 caracteres.
        </p>
      )}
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
      <button className="btn primary block" disabled={busy}>
        {busy ? 'Un momento…' : mode === 'crear' ? 'Crear cuenta' : 'Iniciar sesión'}
      </button>
      {onSkip && (
        <button type="button" className="btn ghost" onClick={onSkip}>
          Usar sin cuenta (solo en este dispositivo)
        </button>
      )}
    </form>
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
            void signOutAndWipe((n) => confirm(`Hay ${n} cambios que no se pudieron subir y se perderán. ¿Cerrar sesión igual?`)).catch(() =>
              alert('No se pudo cerrar la sesión. Inténtalo de nuevo.'),
            )
          }
        >
          Cerrar sesión
        </button>
      </div>
      <p className="muted small">Al cerrar sesión se sube lo pendiente y se borran los datos de este dispositivo; vuelven al entrar.</p>
    </section>
  )
}
