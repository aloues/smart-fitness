import { Link } from 'react-router'
import { Plus } from 'lucide-react'
import { MacroBar } from '../components/MacroBar'
import { addWater, MEAL_TYPES } from '../data/db'
import { localDate, longDate } from '../lib/dates'
import { useDay } from './useDay'
import { UpNext } from './agenda/UpNext'

export function Today() {
  const date = localDate()
  const day = useDay(date)
  if (!day) return <p className="muted">Cargando…</p>
  const { totals, goal } = day

  return (
    <>
      <header className="page-head">
        <h1>Hoy</h1>
        <p className="muted cap">{longDate(date)}</p>
      </header>

      <UpNext date={date} />

      {!goal && (
        <p className="notice">
          Aún no tienes metas. <Link to="/ajustes">Configurar metas</Link>
        </p>
      )}

      <section className="card" aria-label="Resumen del día">
        <MacroBar label="Energía" unit="kcal" color="var(--c-energy)" consumed={totals.kcal.value} missing={totals.kcal.missing} target={goal?.kcal} />
        <MacroBar label="Proteína" unit="g" color="var(--c-protein)" consumed={totals.protein_g.value} missing={totals.protein_g.missing} target={goal?.protein_g} />
        <MacroBar label="Carbohidratos" unit="g" color="var(--c-carbs)" consumed={totals.carbs_g.value} missing={totals.carbs_g.missing} target={goal?.carbs_g} />
        <MacroBar label="Grasas" unit="g" color="var(--c-fat)" consumed={totals.fat_g.value} missing={totals.fat_g.missing} target={goal?.fat_g} />
        <div className="water">
          <MacroBar label="Agua" unit="ml" color="var(--c-water)" consumed={day.water_ml} target={goal?.water_ml} />
          <button className="btn" onClick={() => addWater(250, date)}>
            <Plus size={18} aria-hidden /> 250 ml
          </button>
        </div>
      </section>

      <section className="card">
        <h2>Comidas</h2>
        <ul className="list">
          {MEAL_TYPES.map((m) => {
            const items = day.items.filter((i) => i.mealType === m.id)
            const kcal = items.reduce((a, i) => a + (i.kcal ?? 0), 0)
            return (
              <li key={m.id} className="list-row">
                <span>
                  {m.label}
                  <span className="muted"> · {items.length ? `${Math.round(kcal)} kcal` : 'sin registrar'}</span>
                </span>
                <Link className="btn ghost" to={`/nutricion/agregar?comida=${m.id}&fecha=${date}`} aria-label={`Añadir a ${m.label}`}>
                  <Plus size={18} aria-hidden /> Añadir
                </Link>
              </li>
            )
          })}
        </ul>
      </section>
    </>
  )
}
