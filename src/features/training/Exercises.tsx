import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { Eye } from 'lucide-react'
import { BodyMap } from '../../components/BodyMap'
import { TrendChart } from '../../components/Charts'
import { ExerciseMove } from '../../components/ExerciseArt'
import { db, prefs } from '../../data/db'
import { HOWTO } from '../../data/howto'
import { finishedSessions } from '../../data/training'
import { bestE1rm, itemTonnage, repRecords, type WorkSet } from '../../domain/training'
import { longDate } from '../../lib/dates'
import { ExerciseFinder } from './ExerciseFinder'
import { NewExercise } from './ExercisePicker'
import { NoteField } from './NoteField'

const kg = (n: number | null) => (n == null ? '—' : `${(Math.round(n * 10) / 10).toLocaleString('es-PE')} kg`)

/** Biblioteca: cada ejercicio abre su ficha, con el dibujo, cómo se hace y su historial. */
export function ExerciseLibrary() {
  const navigate = useNavigate()
  const [creating, setCreating] = useState<string | null>(null)
  return (
    <>
      {creating != null && <NewExercise initialName={creating} onCreated={(e) => navigate(`/entrenar/ejercicio/${e.id}`)} onCancel={() => setCreating(null)} />}
      {/* Sigue montado: al cancelar se vuelve a la misma búsqueda. */}
      <div style={{ display: creating == null ? 'contents' : 'none' }}>
        <header className="page-head">
          <h1>Ejercicios</h1>
          <Link className="btn" to="/entrenar">
            Volver
          </Link>
        </header>
        <ExerciseFinder onCreate={setCreating} />
      </div>
    </>
  )
}

const METRICS = { peso: 'Peso', max: 'Máximo', kilos: 'Kilos movidos' } as const
type Row = { date: string; sets: WorkSet[]; perSide?: boolean }

/** Cómo va el ejercicio, una medida a la vez. Con ayuda de máquina solo tiene sentido el peso (la ayuda). */
function Trend({ rows, assist }: { rows: Row[]; assist?: boolean }) {
  const [metric, setMetric] = useState<keyof typeof METRICS>('peso')
  const best = assist ? Math.min : Math.max
  const value = (r: Row) => {
    const weights = r.sets.filter((w) => w.type !== 'calentamiento').flatMap((w) => w.weightKg ?? [])
    return metric === 'kilos' ? itemTonnage({ workSets: r.sets, perSide: r.perSide }) : metric === 'max' ? bestE1rm(r.sets) : weights.length ? best(...weights) : null
  }
  // Un punto por día; las sesiones llegan de la más reciente a la más antigua.
  const byDay = new Map<string, number>()
  for (const r of rows) {
    const v = value(r)
    const was = byDay.get(r.date)
    if (v != null) byDay.set(r.date, was == null ? v : best(was, v))
  }
  const points = [...byDay].map(([date, v]) => ({ date, value: v })).reverse().slice(-30)
  if (rows.length < 2) return null
  return (
    <section className="card">
      <h2>Tu avance</h2>
      {!assist && (
        <div className="segmented" role="group" aria-label="Medida">
          {(Object.keys(METRICS) as (keyof typeof METRICS)[]).map((m) => (
            <button key={m} aria-pressed={metric === m} onClick={() => setMetric(m)}>
              {METRICS[m]}
            </button>
          ))}
        </div>
      )}
      {points.length < 2 ? <p className="muted">Faltan datos para dibujar esta medida.</p> : <TrendChart label={assist ? 'Ayuda' : METRICS[metric]} unit="kg" points={points} />}
    </section>
  )
}

