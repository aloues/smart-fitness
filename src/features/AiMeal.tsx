import { useState } from 'react'
import { Camera, Sparkles, X } from 'lucide-react'
import { db, type Food, type MealItem, type MealType } from '../data/db'
import { analyzeMeal, hasAiConsent, setAiConsent } from '../data/ai'
import { cloud } from '../data/sync'
import { matchOwnFood, type AiItem } from '../domain/aiMeal'
import { scale } from '../domain/nutrition'
import { compressPhoto } from '../lib/image'
import { parseNum } from '../lib/parseNum'
import { useSession } from './useSession'

type Row = AiItem & { on: boolean; g: string }

/** Registrar una comida describiéndola o con una foto; la IA propone y el usuario revisa antes de guardar. */
export function AiMeal({ foods, mealType, date, onSaved }: { foods: Food[]; mealType: MealType; date: string; onSaved: () => void }) {
  const session = useSession()
  const [consent, setConsent] = useState(hasAiConsent)
  const [text, setText] = useState('')
  const [photo, setPhotoState] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const setPhoto = (f: File | null) => {
    if (preview) URL.revokeObjectURL(preview)
    setPhotoState(f)
    setPreview(f ? URL.createObjectURL(f) : null)
  }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [rows, setRows] = useState<Row[] | null>(null)

  if (!cloud) return null
  if (session === undefined) return null
  if (!session)
    return (
      <section className="card ai-card">
        <h2><Sparkles size={20} aria-hidden /> Registrar con IA</h2>
        <p className="muted small">Describe tu plato o tómale una foto. Necesitas iniciar sesión (en Ajustes) para usarlo.</p>
      </section>
    )
  if (!consent)
    return (
      <section className="card ai-card">
        <h2><Sparkles size={20} aria-hidden /> Registrar con IA</h2>
        <p className="small">
          La foto (reducida y sin ubicación) o el texto se envían a Google Gemini para reconocer los alimentos. En el plan gratis,
          <strong> Google puede usarlos para mejorar sus productos</strong>. No se guardan en Smart Fitness. Tú revisas todo antes de registrar.
        </p>
        <button className="btn primary" onClick={() => (setAiConsent(true), setConsent(true))}>
          Acepto, usar IA
        </button>
      </section>
    )

  async function analyze() {
    setBusy(true)
    setError(null)
    try {
      const items = await analyzeMeal({ text: text.trim() || undefined, image: photo ? await compressPhoto(photo) : undefined })
      if (!items.length) setError('No reconocí alimentos. Prueba con otra foto o describe el plato.')
      setRows(items.map((i) => ({ ...i, on: true, g: String(i.grams) })))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo analizar.')
    } finally {
      setBusy(false)
    }
  }

  const ready = rows?.flatMap((r) => {
    const g = parseNum(r.g)
    if (!r.on || g == null || !(g > 0) || g > 5000) return []
    const own = matchOwnFood(r, foods)
    return [{ r, g, own, m: scale(own ?? r, g) }]
  })

  async function save() {
    if (!ready?.length) return
    const now = new Date().toISOString()
    const items: MealItem[] = ready.map(({ r, g, own, m }) => ({
      ...m,
      id: crypto.randomUUID(),
      localDate: date,
      mealType,
      foodId: own?.id ?? 'ia',
      foodName: own?.name ?? r.name,
      grams: g,
      createdAt: now,
    }))
    await db.mealItems.bulkAdd(items)
    onSaved()
  }

  const r0 = (n: number | null) => (n == null ? '—' : Math.round(n))

  return (
    <section className="card ai-card" aria-label="Registrar con IA">
      <h2><Sparkles size={20} aria-hidden /> Registrar con IA</h2>
      {!rows ? (
        <>
          <label className="field">
            Describe lo que comiste
            <textarea rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ej.: lomo saltado con arroz, un vaso de chicha" />
          </label>
          <p className="muted small">Tip: en el teclado del teléfono puedes tocar el micrófono para dictar.</p>
          {preview && (
            <div className="ai-photo">
              <img src={preview} alt="Foto de la comida" />
              <button className="icon-btn round" aria-label="Quitar foto" onClick={() => setPhoto(null)}>
                <X size={18} aria-hidden />
              </button>
            </div>
          )}
          <div className="actions">
            <label className="btn">
              <Camera size={18} aria-hidden /> {photo ? 'Cambiar foto' : 'Foto'}
              <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
            </label>
            <button className="btn primary" disabled={busy || (!text.trim() && !photo)} onClick={() => void analyze()}>
              {busy ? 'Analizando…' : 'Analizar'}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="muted small">Revisa y corrige los gramos. Los valores son estimados; si ya tienes ese alimento guardado, se usan los tuyos.</p>
          <ul className="list">
            {rows.map((r, i) => {
              const own = matchOwnFood(r, foods)
              const g = parseNum(r.g)
              const m = g != null && g > 0 && g <= 5000 ? scale(own ?? r, g) : null
              const set = (p: Partial<Row>) => setRows(rows.map((x, j) => (j === i ? { ...x, ...p } : x)))
              return (
                <li key={i} className="ai-row">
                  <label className="ai-check">
                    <input type="checkbox" checked={r.on} onChange={(e) => set({ on: e.target.checked })} />
                    <span>
                      {own?.name ?? r.name}
                      <span className="muted small"> · {own ? 'tu alimento' : r.confidence < 0.5 ? 'poco seguro' : 'estimado'}</span>
                    </span>
                  </label>
                  <input className="ai-grams" inputMode="decimal" aria-label={`Gramos de ${r.name}`} value={r.g} onChange={(e) => set({ g: e.target.value })} />
                  <span className="muted small num">g · {m ? r0(m.kcal) : '—'} kcal</span>
                </li>
              )
            })}
          </ul>
          {ready && ready.length > 0 && (
            <p className="num small">
              Total: {r0(ready.reduce((s, x) => s + (x.m.kcal ?? 0), 0))} kcal · Proteína {r0(ready.reduce((s, x) => s + (x.m.protein_g ?? 0), 0))} g
            </p>
          )}
          <div className="actions">
            <button className="btn ghost" onClick={() => setRows(null)}>
              Volver
            </button>
            <button className="btn primary" disabled={!ready?.length} onClick={() => void save()}>
              Registrar {ready?.length ?? 0}
            </button>
          </div>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  )
}
