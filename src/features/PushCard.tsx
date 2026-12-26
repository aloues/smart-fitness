import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { prefs } from '../data/db'
import { disablePush, enablePush, LEAD, pushState, testPush } from '../data/push'
import { cloud } from '../data/sync'
import { setPrefs } from '../data/training'
import { useSession } from './useSession'

const KINDS = [
  ['pushRest', 'Fin del descanso entre series'],
  ['pushAgenda', `Tu agenda, ${LEAD} min antes`],
  ['pushGym', 'Entreno sin anotar, al acabar su hora'],
  ['pushMeals', 'Comidas sin anotar'],
  ['pushWeigh', 'Pesarte, lunes y jueves a las 7:00'],
  ['pushWater', 'Agua, si vas por debajo de tu meta'],
] as const
const QUIET: [string, string] = ['22:00', '07:00']

export function PushCard() {
  const session = useSession()
  const [state, setState] = useState(pushState)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ text: string; bad?: boolean }>()
  const on = useLiveQuery(() => prefs.get('prefs').then((p) => p ?? null))
  if (!cloud) return null

  const run = async (fn: () => Promise<void>, text: string) => {
    setBusy(true)
    setMsg(undefined)
    try {
      await fn()
      setMsg({ text })
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : 'No se pudo completar. Inténtalo otra vez.', bad: true })
    }
    setState(pushState())
    setBusy(false)
  }

  return (
    <section className="card">
      <h2>Avisos</h2>
      {!session ? (
        <p className="muted small">Entra con tu cuenta para recibir avisos con la app cerrada.</p>
      ) : state === 'instalar' ? (
        <>
          <p className="muted small">En iPhone los avisos solo funcionan con la app instalada (iOS 16.4 o más):</p>
          <ol className="muted small">
            <li>En Safari, toca Compartir.</li>
            <li>Elige «Agregar a inicio».</li>
            <li>Abre Smart Fitness desde el ícono nuevo y vuelve aquí.</li>
          </ol>
        </>
      ) : state === 'no-soportado' ? (
        <p className="muted small">Este navegador no admite avisos.</p>
      ) : state === 'bloqueado' ? (
        <p className="muted small">Los avisos están bloqueados. Actívalos en los ajustes del teléfono, en Notificaciones, Smart Fitness.</p>
      ) : state === 'inactivo' ? (
        <>
          <p className="muted small">Te llegan con la app cerrada y el teléfono bloqueado. Necesitan internet.</p>
          <button className="btn primary" disabled={busy} onClick={() => void run(enablePush, 'Avisos activados en este teléfono.')}>
            {busy ? 'Activando…' : 'Activar avisos'}
          </button>
        </>
      ) : (
        <>
          {KINDS.map(([k, label]) => (
            <label key={k} className="casilla">
              <input type="checkbox" checked={on?.[k] ?? k !== 'pushWater'} onChange={({ target: { checked } }) => void setPrefs(() => ({ [k]: checked }))} /> {label}
            </label>
          ))}
          <label className="casilla">
            <input type="checkbox" checked={!!on?.quiet} onChange={({ target: { checked } }) => void setPrefs(() => ({ quiet: checked ? QUIET : undefined }))} /> Horas de silencio
          </label>
          {on?.quiet && (
            <>
              <div className="grid2">
                {(['Desde', 'Hasta'] as const).map((label, i) => (
                  <label key={label} className="field">
                    {label}
                    <input type="time" value={on.quiet![i]} onChange={({ target: { value } }) => value && void setPrefs((p) => ({ quiet: (p.quiet ?? QUIET).with(i, value) as [string, string] }))} />
                  </label>
                ))}
              </div>
              <p className="muted small">Tu agenda y el fin del descanso avisan igual.</p>
            </>
          )}
          <p className="muted small">El título del evento se ve en la pantalla bloqueada. La agenda se programa para 7 días: abre la app al menos una vez por semana.</p>
          <div className="actions">
            <button className="btn" disabled={busy} onClick={() => void run(testPush, 'Bloquea el teléfono: el aviso llega en unos 10 segundos.')}>
              Probar
            </button>
            <button className="btn ghost" disabled={busy} onClick={() => void run(disablePush, 'Avisos apagados en este teléfono.')}>
              Apagar
            </button>
          </div>
        </>
      )}
      {msg && (
        <p role={msg.bad ? 'alert' : 'status'} className={msg.bad ? 'error' : undefined}>
          {msg.text}
        </p>
      )}
    </section>
  )
}
