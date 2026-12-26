import { useLayoutEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight } from 'lucide-react'
import { Back } from '../components/Back'
import { fmt } from '../components/Plate'
import { toast } from '../components/Toast'
import { db, type Food } from '../data/db'
import { deleteFood } from '../data/favorites'
import { withBasics } from '../data/foodCatalog'
import { plainText } from '../domain/aiMeal'
import { FoodForm } from './FoodForm'
import { RecipeForm } from './RecipeForm'

/** Tus alimentos y recetas: corregirlos, borrarlos o crear otros, sin tener que registrar una comida. */
export function MyFoods() {
  const foods = useLiveQuery(() => db.foods.toArray())
  const [query, setQuery] = useState('')
  const [edit, setEdit] = useState<Food | 'alimento' | 'receta' | null>(null)
  // La lista puede estar a media altura al abrir una ficha.
  useLayoutEffect(() => void (document.documentElement.scrollTop = 0), [edit])
  if (!foods) return <p className="muted" data-carga>Cargando…</p>

  const close = () => setEdit(null)
  const saved = (f: Food) => (close(), toast(`Guardado: ${f.name}`))
  const remove = async (f: Food) => {
    await deleteFood(f.id)
    close()
    toast(`Borrado: ${f.name}`, () => db.foods.put(f))
  }
  const food = edit && typeof edit === 'object' ? edit : undefined
  const onDelete = food && (() => void remove(food))
  if (edit === 'receta' || food?.recipe) return <RecipeForm food={food} foods={withBasics(foods)} onCancel={close} onCreated={saved} onDelete={onDelete} />
  if (edit) return <FoodForm food={food} onCancel={close} onSaved={saved} onDelete={onDelete} />

  const q = plainText(query)
  const list = foods.filter((f) => plainText(`${f.name} ${f.brand ?? ''}`).includes(q)).sort((a, b) => a.name.localeCompare(b.name, 'es'))
  return (
    <>
      <Back />
      <header className="page-head">
        <h1>Tus alimentos</h1>
      </header>
      {(foods.length > 8 || query) && (
        <label className="field">
          <span className="sr-only">Buscar en tus alimentos</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar en tus alimentos" enterKeyHint="search" style={{ background: 'var(--card)' }} />
        </label>
      )}
      <div className="grid2">
        <button className="btn" onClick={() => setEdit('alimento')}>
          Crear alimento
        </button>
        <button className="btn" onClick={() => setEdit('receta')}>
          Crear receta
        </button>
      </div>
      {list.length === 0 ? (
        <p className="muted">{foods.length ? 'Ningún alimento tuyo se llama así.' : 'Aquí salen los alimentos y recetas que guardes. Los básicos, como arroz o huevo, ya están en el buscador al añadir comida.'}</p>
      ) : (
        <div className="card ajustes">
          <ul className="list">
            {list.map((f) => (
              <li key={f.id}>
                <button className="list-row pick" onClick={() => setEdit(f)}>
                  <span>
                    <b>{f.name}</b>
                    {f.brand && <span className="muted"> {f.brand}</span>}
                    <br />
                    <span className="muted small">
                      {f.recipe && 'Receta, '}
                      {f.kcal == null ? 'kcal sin dato' : `${fmt(f.kcal)} kcal por 100 g`}
                    </span>
                  </span>
                  <ChevronRight size={18} className="muted" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}
