import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Sheet } from '../../components/Sheet'
import type { Routine } from '../../data/db'
import { startSession } from '../../data/training'
import { estimateMin } from '../../domain/training'
import { toHHMM } from '../../domain/schedule'
import { localDate } from '../../lib/dates'

/** Anotar un entreno que ya se hizo: se llena con lo de la última vez y solo se corrige lo que cambió. */
export function LogPast({ routines, routineId, date, at, onClose }: { routines: Routine[]; routineId?: string; date?: string; at?: string; onClose: () => void }) {
  const navigate = useNavigate()
  const today = localDate()
  const [id, setId] = useState(routineId === undefined ? (routines[0]?.id ?? '') : routines.some((r) => r.id === routineId) ? routineId : '') // una rutina ya borrada: entreno libre
  const [day, setDay] = useState(date ?? today)
  const routine = routines.find((r) => r.id === id) ?? null
  const guess = routine ? Math.max(15, estimateMin(routine.items)) : 60
  const [min, setMin] = useState<string | null>(null)
  const minutes = Number(min ?? guess)
  // Sin hora dicha: hoy, como si acabara de terminar; otro día, las 18:00.
  const [typed, setTime] = useState(at)
  const [now] = useState(() => new Date())
  const time = typed ?? (day === today ? toHHMM(Math.max(0, now.getHours() * 60 + now.getMinutes() - (minutes || 60))) : '18:00')
  const start = new Date(`${day}T${time}`)
  const future = !(start.getTime() + (minutes || 0) * 60_000 <= now.getTime())
  const ok = !future && minutes >= 5 && minutes <= 300

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!ok) return
    await startSession(routine, { start, minutes })
    navigate('/entrenar/sesion', { replace: !!date }) // «Volver» no debe reabrir este formulario ya guardado
  }
  return (
    <Sheet title="Anotar un entreno que ya hiciste" onClose={onClose}>
      {() => (
        <form className="pila" onSubmit={save}>
          <label className="field">
            Rutina
            <select value={id} onChange={(e) => setId(e.target.value)}>
              {routines.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
              <option value="">Entreno libre</option>
            </select>
          </label>
          <div className="grid2">
            <label className="field">
              Día
              <input type="date" required max={today} value={day} onChange={(e) => setDay(e.target.value)} />
            </label>
            <label className="field">
              Empezó
              <input type="time" required value={time} onChange={(e) => setTime(e.target.value)} />
            </label>
            <label className="field">
              Minutos
              <input inputMode="numeric" value={min ?? String(guess)} onChange={(e) => setMin(e.target.value)} aria-invalid={!(minutes >= 5 && minutes <= 300)} />
            </label>
          </div>
          <p className={future ? 'error small' : 'muted small'}>{future ? 'Con esa hora y esos minutos aún no habría terminado.' : 'Las series se llenan con tus pesos de la última vez. Corrige lo que cambió y ciérralo.'}</p>
          <button className="btn primary block" disabled={!ok}>
            Revisar las series
          </button>
        </form>
      )}
    </Sheet>
  )
}
