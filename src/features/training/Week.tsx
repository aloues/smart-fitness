import { useState } from 'react'
import { Link } from 'react-router'
import { useKept } from '../../lib/useKept'
import { Check, ChevronRight } from 'lucide-react'
import { Sheet } from '../../components/Sheet'
import { trainingWeek } from '../../data/agenda'
import type { Exercise, Routine } from '../../data/db'
import type { Days } from '../../domain/week'
import { weekStart } from '../../domain/progress'
import { shiftDate } from '../../lib/dates'
import { focus } from './facts'
import { NotToday, type Planned } from './NotToday'
import { DAYS } from './Program'
import { WeekForm } from './WeekForm'

/** De lunes a domingo: qué toca, qué se trabaja y qué ya se hizo. Lo que quedó pendiente ofrece salidas. */
export function Week({ today, busy, week, routines, byId }: { today: string; /** Con un entreno abierto no se puede empezar ni anotar otro. */ busy: boolean; week: { set: boolean; days: Days; start: string }; routines: Routine[]; byId: Map<string, Exercise> }) {
  const rows = useKept('semana', () => trainingWeek(today), [today])
  const [edit, setEdit] = useState(false)
  const [late, setLate] = useState<Planned | null>(null)
  if (!rows) return null
  return (
    <section className="card" aria-label="Tu semana de entreno">
      <div className="list-row">
        <h2>Tu semana</h2>
        <button className="btn" onClick={() => setEdit(true)}>
          {week.set ? 'Cambiar días' : 'Elegir días'}
        </button>
      </div>
      <ol className="siete">
        {DAYS.map((name, d) => {
          const date = shiftDate(weekStart(today), d)
          const mine = rows.filter((r) => r.date === date)
          return (
            <li key={name} aria-current={date === today ? 'date' : undefined}>
              <span className="dia-n">
                <span aria-hidden>{name.slice(0, 3)}</span>
                <span className="sr-only">{name}</span>
                <b className="num">{Number(date.slice(8))}</b>
              </span>
              <div>
                {!mine.length && <p className="muted">{date === today ? 'Hoy descansas' : date < today ? 'Sin entreno' : 'Descanso'}</p>}
                {mine.map((r) => {
                  const routine = routines.find((x) => x.id === r.routineId)
                  const text = (
                    <span>
                      <b>{r.name}</b>
                      {routine && <span className="muted small">{focus(routine.items, byId)}</span>}
                    </span>
                  )
                  if (!r.done && date < today && !busy)
                    return (
                      <button key={r.key} onClick={() => setLate({ ...r, evId: r.evId! })}>
                        {text}
                        <span className="chip">Pendiente</span>
                      </button>
                    )
                  return (
                    <Link key={r.key} to={r.sessionId ? `/entrenar/resumen/${r.sessionId}` : routine ? `/entrenar/rutina/${routine.id}` : `/agenda?fecha=${date}`}>
                      {text}
                      {r.done ? (
                        <span className="chip hecho">
                          <Check size={14} strokeWidth={3} aria-hidden /> Hecho
                        </span>
                      ) : (
                        <span className="muted small num">
                          {!r.allDay && r.time} <ChevronRight size={18} aria-hidden />
                        </span>
                      )}
                    </Link>
                  )
                })}
              </div>
            </li>
          )
        })}
      </ol>
      {edit && (
        <Sheet title="Qué entrenas cada día" onClose={() => setEdit(false)}>
          {(close) => <WeekForm week={week} routines={routines} byId={byId} onSaved={close} />}
        </Sheet>
      )}
      {late && <NotToday plan={late} today={today} onClose={() => setLate(null)} />}
    </section>
  )
}
