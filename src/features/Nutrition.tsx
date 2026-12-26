import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ChevronLeft, ChevronRight, ClipboardList, Plus, Salad } from 'lucide-react'
import { DayPlate } from '../components/DayPlate'
import { fmt, MacroLine, Plate, shown } from '../components/Plate'
import { SaveFavorite } from '../components/Favorite'
import { Swipe } from '../components/Swipe'
import { toast } from '../components/Toast'
import { db, MEAL_TYPES, type MealItem } from '../data/db'
import { groupMeals } from '../domain/day'
import { sum, sumExtras, times } from '../domain/nutrition'
import { localDate, longDate, shiftDate } from '../lib/dates'
import { EditItem, removeItem } from './EditItem'
import { Missing, Shift } from './Today'
import { useDay } from './useDay'

export function Nutrition() {
  const [params, setParams] = useSearchParams()
  const date = params.get('fecha') ?? localDate()
  const day = useDay(date)
  const yesterday = useDay(shiftDate(date, -1))
  const [editing, setEditing] = useState<MealItem | null>(null)

  async function copyFromYesterday(items: MealItem[]) {
    const copies = items.map(({ plan: _plan, ...i }) => ({ ...i, id: crypto.randomUUID(), localDate: date, createdAt: new Date().toISOString() }))
    await db.mealItems.bulkAdd(copies)
    toast(copies.length === 1 ? '1 alimento copiado' : `${copies.length} alimentos copiados`, () => db.mealItems.bulkDelete(copies.map((c) => c.id)))
  }
  const go = (days: number) => setParams({ fecha: shiftDate(date, days) })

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
        <p className="muted" data-carga>Cargando…</p>
      ) : (
        <>
          <section className="card" aria-label="Total del día">
            <DayPlate totals={day.totals} goal={day.goal} count={day.items.length} />
            <Missing totals={day.totals} />
            <Shift goal={day.goal} />
            {day.items.length > 0 && <Extras items={day.items} />}
          </section>

          {MEAL_TYPES.map((m) => {
            const items = day.items.filter((i) => i.mealType === m.id)
            const t = sum(items)
            const hours = [...new Set(groupMeals(items).flatMap((g) => g.time ?? []))]
            return (
              <section key={m.id} className="card" aria-label={m.label}>
                <div className="comida-cab">
                  <Plate t={t} />
                  <div>
                    <h2>{m.label}</h2>
                    {hours.length > 0 && <p className="muted small">{hours.join(', ')}</p>}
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
                      <li key={i.id}>
                        <Swipe className="ing" onDelete={() => removeItem(i)}>
                            <button className="list-row pick" onClick={() => setEditing(i)} aria-label={`Editar ${i.foodName}`}>
                              <span>
                                <b>{i.foodName}</b>
                                <br />
                                <span className="muted small">
                                  {fmt(i.grams)} g, {i.kcal == null ? 'kcal sin dato' : `${fmt(i.kcal)} kcal`}
                                </span>
                              </span>
                              <ChevronRight size={18} className="muted" aria-hidden />
                            </button>
                            {items.length > 1 && <MacroLine m={i} />}
                        </Swipe>
                      </li>
                    ))}
                  </ul>
                )}
                {items.length > 0 && (
                  <SaveFavorite where={m.label.toLowerCase()} items={items.map((i) => ({ foodId: i.foodId, name: i.foodName, grams: i.grams, ...times(i, 100 / i.grams) }))} />
                )}
              </section>
            )
          })}
        </>
      )}

      <Link to="/plan" className="btn block">
        <ClipboardList size={20} aria-hidden /> Ver un plan con tus metas
      </Link>
      <Link to="/nutricion/alimentos" className="btn block">
        <Salad size={20} aria-hidden /> Tus alimentos y recetas
      </Link>
      {editing && <EditItem key={editing.id} item={editing} onClose={() => setEditing(null)} />}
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
