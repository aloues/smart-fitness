import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { db, type Food } from '../data/db'
import { BASICS } from '../data/foodCatalog'
import { recipePer100, scale } from '../domain/nutrition'
import { parseNum } from '../lib/parseNum'

type Row = { foodId: string; grams: string }
const EMPTY: Row = { foodId: '', grams: '' }
const r = (n: number | null | undefined) => (n == null ? 'sin dato' : Math.round(n))

const gr = (n: number | null | undefined) => (n == null ? 'sin dato' : `${Math.round(n)} g`)

/** Receta casera: ingredientes en gramos crudos, peso final cocido opcional y número de porciones. */
export function RecipeForm({ initialName = '', food, foods, onCreated, onCancel, onDelete }: { initialName?: string; food?: Food; foods: Food[]; onCreated: (f: Food) => void; onCancel: () => void; onDelete?: () => void }) {
  const old = food?.recipe
  // Un básico que la receta ya usa sigue disponible aunque la persona tenga otro con el mismo nombre.
  const kept = BASICS.filter((b) => old?.items.some((i) => i.foodId === b.id) && !foods.some((f) => f.id === b.id))
  const options = [...foods, ...kept].filter((f) => !f.recipe).sort((a, b) => a.name.localeCompare(b.name, 'es')) // sin recetas dentro de recetas: evita ciclos
  const [name, setName] = useState(food?.name ?? initialName)
  const [rows, setRows] = useState<Row[]>(old ? old.items.map((i) => ({ foodId: i.foodId, grams: String(i.grams) })) : [EMPTY])
  // Sin peso cocido se guardó la suma de los ingredientes: ese caso vuelve en blanco, para que siga a los cambios. Las recetas antiguas no traen `weighed`.
  const [yieldStr, setYield] = useState(old && (old.weighed ?? Math.abs(old.yieldG - old.items.reduce((a, i) => a + i.grams, 0)) > 0.01) ? String(old.yieldG) : '')
  const [servingsStr, setServings] = useState(String(old?.servings ?? 1))
  const gone = rows.flatMap((row) => (row.foodId && !options.some((f) => f.id === row.foodId) ? [old?.items.find((i) => i.foodId === row.foodId)?.name ?? 'Un ingrediente'] : []))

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
    const saved: Food = {
      id: food?.id ?? crypto.randomUUID(),
      name: name.trim(),
      source: 'receta',
      createdAt: food?.createdAt ?? new Date().toISOString(),
      ...result!.per100,
      servingG: result!.yieldG / servings!,
      recipe: { items: parsed.map((p) => ({ foodId: p.food!.id, name: p.food!.name, grams: p.grams! })), yieldG: result!.yieldG, servings: servings!, weighed: yieldG != null },
    }
    await db.foods.put(saved)
    onCreated(saved)
  }

  const setRow = (i: number, patch: Partial<Row>) => setRows(rows.map((x, j) => (j === i ? { ...x, ...patch } : x)))

  return (
    <form className="card" onSubmit={save}>
      <h1>{food ? 'Corregir receta' : 'Nueva receta'}</h1>
      {food && <p className="muted small">Lo que ya registraste no cambia; los valores nuevos valen desde ahora.</p>}
      <label className="field">
        Nombre
        <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus={!food} />
      </label>
      <p className="muted small">Pon los gramos tal como los pesas antes de cocinar.</p>
      {gone.length > 0 && <p className="error">Ya no tienes guardado: {gone.join(', ')}. Elige otro o quítalo.</p>}
      {rows.map((row, i) => (
        <div key={i} className="ingredient">
          <label className="field">
            Ingrediente {i + 1}
            <select value={parsed[i].food ? row.foodId : ''} onChange={(e) => setRow(i, { foodId: e.target.value })}>
              <option value="" disabled>
                Elige
              </option>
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
      <button type="button" className="btn ghost" onClick={() => setRows([...rows, EMPTY])}>
        Añadir ingrediente
      </button>
      <div className="grid2">
        <label className="field">
          Peso cocido (g)
          <input inputMode="decimal" value={yieldStr} onChange={(e) => setYield(e.target.value)} aria-invalid={badYield} placeholder={result ? String(Math.round(parsed.reduce((a, p) => a + p.grams!, 0))) : ''} />
        </label>
        <label className="field">
          Porciones
          <input inputMode="numeric" value={servingsStr} onChange={(e) => setServings(e.target.value)} aria-invalid={badServings} />
        </label>
      </div>
      <p className="muted small">El peso cocido es opcional: si pesas el plato terminado, cada porción sale más exacta.</p>
      {perServing && (
        <p className="num" role="status">
          Por porción ({Math.round(result!.yieldG / servings!)} g): {r(perServing.kcal)} kcal, {gr(perServing.protein_g)} de proteína, {gr(perServing.carbs_g)} de carbohidratos y {gr(perServing.fat_g)} de grasa
        </p>
      )}
      <div className="actions">
        <button type="button" className="btn ghost" onClick={onCancel}>
          Volver
        </button>
        <button className="btn primary" disabled={!valid}>
          {food ? 'Guardar cambios' : 'Guardar receta'}
        </button>
      </div>
      {onDelete && (
        <button type="button" className="btn ghost danger" onClick={onDelete}>
          <Trash2 size={18} aria-hidden /> Borrar receta
        </button>
      )}
    </form>
  )
}
