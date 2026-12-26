import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useKept } from '../lib/useKept'
import { Link, useSearchParams } from 'react-router'
import { Camera, Trash2 } from 'lucide-react'
import { BodyMap, MuscleList, RecoveryMap } from '../components/BodyMap'
import { BarChart, TrendChart } from '../components/Charts'
import { checkIns, db, type Goal } from '../data/db'
import { occurrencesOn } from '../data/agenda'
import { finishedSessions } from '../data/training'
import { checkIn, realSpend, SPEND_DAYS, type CheckIn, type Spend } from '../domain/checkin'
import { estimateTdee } from '../domain/nutrition'
import type { Objective } from '../domain/plan'
import { attendance, dailyAverage, movingAvg, planVsDone, recovery, setsByMuscle, weekly, weekStart } from '../domain/progress'
import { EVENT_TYPES } from './agenda/types'
import { WeekMacros } from '../components/WeekMacros'
import { toast } from '../components/Toast'
import { useNow } from '../lib/clock'
import { localDate, longDate, shiftDate } from '../lib/dates'
import { parseNum } from '../lib/parseNum'

const PARTS = { cuerpo: 'Cuerpo', comida: 'Comida', entreno: 'Entreno' }
const r = (n: number | null) => (n == null ? '—' : Math.round(n).toLocaleString('es-PE'))
const short = (date: string) => `${+date.slice(8)}/${+date.slice(5, 7)}`

