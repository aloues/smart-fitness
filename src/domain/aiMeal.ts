import { energyMismatch, type ExtraKey, type MacroKey, type Macros } from './nutrition'

/** Lo que devuelve la IA por alimento: gramos de la porción y valores estimados por 100 g (null = no sabe). */
export interface AiItem extends Macros {
  name: string
  grams: number
  confidence: number
  /** La porción en palabras («1 taza»), para comprobar de un vistazo si acertó. */
  portion?: string
}

/**
 * Los cuatro números tienen que contar lo mismo. Menos kcal de las que suman sus macros es imposible: manda la suma.
 * Más kcal puede ser alcohol: se deja, pero se marca para revisar. Más de 100 g de macros en 100 g también es un error.
 */
export function checkAiItem(i: AiItem): AiItem {
  const heavy = (i.protein_g ?? 0) + (i.carbs_g ?? 0) + (i.fat_g ?? 0) > 105
  const est = energyMismatch(i)
  if (!heavy && est == null) return i
  const doubt = { ...i, confidence: Math.min(i.confidence, 0.4) }
  return !heavy && est != null && est > i.kcal! ? { ...doubt, kcal: Math.min(900, Math.round(est)) } : doubt
}

const num = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : null)

/** Valida de nuevo en el cliente: la respuesta de un servicio externo es un dato, no se confía en ella. */
export function sanitizeAiItems(raw: unknown): AiItem[] {
  const list = raw && typeof raw === 'object' && Array.isArray((raw as { items?: unknown }).items) ? (raw as { items: unknown[] }).items : []
  const out: AiItem[] = []
  for (const r of list.slice(0, 15)) {
    if (!r || typeof r !== 'object') continue
    const i = r as Record<string, unknown>
    const name = typeof i.name === 'string' ? i.name.trim().slice(0, 80) : ''
    const grams = num(i.grams, 2000)
    if (!name || !grams) continue
    const portion = typeof i.portion === 'string' ? i.portion.trim().slice(0, 40) : ''
    out.push(checkAiItem({
      name,
      grams: Math.round(grams),
      kcal: num(i.kcal, 900),
      protein_g: num(i.protein_g, 100),
      carbs_g: num(i.carbs_g, 100),
      fat_g: num(i.fat_g, 100),
      confidence: num(i.confidence, 1) ?? 0,
      ...(portion && { portion }),
    }))
  }
  return out
}

const LABEL_MAX: Record<MacroKey | ExtraKey, number> = { kcal: 9000, protein_g: 1000, carbs_g: 1000, fat_g: 1000, fiber_g: 1000, sugar_g: 1000, satfat_g: 1000, sodium_mg: 40_000 }
/** Etiqueta leída: los números como están impresos y de qué columna salen. Los gramos por porción van aparte. */
export type LabelRead = { name: string; brand: string; base: '100g' | '100ml' | 'porcion'; servingG: number | null; values: Partial<Record<MacroKey | ExtraKey, number>> }

/** Valida la lectura de una etiqueta. Lo que no se leyó no aparece en `values`; null = no hay tabla legible. */
export function sanitizeLabel(raw: unknown): LabelRead | null {
  const l = (raw as { label?: Record<string, unknown> } | null)?.label
  if (!l || typeof l !== 'object') return null
  const base = (['100g', '100ml', 'porcion'] as const).find((b) => b === l.base)
  const values = Object.fromEntries(Object.entries(LABEL_MAX).flatMap(([k, max]) => (num(l[k], max) == null ? [] : [[k, l[k]]])))
  if (!base || !Object.keys(values).length) return null
  const text = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 80) : '')
  return { name: text(l.name), brand: text(l.brand), base, servingG: num(l.serving_g, 2000) || null, values }
}

/** Sin tildes ni mayúsculas, para comparar y buscar. */
export const plainText = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()

/** Si el usuario ya tiene un alimento con ese mismo nombre, sus valores mandan sobre la estimación de la IA. */
export function matchOwnFood<F extends Macros & { name: string }>(item: AiItem, foods: F[]): F | undefined {
  const n = plainText(item.name)
  return foods.find((f) => plainText(f.name) === n)
}
