import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { toast } from '../../components/Toast'
import { db } from '../../data/db'
import { addPlan } from '../../data/programs'
import { generate, type PlanAnswers } from '../../domain/generator'
import { estimateMin } from '../../domain/training'
import { ExerciseSteps } from './ExerciseSteps'
import { DAYS } from './Program'

const GOALS = { musculo: 'Ganar músculo', fuerza: 'Ganar fuerza', salud: 'Estar en forma' }
const PLACES = { gimnasio: 'Gimnasio completo', mancuernas: 'Mancuernas y banco', cuerpo: 'Sin pesas, con barra para colgarse' }

/** Rutinas según objetivo, lugar, días y tiempo. Se ven antes de guardar y cambian con cada respuesta. */
export function Generate() {
  const navigate = useNavigate()
  const [a, setA] = useState<PlanAnswers>({ goal: 'musculo', place: 'gimnasio', days: 3, minutes: 60, beginner: false })
  const [agenda, setAgenda] = useState(false)
  const [start, setStart] = useState('18:30')
  const [busy, setBusy] = useState(false)
  const exercises = useLiveQuery(() => db.exercises.toArray())
  if (!exercises) return <p className="muted" data-carga>Cargando…</p>
  const names = new Map(exercises.map((e) => [e.id, e.name]))
  const sides = new Set(exercises.filter((e) => e.perSide).map((e) => e.id))
  const plan = generate(a, exercises)
  const set = (p: Partial<PlanAnswers>) => setA({ ...a, ...p })

  async function save() {
    setBusy(true)
    const undo = await addPlan(plan, agenda ? start : null)
    toast(`${plan.length} rutinas añadidas`, undo)
    navigate('/entrenar')
  }

  return (
    <>
      <header className="page-head">
        <h1>Rutinas a tu medida</h1>
      </header>
      <section className="card" aria-label="Tus respuestas">
        <label className="field">
          Objetivo
          <select value={a.goal} onChange={(e) => set({ goal: e.target.value as PlanAnswers['goal'] })}>
            {Object.entries(GOALS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Con qué entrenas
          <select value={a.place} onChange={(e) => set({ place: e.target.value as PlanAnswers['place'] })}>
            {Object.entries(PLACES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <div className="grid2">
          <label className="field">
            Días por semana
            <select value={a.days} onChange={(e) => set({ days: Number(e.target.value) as PlanAnswers['days'] })}>
              {[2, 3, 4, 5, 6].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Tiempo por día
            <select value={a.minutes} onChange={(e) => set({ minutes: Number(e.target.value) as PlanAnswers['minutes'] })}>
              {[30, 45, 60, 75].map((n) => (
                <option key={n} value={n}>
                  {n} min
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="casilla">
          <input type="checkbox" checked={a.beginner} onChange={(e) => set({ beginner: e.target.checked })} /> Estoy empezando
        </label>
        {a.beginner && <p className="muted small">Menos series, sin repeticiones muy pesadas y con 3 en reserva, para aprender la técnica.</p>}
        <label className="casilla">
          <input type="checkbox" checked={agenda} onChange={(e) => setAgenda(e.target.checked)} /> Ponerlas también en mi agenda
        </label>
        {agenda && (
          <label className="field">
            Hora de inicio
            <input type="time" required max="22:00" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
        )}
      </section>

      {plan.map((d) => (
        <details key={d.name} className="card dia" aria-label={d.name}>
          <summary>
            <span>
              {d.name}
              <span className="muted small">
                {DAYS[d.weekday]}, unos {estimateMin(d.items.map((i) => ({ ...i, perSide: sides.has(i.exerciseId) })))} min, {d.items.length} ejercicios
              </span>
            </span>
          </summary>
          <ExerciseSteps items={d.items} names={names} />
        </details>
      ))}

      <p className="muted small">Después puedes cambiar cualquier ejercicio, serie o descanso. Es una guía general: si algo te duele, cámbialo o consulta a un profesional.</p>
      <div className="panel">
        <button className="btn primary block" disabled={busy || (agenda && !start)} onClick={() => void save()}>
          Añadir las {plan.length} rutinas
        </button>
      </div>
    </>
  )
}
