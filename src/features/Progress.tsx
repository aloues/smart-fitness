import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { Camera, Trash2 } from 'lucide-react'
import { BodyMap, MuscleList } from '../components/BodyMap'
import { BarChart, TrendChart } from '../components/Charts'
import { checkIns, db, type Goal } from '../data/db'
import { finishedSessions } from '../data/training'
import { checkIn, type CheckIn } from '../domain/checkin'
import { attendance, dailyAverage, movingAvg, setsByMuscle, weekly, weekStart } from '../domain/progress'
import { WeekMacros } from '../components/WeekMacros'
import { toast } from '../components/Toast'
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
    const byId = new Map(exercises.map((e) => [e.id, e]))
    const musclesIn = (days: number) => setsByMuscle(sessions.filter((s) => s.localDate > shiftDate(today, -days) && s.localDate <= today), (id) => byId.get(id))
    return {
      metrics,
      weeks: weekly(sessions, today, 8),
      grid: attendance(sessions.map((s) => s.localDate), today, 12),
      muscles: { 7: musclesIn(7), 28: musclesIn(28) },
      items,
      nutrition: dailyAverage(items, last7),
      goal,
    }
  })
  const [table, setTable] = useState(false)
  const [days, setDays] = useState<7 | 28>(7)

  if (!data) return <p className="muted" data-carga>Cargando…</p>
  const weights = data.metrics.filter((m) => m.weightKg != null).map((m) => ({ date: m.localDate, value: m.weightKg! }))
  const { nutrition, goal } = data

  return (
    <>
      <header className="page-head">
        <h1>Progreso</h1>
      </header>

      <WeeklyReview today={today} />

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
                        <button className="icon-btn" onClick={() => void db.bodyMetrics.delete(m.id).then(() => toast('Medida borrada', () => db.bodyMetrics.put(m)))} aria-label={`Eliminar registro del ${short(m.localDate)}`}>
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

      <Link className="btn block" to="/progreso/fotos">
        <Camera size={18} aria-hidden /> Fotos de progreso
      </Link>

      <section className="card">
        <h2>Nutrición en los últimos 7 días</h2>
        {nutrition.loggedDays === 0 ? (
          <p className="muted">Sin registros esta semana.</p>
        ) : (
          <>
            <WeekMacros dates={last7} items={data.items} goal={goal?.kcal} />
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
        <h2>Kilos movidos por semana</h2>
        {data.weeks.every((w) => w.sessions === 0) ? (
          <p className="muted">Termina una sesión para ver tu volumen semanal.</p>
        ) : (
          <>
            <BarChart label="Tonelaje por semana" unit="kg" bars={data.weeks.map((w) => ({ key: w.week, label: short(w.week), value: w.tonnage }))} />
            <details>
              <summary>Ver las últimas 4 semanas en números</summary>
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
            </details>
          </>
        )}
      </section>

      <Attendance grid={data.grid} />

      <section className="card">
        <h2>Músculos trabajados</h2>
        <div className="segmented" role="group" aria-label="Periodo">
          <button aria-pressed={days === 7} onClick={() => setDays(7)}>
            7 días
          </button>
          <button aria-pressed={days === 28} onClick={() => setDays(28)}>
            4 semanas
          </button>
        </div>
        <BodyMap sets={data.muscles[days]} weeks={days / 7} />
        <div className="escala small" aria-hidden>
          {['0', '1–4', '5–9', '10–19', '20+'].map((t, n) => (
            <span key={t}>
              <i className={`n${n}`} /> {t}
            </span>
          ))}
        </div>
        <p className="muted small">Series por semana. Las de apoyo valen la mitad en el color. Es una guía para repartir tu volumen, no mide activación ni recuperación.</p>
        {data.muscles[days].length === 0 ? <p className="muted">Sin series en este periodo.</p> : <MuscleList sets={data.muscles[days]} />}
      </section>
    </>
  )
}

const FIELDS = ['kcal', 'protein_g', 'carbs_g', 'fat_g', 'water_ml'] as const
const TITLE: Record<CheckIn['kind'], string> = { 'faltan-datos': 'Todavía no hay datos suficientes', 'en-rumbo': 'Vas en rumbo', 'seguir-meta': 'Primero, cumple tu meta', 'revisar-registro': 'Revisa lo que registras', ajuste: 'Te proponemos un ajuste' }

/** Compara el peso de las dos últimas semanas con el objetivo. Propone; la meta solo cambia si la persona acepta. */
function WeeklyReview({ today }: { today: string }) {
  const id = `revision-${weekStart(today)}` as const
  const data = useLiveQuery(async () => {
    const profile = await db.profile.get('me')
    if (!profile) return null
    const since = shiftDate(today, -14)
    const [metrics, meals, goal, answer] = await Promise.all([
      db.bodyMetrics.where('localDate').between(since, today, true, true).toArray(),
      db.mealItems.where('localDate').between(since, today, true, true).toArray(),
      db.goals.where('validFrom').belowOrEqual(today).last(),
      checkIns.get(id),
    ])
    const days = new Map<string, number | null>()
    // Un día con algún alimento sin energía conocida no sirve para el promedio.
    for (const m of meals) {
      const so = days.get(m.localDate)
      days.set(m.localDate, so === null || m.kcal == null ? null : (so ?? 0) + m.kcal)
    }
    const result = checkIn({
      today,
      profile,
      goalKcal: goal?.kcal,
      goalFrom: goal?.validFrom,
      weights: metrics.flatMap((m) => (m.weightKg == null ? [] : [{ date: m.localDate, kg: m.weightKg }])),
      kcalByDay: [...days].flatMap(([date, kcal]) => (kcal == null ? [] : [{ date, kcal }])),
    })
    return { goal, answer, result }
  }, [today, id])

  async function decide(r: Extract<CheckIn, { kind: 'ajuste' }>, goal: Goal, accepted: boolean) {
    const at = new Date().toISOString()
    const mine: Goal = { ...goal, validFrom: today, kcal: r.kcal, carbs_g: goal.carbs_g == null ? null : Math.max(0, Math.round(goal.carbs_g + r.delta / 4)) }
    const before = await db.transaction('rw', db.goals, db.profile, async () => {
      const old = await db.goals.get(today)
      if (accepted) await db.goals.put(mine)
      await checkIns.put({ id, accepted, delta: accepted ? r.delta : 0, pct: r.pct, at })
      return old
    })
    toast(accepted ? `Meta nueva: ${r.kcal} kcal` : 'Tu meta sigue igual', () =>
      db.transaction('rw', db.goals, db.profile, async () => {
        // Solo se deshace lo de esta acción: si la meta se cambió después, esa manda.
        if ((await checkIns.get(id))?.at !== at) return
        const now = await db.goals.get(today)
        if (accepted && now && FIELDS.every((k) => now[k] === mine[k])) await (before ? db.goals.put(before) : db.goals.delete(today))
        await checkIns.delete(id)
      }),
    )
  }

  if (!data) return null
  const { result, goal, answer } = data
  return (
    <section className="card" aria-label="Revisión semanal">
      <h2>Revisión semanal</h2>
      {answer ? (
        <p>{answer.accepted ? `Esta semana cambiaste tu meta en ${answer.delta > 0 ? '+' : '−'}${Math.abs(answer.delta)} kcal al día. La volvemos a mirar en 2 semanas.` : 'Esta semana decidiste mantener tu meta.'}</p>
      ) : (
        <>
          <p>
            <b>{TITLE[result.kind]}.</b> {result.kind === 'faltan-datos' ? result.need : result.why}
          </p>
          {result.kind === 'ajuste' && (
            <>
              <p className="num">
                {r(goal!.kcal)} → <b>{r(result.kcal)} kcal</b> al día. El cambio sale de los carbohidratos.
              </p>
              <div className="actions">
                <button className="btn ghost" onClick={() => void decide(result, goal!, false)}>
                  Mantener mi meta
                </button>
                <button className="btn primary" onClick={() => void decide(result, goal!, true)}>
                  Usar la meta nueva
                </button>
              </div>
            </>
          )}
        </>
      )}
    </section>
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
      <h2>Asistencia en 12 semanas</h2>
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
