import { Link, useNavigate } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Plus } from 'lucide-react'
import { toast } from '../../components/Toast'
import { db } from '../../data/db'
import { addProgram, myProgram, PROGRAM } from '../../data/programs'
import { estimateMin } from '../../domain/training'
import { ExerciseSteps } from './ExerciseSteps'

export const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']

export function Program() {
  const navigate = useNavigate()
  const data = useLiveQuery(async () => {
    const [mine, exercises] = await Promise.all([myProgram(), db.exercises.toArray()])
    return { mine, names: new Map(exercises.map((e) => [e.id, e.name])) }
  }, [])
  if (!data) return <p className="muted" data-carga>Cargando…</p>
  const { mine, names } = data
  const missing = PROGRAM.filter((p) => !mine.has(p.id)).map((p) => p.id)

  const add = async (ids: string[]) => {
    const added = await addProgram(ids)
    if (added.length) toast(added.length === 1 ? `Añadida: ${PROGRAM.find((p) => p.id === ids[0])!.name}` : `${added.length} rutinas añadidas`, () => db.routines.bulkDelete(added))
    if (ids.length === missing.length) navigate('/entrenar') // ahí se elige el día de cada una
  }
  return (
    <>
      <header className="page-head">
        <h1>Rutinas listas</h1>
      </header>
      <p>
        Cinco días a la semana, terminando cada serie con 2 repeticiones en reserva. Al añadirlas eliges qué día va cada una; después cambias lo que quieras.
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
          <ExerciseSteps items={p.items} names={names} />
          <p className="muted small">{p.why}</p>
        </section>
      ))}
      <p className="muted small">Es una guía general. Si algo te duele, cambia ese ejercicio o consulta a un profesional.</p>
    </>
  )
}
