import { useState } from 'react'
import { Link } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, RefreshCw } from 'lucide-react'
import { db, goalFor, logFood, MEAL_TYPES, type MealType } from '../data/db'
import { CATALOG_BY_ID, TEMPLATES } from '../data/foodCatalog'
import { MEAL_SHARE, solveMeal, totals, type PlanItem } from '../domain/plan'
import { localDate } from '../lib/dates'

const fmt = (n: number) => Math.round(n).toLocaleString('es-PE')
// Cambia de opción cada día para no repetir siempre lo mismo.
const dayIndex = (date: string) => Math.floor(Date.parse(date) / 86_400_000)

export function Plan() {
  const today = localDate()
  const goal = useLiveQuery(() => goalFor(today), [today], null)
  const objective = useLiveQuery(() => db.profile.get('me').then((p) => p?.objective), [])
  const [variant, setVariant] = useState<Record<string, number>>({})
  const [logged, setLogged] = useState<Record<string, boolean>>({})

  if (goal === null) return <p className="muted">Cargando…</p>
  if (!goal?.protein_g || !goal.carbs_g || !goal.fat_g || !goal.kcal)
    return (
      <>
        <header className="page-head">
          <h1>Plan de comidas</h1>
        </header>
        <p className="notice">
          Para armar tu plan necesitamos metas de kcal, proteína, carbohidratos y grasas. <Link to="/bienvenida">Responder el cuestionario</Link> o{' '}
          <Link to="/ajustes">ponerlas a mano</Link>.
        </p>
      </>
    )

  const meals = MEAL_TYPES.map((m) => {
    const options = TEMPLATES[m.id]
    const v = (variant[m.id] ?? dayIndex(today)) % options.length
    const share = MEAL_SHARE[m.id]
    const items = solveMeal(options[v], CATALOG_BY_ID, { protein_g: goal.protein_g! * share, carbs_g: goal.carbs_g! * share, fat_g: goal.fat_g! * share })
    return { ...m, v, items, t: totals(items) }
  })
  const day = totals(meals.flatMap((m) => m.items))

  async function log(meal: MealType, items: PlanItem[]) {
    const now = new Date().toISOString()
    for (const { food, grams } of items) {
      await db.foods.put({ ...food, source: 'referencia', createdAt: now })
      await logFood({ ...food, source: 'referencia', createdAt: now }, grams, meal, today)
    }
    setLogged({ ...logged, [meal]: true })
  }

  return (
    <>
      <header className="page-head">
        <h1>Plan de comidas</h1>
        <p className="muted">
          {objective ? `Objetivo: ${{ perder: 'bajar grasa', mantener: 'mantenerte', ganar: 'ganar músculo' }[objective]} · ` : ''}
          <span className="num">
            {fmt(day.kcal)} de {fmt(goal.kcal)} kcal · P {fmt(day.protein_g)} · C {fmt(day.carbs_g)} · G {fmt(day.fat_g)} g
          </span>
        </p>
      </header>

      {meals.map((m) => (
        <section key={m.id} className="card" aria-label={m.label}>
          <div className="macro-row">
            <h2>{m.label}</h2>
            <span className="muted num">{fmt(m.t.kcal)} kcal</span>
          </div>
          <ul className="list">
            {m.items.map(({ food, grams }) => (
              <li key={food.id} className="list-row">
                <span>{food.name}</span>
                <strong className="num">{grams} g</strong>
              </li>
            ))}
          </ul>
          <p className="muted small num">
            P {fmt(m.t.protein_g)} g · C {fmt(m.t.carbs_g)} g · G {fmt(m.t.fat_g)} g
          </p>
          <div className="actions">
            <button className="btn ghost" onClick={() => setVariant({ ...variant, [m.id]: m.v + 1 })} aria-label={`Otra opción de ${m.label}`}>
              <RefreshCw size={18} aria-hidden /> Otra
            </button>
            <button className="btn primary" disabled={logged[m.id]} onClick={() => log(m.id, m.items)} aria-label={logged[m.id] ? 'Registrado' : `Registrar ${m.label.toLowerCase()}`}>
              {logged[m.id] ? (
                <>
                  <Check size={18} aria-hidden /> Registrado
                </>
              ) : (
                'Registrar'
              )}
            </button>
          </div>
        </section>
      ))}

      <p className="muted small">
        Pesos en crudo salvo que diga otra cosa. Valores de referencia de USDA FoodData Central; la etiqueta de tu producto manda. Es una guía general, no
        reemplaza a un nutricionista.
      </p>
    </>
  )
}
