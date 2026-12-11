import { useState, type FormEvent } from 'react'
import { fmt } from '../components/Plate'
import { db, type Food } from '../data/db'
import { productUrl } from '../data/products'
import type { Product } from '../domain/barcode'
import { energyMismatch, EXTRAS, times, type ExtraKey, type MacroKey } from '../domain/nutrition'
import { parseNum } from '../lib/parseNum'

const MAIN = [
  ['kcal', 'Energía (kcal)'],
  ['protein_g', 'Proteína (g)'],
  ['carbs_g', 'Carbohidratos (g)'],
  ['fat_g', 'Grasas (g)'],
] as const
const KEYS = [...MAIN.map(([k]) => k), ...EXTRAS.map((e) => e.key)]
type Key = MacroKey | ExtraKey
const str = (n: number | null | undefined) => (n == null ? '' : String(Math.round(n * 100) / 100))
/** Tope posible en 100 g: grasa pura son 900 kcal y la sal pura, unos 39 g de sodio. */
const max = (k: Key) => (k === 'kcal' ? 950 : k === 'sodium_mg' ? 40_000 : 100)

type Props = { name?: string; food?: Food; draft?: { product: Product; fromOff: boolean }; onSaved: (f: Food) => void; onCancel: () => void }

/** Un alimento con los valores de su etiqueta: nuevo, traído por código de barras o uno propio que se corrige. */
export function FoodForm({ name: initialName = '', food, draft, onSaved, onCancel }: Props) {
  const from = food ?? draft?.product
  const [name, setName] = useState(from?.name || initialName)
  const [brand, setBrand] = useState(from?.brand ?? '')
  const [serving, setServing] = useState(str(from?.servingG))
  const [perServing, setPerServing] = useState(false)
  const [vals, setVals] = useState<Partial<Record<Key, string>>>(() => Object.fromEntries(KEYS.map((k) => [k, str(from?.[k])])))
  const [edited, setEdited] = useState(false)

  const servingG = parseNum(serving)
  const badServing = Number.isNaN(servingG) || (servingG != null && (servingG <= 0 || servingG > 2000)) || (perServing && servingG == null)
  const typed = Object.fromEntries(KEYS.map((k) => [k, parseNum(vals[k] ?? '')])) as Record<Key, number | null>
  const per100 = perServing && !badServing ? times(typed, 100 / servingG!) : typed
  const bad = (k: Key) => Number.isNaN(typed[k]) || (per100[k] ?? 0) > max(k)
  const invalid = KEYS.some(bad) || badServing
  const est = invalid ? null : energyMismatch(per100 as typeof typed)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim() || invalid) return
    const barcode = food?.barcode ?? draft?.product.barcode
    const saved: Food = {
      ...food,
      id: food?.id ?? crypto.randomUUID(),
      name: name.trim(),
      brand: brand.trim() || undefined,
      source: draft?.fromOff && !edited ? 'openfoodfacts' : food && !edited ? food.source : barcode || brand.trim() ? 'etiqueta' : 'personal',
      createdAt: food?.createdAt ?? new Date().toISOString(),
      ...(barcode && { barcode }),
      servingG: servingG ?? undefined,
      kcal: per100.kcal,
      protein_g: per100.protein_g,
      carbs_g: per100.carbs_g,
      fat_g: per100.fat_g,
      ...Object.fromEntries(EXTRAS.map(({ key }) => [key, per100[key] ?? undefined])),
    }
    await db.foods.put(saved)
    onSaved(saved)
  }

  const input = (k: Key, label: string) => (
    <label key={k} className="field">
      {label}
      <input inputMode="decimal" value={vals[k] ?? ''} onChange={(e) => (setVals({ ...vals, [k]: e.target.value }), setEdited(true))} aria-invalid={bad(k)} />
    </label>
  )
  return (
    <form className="card" onSubmit={submit}>
      <h1>{food ? 'Corregir alimento' : draft?.fromOff ? 'Revisa el producto' : 'Nuevo alimento'}</h1>
      {draft?.fromOff && (
        <p className="small">
          Datos de <a href={productUrl(draft.product.barcode)} target="_blank" rel="noreferrer">Open Food Facts</a>, que llena el público. Compáralos con tu etiqueta antes de guardar.
        </p>
      )}
      {food && <p className="muted small">Lo que ya registraste no cambia; los valores nuevos valen desde ahora.</p>}
      <label className="field">
        Nombre
        <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus={!from} />
      </label>
      <label className="field">
        Marca (opcional)
        <input value={brand} onChange={(e) => setBrand(e.target.value)} />
      </label>
      <div className="segmented" role="group" aria-label="Los valores son">
        <button type="button" aria-pressed={!perServing} onClick={() => setPerServing(false)}>
          Por 100 g
        </button>
        <button type="button" aria-pressed={perServing} onClick={() => setPerServing(true)}>
          Por porción
        </button>
      </div>
      <label className="field">
        {perServing ? 'Gramos o ml de la porción' : 'Gramos de una porción (opcional)'}
        <input inputMode="decimal" value={serving} onChange={(e) => setServing(e.target.value)} aria-invalid={badServing && (serving !== '' || perServing)} />
      </label>
      <p className="muted small">Deja en blanco lo que no sepas: se guarda como desconocido, no como cero.</p>
      <div className="grid2">{MAIN.map(([k, label]) => input(k, label))}</div>
      <details open={EXTRAS.some((e) => from?.[e.key] != null)}>
        <summary>Fibra, azúcares, grasa saturada y sodio</summary>
        <div className="grid2">{EXTRAS.map((e) => input(e.key, `${e.label} (${e.unit})`))}</div>
      </details>
      {KEYS.some(bad) && <p className="error">Revisa los números marcados: no caben en {perServing ? 'esa porción' : '100 g'}.</p>}
      {est != null && (
        <p className="tip small" role="status">
          Con esos macros saldrían unas {fmt(est)} kcal por 100 g, no {fmt(per100.kcal!)}. Puede ser correcto (fibra, alcohol), pero revisa la etiqueta.
        </p>
      )}
      <div className="actions">
        <button type="button" className="btn ghost" onClick={onCancel}>
          Volver
        </button>
        <button className="btn primary" disabled={!name.trim() || invalid}>
          {food ? 'Guardar cambios' : 'Guardar alimento'}
        </button>
      </div>
    </form>
  )
}
