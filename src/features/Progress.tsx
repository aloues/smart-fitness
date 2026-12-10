import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Trash2 } from 'lucide-react'
import { BarChart, TrendChart } from '../components/Charts'
import { db } from '../data/db'
import { finishedSessions } from '../data/training'
import { attendance, dailyAverage, movingAvg, setsByMuscle, weekly, weekStart } from '../domain/progress'
import { localDate, longDate, shiftDate } from '../lib/dates'
import { parseNum } from '../lib/parseNum'

const r = (n: number | null) => (n == null ? '—' : Math.round(n).toLocaleString('es-PE'))
const short = (date: string) => `${+date.slice(8)}/${+date.slice(5, 7)}`

export function Progress() {
  const today = localDate()
  const last7 = Array.from({ length: 7 }, (_, i) => shiftDate(today, i - 6))
  const data = useLiveQuery(async () => {
    const [metrics, sessions, items, exercises, goal] = await Promise.all([
      db.bodyMetrics.orderBy('localDate').toArray(),
      finishedSessions(),
      db.mealItems.where('localDate').between(last7[0], today, true, true).toArray(),
      db.exercises.toArray(),
      db.goals.where('validFrom').belowOrEqual(today).last(),
    ])
    const muscle = new Map(exercises.map((e) => [e.id, e.muscle]))
    const thisWeek = sessions.filter((s) => weekStart(s.localDate) === weekStart(today))
    return {
      metrics,
      weeks: weekly(sessions, today, 8),
      grid: attendance(sessions.map((s) => s.localDate), today, 12),
      muscles: setsByMuscle(thisWeek, (id) => muscle.get(id)),
      nutrition: dailyAverage(items, last7),
      goal,
    }
  })
  const [table, setTable] = useState(false)

  if (!data) return <p className="muted">Cargando…</p>
  const weights = data.metrics.filter((m) => m.weightKg != null).map((m) => ({ date: m.localDate, value: m.weightKg! }))
  const { nutrition, goal } = data

  return (
    <>
      <header className="page-head">
        <h1>Progreso</h1>
      </header>

      <section className="card">
        <h2>Peso corporal</h2>
        <MetricForm today={today} />
        {weights.length < 2 ? (
          <p className="muted small">Registra al menos dos días para ver la tendencia.</p>
        ) : (
          <TrendChart label="Peso corporal" unit="kg" points={weights.slice(-60)} trend={movingAvg(weights).slice(-60)} />
        )}
        {data.metrics.length > 0 && (
          <>
            <button className="btn ghost" onClick={() => setTable(!table)} aria-expanded={table}>
              {table ? 'Ocultar tabla' : 'Ver tabla'}
            </button>
            {table && (
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Fecha</th>
                    <th scope="col">Peso</th>
                    <th scope="col">Cintura</th>
                    <th scope="col">
                      <span className="sr-only">Acciones</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {[...data.metrics].reverse().map((m) => (
                    <tr key={m.id}>
                      <td className="cap">{longDate(m.localDate)}</td>
                      <td className="num">{m.weightKg ?? '—'} kg</td>
                      <td className="num">{m.waistCm ?? '—'} cm</td>
                      <td>
                        <button className="icon-btn" onClick={() => db.bodyMetrics.delete(m.id)} aria-label={`Eliminar registro del ${short(m.localDate)}`}>
                          <Trash2 size={16} aria-hidden />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </section>

      <section className="card">
        <h2>Nutrición · últimos 7 días</h2>
        {nutrition.loggedDays === 0 ? (
          <p className="muted">Sin registros esta semana.</p>
        ) : (
          <>
            <div className="stats">
              <div>
                <span className="muted small">Energía / día</span>
                <strong className="num">{r(nutrition.kcal)} kcal</strong>
                {goal?.kcal ? <span className="muted small">meta {r(goal.kcal)}</span> : null}
              </div>
              <div>
                <span className="muted small">Proteína / día</span>
                <strong className="num">{r(nutrition.protein_g)} g</strong>
                {goal?.protein_g ? <span className="muted small">meta {r(goal.protein_g)}</span> : null}
              </div>
              <div>
                <span className="muted small">Días registrados</span>
                <strong className="num">{nutrition.loggedDays} / 7</strong>
              </div>
            </div>
            <p className="muted small">El promedio solo cuenta días con registros: un día sin registrar no se toma como 0 kcal.</p>
          </>
        )}
      </section>

      <section className="card">
        <h2>Entrenamiento · tonelaje por semana</h2>
        {data.weeks.every((w) => w.sessions === 0) ? (
          <p className="muted">Termina una sesión para ver tu volumen semanal.</p>
        ) : (
          <>
            <BarChart label="Tonelaje por semana" unit="kg" bars={data.weeks.map((w) => ({ key: w.week, label: short(w.week), value: w.tonnage }))} />
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Semana del</th>
                  <th scope="col">Sesiones</th>
                  <th scope="col">Tonelaje</th>
                </tr>
              </thead>
              <tbody>
                {[...data.weeks].reverse().slice(0, 4).map((w) => (
                  <tr key={w.week}>
                    <td>{short(w.week)}</td>
                    <td className="num">{w.sessions}</td>
                    <td className="num">{r(w.tonnage)} kg</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>

      <Attendance grid={data.grid} />

      <section className="card">
        <h2>Series efectivas por músculo · esta semana</h2>
        {data.muscles.length === 0 ? (
          <p className="muted">Sin series esta semana.</p>
        ) : (
          <ul className="list">
            {data.muscles.map(([m, n]) => (
              <li key={m} className="list-row">
                <span>{m}</span>
                <span className="num">{n} series</span>
              </li>
            ))}
          </ul>
        )}
        <p className="muted small">Cuenta solo el músculo principal de cada ejercicio. Es una referencia, no una medida de activación.</p>
      </section>
    </>
  )
}

function MetricForm({ today }: { today: string }) {
  const [date, setDate] = useState(today)
  const [kg, setKg] = useState('')
  const [waist, setWaist] = useState('')
  const [w, c] = [parseNum(kg), parseNum(waist)]
  const badW = Number.isNaN(w) || (w != null && (w < 20 || w > 400))
  const badC = Number.isNaN(c) || (c != null && (c < 30 || c > 250))
  const valid = (w != null || c != null) && !badW && !badC

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    await db.bodyMetrics.add({ id: crypto.randomUUID(), localDate: date, weightKg: w, waistCm: c, recordedAt: new Date().toISOString() })
    setKg('')
    setWaist('')
  }

  return (
    <form onSubmit={save} className="metric-form">
      <label className="field">
        Fecha
        <input type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </label>
      <label className="field">
        Peso (kg)
        <input inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} aria-invalid={badW} />
      </label>
      <label className="field">
        Cintura (cm)
        <input inputMode="decimal" value={waist} onChange={(e) => setWaist(e.target.value)} aria-invalid={badC} />
      </label>
      <button className="btn primary" disabled={!valid}>
        Guardar
      </button>
      {(badW || badC) && <p className="error">Revisa los valores: peso entre 20 y 400 kg, cintura entre 30 y 250 cm.</p>}
    </form>
  )
}

function Attendance({ grid }: { grid: { date: string; count: number | null }[][] }) {
  const days = grid.flat().filter((c) => c.count)
  return (
    <section className="card">
      <h2>Asistencia · 12 semanas</h2>
      <p className="muted small">
        {days.length} {days.length === 1 ? 'día' : 'días'} con entrenamiento. Cada columna es una semana (lunes arriba).
      </p>
      <div className="heat" role="img" aria-label={`${days.length} días entrenados en las últimas 12 semanas`}>
        {grid.map((week) => (
          <div key={week[0].date} className="heat-col">
            {week.map((c) => (
              <span key={c.date} className={c.count == null ? 'cell future' : c.count ? 'cell on' : 'cell'} title={c.count == null ? undefined : `${short(c.date)}: ${c.count ? `${c.count} sesión${c.count > 1 ? 'es' : ''}` : 'sin sesión'}`} />
            ))}
          </div>
        ))}
      </div>
      <div className="legend small" aria-hidden>
        <span>
          <i className="cell on" /> Entrenaste
        </span>
        <span>
          <i className="cell" /> Sin sesión
        </span>
      </div>
    </section>
  )
}
