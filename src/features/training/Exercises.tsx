import { Link, useParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../data/db'
import { finishedSessions } from '../../data/training'
import { bestE1rm, itemTonnage, repRecords } from '../../domain/training'
import { longDate } from '../../lib/dates'

const kg = (n: number | null) => (n == null ? '—' : `${(Math.round(n * 10) / 10).toLocaleString('es-PE')} kg`)

/** Biblioteca: cada ejercicio enlaza a su historial. */
export function ExerciseLibrary() {
  const all = useLiveQuery(() => db.exercises.orderBy('name').toArray())
  if (!all) return <p className="muted">Cargando…</p>
  const groups = [...new Set(all.map((e) => e.muscle))].sort()
  return (
    <>
      <header className="page-head">
        <h1>Ejercicios</h1>
        <p className="muted small">Toca uno para ver su historial. Para crear ejercicios propios, añádelos desde una rutina o sesión.</p>
      </header>
      {groups.map((g) => (
        <section key={g} className="card">
          <h2>{g}</h2>
          <ul className="list">
            {all
              .filter((e) => e.muscle === g)
              .map((e) => (
                <li key={e.id} className="list-row">
                  <Link to={`/entrenar/ejercicio/${e.id}`}>{e.name}</Link>
                  <span className="muted small">{e.equipment}</span>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </>
  )
}

/** Historial de un ejercicio: por sesión, series hechas, tonelaje y mejor e1RM estimado. */
export function ExerciseHistory() {
  const { id } = useParams()
  const data = useLiveQuery(async () => {
    const [ex, sessions] = await Promise.all([db.exercises.get(id!), finishedSessions()])
    const rows = sessions.flatMap((s) => {
      const item = s.items.find((i) => i.exerciseId === id)
      const sets = item?.workSets.filter((w) => w.completedAt) ?? []
      return sets.length ? [{ id: s.id, date: s.localDate, sets, perSide: item?.perSide }] : []
    })
    return { ex, rows }
  }, [id])

  if (!data) return <p className="muted">Cargando…</p>
  if (!data.ex) return <p className="notice">Ejercicio no encontrado.</p>
  const { ex, rows } = data
  const work = rows.flatMap((r) => r.sets).filter((w) => w.type !== 'calentamiento')
  const best = work.reduce<number | null>((m, w) => (w.weightKg != null && (m == null || (ex.assist ? w.weightKg < m : w.weightKg > m)) ? w.weightKg : m), null)
  const lastWork = rows[0]?.sets.filter((w) => w.type !== 'calentamiento') ?? []

  return (
    <>
      <header className="page-head">
        <h1>{ex.name}</h1>
        <p className="muted small">
          {ex.muscle}, {ex.equipment.toLowerCase()}, salto mínimo {ex.incrementKg} kg{ex.perSide && ', un lado a la vez'}
          {!!ex.secondary?.length && <>. Apoyo: {ex.secondary.join(', ').toLowerCase()}</>}
          {ex.assist && '. El peso es la ayuda de la máquina: menos es mejor, por eso no hay máximo estimado ni kilos movidos'}
        </p>
      </header>

      {rows.length === 0 ? (
        <p className="notice">Aún no hay series registradas de este ejercicio.</p>
      ) : (
        <>
          <section className="card stats">
            <div>
              <span className="muted small">Último peso</span>
              <strong className="num">{kg(lastWork.at(-1)?.weightKg ?? null)}</strong>
            </div>
            <div>
              <span className="muted small">{ex.assist ? 'Menor ayuda' : 'Mejor peso'}</span>
              <strong className="num">{kg(best)}</strong>
            </div>
            <div>
              <span className="muted small">Mejor e1RM (estimado)</span>
              <strong className="num">{kg(ex.assist ? null : bestE1rm(work))}</strong>
            </div>
          </section>

          {!ex.assist && <section className="card">
            <h2>Récords por repeticiones</h2>
            <ul className="list">
              {repRecords(work).map(([reps, w]) => (
                <li key={reps} className="list-row">
                  <span>{reps} {reps === 1 ? 'repetición' : 'repeticiones'}</span>
                  <strong className="num">{kg(w)}</strong>
                </li>
              ))}
            </ul>
          </section>}

          <section className="card">
            <h2>Sesiones</h2>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Fecha</th>
                  <th scope="col">Series</th>
                  <th scope="col">Tonelaje</th>
                  <th scope="col">e1RM</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="cap">{longDate(r.date)}</td>
                    <td className="num">
                      {r.sets.map((w, i) => (
                        <span key={i} className={w.type === 'calentamiento' ? 'muted' : undefined}>
                          {w.weightKg ?? '—'}×{w.reps ?? '—'}
                          {i < r.sets.length - 1 ? ', ' : ''}
                        </span>
                      ))}
                    </td>
                    <td className="num">{ex.assist ? '—' : kg(itemTonnage({ workSets: r.sets, perSide: r.perSide }))}</td>
                    <td className="num">{kg(ex.assist ? null : bestE1rm(r.sets))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="muted small">El tonelaje no incluye calentamientos. El e1RM es una estimación (Epley), no un máximo real.</p>
          </section>
        </>
      )}
    </>
  )
}
