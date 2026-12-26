import { useState, type FormEvent } from 'react'
import { Camera, Trash2 } from 'lucide-react'
import { fmt } from '../components/Plate'
import { readLabel } from '../data/ai'
import { hasConsent, useConsentLog } from '../data/consent'
import { db, type Food } from '../data/db'
import { cloud } from '../data/sync'
import type { LabelRead } from '../domain/aiMeal'
import { compressPhoto } from '../lib/image'
import { AiConsent } from './AiMeal'
import { useSession } from './useSession'
import { productUrl } from '../data/products'
import type { Product } from '../domain/barcode'
import { energyMismatch, EXTRAS, type ExtraKey, type MacroKey } from '../domain/nutrition'
import { parseNum } from '../lib/parseNum'

const MAIN = [
  ['kcal', 'Energía (kcal)'],
  ['protein_g', 'Proteína (g)'],
  ['carbs_g', 'Carbohidratos (g)'],
  ['fat_g', 'Grasas (g)'],
] as const
const KEYS = [...MAIN.map(([k]) => k), ...EXTRAS.map((e) => e.key)]
type Key = MacroKey | ExtraKey
const str = (n: number | null | undefined) => (n == null ? '' : String(Number(n.toPrecision(4))))
/** Tope posible en 100 g: grasa pura son 900 kcal y la sal pura, unos 39 g de sodio. */
const max = (k: Key) => (k === 'kcal' ? 950 : k === 'sodium_mg' ? 40_000 : 100)

type Props = { name?: string; food?: Food; draft?: { product: Product; fromOff: boolean }; onSaved: (f: Food) => void; onCancel: () => void; onDelete?: () => void }

