import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, goalFor } from '../data/db'
import { ACTIVITY } from '../domain/nutrition'
import { goalsFor, OBJECTIVES, type Objective, type Profile } from '../domain/plan'
import { localDate } from '../lib/dates'
import { parseNum } from '../lib/parseNum'
import { MACRO_UI } from '../components/Plate'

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
  // Al rehacerlo se parte de lo que ya se respondió, con el último peso anotado.
  const saved = useLiveQuery(async () => ({ me: await db.profile.get('me'), kg: (await db.bodyMetrics.orderBy('localDate').toArray()).findLast((m) => m.weightKg != null)?.weightKg }), [])
  return saved ? <Questions onDone={onDone} {...saved} /> : null
}

function Questions({ onDone, me, kg }: { onDone?: () => void; me?: Profile; kg?: number | null }) {
  const nav = useNavigate()
  const [step, setStep] = useState(0)
  const [d, setD] = useState<Draft>(me ? { objective: me.objective, c: me.c, activity: me.activity, age: String(me.age), heightCm: String(me.heightCm), weightKg: String(kg ?? me.weightKg) } : { age: '', heightCm: '', weightKg: '' })
  const next = () => setStep(step + 1)
  const finish = () => (onDone?.(), nav('/'))

  const skip = () => (me ? nav(-1) : skipFirst())
  const skipFirst = () => (localStorage.setItem(SKIP_KEY, 'omitido'), finish())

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
      const swing = (await goalFor(today))?.swing
      await db.goals.put({ validFrom: today, ...goal, ...(swing && { swing }) })
      const last = (await db.bodyMetrics.where('localDate').equals(today).toArray()).at(-1)
      // Rehacerlo con el mismo peso no añade otra medida.
      if (last?.weightKg !== profile.weightKg && profile.weightKg !== kg) await db.bodyMetrics.add({ id: crypto.randomUUID(), localDate: today, weightKg: profile.weightKg, waistCm: null, recordedAt: now })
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
        <h1>{me ? 'Tu plan nuevo' : 'Tu plan inicial'}</h1>
        <div>
          <p className="ancho kcal">{goals.kcal.toLocaleString('es-PE')}</p>
          <p>
            kcal al día <span className="muted">(para mantenerte serían {goals.tdee.toLocaleString('es-PE')})</span>
          </p>
        </div>
        <div className="macro-cards">
          {MACRO_UI.map(({ key, name, color }) => (
            <div key={key} className="macro-card" style={{ borderTop: `8px solid ${color}` }}>
              <p className="macro-card-num num">{goals[key]} g</p>
              <p className="muted small cap">{name}</p>
            </div>
          ))}
        </div>
        <p className="muted small">
          Es una estimación, no una prescripción médica. Si en 2–3 semanas tu peso no va en la dirección que buscas, ajusta las metas en Ajustes. No aplica a
          embarazo ni condiciones médicas.
        </p>
        <button className="btn primary block" onClick={save}>
          {me ? 'Usar este plan desde hoy' : 'Empezar'}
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
          {me ? 'Cancelar' : 'Omitir'}
        </button>
      </div>
      {body}
    </div>
  )
}
