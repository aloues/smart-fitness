import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { db, type Food } from '../data/db'
import { recipePer100, scale } from '../domain/nutrition'
import { parseNum } from '../lib/parseNum'

type Row = { foodId: string; grams: string }
const r = (n: number | null | undefined) => (n == null ? 'sin dato' : Math.round(n))

/** Receta casera: ingredientes en gramos crudos, peso final cocido opcional y número de porciones. */
export function RecipeForm({ initialName, foods, onCreated, onCancel }: { initialName: string; foods: Food[]; onCreated: (f: Food) => void; onCancel: () => void }) {
  const options = foods.filter((f) => !f.recipe) // sin recetas dentro de recetas: evita ciclos
  const [name, setName] = useState(initialName)
  const [rows, setRows] = useState<Row[]>([{ foodId: options[0]?.id ?? '', grams: '' }])
  const [yieldStr, setYield] = useState('')
  const [servingsStr, setServings] = useState('1')

  const parsed = rows.map((row) => ({ food: options.find((f) => f.id === row.foodId), grams: parseNum(row.grams) }))
  const rowsOk = parsed.every((p) => p.food && p.grams != null && p.grams > 0 && p.grams <= 10000)
  const yieldG = parseNum(yieldStr)
  const servings = parseNum(servingsStr)
  const badYield = Number.isNaN(yieldG) || (yieldG != null && yieldG <= 0)
  const badServings = !(servings != null && servings >= 1 && Number.isInteger(servings) && servings <= 50)
  const result = rowsOk ? recipePer100(parsed.map((p) => ({ per100: p.food!, grams: p.grams! })), yieldG ?? undefined) : null
  const perServing = result && !badServings ? scale(result.per100, result.yieldG / servings!) : null
  const valid = name.trim() && result && !badYield && !badServings

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    const food: Food = {
      id: crypto.randomUUID(),
      name: name.trim(),
      source: 'receta',
      createdAt: new Date().toISOString(),
      ...result!.per100,
      servingG: result!.yieldG / servings!,
      recipe: { items: parsed.map((p) => ({ foodId: p.food!.id, name: p.food!.name, grams: p.grams! })), yieldG: result!.yieldG, servings: servings! },
    }
    await db.foods.add(food)
    onCreated(food)
  }

  const setRow = (i: number, patch: Partial<Row>) => setRows(rows.map((x, j) => (j === i ? { ...x, ...patch } : x)))

  return (
    <form className="card" onSubmit={save}>
      <h2>Nueva receta</h2>
      <label className="field">
        Nombre
        <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
      </label>
      <p className="muted small">Ingredientes de tus alimentos guardados, en gramos tal como los pesas antes de cocinar.</p>
      {rows.map((row, i) => (
        <div key={i} className="ingredient">
          <label className="field">
            Ingrediente {i + 1}
            <select value={row.foodId} onChange={(e) => setRow(i, { foodId: e.target.value })}>
              {options.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Gramos
            <input inputMode="decimal" value={row.grams} onChange={(e) => setRow(i, { grams: e.target.value })} aria-invalid={row.grams !== '' && !(parsed[i].grams! > 0)} />
          </label>
          <button type="button" className="icon-btn" onClick={() => setRows(rows.filter((_, j) => j !== i))} disabled={rows.length === 1} aria-label={`Quitar ingrediente ${i + 1}`}>
            <Trash2 size={18} aria-hidden />
          </button>
        </div>
      ))}
      <button type="button" className="btn ghost" onClick={() => setRows([...rows, { foodId: options[0]?.id ?? '', grams: '' }])}>
        Añadir ingrediente
      </button>
      <div className="grid2">
        <label className="field">
          Peso final cocido (g, opcional)
          <input inputMode="decimal" value={yieldStr} onChange={(e) => setYield(e.target.value)} aria-invalid={badYield} placeholder={result ? String(Math.round(parsed.reduce((a, p) => a + p.grams!, 0))) : ''} />
        </label>
        <label className="field">
          Porciones
          <input inputMode="numeric" value={servingsStr} onChange={(e) => setServings(e.target.value)} aria-invalid={badServings} />
        </label>
      </div>
      <p className="muted small">Si pesas el plato terminado, los valores por gramo serán más exactos (el agua y la cocción cambian el peso, no los nutrientes).</p>
      {perServing && (
        <p className="num" role="status">
          Por porción ({Math.round(result!.yieldG / servings!)} g): {r(perServing.kcal)} kcal · Proteína {r(perServing.protein_g)} g · Carbs {r(perServing.carbs_g)} g · Grasas {r(perServing.fat_g)} g
        </p>
      )}
      <div className="actions">
        <button type="button" className="btn ghost" onClick={onCancel}>
          Volver
        </button>
        <button className="btn primary" disabled={!valid}>
          Guardar receta
        </button>
      </div>
    </form>
  )
}