export function Progress() {
  const today = localDate()
  const last7 = Array.from({ length: 7 }, (_, i) => shiftDate(today, i - 6))
  const half = Math.floor(useNow(true, 60_000) / 1_800_000) // la recuperación avanza aunque no se registre nada
  const data = useKept('progreso', async () => {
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
      tired: recovery(sessions, (id) => byId.get(id)),
      items,
      nutrition: dailyAverage(items, last7),
      goal,
    }
  }, [today, half])
  const [params, setParams] = useSearchParams()
  const asked = params.get('ver') ?? ''
  const part = Object.hasOwn(PARTS, asked) ? asked : 'cuerpo'
  const [table, setTable] = useState(false)
  const [days, setDays] = useState<7 | 28 | 'recuperacion'>(7)

  if (!data) return <p className="muted" data-carga>Cargando…</p>
  const weights = data.metrics.filter((m) => m.weightKg != null).map((m) => ({ date: m.localDate, value: m.weightKg! }))
  const { nutrition, goal } = data

  return (
    <>
      <header className="page-head">
        <h1>Progreso</h1>
      </header>
      <div className="segmented" role="group" aria-label="Qué ver">
        {Object.entries(PARTS).map(([id, label]) => (
          <button key={id} aria-pressed={id === part} onClick={() => setParams({ ver: id }, { replace: true })}>
            {label}
          </button>
        ))}
      </div>

      {part === 'cuerpo' && (
      <>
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
      </>
      )}

      {part === 'comida' && (
      <>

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

      <PlanReport today={today} only="comida" />
      </>
      )}

      {part === 'entreno' && (
      <>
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

      <PlanReport today={today} only="gym" />

      <Attendance grid={data.grid} />

      <section className="card">
        <h2>Músculos trabajados</h2>
        <div className="segmented" role="group" aria-label="Periodo">
          <button aria-pressed={days === 7} onClick={() => setDays(7)}>
            7 días
          </button>
          <button aria-pressed={days === 28} onClick={() => setDays(28)}>
            28 días
          </button>
          <button aria-pressed={days === 'recuperacion'} onClick={() => setDays('recuperacion')}>
            Recuperación
          </button>
        </div>
        {days === 'recuperacion' ? (
          <>
            <RecoveryMap list={data.tired} />
            <div className="escala cansado small" aria-hidden>
              {['Listo', '75 % o más', '50–74 %', '25–49 %', 'Menos'].map((t, n) => (
                <span key={t}>
                  <i className={`n${n}`} /> {t}
                </span>
              ))}
            </div>
            {data.tired.length === 0 ? (
              <p>No hay músculos por recuperar en lo que registraste.</p>
            ) : (
              <ul className="list">
                {data.tired.map((m) => (
                  <li key={m.muscle} className="list-row">
                    <span>{m.muscle}</span>
                    <span className="num">
                      <b>{m.pct} %</b> <span className="muted small">listo en {m.hours <= 24 ? `${m.hours} h` : `${Math.round(m.hours / 24)} ${Math.round(m.hours / 24) === 1 ? 'día' : 'días'}`}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="muted small">Estimado con tus series y las horas que pasaron. No mide tu cuerpo: si algo te duele, descansa aunque diga listo.</p>
          </>
        ) : (
          <>
        <BodyMap sets={data.muscles[days]} weeks={days / 7} />
        <div className="escala small" aria-hidden>
          {['0', '1–4', '5–9', '10–19', '20+'].map((t, n) => (
            <span key={t}>
              <i className={`n${n}`} /> {t}
            </span>
          ))}
        </div>
        <p className="muted small">Series por semana. Las de apoyo valen la mitad en el color. Es una guía para repartir tu volumen, no mide activación.</p>
        {data.muscles[days].length === 0 ? <p className="muted">Sin series en este periodo.</p> : <MuscleList sets={data.muscles[days]} />}
          </>
        )}
      </section>
      </>
      )}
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
    const since = shiftDate(today, -SPEND_DAYS)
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
    const known = {
      today,
      goalKcal: goal?.kcal,
      weights: metrics.flatMap((m) => (m.weightKg == null ? [] : [{ date: m.localDate, kg: m.weightKg }])),
      kcalByDay: [...days].flatMap(([date, kcal]) => (kcal == null ? [] : [{ date, kcal }])),
    }
    const result = checkIn({ ...known, profile, goalFrom: goal?.validFrom })
    const formula = estimateTdee({ kg: known.weights.at(-1)?.kg ?? profile.weightKg, cm: profile.heightCm, age: profile.age, c: profile.c, activity: profile.activity })
    return { goal, answer, result, objective: profile.objective, formula: formula?.tdee, spend: realSpend({ ...known, bmr: formula?.bmr }) }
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
  const { result, goal, answer, spend } = data
  return (
    <section className="card" aria-label="Revisión semanal">
      <h2>Revisión semanal</h2>
      {answer ? (
        <p>{answer.accepted ? `Esta semana cambiaste tu meta en ${answer.delta > 0 ? '+' : '−'}${Math.abs(answer.delta)} kcal al día. La volvemos a mirar en 2 semanas.` : 'Esta semana decidiste mantener tu meta.'}</p>
      ) : (
        <p>
          <b>{TITLE[result.kind]}.</b>
          {result.kind === 'faltan-datos' && ` ${result.need}`}
          {result.kind === 'ajuste' && ` ${r(goal!.kcal)} → ${r(result.kcal)} kcal al día. El cambio sale de los carbohidratos.`}
        </p>
      )}
      {spend.kind === 'gasto' && (
        <div className="stats" role="group" aria-label="Tu gasto real">
          <div>
            <span className="muted small">Gastas al día</span>
            <strong className="num">{r(spend.kcal)} kcal</strong>
            <span className="muted small">
              entre {r(spend.kcal - spend.margin)} y {r(spend.kcal + spend.margin)}
            </span>
          </div>
          <div>
            <span className="muted small">Comes al día</span>
            <strong className="num">{r(spend.eaten)} kcal</strong>
            {goal?.kcal ? <span className="muted small">meta {r(goal.kcal)}</span> : null}
          </div>
          <div>
            <span className="muted small">Tu peso</span>
            <strong className="num">{Math.abs(spend.perWeek) < 0.1 ? 'Igual' : `${spend.perWeek < 0 ? '−' : '+'}${Math.abs(spend.perWeek).toLocaleString('es-PE')} kg`}</strong>
            <span className="muted small">por semana</span>
          </div>
        </div>
      )}
      {!answer && result.kind === 'ajuste' && (
        <div className="actions">
          <button className="btn ghost" onClick={() => void decide(result, goal!, false)}>
            Mantener mi meta
          </button>
          <button className="btn primary" onClick={() => void decide(result, goal!, true)}>
            Usar la meta nueva
          </button>
        </div>
      )}
      <details>
        <summary>Por qué</summary>
        <div className="pila">
          {!answer && result.kind !== 'faltan-datos' && <p>{result.why}</p>}
          <SpendWhy spend={spend} formula={data.formula} goal={goal?.kcal} objective={data.objective} />
        </div>
      </details>
    </section>
  )
}

/** De dónde sale lo que gasta. Informa; quien propone cambiar la meta es la revisión. */
function SpendWhy({ spend: s, formula, goal, objective }: { spend: Spend; formula?: number; goal?: number | null; objective: Objective }) {
  if (s.kind === 'faltan-datos')
    return (
      <>
        <p>Para calcular cuánto gastas: {s.need}</p>
        <p className="muted small">
          En las últimas 4 semanas llevas {s.weighed} {s.weighed === 1 ? 'día' : 'días'} con pesaje y {s.logged} con la comida completa entre el primero y el último.
        </p>
      </>
    )
  if (s.kind === 'no-cuadra') return <p>Lo que anotas no cuadra con tu peso: saldría un gasto imposible. Casi siempre faltan comidas, aceite o bebidas por anotar.</p>
  // Solo se avisa si la meta queda al otro lado de todo el margen: dentro de él no se sabe.
  const against = !goal ? null : objective === 'perder' && goal >= s.kcal + s.margin ? 'bajes' : objective === 'ganar' && goal <= s.kcal - s.margin ? 'subas' : null
  return (
    <>
      {against && (
        <p>
          <b>Tu meta de {r(goal!)} kcal está por {against === 'bajes' ? 'encima' : 'debajo'} de tu gasto:</b> con ella es difícil que {against}. La revisión semanal la mueve poco a poco; si quieres, <Link to="/ajustes">cámbiala tú</Link>.
        </p>
      )}
      <p className="muted small">
        Tu gasto sale de tus últimas 4 semanas, no de una fórmula{formula ? ` (la del cuestionario da ${r(Math.round(formula / 50) * 50)})` : ''}. Si se te olvida anotar comidas, sale más bajo de lo real.
      </p>
    </>
  )
}

const hm = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`)

/** Lo que la agenda tenía hasta ahora frente a lo que se hizo. */
function PlanReport({ today, only }: { today: string; only: 'comida' | 'gym' }) {
  const [last, setLast] = useState(false)
  const rows = useLiveQuery(async () => {
    const monday = shiftDate(weekStart(today), last ? -7 : 0)
    const dates = Array.from({ length: 7 }, (_, i) => shiftDate(monday, i)).filter((d) => d <= today)
    const now = new Date().toTimeString().slice(0, 5)
    // De hoy solo cuenta lo que ya terminó o ya se hizo: lo de la noche todavía no se ha fallado.
    return planVsDone((await Promise.all(dates.map(occurrencesOn))).flat().filter((o) => o.date < today || o.status !== 'planificado' || (!o.ev.allDay && o.end <= now))).filter((row) => row.type === only)
  }, [today, last, only])
  if (!rows) return null
  return (
    <section className="card" aria-label="Lo planeado y lo hecho">
      <h2>Lo planeado y lo hecho</h2>
      <div className="segmented" role="group" aria-label="Qué semana">
        <button aria-pressed={!last} onClick={() => setLast(false)}>
          Esta semana
        </button>
        <button aria-pressed={last} onClick={() => setLast(true)}>
          La pasada
        </button>
      </div>
      {rows.length === 0 ? (
        <p className="muted">
          Todavía no hay {only === 'gym' ? 'entrenos' : 'comidas'} de tu agenda que contar. <Link to="/agenda">Ir a la agenda</Link>
        </p>
      ) : (
        <ul className="list">
          {rows.map((o) => (
            <li key={o.type} className="list-row">
              <span>{EVENT_TYPES[o.type]}</span>
              <span className="num">
                <b>
                  {o.done} de {o.planned}
                </b>
                {o.minutes > 0 && o.type !== 'comida' && <span className="muted small">, {hm(o.minutes)} en total</span>}
              </span>
            </li>
          ))}
        </ul>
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