/** Un alimento con los valores de su etiqueta: nuevo, traído por código de barras o uno propio que se corrige. */
export function FoodForm({ name: initialName = '', food, draft, onSaved, onCancel, onDelete }: Props) {
  const from = food ?? draft?.product
  const [name, setName] = useState(from?.name || initialName)
  const [brand, setBrand] = useState(from?.brand ?? '')
  const [serving, setServing] = useState(str(from?.servingG))
  const [perServing, setPerServing] = useState(false)
  const [vals, setVals] = useState<Partial<Record<Key, string>>>({}) // solo lo que se tocó: el resto conserva su valor exacto
  const [askServing, setAskServing] = useState(false)
  const edited = Object.keys(vals).length > 0

  const servingG = parseNum(serving)
  const badServing = Number.isNaN(servingG) || (servingG != null && (servingG <= 0 || servingG > 2000)) || (perServing && servingG == null)
  const portion = perServing ? (badServing ? null : servingG! / 100) : 1
  const shown = (k: Key) => vals[k] ?? (portion && from?.[k] != null ? str(from[k] * portion) : '')
  const typed = (k: Key) => parseNum(vals[k] ?? '')
  const per100 = Object.fromEntries(KEYS.map((k) => [k, k in vals ? (typed(k) == null ? null : typed(k)! / (portion ?? 1)) : (from?.[k] ?? null)])) as Record<Key, number | null>
  const bad = (k: Key) => Number.isNaN(per100[k]) || (per100[k] ?? 0) > max(k)
  /** Cambiar de base convierte lo escrito: los mismos números con otra base serían otro alimento. */
  function setBase(serv: boolean) {
    if (serv === perServing) return
    if (edited) {
      // Sin saber cuánto pesa la porción no hay conversión posible.
      if (!servingG || badServing || KEYS.some(bad)) return setAskServing(true)
      const f = serv ? servingG / 100 : 100 / servingG
      setVals(Object.fromEntries(Object.keys(vals).map((k) => [k, typed(k as Key) == null ? '' : str(typed(k as Key)! * f)])))
    }
    setAskServing(false)
    setPerServing(serv)
  }
  const [read, setRead] = useState<LabelRead['base'] | null>(null)
  /** Lo leído reemplaza a los números del formulario; el nombre y la marca ya escritos se respetan. */
  function fill(l: LabelRead) {
    setName((n) => n.trim() || l.name)
    setBrand((b) => b.trim() || l.brand)
    // Por porción sin gramos: los de antes serían de otra porción, así que se vuelven a pedir.
    if (l.servingG || l.base === 'porcion') setServing(str(l.servingG))
    setPerServing(l.base === 'porcion')
    setVals(Object.fromEntries(KEYS.map((k) => [k, str(l.values[k])])))
    setAskServing(false)
    setRead(l.base)
  }
  const invalid = KEYS.some(bad) || badServing
  const est = invalid ? null : energyMismatch(per100)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim() || invalid) return
    const barcode = food?.barcode ?? draft?.product.barcode
    const saved: Food = {
      ...food,
      id: food?.id ?? crypto.randomUUID(),
      name: name.trim(),
      brand: brand.trim() || undefined,
      source: draft?.fromOff && !edited ? 'openfoodfacts' : food && !edited ? food.source : barcode || read || brand.trim() ? 'etiqueta' : 'personal',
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
      <input inputMode="decimal" value={shown(k)} onChange={(e) => setVals({ ...vals, [k]: e.target.value })} aria-invalid={bad(k)} />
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
      <LabelPhoto onRead={fill} />
      {read && (
        <p className="tip small" role="status">
          Leído {read === 'porcion' ? 'de la columna por porción' : `de la columna por 100 ${read === '100ml' ? 'ml' : 'g'}`}. La IA puede equivocarse: compara cada número con el envase.
          {read === '100ml' && ' Aquí se toma 1 ml como 1 g.'}
          {read === 'porcion' && !servingG && ' Falta cuántos gramos tiene la porción.'}
        </p>
      )}
      <label className="field">
        Nombre
        <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus={!from} />
      </label>
      <label className="field">
        Marca (opcional)
        <input value={brand} onChange={(e) => setBrand(e.target.value)} />
      </label>
      <div className="segmented" role="group" aria-label="Los valores son">
        <button type="button" aria-pressed={!perServing} onClick={() => setBase(false)}>
          Por 100 g
        </button>
        <button type="button" aria-pressed={perServing} onClick={() => setBase(true)}>
          Por porción
        </button>
      </div>
      <label className="field">
        {perServing ? 'Gramos de la porción' : 'Gramos de una porción (opcional)'}
        <input inputMode="decimal" value={serving} onChange={(e) => (setServing(e.target.value), setAskServing(false))} aria-invalid={badServing && (serving !== '' || perServing)} />
      </label>
      {askServing && (
        <p className="error" role="alert">
          Para cambiar, primero pon cuántos gramos tiene la porción y revisa los números.
        </p>
      )}
      {perServing && <p className="muted small">Si la etiqueta solo da ml: en agua, leche o gaseosa, 1 ml pesa casi 1 g. El aceite pesa menos y la miel, más.</p>}
      <p className="muted small">Deja en blanco lo que no sepas: se guarda como desconocido, no como cero.</p>
      <div className="grid2">{MAIN.map(([k, label]) => input(k, label))}</div>
      <details key={read} open={EXTRAS.some((e) => from?.[e.key] != null || vals[e.key])}>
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
      {onDelete && (
        <button type="button" className="btn ghost danger" onClick={onDelete}>
          <Trash2 size={18} aria-hidden /> Borrar alimento
        </button>
      )}
    </form>
  )
}

/** Foto de la tabla nutricional. Solo aparece con cuenta: la lectura se hace en internet. */
function LabelPhoto({ onRead }: { onRead: (l: LabelRead) => void }) {
  const session = useSession()
  useConsentLog()
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!cloud || !session) return null

  async function read(photo: File) {
    setBusy(true)
    setError('')
    try {
      // Más grande que la foto de un plato: los números de la etiqueta son pequeños.
      const label = await readLabel(await compressPhoto(photo, 1400, 0.7))
      if (label) onRead(label)
      else setError('No encontré una tabla nutricional en la foto. Acércate, con buena luz y sin reflejos, o escribe los números.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo leer la etiqueta.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      {asking ? (
        <AiConsent uid={session.user.id} onAccept={() => setAsking(false)} />
      ) : hasConsent('ia', session.user.id) ? (
        <label className={`btn${busy ? ' ocupado' : ''}`}>
          <Camera size={18} aria-hidden /> <span role="status">{busy ? 'Leyendo la etiqueta…' : 'Leer la etiqueta con una foto'}</span>
          <input
            className="sr-only"
            type="file"
            accept="image/*"
            capture="environment"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void read(f)
            }}
          />
        </label>
      ) : (
        <button type="button" className="btn" onClick={() => setAsking(true)}>
          <Camera size={18} aria-hidden /> Leer la etiqueta con una foto
        </button>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </>
  )
}
