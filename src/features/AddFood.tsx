import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, logFood, MEAL_TYPES, type Food, type MealType } from '../data/db'
import { scale } from '../domain/nutrition'
import { localDate } from '../lib/dates'
import { parseNum } from '../lib/parseNum'

export function AddFood() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const mealType = (params.get('comida') as MealType) ?? 'snack'
  const date = params.get('fecha') ?? localDate()
  const meal = MEAL_TYPES.find((m) => m.id === mealType)?.label ?? 'Snacks'

  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<Food | null>(null)
  const [creating, setCreating] = useState(false)
  const foods = useLiveQuery(() => db.foods.orderBy('name').toArray(), [])
  const q = query.trim().toLowerCase()
  const matches = foods?.filter((f) => `${f.name} ${f.brand ?? ''}`.toLowerCase().includes(q)) ?? []

  const done = () => navigate(`/nutricion?fecha=${date}`)

  return (
    <>
      <header className="page-head">
        <h1>Añadir a {meal}</h1>
      </header>

      {picked ? (
        <Portion food={picked} onCancel={() => setPicked(null)} onSave={(g) => logFood(picked, g, mealType, date).then(done)} />
      ) : creating ? (
        <NewFood
          initialName={query}
          onCancel={() => setCreating(false)}
          onCreated={(f) => {
            setCreating(false)
            setPicked(f)
          }}
        />
      ) : (
        <section className="card">
          <label className="field">
            Buscar en mis alimentos
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
          </label>
          {foods && matches.length === 0 && <p className="muted">{foods.length ? 'Sin coincidencias.' : 'Todavía no tienes alimentos guardados.'}</p>}
          <ul className="list">
            {matches.map((f) => (
              <li key={f.id}>
                <button className="list-row pick" onClick={() => setPicked(f)}>
                  <span>
                    {f.name}
                    {f.brand && <span className="muted"> · {f.brand}</span>}
                  </span>
                  <span className="muted num small">{f.kcal ?? '—'} kcal/100 g</span>
                </button>
              </li>
            ))}
          </ul>
          <button className="btn" onClick={() => setCreating(true)}>
            Crear alimento nuevo
          </button>
        </section>
      )}
    </>
  )
}

function Portion({ food, onSave, onCancel }: { food: Food; onSave: (g: number) => void; onCancel: () => void }) {
  const [grams, setGrams] = useState('100')
  const g = parseNum(grams)
  const valid = g != null && g > 0 && g <= 5000
  const m = valid ? scale(food, g) : null
  const r = (n: number | null | undefined) => (n == null ? 'sin dato' : Math.round(n))

  return (
    <form className="card" onSubmit={(e) => (e.preventDefault(), valid && onSave(g))}>
      <h2>{food.name}</h2>
      <label className="field">
        Cantidad (g)
        <input inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} aria-invalid={!valid} autoFocus />
      </label>
      {!valid && <p className="error">Ingresa una cantidad entre 1 y 5000 g.</p>}
      {m && (
        <p className="num">
          {r(m.kcal)} kcal · Proteína {r(m.protein_g)} g · Carbs {r(m.carbs_g)} g · Grasas {r(m.fat_g)} g
        </p>
      )}
      <div className="actions">
        <button type="button" className="btn ghost" onClick={onCancel}>
          Volver
        </button>
        <button className="btn primary" disabled={!valid}>
          Guardar
        </button>
      </div>
    </form>
  )
}

const FIELDS = [
  ['kcal', 'Energía (kcal)'],
  ['protein_g', 'Proteína (g)'],
  ['carbs_g', 'Carbohidratos (g)'],
  ['fat_g', 'Grasas (g)'],
] as const

function NewFood({ initialName, onCreated, onCancel }: { initialName: string; onCreated: (f: Food) => void; onCancel: () => void }) {
  const [name, setName] = useState(initialName)
  const [brand, setBrand] = useState('')
  const [vals, setVals] = useState<Record<string, string>>({})
  const nums = Object.fromEntries(FIELDS.map(([k]) => [k, parseNum(vals[k] ?? '')])) as Record<(typeof FIELDS)[number][0], number | null>
  const invalid = Object.values(nums).some((n) => Number.isNaN(n))

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim() || invalid) return
    const food: Food = {
      id: crypto.randomUUID(),
      name: name.trim(),
      brand: brand.trim() || undefined,
      source: brand.trim() ? 'etiqueta' : 'personal',
      createdAt: new Date().toISOString(),
      ...nums,
    }
    await db.foods.add(food)
    onCreated(food)
  }

  return (
    <form className="card" onSubmit={submit}>
      <h2>Nuevo alimento</h2>
      <label className="field">
        Nombre
        <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
      </label>
      <label className="field">
        Marca (opcional)
        <input value={brand} onChange={(e) => setBrand(e.target.value)} />
      </label>
      <p className="muted small">Valores por 100 g, como en la etiqueta. Deja en blanco lo que no sepas: se guarda como desconocido, no como cero.</p>
      <div className="grid2">
        {FIELDS.map(([k, label]) => (
          <label key={k} className="field">
            {label}
            <input inputMode="decimal" value={vals[k] ?? ''} onChange={(e) => setVals({ ...vals, [k]: e.target.value })} aria-invalid={Number.isNaN(nums[k])} />
          </label>
        ))}
      </div>
      {invalid && <p className="error">Revisa los números: deben ser 0 o mayores.</p>}
      <div className="actions">
        <button type="button" className="btn ghost" onClick={onCancel}>
          Volver
        </button>
        <button className="btn primary" disabled={!name.trim() || invalid}>
          Guardar alimento
        </button>
      </div>
    </form>
  )
}
