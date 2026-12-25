import { Link } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, ChevronRight } from 'lucide-react'
import { trainingWeek } from '../../data/agenda'
import { DAYS } from './Program'
import { weekday } from '../../domain/schedule'

/** La semana de entreno en una lista: lo hecho lleva a su resumen, lo que viene a su rutina y lo que pasó sin anotar, a anotarlo. */
export function Week({ today, busy }: { today: string; /** Con un entreno abierto no se puede anotar otro. */ busy: boolean }) {
  const rows = useLiveQuery(() => trainingWeek(today), [today])
  if (!rows) return null
  return (
    <section className="card" aria-label="Tu semana de entreno">
      <h2>Tu semana</h2>
      {rows.length === 0 ? (
        <p className="muted">Aún no hay entrenos esta semana. Abre una rutina y ponle día: aparecerá aquí, en Hoy y en tu agenda.</p>
      ) : (
        <ul className="list">
          {rows.map((r) => {
            const missed = !busy && !r.done && r.date < today
            const to = r.sessionId ? `/entrenar/resumen/${r.sessionId}` : missed ? `/entrenar?anotar=${r.routineId ?? ''}&fecha=${r.date}${r.allDay ? '' : `&hora=${r.time}`}` : r.routineId ? `/entrenar/rutina/${r.routineId}` : `/agenda?fecha=${r.date}`
            return (
              <li key={r.key}>
                <Link className="list-row plano" to={to}>
                  <span>
                    <b>{r.name}</b>
                    <br />
                    <span className="muted small">
                      {r.date === today ? 'Hoy' : DAYS[weekday(r.date)]}
                      {!r.done && r.date >= today && !r.allDay && ` a las ${r.time}`}
                    </span>
                  </span>
                  {r.done ? (
                    <span className="chip hecho">
                      <Check size={14} strokeWidth={3} aria-hidden /> Hecho
                    </span>
                  ) : missed ? (
                    <span className="chip">Anotar</span>
                  ) : (
                    <ChevronRight size={20} aria-hidden />
                  )}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      <div className="grid2">
        <Link className="btn" to="/agenda">
          Ver agenda
        </Link>
        <Link className="btn" to="/progreso">
          Ver progreso
        </Link>
      </div>
    </section>
  )
}