/** Historial de un ejercicio: por sesión, series hechas, tonelaje y mejor e1RM estimado. */
export function ExerciseHistory() {
  const { id } = useParams()
  const data = useLiveQuery(async () => {
    const [ex, sessions, pref] = await Promise.all([db.exercises.get(id!), finishedSessions(), prefs.get('prefs')])
    const rows = sessions.flatMap((s) => {
      const item = s.items.find((i) => i.exerciseId === id)
      const sets = item?.workSets.filter((w) => w.completedAt) ?? []
      return sets.length ? [{ id: s.id, date: s.localDate, sets, perSide: item?.perSide }] : []
    })
    return { ex, rows, note: pref?.notes?.[id!] }
  }, [id])

  if (!data) return <p className="muted" data-carga>Cargando…</p>
  if (!data.ex) return <p className="notice">Ejercicio no encontrado.</p>
  const { ex, rows } = data
  const how = HOWTO[ex.id.slice(3)]
  const work = rows.flatMap((r) => r.sets).filter((w) => w.type !== 'calentamiento')
  const best = work.reduce<number | null>((m, w) => (w.weightKg != null && (m == null || (ex.assist ? w.weightKg < m : w.weightKg > m)) ? w.weightKg : m), null)
  const lastWork = rows[0]?.sets.filter((w) => w.type !== 'calentamiento') ?? []

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="ancho">{ex.name}</h1>
          <p className="muted">
            {ex.muscle}, {ex.equipment.toLowerCase()}
            {ex.perSide && ', un lado a la vez'}
          </p>
        </div>
      </header>

      <ExerciseMove id={ex.id} name={ex.name} />

      {how && (
        <section className="card" aria-label="Cómo se hace">
          <p>{how[0]}</p>
          <p className="ojo">
            <Eye size={20} aria-hidden /> {how[1]}
          </p>
        </section>
      )}

      <section className="card">
        <NoteField key={data.note} id={ex.id} note={data.note} />
      </section>

      <section className="card trabaja">
        <div>
          <h2>Qué trabaja</h2>
          <p>
            <b>{ex.muscle}</b>
            {!!ex.secondary?.length && `, con apoyo de ${ex.secondary.join(', ').toLowerCase()}`}.
          </p>
          <p className="muted small">
            El peso sube de {ex.incrementKg.toLocaleString('es-PE')} en {ex.incrementKg.toLocaleString('es-PE')} kg.
            {ex.assist && ' El peso es la ayuda de la máquina: menos es mejor, por eso no hay máximo estimado ni kilos movidos.'}
          </p>
        </div>
        {/* Principal al máximo y apoyo a media intensidad: aquí el tono indica el papel del músculo, no series hechas. */}
        <BodyMap sets={[{ muscle: ex.muscle, direct: 20, support: 0 }, ...(ex.secondary ?? []).map((muscle) => ({ muscle, direct: 5, support: 0 }))]} />
      </section>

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
              <span className="muted small">Máximo estimado</span>
              <strong className="num">{kg(ex.assist ? null : bestE1rm(work))}</strong>
            </div>
          </section>

          <Trend rows={rows} assist={ex.assist} />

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
            <ul className="list holgada">
              {rows.map((r) => (
                <li key={r.id}>
                  <Link className="ses-fila" to={`/entrenar/resumen/${r.id}`}>
                    <b className="cap">{longDate(r.date)}</b>
                    {!ex.assist && <span className="num small muted">{kg(itemTonnage({ workSets: r.sets, perSide: r.perSide }))} movidos</span>}
                    <span className="num">
                      {r.sets.map((w, i) => (
                        <span key={i} className={w.type === 'calentamiento' ? 'muted' : undefined}>
                          {w.weightKg ?? '—'}×{w.reps ?? '—'}
                          {i < r.sets.length - 1 ? ', ' : ''}
                        </span>
                      ))}
                    </span>
                    {!ex.assist && <span className="num small muted">máx. est. {kg(bestE1rm(r.sets))}</span>}
                  </Link>
                </li>
              ))}
            </ul>
            <p className="muted small">Los kilos movidos no cuentan el calentamiento. El máximo es una estimación (fórmula de Epley), no un récord real.</p>
          </section>
        </>
      )}
    </>
  )
}
