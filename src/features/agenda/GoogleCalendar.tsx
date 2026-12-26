import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { prefs } from '../../data/db'
import { askGcal, gcalDone, gcalPending, sendToGcal } from '../../data/gcal'
import { useSession } from '../useSession'

/** Envía la agenda a Google Calendar. Solo para quien entra con Google: pedir el permiso con otra cuenta cambiaría la sesión. */
export function GoogleCalendar() {
  const session = useSession()
  const linked = useLiveQuery(() => prefs.get('prefs').then((p) => !!p?.gcalId))
  const [state, setState] = useState<{ busy?: boolean; ok?: string; error?: string }>({})
  const google = !!session?.user.app_metadata.providers?.includes('google')

  async function send(back = false) {
    setState({ busy: true })
    try {
      const n = await sendToGcal()
      if (n !== false) return setState({ ok: n === 1 ? 'Listo: 1 evento en Google Calendar.' : `Listo: ${n} eventos en Google Calendar.` })
      // Si se acaba de volver y aún falta el permiso, no se insiste: dejó la casilla sin marcar.
      if (back) return setState({ error: 'Google no dio el permiso. Inténtalo otra vez y marca la casilla del calendario.' })
      await askGcal(session!.user.id, session!.user.email)
    } catch (e) {
      setState({ error: e instanceof Error ? e.message : 'No se pudo enviar. Inténtalo otra vez.' })
    }
  }
  const resumed = useRef(false)
  useEffect(() => {
    if (!google || gcalPending() !== session!.user.id || resumed.current) return
    resumed.current = true
    gcalDone()
    // Es la continuación del toque que llevó a Google.
    void send(true)
  })

  if (!session) return null
  return (
    <section className="card">
      <h2>Enviar una copia a Google Calendar</h2>
      {google ? (
        <>
          <p className="muted small">
            Crea en tu Google un calendario aparte, «Smart Fitness», con tu agenda (solo título y horario). La app no puede ver tus otros calendarios. No se actualiza solo: cuando cambies tu agenda, vuelve a enviarla.
          </p>
          <button className="btn" disabled={state.busy} onClick={() => void send()}>
            {state.busy ? 'Enviando…' : linked ? 'Actualizar Google Calendar' : 'Enviar a Google Calendar'}
          </button>
          {state.ok && <p role="status">{state.ok}</p>}
          {state.error && (
            <p role="alert" className="error">
              {state.error}
            </p>
          )}
        </>
      ) : (
        <p className="muted small">Disponible al entrar con «Continuar con Google». Con tu cuenta de correo, usa «Exportar .ics».</p>
      )}
    </section>
  )
}
