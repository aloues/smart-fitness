import type { Macros } from './nutrition'

/** Lo que devuelve la IA por alimento: gramos de la porción y valores estimados por 100 g (null = no sabe). */
export interface AiItem extends Macros {
  name: string
  grams: number
  confidence: number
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
    out.push({
      name,
      grams: Math.round(grams),
      kcal: num(i.kcal, 900),
      protein_g: num(i.protein_g, 100),
      carbs_g: num(i.carbs_g, 100),
      fat_g: num(i.fat_g, 100),
      confidence: num(i.confidence, 1) ?? 0,
    })
  }
  return out
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()

/** Si el usuario ya tiene un alimento con ese mismo nombre, sus valores mandan sobre la estimación de la IA. */
export function matchOwnFood<F extends Macros & { name: string }>(item: AiItem, foods: F[]): F | undefined {
  const n = norm(item.name)
  return foods.find((f) => norm(f.name) === n)
}
