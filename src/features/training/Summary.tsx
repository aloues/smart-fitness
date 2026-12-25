import { Link, useNavigate, useParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, Pencil, Trash2 } from 'lucide-react'
import { BodyMap, MuscleList } from '../../components/BodyMap'
import { ExerciseThumb } from '../../components/ExerciseArt'
import { fmt } from '../../components/Plate'
import { db } from '../../data/db'
import { toast } from '../../components/Toast'
import { finishedSessions, reopenSession } from '../../data/training'
import { setsByMuscle } from '../../domain/progress'
import { movedKg, sessionRecords } from '../../domain/training'
import { localDate, longDate } from '../../lib/dates'
import { AfterWorkout } from './AfterWorkout'
import { removeSession } from './removeSession'
import { Share } from './Share'

/** Lo que dejó una sesión terminada: cifras, marcas superadas y el detalle por ejercicio. */
export function Summary() {
  const { id } = useParams()
  const navigate = useNavigate()
  const data = useLiveQuery(async () => {
    const s = (await db.sessions.get(id!)) ?? null
    const byId = new Map((await db.exercises.toArray()).map((e) => [e.id, e]))
    return { s, muscles: s ? setsByMuscle([s], (x) => byId.get(x)) : [], before: (await finishedSessions()).filter((x) => s && x.startedAt < s.startedAt) }
  }, [id])
  if (!data) return <p className="muted" data-carga>Cargando…</p>
  const { s, before, muscles } = data
  if (!s)
    return (
      <p className="notice">
        Esa sesión no existe. <Link to="/entrenar">Ir a Entrenar</Link>
      </p>
    )
  const sets = s.items.flatMap((i) => i.workSets)
  const done = sets.filter((w) => w.completedAt && w.type !== 'calentamiento')
  const records = sessionRecords(s.items, before.flatMap((b) => b.items))
  const moved = movedKg(s.items)
  const kilos = moved == null ? '—' : fmt(moved)
  // Cerrada después con la hora de su única serie, no se sabe cuánto duró.
  const min = s.endedAt ? Math.round((Date.parse(s.endedAt) - Date.parse(s.startedAt)) / 60000) || null : null
  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="ancho">{s.name}</h1>
          <p className="muted cap">{longDate(s.localDate)}</p>
        </div>
      </header>
      <dl className="card cifras">
        <div>
          <dt>minutos</dt>
          <dd className="ancho">{min ?? '—'}</dd>
        </div>
        <div>
          <dt>{done.length === 1 ? 'serie efectiva' : 'series efectivas'}</dt>
          <dd className="ancho">{done.length}</dd>
        </div>
        <div>
          <dt>kg movidos</dt>
          <dd className="ancho">{kilos}</dd>
        </div>
        <div>
          <dt>repeticiones</dt>
          <dd className="ancho">{fmt(done.reduce((a, w) => a + (w.reps ?? 0), 0))}</dd>
        </div>
      </dl>
      {records.length > 0 && (
        <section className="sigue" aria-label="Marcas superadas">
          <div>
            <span>{records.length === 1 ? 'Superaste una marca' : `Superaste ${records.length} marcas`}</span>
            {records.map((r) => (
              <p key={r.name} style={{ marginTop: 8 }}>
                <b>{r.name}</b>
                Máximo estimado: {fmt(r.now)} kg, antes {fmt(r.before)} kg
              </p>
            ))}
          </div>
        </section>
      )}
      {s.localDate === localDate() && <AfterWorkout today={s.localDate} />}
      {muscles.length > 0 && (
        <section className="card">
          <h2>Músculos trabajados</h2>
          <BodyMap sets={muscles} />
          <MuscleList sets={muscles} />
        </section>
      )}
      <section className="card">
        <h2>Ejercicios</h2>
        <ul className="ejs plana">
          {s.items.map((i, n) => (
            <li key={n}>
              <Link className="ej" to={`/entrenar/ejercicio/${i.exerciseId}`}>
                <ExerciseThumb id={i.exerciseId} size={68} />
                <span>
                <b>{i.name}</b>
                <span className="muted small">
                  {i.workSets
                    .filter((w) => w.completedAt)
                    .map((w) => `${w.weightKg ?? '—'} × ${w.reps ?? '—'}${w.type === 'calentamiento' ? ' cal.' : ''}`)
                    .join(', ') || 'Sin series hechas'}
                </span>
                </span>
                <ChevronRight size={20} aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <div className="grid2">
        <Share
          card={{
            title: s.name,
            date: longDate(s.localDate).replace(/^./, (x) => x.toUpperCase()),
            stats: [
              { value: min == null ? '—' : String(min), label: 'minutos' },
              { value: String(done.length), label: done.length === 1 ? 'serie' : 'series' },
              { value: kilos, label: 'kg movidos' },
            ],
            record: records[0] && `${records[0].name}: nuevo máximo estimado, ${fmt(records[0].now)} kg`,
            muscles,
          }}
        />
        <Link className="btn primary" to="/entrenar">
          Listo
        </Link>
        <button className="btn" onClick={async () => ((await reopenSession(s.id)) ? navigate('/entrenar/sesion') : toast('Primero termina el entreno que tienes en curso.'))}>
          <Pencil size={18} aria-hidden /> Corregir
        </button>
        <button className="btn danger" onClick={() => (navigate('/entrenar', { replace: true }), void removeSession(s))}>
          <Trash2 size={18} aria-hidden /> Borrar
        </button>
      </div>
    </>
  )
}
