import { useState } from 'react'
import { Link } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, RefreshCw } from 'lucide-react'
import { dayGoal } from '../data/agenda'
import { db, logFood, MEAL_TYPES, planPicks, boughtItems, prefs, type Food, type MealType } from '../data/db'
import { setPrefs } from '../data/training'
import { Shift } from './Today'
import { toast } from '../components/Toast'
import { MacroLine } from '../components/Plate'
import { AISLES, amount, CATALOG, planCatalog, serving, TEMPLATES, weightOf } from '../data/foodCatalog'
import { mealByHour } from '../domain/day'
import { planMeal, shopping, totals, type PlanItem } from '../domain/plan'
import { weekStart } from '../domain/progress'
import { localDate, longDate, shiftDate } from '../lib/dates'

const fmt = (n: number) => Math.round(n).toLocaleString('es-PE')
const VIEWS = [
  ['hoy', 'Hoy'],
  ['semana', 'Semana'],
  ['compras', 'Compras'],
] as const
type View = (typeof VIEWS)[number][0]

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

export function Plan() {
  const today = localDate()
  const thisMonday = weekStart(today)
  const [view, setView] = useState<View>('hoy')
  const [next, setNext] = useState(false)
  const monday = view !== 'hoy' && next ? shiftDate(thisMonday, 7) : thisMonday
  const data = useLiveQuery(
    async () => ({
      monday,
      goals: new Map(await Promise.all([today, ...Array.from({ length: 7 }, (_, i) => shiftDate(monday, i))].map(async (d) => [d, await dayGoal(d)] as const))),
      objective: (await db.profile.get('me'))?.objective,
      picks: new Map((await planPicks.where('id').between(`plan:${monday}`, `plan:${shiftDate(monday, 7)}`).toArray()).map((p) => [p.id as string, p.v])),
      bought: new Map((await boughtItems.where('id').startsWith(`compra:${monday}:`).toArray()).map((b) => [b.id.slice(`compra:${monday}:`.length), b.grams])),
      logged: (await db.mealItems.where('localDate').equals(today).toArray()).filter((i) => i.plan),
      catalog: planCatalog(await db.foods.toArray()),
      avoid: (await prefs.get('prefs'))?.avoid ?? [],
    }),
    [today, monday],
  )
  if (!data) return <p className="muted" data-carga>Cargando…</p>
  const { goals, objective, avoid, picks, bought, logged, catalog } = data
  const goal = goals.get(today)
  if (!goal?.protein_g || !goal.carbs_g || !goal.fat_g || !goal.kcal)
    return (
      <>
        <header className="page-head">
          <h1>Plan de comidas</h1>
        </header>
        <p className="notice">
          Para armar tu plan necesitamos metas de kcal, proteína, carbohidratos y grasas. <Link to="/bienvenida">Responder el cuestionario</Link> o{' '}
          <Link to="/ajustes/metas">ponerlas a mano</Link>.
        </p>
      </>
    )

  // Los días de entreno pueden llevar más carbohidratos que los de descanso. Las metas valen desde hoy, así que las de los próximos días también están completas.
  const targetOf = (date: string) => {
    const g = goals.get(date) ?? goal
    return { protein_g: g.protein_g!, carbs_g: g.carbs_g!, fat_g: g.fat_g! }
  }
  const mealsOf = (date: string) => MEAL_TYPES.map((m) => ({ ...m, plan: planMeal(m.id, date, targetOf(date), TEMPLATES, catalog, picks.get(`plan:${date}:${m.id}`), avoid) }))
  const another = (date: string, meal: MealType, v: number) => void planPicks.put({ id: `plan:${date}:${meal}`, v: (v + 1) % TEMPLATES[meal].length })
  // Los días que ya pasaron no se planifican ni se compran.
  const dates = Array.from({ length: 7 }, (_, i) => shiftDate(monday, i)).filter((d) => d >= today)

  const planned = (meal: MealType) =>
    db.mealItems
      .where('localDate')
      .equals(today)
      .filter((i) => !!i.plan && i.mealType === meal)
      .toArray()
  async function unlog(meal: MealType) {
    const gone = await planned(meal)
    await db.mealItems.bulkDelete(gone.map((i) => i.id))
    toast('Comida del plan quitada', () =>
      db.transaction('rw', db.mealItems, async () => {
        await db.mealItems.bulkDelete((await planned(meal)).map((i) => i.id)) // por si mientras tanto se registró otra opción
        await db.mealItems.bulkPut(gone)
      }),
    )
  }

  async function log(meal: MealType, items: PlanItem[]) {
    const createdAt = new Date().toISOString()
    await db.transaction('rw', db.foods, db.mealItems, async () => {
      // Lo que el plan ya anotó de esta comida se reemplaza aquí dentro: ni dos toques seguidos ni cambiar de opción la duplican.
      await db.mealItems.bulkDelete((await planned(meal)).map((i) => i.id))
      for (const { food, grams } of items) {
        // Si la persona corrigió ese alimento, manda su versión.
        const mine = await db.foods.get(food.id)
        const f: Food = mine ?? { ...food, source: 'referencia', createdAt }
        if (!mine) await db.foods.add(f)
        await logFood(f, grams, meal, today, { plan: true })
      }
    })
  }

  const day = mealsOf(today)
  const sum = totals(day.flatMap((m) => m.plan?.items ?? []))
  return (
    <>
      <header className="page-head">
        <h1>Plan de comidas</h1>
        <p className="muted">
          {objective && `Objetivo: ${{ perder: 'bajar grasa', mantener: 'mantenerte', ganar: 'ganar músculo' }[objective]}. `}
          <Link to="/bienvenida">{objective ? 'Cambiarlo' : 'Elegir objetivo'}</Link>
        </p>
      </header>
      <div className="segmented" role="group" aria-label="Vista del plan">
        {VIEWS.map(([id, label]) => (
          <button key={id} aria-pressed={view === id} onClick={() => setView(id)}>
            {label}
          </button>
        ))}
      </div>
      {view !== 'hoy' && (
        <div className="segmented" role="group" aria-label="Qué semana">
          <button aria-pressed={!next} onClick={() => setNext(false)}>
            Esta semana
          </button>
          <button aria-pressed={next} onClick={() => setNext(true)}>
            La próxima
          </button>
        </div>
      )}

      {view === 'hoy' && (
        <>
          <p className="muted num">
            {fmt(sum.kcal)} de {fmt(goal.kcal)} kcal
          </p>
          <Shift goal={goal} />
          <MacroLine m={sum} />
          {day.map((m) => {
            const mine = logged.filter((i) => i.mealType === m.id)
            const same = mine.length > 0 && mine.length === m.plan?.items.length && m.plan.items.every((p) => mine.some((i) => i.foodId === p.food.id))
            return (
            <section key={m.id} className="card" aria-label={m.label}>
              <div className="plan-cab">
                <h2>{m.label}</h2>
                {m.plan && <span className="muted num">{fmt(m.plan.t.kcal)} kcal</span>}
              </div>
              {!m.plan ? (
                <NoOption />
              ) : (
                <>
                  <ul className="list densa">
                    {m.plan.items.map(({ food, grams }) => (
                      <li key={food.id} className="list-row">
                        <span>{food.name}</span>
                        <span className="num sirve">
                          <strong>{serving(food.id, grams)}</strong>
                          {weightOf(food.id, grams) && <span className="muted small">{weightOf(food.id, grams)}</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <MacroLine m={m.plan.t} long />
                  {mine.length > 0 && (
                    <p className="muted small ya">
                      <Check size={16} aria-hidden /> {same ? 'Registrado hoy' : `Hoy registraste otra opción: ${mine.map((i) => i.foodName).join(', ')}`}
                    </p>
                  )}
                  <div className="actions">
                    <button className="btn ghost" onClick={() => another(today, m.id, m.plan!.v)} aria-label={`Otra opción de ${m.label}`}>
                      <RefreshCw size={18} aria-hidden /> Otra
                    </button>
                    {mine.length > 0 && (
                      <button className="btn" onClick={() => void unlog(m.id)} aria-label={`Quitar ${m.label.toLowerCase()} del diario`}>
                        Quitar
                      </button>
                    )}
                    {!same && (
                      <button className={`btn${m.id === mealByHour(new Date().getHours()) ? ' primary' : ''}`} onClick={() => log(m.id, m.plan!.items)} aria-label={`${mine.length ? 'Cambiar' : 'Registrar'} ${m.label.toLowerCase()}`}>
                        {mine.length ? 'Cambiar por esta' : 'Registrar'}
                      </button>
                    )}
                  </div>
                </>
              )}
            </section>
            )
          })}
        </>
      )}

      {view === 'semana' &&
        dates.map((date) => {
          const meals = mealsOf(date)
          return (
            <details key={date} className="card dia" open={date === dates[0]}>
              <summary>
                <h2 className="cap">{date === today ? 'Hoy' : longDate(date)}</h2>
                <span className="muted num">{fmt(totals(meals.flatMap((m) => m.plan?.items ?? [])).kcal)} kcal</span>
              </summary>
              <ul className="list holgada">
                {meals.map((m) => (
                  <li key={m.id} className="list-row">
                    <span>
                      <b>{m.label}</b>
                      <br />
                      {m.plan ? <span className="muted small">{m.plan.items.map(({ food, grams }) => `${food.name} ${serving(food.id, grams)}`).join(', ')}</span> : <NoOption />}
                    </span>
                    {m.plan && (
                      <button className="icon-btn" onClick={() => another(date, m.id, m.plan!.v)} aria-label={`Otra opción de ${m.label}, ${longDate(date)}`}>
                        <RefreshCw size={18} aria-hidden />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )
        })}

      {view === 'compras' && (
        <Shopping
          items={shopping(dates.flatMap((d) => mealsOf(d).flatMap((m) => m.plan?.items ?? [])))}
          from={dates[0]}
          to={dates[dates.length - 1]}
          bought={bought}
          onToggle={(id, grams, on) => void (on ? boughtItems.put({ id: `compra:${monday}:${id}`, grams }) : boughtItems.delete(`compra:${monday}:${id}`))}
        />
      )}

      <details className="card dia">
        <summary>
          <span>
            Alimentos que no como{avoid.length > 0 && <span className="muted"> ({avoid.length})</span>}
          </span>
        </summary>
        <p className="muted small">El plan salta las opciones que los llevan. Si tienes una alergia, revisa siempre la etiqueta: esta lista no detecta ingredientes ocultos.</p>
        <div className="grid2">
          {CATALOG.map((f) => (
            <label key={f.id} className="casilla">
              <input type="checkbox" checked={avoid.includes(f.id)} onChange={() => void setPrefs((p) => ({ avoid: toggle(p.avoid ?? [], f.id) }))} /> {f.name.replace(/ \(.*/, '')}
            </label>
          ))}
        </div>
      </details>

      <p className="muted small">
        Pesos en crudo salvo que diga otra cosa. Valores de referencia de USDA FoodData Central; la etiqueta de tu producto manda. Es una guía general, no
        reemplaza a un nutricionista.
      </p>
    </>
  )
}

const NoOption = () => <span className="muted small">Todas las opciones llevan algo que no comes.</span>

function Shopping({ items, from, to, bought, onToggle }: { items: PlanItem[]; from: string; to: string; bought: Map<string, number>; onToggle: (id: string, grams: number, on: boolean) => void }) {
  // Si el plan cambia y ahora hace falta más, vuelve a quedar pendiente.
  const has = (i: PlanItem) => (bought.get(i.food.id) ?? 0) >= i.grams
  const left = items.filter((i) => !has(i)).length
  return (
    <section className="card" aria-label="Lista de compras">
      <h2>Lista de compras</h2>
      <p className="muted small">
        {from === to ? `Para el ${longDate(from)}.` : `Del ${longDate(from)} al ${longDate(to)}, para una persona.`}{' '}
        <span role="status">{left === 0 ? 'Ya tienes todo.' : `Te ${left === 1 ? 'falta 1 producto' : `faltan ${left} productos`}.`}</span>
      </p>
      {Object.entries(AISLES).map(([aisle, ids]) => {
        const rows = items.filter((i) => ids.includes(i.food.id))
        if (!rows.length) return null
        return (
          <div key={aisle}>
            <h3>{aisle}</h3>
            <ul className="list">
              {rows.map((i) => (
                <li key={i.food.id} className="list-row">
                  <label className="casilla">
                    <input type="checkbox" checked={has(i)} onChange={(e) => onToggle(i.food.id, i.grams, e.target.checked)} /> {i.food.name.replace(/ \(.*/, '')}
                  </label>
                  <span className="num">
                    {!has(i) && bought.has(i.food.id) && <span className="muted small">compraste {amount(i.food.id, bought.get(i.food.id)!)} de </span>}
                    <strong>{amount(i.food.id, i.grams)}</strong>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
      <p className="muted small">Cantidades sin cáscara ni hueso: compra un poco más de lo que se pela.</p>
    </section>
  )
}
