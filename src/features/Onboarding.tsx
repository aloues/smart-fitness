import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ArrowLeft, Beef, Droplet, Flame, Wheat } from 'lucide-react'
import { db } from '../data/db'
import { ACTIVITY } from '../domain/nutrition'
import { goalsFor, OBJECTIVES, type Objective, type Profile } from '../domain/plan'
import { localDate } from '../lib/dates'
import { parseNum } from '../lib/parseNum'
import { Ring } from '../components/Ring'

export const SKIP_KEY = 'sf-onboarding'

type Draft = { objective?: Objective; c?: 5 | -161; age: string; heightCm: string; weightKg: string; activity?: number }

const NUM_STEPS = [
  { key: 'age', title: '¿Cuántos años tienes?', unit: 'años', min: 18, max: 100, mode: 'numeric' },
  { key: 'heightCm', title: '¿Cuánto mides?', unit: 'cm', min: 120, max: 230, mode: 'numeric' },
  { key: 'weightKg', title: '¿Cuánto pesas hoy?', unit: 'kg', min: 30, max: 300, mode: 'decimal' },
] as const
const TOTAL = 6

/** Registro inicial: una pregunta por pantalla, con Atrás y Omitir. Propone metas; el usuario confirma. */
export function Onboarding({ onDone }: { onDone?: () => void }) {
  const nav = useNavigate()
  const [step, setStep] = useState(0)
  const [d, setD] = useState<Draft>({ age: '', heightCm: '', weightKg: '' })
  const next = () => setStep(step + 1)
  const finish = () => (onDone?.(), nav('/'))

  const skip = () => (localStorage.setItem(SKIP_KEY, 'omitido'), finish())

  const profile =
    d.objective && d.c && d.activity
      ? { objective: d.objective, c: d.c, activity: d.activity, age: parseNum(d.age) ?? 0, heightCm: parseNum(d.heightCm) ?? 0, weightKg: parseNum(d.weightKg) ?? 0 }
      : null
  const goals = profile ? goalsFor(profile) : null

  async function save() {
    if (!profile || !goals) return
    const today = localDate()
    const now = new Date().toISOString()
    const { tdee: _tdee, ...goal } = goals
    await db.transaction('rw', db.profile, db.goals, db.bodyMetrics, async () => {
      await db.profile.put({ id: 'me', ...profile, updatedAt: now } satisfies Profile)
      await db.goals.put({ validFrom: today, ...goal })
      await db.bodyMetrics.add({ id: crypto.randomUUID(), localDate: today, weightKg: profile.weightKg, waistCm: null, recordedAt: now })
    })
    finish()
  }

  const choice = (label: string, hint: string | undefined, on: boolean, pick: () => void) => (
    <button key={label} type="button" className={`choice${on ? ' on' : ''}`} aria-pressed={on} onClick={() => (pick(), next())}>
      <strong>{label}</strong>
      {hint && <span className="muted small">{hint}</span>}
    </button>
  )

  let body
  if (step === 0) {
    body = (
      <>
        <h1>¿Cuál es tu objetivo?</h1>
        <p className="muted">Con esto calculamos tus metas y tu plan de comidas.</p>
        <div className="choices">{OBJECTIVES.map((o) => choice(o.label, o.hint, d.objective === o.id, () => setD({ ...d, objective: o.id })))}</div>
      </>
    )
  } else if (step === 1) {
    body = (
      <>
        <h1>¿Qué variante de la fórmula usamos?</h1>
        <p className="muted">La fórmula de gasto calórico (Mifflin–St Jeor) tiene una versión masculina y una femenina.</p>
        <div className="choices">
          {choice('Masculina', undefined, d.c === 5, () => setD({ ...d, c: 5 }))}
          {choice('Femenina', undefined, d.c === -161, () => setD({ ...d, c: -161 }))}
        </div>
      </>
    )
  } else if (step <= 4) {
    const q = NUM_STEPS[step - 2]
    const n = parseNum(d[q.key])
    const ok = n != null && n >= q.min && n <= q.max
    body = (
      <form className="ob-num" onSubmit={(e) => (e.preventDefault(), ok && next())}>
        <h1>
          <label htmlFor="ob-input">{q.title}</label>
        </h1>
        <div className="big-input">
          <input id="ob-input" autoFocus inputMode={q.mode} value={d[q.key]} onChange={(e) => setD({ ...d, [q.key]: e.target.value })} aria-describedby="ob-range" />
          <span>{q.unit}</span>
        </div>
        <p id="ob-range" className={d[q.key] && !ok ? 'error' : 'muted small'}>
          Entre {q.min} y {q.max} {q.unit}.
        </p>
        <button className="btn primary block" disabled={!ok}>
          Continuar
        </button>
      </form>
    )
  } else if (step === 5) {
    body = (
      <>
        <h1>¿Cuánto te mueves?</h1>
        <p className="muted">Cuenta el ejercicio y tu trabajo. Si dudas, elige el menor.</p>
        <div className="choices">{ACTIVITY.map((a) => choice(a.label, undefined, d.activity === a.factor, () => setD({ ...d, activity: a.factor })))}</div>
      </>
    )
  } else {
    body = goals ? (
      <>
        <h1>Tu plan inicial</h1>
        <div className="card hero">
          <div>
            <p className="hero-num num">{goals.kcal.toLocaleString('es-PE')}</p>
            <p>kcal al día</p>
            <p className="muted small num">Mantenimiento ≈ {goals.tdee.toLocaleString('es-PE')} kcal</p>
          </div>
          <Ring ratio={1} color="var(--c-energy)" size={88} stroke={10}>
            <Flame size={22} />
          </Ring>
        </div>
        <div className="macro-cards">
          <MacroGoal label="Proteína" g={goals.protein_g} color="var(--c-protein)" Icon={Beef} />
          <MacroGoal label="Carbohidratos" g={goals.carbs_g} color="var(--c-carbs)" Icon={Wheat} />
          <MacroGoal label="Grasas" g={goals.fat_g} color="var(--c-fat)" Icon={Droplet} />
        </div>
        <p className="muted small">
          Es una estimación, no una prescripción médica. Si en 2–3 semanas tu peso no va en la dirección que buscas, ajusta las metas en Ajustes. No aplica a
          embarazo ni condiciones médicas.
        </p>
        <button className="btn primary block" onClick={save}>
          Empezar
        </button>
      </>
    ) : (
      <p className="error">Faltan datos. Vuelve atrás y revísalos.</p>
    )
  }

  return (
    <div className="onboarding">
      <div className="ob-top">
        <button className="icon-btn" aria-label="Atrás" disabled={step === 0} onClick={() => setStep(step - 1)}>
          <ArrowLeft aria-hidden />
        </button>
        <div className="ob-progress" role="progressbar" aria-label={`Paso ${Math.min(step + 1, TOTAL)} de ${TOTAL}`} aria-valuemin={1} aria-valuemax={TOTAL} aria-valuenow={Math.min(step + 1, TOTAL)}>
          <div style={{ width: `${(Math.min(step + 1, TOTAL) / TOTAL) * 100}%` }} />
        </div>
        <button className="btn ghost" onClick={skip}>
          Omitir
        </button>
      </div>
      {body}
    </div>
  )
}

function MacroGoal({ label, g, color, Icon }: { label: string; g: number; color: string; Icon: typeof Beef }) {
  return (
    <div className="macro-card">
      <p className="macro-card-num num">{g} g</p>
      <p className="muted small">{label}</p>
      <Ring ratio={1} color={color} size={56} stroke={6}>
        <Icon size={16} />
      </Ring>
    </div>
  )
}
