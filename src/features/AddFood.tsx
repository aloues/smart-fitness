import { useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { Camera, Check, ChevronUp, MessageSquareText, Plus, Search, X } from 'lucide-react'
import { fmt, MacroLine, Plate, shown } from '../components/Plate'
import { toast } from '../components/Toast'
import { db, MEAL_TYPES, type Food, type MealItem, type MealType } from '../data/db'
import { matchOwnFood, type AiItem } from '../domain/aiMeal'
import { rankFoods } from '../domain/day'
import { progress, scale, sum, type Macros } from '../domain/nutrition'
import { toHHMM } from '../domain/schedule'
import { localDate } from '../lib/dates'
import { parseNum } from '../lib/parseNum'
import { AiMeal } from './AiMeal'
import { mealLabel } from './DayLine'
import { RecipeForm } from './RecipeForm'
import { useDay } from './useDay'

/** Un alimento en el plato, todavía sin guardar. */
type Staged = { key: string; foodId: string; name: string; per100: Macros; grams: string; step: number; note?: string }

const MODES = [
  { id: 'foto', label: 'Foto', Icon: Camera },
  { id: 'texto', label: 'Describir', Icon: MessageSquareText },
  { id: 'buscar', label: 'Buscar', Icon: Search },
] as const

/** Comida sugerida según la hora. */
const mealByHour = (h: number): MealType => (h < 11 ? 'desayuno' : h < 16 ? 'almuerzo' : h < 19 ? 'snack' : 'cena')

/** Tu plato: se juntan alimentos de una foto, un texto o la lista propia, y se guarda una sola vez. */
export function AddFood() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const fresh = useLocation().key === 'default'
  const [now] = useState(() => new Date()) // fijo: pasada la medianoche el plato sigue siendo de su día
  const date = params.get('fecha') ?? localDate(now)
  const mealType = MEAL_TYPES.find((m) => m.id === params.get('comida'))?.id ?? mealByHour(now.getHours())
  const mode = MODES.find((m) => m.id === params.get('modo'))?.id ?? 'buscar'
  const setParam = (k: string, v: string) => setParams((p) => (p.set(k, v), p), { replace: true })

  const [time, setTime] = useState(() => (date === localDate(now) ? toHHMM(now.getHours() * 60 + now.getMinutes()) : ''))
  const [plate, setPlate] = useState<Staged[]>([])
  const [open, setOpen] = useState(false)
  const [looking, setLooking] = useState(false)
  const saving = useRef(false)
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState<'alimento' | 'receta' | null>(null)
  const day = useDay(date)
  const data = useLiveQuery(async () => {
    const [foods, items] = await Promise.all([db.foods.toArray(), db.mealItems.toArray()])
    return { foods, items }
  }, [])
  const foods = data?.foods ?? []
  const q = query.trim().toLowerCase()
  const matches = data ? rankFoods(foods, data.items, mealType).filter(({ food: f }) => `${f.name} ${f.brand ?? ''}`.toLowerCase().includes(q)) : []

  const add = (food: Food, grams: number) =>
    setPlate((p) => [...p, { key: crypto.randomUUID(), foodId: food.id, name: food.brand ? `${food.name} (${food.brand})` : food.name, per100: food, grams: String(grams), step: food.servingG ? Math.round(food.servingG) : 10, note: food.servingG ? `1 porción son ${Math.round(food.servingG)} g` : undefined }])
  const addAi = (items: AiItem[]) => {
    setPlate((p) => [
      ...p,
      ...items.map((i) => {
        const own = matchOwnFood(i, foods)
        return { key: crypto.randomUUID(), foodId: own?.id ?? 'ia', name: own?.name ?? i.name, per100: own ?? i, grams: String(i.grams), step: 10, note: own ? 'con tus valores' : i.confidence < 0.5 ? 'poco seguro, revísalo' : 'estimado' }
      }),
    ])
    setOpen(true)
  }
  const created = (f: Food) => (setCreating(null), setQuery(''), add(f, Math.round(f.servingG ?? 100)), setOpen(true))

  const leave = () => (fresh ? navigate(`/nutricion?fecha=${date}`) : navigate(-1))
  const rows = plate.map((s) => {
    const g = parseNum(s.grams)
    const ok = g != null && g > 0 && g <= 5000
    return { s, g, ok, m: ok ? scale(s.per100, g) : null }
  })
  const valid = rows.length > 0 && rows.every((r) => r.ok)
  const total = sum(rows.flatMap((r) => (r.m ? [r.m] : [])))

  async function save() {
    if (!valid || saving.current) return
    saving.current = true
    const createdAt = new Date().toISOString()
    const items: MealItem[] = rows.map(({ s, g, m }) => ({ ...m!, id: crypto.randomUUID(), localDate: date, mealType, foodId: s.foodId, foodName: s.name, grams: g!, createdAt, ...(time && { time }) }))
    try {
      // Todo o nada: si fallara a medias, reintentar duplicaría lo ya escrito.
      await db.transaction('rw', db.mealItems, () => db.mealItems.bulkAdd(items))
    } catch {
      saving.current = false
      return toast('No se pudo guardar. Inténtalo otra vez.')
    }
    toast(`${fmt(total.kcal.value)} kcal en ${mealLabel(mealType).toLowerCase()}`, () => db.mealItems.bulkDelete(items.map((i) => i.id)))
    leave()
  }

  if (creating === 'receta') return <RecipeForm initialName={query} foods={foods} onCancel={() => setCreating(null)} onCreated={created} />
  if (creating) return <NewFood initialName={query} onCancel={() => setCreating(null)} onCreated={created} />

  // Cómo quedaría el día si se guarda este plato.
  const left = (k: 'kcal' | 'protein_g') => day && progress(day.goal?.[k], day.totals[k].value + total[k].value)
  const [k, p] = [left('kcal'), left('protein_g')]

  return (
    <>
      <header className="page-head">
        <h1>Añadir a {mealLabel(mealType).toLowerCase()}</h1>
        <button className="icon-btn lleno" aria-label="Cerrar" onClick={() => ((!plate.length && !looking) || confirm(looking ? 'Se están buscando los alimentos. ¿Salir sin esperar?' : '¿Descartar lo que pusiste en el plato?')) && leave()}>
          <X size={20} aria-hidden />
        </button>
      </header>

      <div className="modos" role="group" aria-label="Cómo quieres registrarlo">
        {MODES.map(({ id, label, Icon }) => (
          <button key={id} aria-pressed={mode === id} onClick={() => setParam('modo', id)}>
            <Icon size={19} aria-hidden /> {label}
          </button>
        ))}
      </div>

      {mode === 'buscar' ? (
        <>
          <label className="field">
            <span className="sr-only">Buscar en mis alimentos</span>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar en mis alimentos" enterKeyHint="search" style={{ background: 'var(--card)' }} />
          </label>
          {data && matches.length === 0 && <p className="muted">{foods.length ? 'Ningún alimento tuyo se llama así. Puedes crearlo abajo.' : 'Todavía no tienes alimentos guardados. Crea el primero o usa una foto.'}</p>}
          <ul className="list">
            {matches.slice(0, 60).map(({ food: f, grams }) => {
              const here = plate.filter((s) => s.foodId === f.id).length
              const m = scale(f, grams)
              return (
                <li key={f.id}>
                  <button className="list-row pick" onClick={() => add(f, grams)} aria-label={`Poner ${f.name}, ${fmt(grams)} g, en el plato`}>
                    <span>
                      <b>{f.name}</b>
                      {f.brand && <span className="muted"> {f.brand}</span>}
                      <br />
                      <span className="muted small">
                        {fmt(grams)} g, {m.kcal == null ? 'kcal sin dato' : `${fmt(m.kcal)} kcal`}
                        {m.protein_g != null && `, ${fmt(m.protein_g)} g de proteína`}
                      </span>
                    </span>
                    <span className="icon-btn lleno" style={here ? { background: 'var(--verde)', color: '#fff' } : undefined} aria-hidden>
                      {here ? here > 1 ? <b>{here}</b> : <Check size={20} /> : <Plus size={20} />}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          <div className="grid2">
            <button className="btn" onClick={() => setCreating('alimento')}>
              Crear alimento
            </button>
            <button className="btn" onClick={() => setCreating('receta')} disabled={!foods.length} title={foods.length ? undefined : 'Primero crea los ingredientes como alimentos'}>
              Crear receta
            </button>
          </div>
        </>
      ) : (
        <AiMeal key={mode} mode={mode} onItems={addAi} onBusy={setLooking} />
      )}

      {plate.length > 0 && (
        <section className="panel" aria-label="Tu plato">
          <button className="panel-cab" aria-expanded={open} onClick={() => setOpen(!open)}>
            <Plate t={total} size={64} />
            <span>
              <b>{plate.length === 1 ? plate[0].name : `${plate.length} alimentos`}</b>
              <MacroLine m={shown(total, rows.length)} />
              {(k || p) && (
                <span className="muted small">
                  {[k && (k.excess ? `${fmt(k.excess)} kcal sobre tu meta` : `te quedarían ${fmt(k.remaining)} kcal`), p && !p.excess && `${fmt(p.remaining)} g de proteína`].filter(Boolean).join(' y ')}
                </span>
              )}
            </span>
            <ChevronUp size={20} aria-hidden style={{ rotate: open ? '180deg' : undefined, transition: 'rotate .2s var(--out)' }} />
          </button>
          {open && (
            <>
              <ul className="list en-plato">
                {rows.map(({ s, g, ok, m }) => {
                  const set = (grams: string) => setPlate(plate.map((x) => (x.key === s.key ? { ...x, grams } : x)))
                  const bump = (d: number) => set(String(Math.max(s.step, Math.round((ok ? g! : 0) + d))))
                  return (
                    <li key={s.key} className="ing">
                      <span>
                        <b>{s.name}</b>
                        <br />
                        <span className="muted small">
                          {m ? (m.kcal == null ? 'kcal sin dato' : `${fmt(m.kcal)} kcal`) : 'cantidad no válida'}
                          {s.note && `, ${s.note}`}
                        </span>
                      </span>
                      <span className="paso">
                        <button aria-label={`Menos ${s.name}`} disabled={!ok || g! <= s.step} onClick={() => bump(-s.step)}>
                          −
                        </button>
                        <input inputMode="decimal" aria-label={`Gramos de ${s.name}`} aria-invalid={!ok} value={s.grams} onChange={(e) => set(e.target.value)} onFocus={(e) => e.target.select()} />
                        <button aria-label={`Más ${s.name}`} onClick={() => bump(s.step)}>
                          +
                        </button>
                      </span>
                      <button className="icon-btn" aria-label={`Quitar ${s.name}`} onClick={() => setPlate(plate.filter((x) => x.key !== s.key))}>
                        <X size={18} aria-hidden />
                      </button>
                    </li>
                  )
                })}
              </ul>
              <div className="cuando">
                <label className="field">
                  Comida
                  <select value={mealType} onChange={(e) => setParam('comida', e.target.value)}>
                    {MEAL_TYPES.map((m) => (
                      <option key={m.id} value={m.id}>
                        {mealLabel(m.id)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Hora
                  <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
                </label>
              </div>
            </>
          )}
          <button className="btn primary block" disabled={!valid || looking} onClick={() => void save()}>
            {looking ? 'Buscando alimentos…' : `Guardar ${mealLabel(mealType).toLowerCase()}`}
          </button>
        </section>
      )}
    </>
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
      <h1>Nuevo alimento</h1>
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
