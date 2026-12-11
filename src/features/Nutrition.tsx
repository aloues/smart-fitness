import { useState, type CSSProperties, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ChevronLeft, ChevronRight, ClipboardList, Plus, Trash2 } from 'lucide-react'
import { fmt, MACRO_UI, MacroLine, Plate, shown } from '../components/Plate'
import { toast } from '../components/Toast'
import { db, MEAL_TYPES, type MealItem } from '../data/db'
import { groupMeals } from '../domain/day'
import { progress, sum, sumExtras, times } from '../domain/nutrition'
import { localDate, longDate, shiftDate } from '../lib/dates'
import { parseNum } from '../lib/parseNum'
import { Missing } from './Today'
import { useDay } from './useDay'

export function Nutrition() {
  const [params, setParams] = useSearchParams()
  const date = params.get('fecha') ?? localDate()
  const day = useDay(date)
  const yesterday = useDay(shiftDate(date, -1))
  const [editing, setEditing] = useState<string | null>(null)

  const copyFromYesterday = (items: MealItem[]) =>
    db.mealItems.bulkAdd(items.map(({ plan: _plan, ...i }) => ({ ...i, id: crypto.randomUUID(), localDate: date, createdAt: new Date().toISOString() })))
  const go = (days: number) => setParams({ fecha: shiftDate(date, days) })

  async function remove(item: MealItem) {
    await db.mealItems.delete(item.id)
    toast(`Eliminado: ${item.foodName}`, () => db.mealItems.add(item), 'alimentos eliminados')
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

      {!day ? (
        <p className="muted">Cargando…</p>
      ) : (
        <>
          <section className="card" aria-label="Total del día">
            <p>
              <b className="ancho" style={{ fontSize: '2.5rem', lineHeight: 1 }}>
                {fmt(day.totals.kcal.value)}
              </b>{' '}
              {day.goal?.kcal ? `de ${fmt(day.goal.kcal)} kcal` : 'kcal'}
            </p>
            {MACRO_UI.map(({ key, name, color }) => {
              const p = progress(day.goal?.[key], day.totals[key].value)
              return (
                <div key={key} className="nutri">
                  <p>
                    <span className="cap">{name}</span>
                    <span>
                      <b>{fmt(day.totals[key].value)}</b> {p ? `de ${fmt(day.goal![key]!)} g` : 'g, sin meta'}
                    </span>
                  </p>
                  <div className="riel" style={{ '--c': color, '--v': p?.ratio ?? 0 } as CSSProperties} aria-hidden>
                    <i />
                  </div>
                </div>
              )
            })}
            <Missing totals={day.totals} />
            {day.items.length > 0 && <Extras items={day.items} />}
          </section>

          {MEAL_TYPES.map((m) => {
            const items = day.items.filter((i) => i.mealType === m.id)
            const t = sum(items)
            const times = [...new Set(groupMeals(items).flatMap((g) => g.time ?? []))]
            return (
              <section key={m.id} className="card" aria-label={m.label}>
                <div className="comida-cab">
                  <Plate t={t} />
                  <div>
                    <h2>{m.label}</h2>
                    {times.length > 0 && <p className="muted small">{times.join(', ')}</p>}
                    {items.length > 0 && <MacroLine m={shown(t, items.length)} />}
                  </div>
                  <Link className="icon-btn lleno" to={`/nutricion/agregar?comida=${m.id}&fecha=${date}`} aria-label={`Añadir a ${m.label}`}>
                    <Plus size={20} aria-hidden />
                  </Link>
                </div>
                {items.length === 0 ? (
                  <CopyYesterday items={yesterday?.items.filter((i) => i.mealType === m.id) ?? []} onCopy={copyFromYesterday} />
                ) : (
                  <ul className="list">
                    {items.map((i) => (
                      <li key={i.id} className="ing">
                        {editing === i.id ? (
                          <EditGrams item={i} onDone={() => setEditing(null)} />
                        ) : (
                          <>
                            <button className="link plain" onClick={() => setEditing(i.id)} aria-label={`Cambiar cantidad de ${i.foodName}`}>
                              <b>{i.foodName}</b>
                              <br />
                              <span className="muted small">
                                {fmt(i.grams)} g, {i.kcal == null ? 'kcal sin dato' : `${fmt(i.kcal)} kcal`}
                              </span>
                            </button>
                            <button className="icon-btn" onClick={() => void remove(i)} aria-label={`Eliminar ${i.foodName}`}>
                              <Trash2 size={18} aria-hidden />
                            </button>
                            {items.length > 1 && <MacroLine m={i} />}
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )
          })}
        </>
      )}

      <Link to="/plan" className="btn block">
        <ClipboardList size={20} aria-hidden /> Ver un plan con tus metas
      </Link>
    </>
  )
}

/** Cada total dice cuántos alimentos traen el dato: sin eso, un 0 parecería real. */
function Extras({ items }: { items: MealItem[] }) {
  const rows = sumExtras(items)
  return (
    <details>
      <summary>Fibra, azúcares, grasa saturada y sodio</summary>
      <ul className="list">
        {rows.map((e) => (
          <li key={e.key} className="list-row">
            <span>
              {e.label}
              <br />
              <span className="muted small">{e.known === 0 ? 'ningún alimento trae este dato' : e.known === items.length ? 'con todos tus alimentos' : `solo ${e.known} de ${items.length} alimentos lo traen`}</span>
            </span>
            <b>{e.known ? `${fmt(e.value)} ${e.unit}` : '–'}</b>
          </li>
        ))}
      </ul>
    </details>
  )
}

function CopyYesterday({ items, onCopy }: { items: MealItem[]; onCopy: (items: MealItem[]) => void }) {
  if (!items.length) return <p className="muted">Sin registros.</p>
  return (
    <div className="list-row">
      <span className="muted dos small">Ayer: {items.map((i) => i.foodName).join(', ')}</span>
      <button className="btn" onClick={() => onCopy(items)} aria-label={`Copiar de ayer (${items.length})`}>
        Repetir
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
    await db.mealItems.update(item.id, { grams: g, ...times(item, g / item.grams) })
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
