import { useState } from 'react'
import { Link } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarPlus, Check, Plus } from 'lucide-react'
import { ExerciseThumb } from '../../components/ExerciseArt'
import { fmt } from '../../components/Plate'
import { toast } from '../../components/Toast'
import { db } from '../../data/db'
import { addProgram, PROGRAM, scheduledProgram, scheduleProgram } from '../../data/programs'
import { estimateMin } from '../../domain/training'

const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']

export function Program() {
  const [start, setStart] = useState('18:30')
  const data = useLiveQuery(async () => {
    const [mine, scheduled, exercises] = await Promise.all([db.routines.bulkGet(PROGRAM.map((p) => p.id)), scheduledProgram(), db.exercises.toArray()])
    return { mine: new Set(mine.flatMap((r) => r?.id ?? [])), scheduled: new Set(scheduled.map((e) => e.routineId)), names: new Map(exercises.map((e) => [e.id, e.name])) }
  }, [])
  if (!data) return <p className="muted" data-carga>Cargando…</p>
  const { mine, scheduled, names } = data
  const missing = PROGRAM.filter((p) => !mine.has(p.id)).map((p) => p.id)
  const toSchedule = PROGRAM.filter((p) => mine.has(p.id) && !scheduled.has(p.id)).length

  const add = async (ids: string[]) => {
    const added = await addProgram(ids)
    if (added.length) toast(added.length === 1 ? `Añadida: ${PROGRAM.find((p) => p.id === added[0])!.name}` : `${added.length} rutinas añadidas`, () => db.routines.bulkDelete(added))
  }
  const schedule = async () => {
    const added = await scheduleProgram(start)
    if (added.length) toast(added.length === 1 ? '1 entreno por semana en tu agenda' : `${added.length} entrenos por semana en tu agenda`, () => db.events.bulkDelete(added))
  }

  return (
    <>
      <header className="page-head">
        <h1>Rutinas listas</h1>
      </header>
      <p>
        Cinco días a la semana, terminando cada serie con 2 repeticiones en reserva. Se copian a tus rutinas y ahí las cambias como quieras.
      </p>
      {missing.length > 0 ? (
        <button className="btn primary block" onClick={() => void add(missing)}>
          <Plus size={20} aria-hidden /> {missing.length === PROGRAM.length ? 'Añadir las 5 rutinas' : missing.length === 1 ? 'Añadir la que falta' : `Añadir las ${missing.length} que faltan`}
        </button>
      ) : (
        <Link className="btn primary block" to="/entrenar">
          Ir a entrenar
        </Link>
      )}

      {toSchedule > 0 && (
        <section className="card" aria-label="Agenda">
          <h2>Ponerlas en tu agenda</h2>
          <p className="muted small">Cada rutina en su día, todas las semanas. Luego puedes mover o quitar cualquiera desde la agenda.</p>
          <form
            className="inline-edit alto"
            onSubmit={(e) => {
              e.preventDefault()
              void schedule()
            }}
          >
            <label className="field">
              Hora de inicio
              <input type="time" required max="22:00" value={start} onChange={(e) => setStart(e.target.value)} />
            </label>
            <button className="btn">
              <CalendarPlus size={18} aria-hidden /> Añadir a la agenda
            </button>
          </form>
        </section>
      )}

      {PROGRAM.map((p) => (
        <section key={p.id} className="card" aria-label={p.name}>
          <div className="list-row">
            <div>
              <h2>{p.name}</h2>
              <p className="muted small">
                {DAYS[p.weekday]}, unos {estimateMin(p.items)} min
              </p>
            </div>
            {mine.has(p.id) ? (
              <span className="muted small ya">
                <Check size={16} aria-hidden /> Ya la tienes
              </span>
            ) : (
              <button className="btn" onClick={() => void add([p.id])} aria-label={`Añadir ${p.name}`}>
                Añadir
              </button>
            )}
          </div>
          <ul className="ejs">
            {p.items.map((i) => (
              <li key={i.exerciseId}>
                <Link className="ej" to={`/entrenar/ejercicio/${i.exerciseId}`}>
                  <ExerciseThumb id={i.exerciseId} size={62} />
                  <span>
                    <b>{names.get(i.exerciseId)}</b>
                    <span className="muted small">
                      {i.sets} × {i.repMin} a {i.repMax}
                      {i.weightKg != null && `, empezando con ${fmt(i.weightKg)}\u00a0kg`}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="muted small">{p.why}</p>
        </section>
      ))}
      <p className="muted small">Es una guía general. Si algo te duele, cambia ese ejercicio o consulta a un profesional.</p>
    </>
  )
}
