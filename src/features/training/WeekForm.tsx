import { useState } from 'react'
import { toast } from '../../components/Toast'
import type { Exercise, Routine } from '../../data/db'
import { saveWeek } from '../../data/programs'
import type { Days } from '../../domain/week'
import { focus } from './facts'
import { DAYS } from './Program'

/** Qué rutina va cada día, a una sola hora. Guardar la pone en Entrenar, Hoy, la agenda y los avisos. */
export function WeekForm({ week, routines, byId, onSaved }: { week: { days: Days; start: string }; routines: Routine[]; byId: Map<string, Exercise>; onSaved?: () => void }) {
  const [days, setDays] = useState(week.days)
  const [start, setStart] = useState(week.start)
  const [busy, setBusy] = useState(false)
  const n = days.filter(Boolean).length
  return (
    <form
      className="pila"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        try {
          const undo = await saveWeek(days, start, start !== week.start)
          toast(n ? 'Semana guardada, también en Hoy y en tu agenda' : 'Semana sin entrenos', undo)
          onSaved?.()
        } finally {
          setBusy(false)
        }
      }}
    >
      <div className="dias-form">
        {DAYS.map((name, d) => {
          const r = routines.find((x) => x.id === days[d])
          return (
            <label key={name} className="field">
              <span>{name}</span>
              <span>
                <select value={days[d] ?? ''} onChange={(e) => setDays(days.with(d, e.target.value || null))}>
                  <option value="">Descanso</option>
                  {routines.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
                {r && <span className="muted small">{focus(r.items, byId)}</span>}
              </span>
            </label>
          )
        })}
        <label className="field">
          <span>Hora</span>
          <input type="time" required max="22:00" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
      </div>
      <button className="btn primary block" disabled={busy}>
        Guardar mi semana
      </button>
    </form>
  )
}
