import { useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { Camera, ChevronUp, MessageSquareText, Plus, ScanBarcode, Search, Trash2, X } from 'lucide-react'
import { goBack } from '../components/Back'
import { FavoriteText, SaveFavorite } from '../components/Favorite'
import { fmt, MacroLine, Plate, shown } from '../components/Plate'
import { toast } from '../components/Toast'
import { db, favorites, foodLabel, MEAL_TYPES, type Favorite, type Food, type MealItem } from '../data/db'
import { IDEA, listFavorites, saveIdea } from '../data/favorites'
import { matchOwnFood, plainText, type AiItem } from '../domain/aiMeal'
import type { Product } from '../domain/barcode'
import { withBasics } from '../data/foodCatalog'
import { mealByHour, rankFoods } from '../domain/day'
import { progress, scale, sum, times, type Nutrients } from '../domain/nutrition'
import { toHHMM } from '../domain/schedule'
import { localDate, longDate } from '../lib/dates'
import { parseNum } from '../lib/parseNum'
import { Swipe } from '../components/Swipe'
import { AiMeal } from './AiMeal'
import { BarcodeScan } from './BarcodeScan'
import { mealLabel } from './DayLine'
import { FoodForm } from './FoodForm'
import { RecipeForm } from './RecipeForm'
import { useDay } from './useDay'

/** Un alimento en el plato, todavía sin guardar. */
type Staged = { key: string; foodId: string; name: string; per100: Nutrients; grams: string; step: number; note?: string; batch?: string }

/** De cuánto en cuánto suma un alimento y qué lo explica. */
const portion = (f: Food) => ({ step: f.servingG ? Math.round(f.servingG) || 1 : 10, note: f.servingG ? `1 porción son ${Math.round(f.servingG)} g` : undefined })

const MODES = [
  { id: 'foto', label: 'Foto', Icon: Camera },
  { id: 'codigo', label: 'Código', Icon: ScanBarcode },
  { id: 'texto', label: 'Describir', Icon: MessageSquareText },
  { id: 'buscar', label: 'Buscar', Icon: Search },
] as const

/** Tu plato: se juntan alimentos de una foto, un texto o la lista propia, y se guarda una sola vez. */
export function AddFood() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [now] = useState(() => new Date()) // fijo: pasada la medianoche el plato sigue siendo de su día
  const date = params.get('fecha') ?? localDate(now)
  const mealType = MEAL_TYPES.find((m) => m.id === params.get('comida'))?.id ?? mealByHour(now.getHours())
  const mode = MODES.find((m) => m.id === params.get('modo'))?.id ?? 'buscar'
  const setParam = (k: string, v: string) => setParams((p) => (p.set(k, v), p), { replace: true })

  const [time, setTime] = useState(() => params.get('hora') ?? (date === localDate(now) ? toHHMM(now.getHours() * 60 + now.getMinutes()) : ''))
  const [plate, setPlate] = useState<Staged[]>([])
  const [open, setOpen] = useState(false)
  const [pendingAi, setPendingAi] = useState(0) // se cuentan: uno que termina no debe dar por terminado a otro
  const looking = pendingAi > 0
  const setLooking = (b: boolean) => setPendingAi((n) => n + (b ? 1 : -1))
  const saving = useRef(false)
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState<'alimento' | 'receta' | null>(null)
  const [scans, setScans] = useState(0) // cada producto escaneado vuelve a abrir la cámara
  const [draft, setDraft] = useState<{ product: Product; fromOff: boolean } | null>(null)
  const [fixing, setFixing] = useState<Food | null>(null)
  const day = useDay(date)
  const data = useLiveQuery(async () => {
    const [foods, items] = await Promise.all([db.foods.toArray(), db.mealItems.toArray()])
    return { foods, items }
  }, [])
  const favs = useLiveQuery(listFavorites, [])
  const foods = data?.foods ?? []
  const all = withBasics(foods)
  const q = plainText(query)
  const shownFavs = (favs ?? []).filter((f) => plainText(`${f.name} ${f.items.map((i) => i.name).join(' ')}`).includes(q))
  const matches = data ? rankFoods(all, data.items, mealType).filter(({ food: f }) => plainText(`${f.name} ${f.brand ?? ''}`).includes(q)) : []
  // Al buscar manda lo escrito: una sola lista.
  const usual = q ? [] : matches.filter((m) => m.usual).slice(0, 5)
  const others = matches.filter((m) => !usual.includes(m))
  const basics = q ? [] : others.filter((m) => !m.used && m.food.source === 'referencia' && !m.food.createdAt)
  const rest = others.filter((m) => !basics.includes(m)).slice(0, 60)

  /** Lo que ya está en el plato suma otra porción a su fila, en vez de repetirse. */
  const add = (food: Food, grams: number) =>
    setPlate((p) => p.some((x) => x.foodId === food.id) ? p.map((x, i) => (i === p.findIndex((y) => y.foodId === food.id) ? { ...x, grams: String((parseNum(x.grams) || 0) + grams) } : x)) : [...p, { key: crypto.randomUUID(), foodId: food.id, name: foodLabel(food), per100: food, grams: String(grams), ...portion(food) }])
  const drop = (key: string) => {
    const gone = plate.find((x) => x.key === key)
    if (!gone) return
    setPlate((p) => p.filter((x) => x.key !== key))
    toast(`Quitado: ${gone.name}`, () => setPlate((p) => [...p, gone]))
  }
  const addAi = (items: AiItem[], batch: string) => {
    setPlate((p) => [
      ...p.filter((x) => x.batch !== batch), // analizar otra vez la misma foto reemplaza su propuesta, no la duplica
      ...items.map((i) => {
        const own = matchOwnFood(i, foods)
        return { key: crypto.randomUUID(), foodId: own?.id ?? 'ia', name: own?.name ?? i.name, per100: own ?? i, grams: String(i.grams), step: 10, batch, note: [i.portion, own ? 'con tus valores' : i.confidence < 0.5 ? 'poco seguro, revísalo' : 'estimado'].filter(Boolean).join(', ') }
      }),
    ])
    setOpen(true)
  }
  const addFavorite = (f: Favorite) => {
    setPlate((p) => [...p, ...f.items.map((i) => ({ key: crypto.randomUUID(), foodId: i.foodId, name: i.name, per100: i, grams: String(i.grams), step: 10 }))])
    setOpen(true)
  }
  const dropFavorite = async (f: Favorite) => {
    await favorites.delete(f.id)
    toast(`Favorita eliminada: ${f.name}`, () => favorites.put(f))
  }
  const keepIdea = async () => toast(`Favorita guardada: ${IDEA.name}`, await saveIdea())
  const closeForm = () => (setCreating(null), setDraft(null), setFixing(null))
  const created = (f: Food) => (closeForm(), setQuery(''), setScans((n) => n + 1), add(f, Math.round(f.servingG ?? 100)), setOpen(true))
  const fixed = (f: Food) => (closeForm(), setPlate((p) => p.map((s) => (s.foodId === f.id ? { ...s, per100: f, name: foodLabel(f), ...(!s.batch && portion(f)) } : s))))

  // Foto de la galería: la comida se pone en el día y la hora en que se tomó (se puede corregir).
  const pickedAt = (d: Date) => {
    setParams((p) => (p.set('fecha', localDate(d)), p.set('comida', mealByHour(d.getHours())), p), { replace: true })
    setTime(toHHMM(d.getHours() * 60 + d.getMinutes()))
  }
  const leave = () => goBack(navigate, `/nutricion?fecha=${date}`)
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

  if (fixing?.recipe) return <RecipeForm food={fixing} foods={all} onCancel={closeForm} onCreated={fixed} />
  if (creating === 'receta') return <RecipeForm initialName={query} foods={all} onCancel={closeForm} onCreated={created} />
  if (fixing) return <FoodForm food={fixing} onCancel={closeForm} onSaved={fixed} />
  if (creating || draft) return <FoodForm name={query} draft={draft ?? undefined} onCancel={closeForm} onSaved={created} />

  const foodList = (list: typeof matches) => (
    <ul className="list">
      {list.map(({ food: f, grams }) => {
        const here = plate.find((s) => s.foodId === f.id)
        const m = scale(f, grams)
        return (
          <li key={f.id} className={here && 'fila-fav'}>
            <button className="list-row pick" onClick={() => add(f, grams)} aria-label={`Poner ${f.name}, ${fmt(grams)} g, en el plato`}>
              <span>
                <b>{f.name}</b>
                {f.brand && <span className="muted"> {f.brand}</span>}
                <br />
                <span className="muted small">
                  {here && <b className="puesto-txt">En tu plato: {here.grams} g. </b>}
                  {here ? 'Toca para sumar ' : ''}
                  {fmt(grams)} g, {m.kcal == null ? 'kcal sin dato' : `${fmt(m.kcal)} kcal`}
                  {m.protein_g != null && `, ${fmt(m.protein_g)} g de proteína`}
                </span>
              </span>
              <span className="icon-btn lleno" aria-hidden>
                <Plus size={20} />
              </span>
            </button>
            {here && (
              <button className="icon-btn" onClick={() => drop(here.key)} aria-label={`Sacar ${f.name} del plato`}>
                <Trash2 size={18} aria-hidden />
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )

  // Cómo quedaría el día si se guarda este plato.
  const left = (k: 'kcal' | 'protein_g') => day && progress(day.goal?.[k], day.totals[k].value + total[k].value)
  const [k, p] = [left('kcal'), left('protein_g')]

  return (
    <>
      <header className="page-head" style={{ flexWrap: 'nowrap' }}>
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
            <span className="sr-only">Buscar un alimento</span>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar un alimento" enterKeyHint="search" style={{ background: 'var(--card)' }} />
          </label>
          {usual.length > 0 && (
            <section className="favoritas-cab" aria-label="Lo que sueles comer">
              <h2>Lo que sueles comer</h2>
              {foodList(usual)}
            </section>
          )}
          {favs?.length === 0 && !q && (
            <div className="list-row">
              <span className="muted small">Aún sin favoritas. Un ejemplo: {IDEA.name.toLowerCase()}.</span>
              <button className="btn" onClick={() => void keepIdea()} aria-label={`Guardar ${IDEA.name} como favorita`}>
                Guardar
              </button>
            </div>
          )}
          {shownFavs.length > 0 && (
            <section className="favoritas-cab" aria-label="Favoritas">
              <h2>Favoritas</h2>
              <ul className="list">
                {shownFavs.map((f) => (
                  <li key={f.id}>
                    <Swipe className="fila-fav" onDelete={() => dropFavorite(f)}>
                    <button className="list-row pick" onClick={() => addFavorite(f)} aria-label={`Poner ${f.name} en el plato`} aria-describedby={f.id}>
                      <FavoriteText fav={f} />
                      <span className="icon-btn lleno" aria-hidden>
                        <Plus size={20} />
                      </span>
                    </button>
                    <button className="icon-btn" onClick={() => void dropFavorite(f)} aria-label={`Eliminar la favorita ${f.name}`}>
                      <Trash2 size={18} aria-hidden />
                    </button>
                    </Swipe>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {data && matches.length === 0 && <p className="muted">Ningún alimento se llama así. Créalo aquí abajo o usa una foto.</p>}
          {rest.length > 0 && (usual.length > 0 || shownFavs.length > 0) && !q && <h2>Tus otros alimentos</h2>}
          {rest.length > 0 && foodList(rest)}
          <div className="grid2">
            <button className="btn" onClick={() => setCreating('alimento')}>
              Crear alimento
            </button>
            <button className="btn" onClick={() => setCreating('receta')}>
              Crear receta
            </button>
          </div>
          {basics.length > 0 && (
            <details className="card dia" open={!foods.length}>
              <summary>Alimentos básicos</summary>
              <p className="muted small">Valores de referencia. Si tu producto trae etiqueta, crea el tuyo.</p>
              {foodList(basics)}
            </details>
          )}
        </>
      ) : mode === 'codigo' ? (
        <BarcodeScan key={scans} onFood={created} onDraft={(product, fromOff) => setDraft({ product, fromOff })} onBusy={setLooking} />
      ) : (
        <AiMeal key={mode} mode={mode} onItems={addAi} onBusy={setLooking} onPicked={pickedAt} />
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
                  const own = all.find((f) => f.id === s.foodId)
                  const set = (grams: string) => setPlate(plate.map((x) => (x.key === s.key ? { ...x, grams } : x)))
                  const bump = (d: number) => set(String(Math.max(s.step, Math.round((ok ? g! : 0) + d))))
                  return (
                    <li key={s.key}>
                    <Swipe className="ing" onDelete={() => drop(s.key)}>
                      <span>
                        <b>{s.name}</b>
                        <br />
                        <span className="muted small">
                          {m ? (m.kcal == null ? 'kcal sin dato' : `${fmt(m.kcal)} kcal`) : 'cantidad no válida'}
                          {s.note && `, ${s.note}`}
                        </span>
                        {own && (
                          <button className="link small" onClick={() => setFixing(own)} aria-label={`Corregir valores de ${s.name}`}>
                            Corregir valores
                          </button>
                        )}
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
                      <button className="icon-btn" aria-label={`Quitar ${s.name}`} onClick={() => drop(s.key)}>
                        <Trash2 size={18} aria-hidden />
                      </button>
                    </Swipe>
                    </li>
                  )
                })}
              </ul>
              <details>
                <summary>
                  {mealLabel(mealType)}, {date === localDate(now) ? 'hoy' : longDate(date)}
                  {time && `, ${time}`}
                </summary>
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
                  Día
                  <input type="date" value={date} max={localDate(now)} onChange={(e) => e.target.value && setParam('fecha', e.target.value)} />
                </label>
                <label className="field">
                  Hora
                  <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
                </label>
              </div>
              </details>
            </>
          )}
          {open && valid && <SaveFavorite where="este plato" items={rows.map(({ s, g }) => ({ foodId: s.foodId, name: s.name, grams: g!, ...times(s.per100, 1) }))} />}
          <button className="btn primary block" disabled={!valid || looking} onClick={() => void save()}>
            {looking ? 'Buscando alimentos…' : `Guardar ${mealLabel(mealType).toLowerCase()}`}
          </button>
        </section>
      )}
    </>
  )
}
