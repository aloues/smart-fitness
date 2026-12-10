import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { db, MEAL_TYPES, type MealItem } from '../data/db'
import { localDate, longDate, shiftDate } from '../lib/dates'
import { parseNum } from '../lib/parseNum'
import { useDay } from './useDay'

const r = (n: number | null) => (n == null ? '—' : Math.round(n))

export function Nutrition() {
  const [params, setParams] = useSearchParams()
  const date = params.get('fecha') ?? localDate()
  const day = useDay(date)
  const yesterday = useDay(shiftDate(date, -1))
  const [removed, setRemoved] = useState<MealItem | null>(null)
  const [editing, setEditing] = useState<string | null>(null)

  const copyFromYesterday = (items: MealItem[]) =>
    db.mealItems.bulkAdd(items.map((i) => ({ ...i, id: crypto.randomUUID(), localDate: date, createdAt: new Date().toISOString() })))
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
                <CopyYesterday items={yesterday?.items.filter((i) => i.mealType === m.id) ?? []} onCopy={copyFromYesterday} />
              ) : (
                <ul className="list">
                  {items.map((i) => (
                    <li key={i.id} className="list-row">
                      <span>
                        {editing === i.id ? (
                          <EditGrams item={i} onDone={() => setEditing(null)} />
                        ) : (
                          <button className="link plain" onClick={() => setEditing(i.id)} aria-label={`Cambiar cantidad de ${i.foodName}`}>
                            {i.foodName} <span className="muted num">· {Math.round(i.grams * 10) / 10} g</span>
                          </button>
                        )}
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

function CopyYesterday({ items, onCopy }: { items: MealItem[]; onCopy: (items: MealItem[]) => void }) {
  if (!items.length) return <p className="muted">Sin registros.</p>
  return (
    <div className="list-row">
      <span className="muted">Sin registros.</span>
      <button className="btn ghost" onClick={() => onCopy(items)}>
        Copiar de ayer ({items.length})
      </button>
    </div>
  )
}

/** Cambiar la cantidad reescala el snapshot (los valores son proporcionales a los gramos). */
function EditGrams({ item, onDone }: { item: MealItem; onDone: () => void }) {
  const [value, setValue] = useState(String(item.grams))
  const g = parseNum(value)
  const valid = g != null && g > 0 && g <= 5000
  async function save(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    const f = g / item.grams
    const k = (n: number | null) => (n == null ? null : n * f)
    await db.mealItems.update(item.id, { grams: g, kcal: k(item.kcal), protein_g: k(item.protein_g), carbs_g: k(item.carbs_g), fat_g: k(item.fat_g) })
    onDone()
  }
  return (
    <form className="inline-edit" onSubmit={save}>
      <label className="field">
        {item.foodName} (g)
        <input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={!valid} autoFocus />
      </label>
      <button className="btn primary" disabled={!valid}>
        OK
      </button>
      <button type="button" className="btn ghost" onClick={onDone}>
        Cancelar
      </button>
    </form>
  )
}
