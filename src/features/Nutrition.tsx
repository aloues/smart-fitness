import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { db, MEAL_TYPES, type MealItem } from '../data/db'
import { localDate, longDate, shiftDate } from '../lib/dates'
import { useDay } from './useDay'

const r = (n: number | null) => (n == null ? '—' : Math.round(n))

export function Nutrition() {
  const [params, setParams] = useSearchParams()
  const date = params.get('fecha') ?? localDate()
  const day = useDay(date)
  const [removed, setRemoved] = useState<MealItem | null>(null)
  const go = (days: number) => setParams({ fecha: shiftDate(date, days) })

  async function remove(item: MealItem) {
    await db.mealItems.delete(item.id)
    setRemoved(item)
  }

  return (
    <>
      <header className="page-head">
        <h1>Nutrición</h1>
        <div className="date-nav">
          <button className="icon-btn" onClick={() => go(-1)} aria-label="Día anterior">
            <ChevronLeft aria-hidden />
          </button>
          <span className="cap">{date === localDate() ? 'Hoy' : longDate(date)}</span>
          <button className="icon-btn" onClick={() => go(1)} aria-label="Día siguiente">
            <ChevronRight aria-hidden />
          </button>
        </div>
      </header>

      {removed && (
        <p className="notice" role="status">
          Eliminado: {removed.foodName}.{' '}
          <button className="link" onClick={() => db.mealItems.add(removed).then(() => setRemoved(null))}>
            Deshacer
          </button>
        </p>
      )}

      {!day ? (
        <p className="muted">Cargando…</p>
      ) : (
        MEAL_TYPES.map((m) => {
          const items = day.items.filter((i) => i.mealType === m.id)
          return (
            <section key={m.id} className="card">
              <div className="list-row">
                <h2>{m.label}</h2>
                <Link className="btn ghost" to={`/nutricion/agregar?comida=${m.id}&fecha=${date}`} aria-label={`Añadir a ${m.label}`}>
                  <Plus size={18} aria-hidden /> Añadir
                </Link>
              </div>
              {items.length === 0 ? (
                <p className="muted">Sin registros.</p>
              ) : (
                <ul className="list">
                  {items.map((i) => (
                    <li key={i.id} className="list-row">
                      <span>
                        {i.foodName} <span className="muted num">· {i.grams} g</span>
                        <br />
                        <span className="muted num small">
                          {r(i.kcal)} kcal · P {r(i.protein_g)} · C {r(i.carbs_g)} · G {r(i.fat_g)}
                        </span>
                      </span>
                      <button className="icon-btn" onClick={() => remove(i)} aria-label={`Eliminar ${i.foodName}`}>
                        <Trash2 size={18} aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        })
      )}
    </>
  )
}
