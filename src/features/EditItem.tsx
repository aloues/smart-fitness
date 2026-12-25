import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { fmt, MacroLine } from '../components/Plate'
import { Sheet } from '../components/Sheet'
import { toast } from '../components/Toast'
import { db, MEAL_TYPES, type MealItem, type MealType } from '../data/db'
import { mealTime } from '../domain/day'
import { times } from '../domain/nutrition'
import { localDate } from '../lib/dates'
import { parseNum } from '../lib/parseNum'
import { mealLabel } from './DayLine'

export async function removeItem(item: MealItem) {
  await db.mealItems.delete(item.id)
  toast(`Borrado: ${item.foodName}`, () => db.mealItems.put(item), 'alimentos borrados')
}

/** Corregir algo ya registrado: cantidad, comida, día, hora, o borrarlo. Los valores son proporcionales a los gramos. */
export function EditItem({ item, onClose }: { item: MealItem; onClose: () => void }) {
  const [value, setValue] = useState(String(Math.round(item.grams * 10) / 10))
  const [mealType, setMeal] = useState(item.mealType)
  const [date, setDate] = useState(item.localDate)
  const [time, setTime] = useState(mealTime(item) ?? '')
  const g = parseNum(value)
  const valid = g != null && g > 0 && g <= 5000
  const m = times(item, valid ? g / item.grams : 1)
  const bump = (d: number) => setValue(String(Math.max(5, Math.round((valid ? g : 0) + d))))

  return (
    <Sheet title={item.foodName} onClose={onClose}>
      {(close) => (
        <form
          className="pila"
          onSubmit={async (e: FormEvent) => {
            e.preventDefault()
            if (!valid) return
            const moved = mealType !== item.mealType || date !== item.localDate
            await db.mealItems.update(item.id, { ...m, grams: g, mealType, localDate: date, time: time || undefined, ...(moved && { plan: undefined }) })
            close()
          }}
        >
          <div className="paso grande">
            <button type="button" aria-label="Menos 10 gramos" disabled={!valid || g <= 10} onClick={() => bump(-10)}>
              −
            </button>
            <label>
              <input inputMode="decimal" aria-label={`${item.foodName} (g)`} aria-invalid={!valid} value={value} onChange={(e) => setValue(e.target.value)} onFocus={(e) => e.target.select()} />
              <span aria-hidden>gramos</span>
            </label>
            <button type="button" aria-label="Más 10 gramos" onClick={() => bump(10)}>
              +
            </button>
          </div>
          <div className="veces" role="group" aria-label="Cuánto comiste de lo registrado">
            {([['La mitad', 0.5], ['Igual', 1], ['1½', 1.5], ['Doble', 2]] as const).map(([label, k]) => (
              <button type="button" key={label} aria-pressed={valid && Math.abs(g - item.grams * k) < 0.6} onClick={() => setValue(String(Math.round(item.grams * k)))}>
                {label}
              </button>
            ))}
          </div>
          <div className="list-row" role="status">
            <b>{!valid ? 'Cantidad no válida' : m.kcal == null ? 'kcal sin dato' : `${fmt(m.kcal)} kcal`}</b>
            <MacroLine m={m} />
          </div>
          <div className="cuando">
            <label className="field">
              Comida
              <select value={mealType} onChange={(e) => setMeal(e.target.value as MealType)}>
                {MEAL_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {mealLabel(t.id)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Día
              <input type="date" required max={localDate()} value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label className="field">
              Hora
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </label>
          </div>
          <div className="grid2">
            <button type="button" className="btn danger" onClick={() => (close(), void removeItem(item))}>
              <Trash2 size={18} aria-hidden /> Borrar
            </button>
            <button className="btn primary" disabled={!valid || !date}>
              Guardar
            </button>
          </div>
        </form>
      )}
    </Sheet>
  )
}
