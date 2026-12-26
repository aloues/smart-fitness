import { Link, useNavigate, useParams } from 'react-router'
import { useKept } from '../../lib/useKept'
import { CalendarPlus, ChevronRight, Pencil, Play } from 'lucide-react'
import { BodyMap } from '../../components/BodyMap'
import { db } from '../../data/db'
import { activeSession, finishedSessions, startSession } from '../../data/training'
import { setsByMuscle } from '../../domain/progress'
import { toHHMM } from '../../domain/schedule'
import { localDate, longDate } from '../../lib/dates'
import { ExerciseSteps } from './ExerciseSteps'
import { facts, lastWeights, minutes } from './facts'
import { DAYS } from './Program'

/** La rutina antes de empezarla: qué se hace, en qué orden, qué trabaja y qué días toca. */
export function RoutineView() {
  const { id } = useParams()
  const navigate = useNavigate()
  const today = localDate()
  const data = useKept('rutina', async () => {
    const [r, active, done, exercises, events] = await Promise.all([db.routines.get(id!), activeSession(), finishedSessions(), db.exercises.toArray(), db.events.toArray()])
    return { r, active, done, byId: new Map(exercises.map((e) => [e.id, e])), events: events.filter((e) => e.routineId === id && (e.weekdays.length ? !e.until || e.until >= today : e.startDate >= today)) }
  }, [id, today])
  if (!data) return <p className="muted" data-carga>Cargando…</p>
  const { r, active, done, byId, events } = data
  if (!r)
    return (
      <p className="notice">
        Esa rutina ya no existe. <Link to="/entrenar">Ir a Entrenar</Link>
      </p>
    )
  // Lo que se ve puede ser lo recordado: se empieza con la rutina como está guardada ahora.
  const start = async () => {
    const now = await db.routines.get(r.id)
    if (!now) return
    await startSession(now)
    navigate('/entrenar/sesion')
  }
  const last = done.find((s) => s.routineId === r.id)
  // Las series previstas, contadas como si ya estuvieran hechas, dan el mismo mapa que el resumen.
  const planned = r.items.map((i) => ({ exerciseId: i.exerciseId, workSets: Array.from({ length: i.sets }, () => ({ type: 'efectiva' as const, weightKg: null, reps: i.repMin, rir: null, completedAt: today })) }))
  const muscles = setsByMuscle([{ items: planned }], (x) => byId.get(x))
  const end = toHHMM(Math.min(1439, 18 * 60 + 30 + minutes(r, last)))

  return (
    <>
      <header className="page-head junto">
        <div>
          <h1 className="ancho">{r.name}</h1>
          <p className="muted">{facts(r, last)}</p>
        </div>
        <Link className="btn" to={`/entrenar/rutina/${r.id}/editar`} aria-label={`Editar ${r.name}`}>
          <Pencil size={18} aria-hidden /> Editar
        </Link>
      </header>
      {active ? (
        <Link className="btn primary block" to="/entrenar/sesion">
          Continuar {active.name}
        </Link>
      ) : (
        <button className="btn primary block" onClick={() => void start()} aria-label={`Iniciar ${r.name}`}>
          <Play size={20} fill="currentColor" aria-hidden /> Empezar
        </button>
      )}

      <section className="grupo" aria-label="Ejercicios en orden">
        <h2>En este orden</h2>
        <ExerciseSteps items={r.items} names={new Map([...byId].map(([k, e]) => [k, e.name]))} last={lastWeights(done)} />
      </section>

      <section className="card trabaja">
        <div>
          <h2>Qué trabaja</h2>
          <p className="cap">{muscles.filter((m) => m.direct).map((m) => m.muscle).join(', ').toLowerCase()}.</p>
        </div>
        <BodyMap sets={muscles} />
      </section>

      <section className="card" aria-label="Qué días toca">
        <h2>Qué días toca</h2>
        {events.length > 0 ? (
          <ul className="list">
            {events.map((e) => (
              <li key={e.id}>
                <Link className="list-row plano" to={`/agenda/evento/${e.id}`}>
                  <span>
                    <b className="cap dias">{e.weekdays.length ? [...e.weekdays].sort().map((d) => DAYS[d].toLowerCase()).join(', ') : longDate(e.startDate)}</b>
                    {!e.allDay && <span className="muted"> a las {e.start}</span>}
                  </span>
                  <ChevronRight size={20} aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No está en tu agenda. Si le pones día, Hoy te la recuerda y Entrenar te la propone.</p>
        )}
        <Link className="btn" to={`/agenda/evento/nuevo?rutina=${r.id}&titulo=${encodeURIComponent(r.name)}&inicio=18:30&fin=${end}`}>
          <CalendarPlus size={18} aria-hidden /> {events.length ? 'Añadir otro día' : 'Ponerla en mi agenda'}
        </Link>
      </section>

      {last && (
        <Link className="btn block" to={`/entrenar/resumen/${last.id}`}>
          Ver cómo fue la última vez
        </Link>
      )}
    </>
  )
}
