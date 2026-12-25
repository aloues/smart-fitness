import { Link } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { Eye } from 'lucide-react'
import { ExerciseMove } from '../../components/ExerciseArt'
import { Sheet } from '../../components/Sheet'
import { db } from '../../data/db'
import { HOWTO } from '../../data/howto'
import { NoteField } from './NoteField'

/** Cómo se hace y en qué fijarse. Un ejercicio propio no trae indicaciones: no se inventan. */
export function HowTo({ id }: { id: string }) {
  const how = HOWTO[id.slice(3)]
  return how ? (
    <section className="card" aria-label="Cómo se hace">
      <p>{how[0]}</p>
      <p className="ojo">
        <Eye size={20} aria-hidden /> {how[1]}
      </p>
    </section>
  ) : null
}

/** La técnica sin salir de donde se está. Al elegir ejercicio no ofrece el historial: irse perdería la rutina a medio editar. */
export function HowToSheet({ id, name, picking, onClose }: { id: string; name: string; picking?: boolean; onClose: () => void }) {
  const ex = useLiveQuery(() => db.exercises.get(id), [id])
  return (
    <Sheet title={name} onClose={onClose}>
      {() => (
        <div className="pila como">
          {ex && (
            <p className="muted">
              {ex.muscle}
              {!!ex.secondary?.length && `, con apoyo de ${new Intl.ListFormat('es').format(ex.secondary).toLowerCase()}`}. {ex.equipment}
              {ex.perSide && ', un lado a la vez'}.
            </p>
          )}
          <ExerciseMove id={id} name={name} />
          {HOWTO[id.slice(3)] ? <HowTo id={id} /> : <p className="muted">Este ejercicio lo creaste tú: no tiene dibujo ni indicaciones. Anota aquí lo que quieras recordar.</p>}
          <NoteField id={id} />
          {!picking && (
            <Link className="btn block" to={`/entrenar/ejercicio/${id}`}>
              Ver historial y récords
            </Link>
          )}
        </div>
      )}
    </Sheet>
  )
}
