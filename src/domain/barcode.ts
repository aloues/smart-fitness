// Códigos de producto y lectura de la ficha de Open Food Facts. Funciones puras.
import type { Nutrients } from './nutrition'

/** Deja un código EAN-8, UPC-A o EAN-13 en su forma canónica, o null si el dígito de control no cuadra. */
export function normalizeBarcode(raw: string) {
  const d = raw.replace(/[\s-]/g, '')
  if (!/^(\d{8}|\d{12,13})$/.test(d)) return null
  // Desde la derecha, los dígitos pesan 1, 3, 1, 3… y la suma debe ser múltiplo de 10.
  const sum = [...d].reverse().reduce((a, c, i) => a + Number(c) * (i % 2 ? 3 : 1), 0)
  if (sum % 10) return null
  return d.length === 12 ? `0${d}` : d // UPC-A es un EAN-13 que empieza en 0
}

export type Product = Nutrients & { barcode: string; name: string; brand: string; servingG: number | null }

/** Número razonable por 100 g, o null: la ficha la llena el público y puede venir vacía o mal. */
const num = (v: unknown, max: number, factor = 1) => {
  const n = typeof v === 'string' && v.trim() ? Number(v) : v
  return typeof n === 'number' && n >= 0 && n * factor <= max ? Number((n * factor).toPrecision(6)) : null
}
const text = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 80) : '')

/** Respuesta de Open Food Facts → borrador para revisar. Lo que falta queda en null, nunca en cero. */
export function parseProduct(data: unknown, barcode: string): Product | null {
  const p = (data as { product?: Record<string, unknown> } | null)?.product
  if (!p || typeof p !== 'object') return null
  const n = (p.nutriments ?? {}) as Record<string, unknown>
  return {
    barcode,
    name: text(p.product_name_es) || text(p.product_name),
    brand: text(p.brands).split(',')[0].trim(),
    servingG: num(p.serving_quantity, 2000) || null,
    kcal: num(n['energy-kcal_100g'], 950) ?? num(n['energy_100g'], 950, 1 / 4.184),
    protein_g: num(n['proteins_100g'], 100),
    carbs_g: num(n['carbohydrates_100g'], 100),
    fat_g: num(n['fat_100g'], 100),
    fiber_g: num(n['fiber_100g'], 100),
    sugar_g: num(n['sugars_100g'], 100),
    satfat_g: num(n['saturated-fat_100g'], 100),
    sodium_mg: num(n['sodium_100g'], 40_000, 1000),
  }
}
