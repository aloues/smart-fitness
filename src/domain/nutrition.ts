// Motor nutricional determinista (MASTER_PROMPT §4.2). null = dato desconocido, nunca cero.

export const MACROS = ['kcal', 'protein_g', 'carbs_g', 'fat_g'] as const
export type MacroKey = (typeof MACROS)[number]
export type Macros = Record<MacroKey, number | null>

/** Nutrientes que solo algunas fuentes traen. Ausente = sin dato. */
export const EXTRAS = [
  { key: 'fiber_g', label: 'Fibra', unit: 'g' },
  { key: 'sugar_g', label: 'Azúcares', unit: 'g' },
  { key: 'satfat_g', label: 'Grasa saturada', unit: 'g' },
  { key: 'sodium_mg', label: 'Sodio', unit: 'mg' },
] as const
export type ExtraKey = (typeof EXTRAS)[number]['key']
export type Nutrients = Macros & Partial<Record<ExtraKey, number | null>>

/** Multiplica cada dato conocido; lo desconocido sigue desconocido. */
export function times(m: Nutrients, f: number): Nutrients {
  const out = {} as Nutrients
  for (const k of MACROS) out[k] = m[k] == null ? null : m[k] * f
  for (const { key } of EXTRAS) if (m[key] != null) out[key] = m[key] * f
  return out
}

/** Valores por 100 g escalados a la cantidad registrada. */
export function scale(per100: Nutrients, grams: number): Nutrients {
  if (!(grams > 0) || grams > 5000) throw new RangeError('Cantidad fuera de rango (1–5000 g)')
  return times(per100, grams / 100)
}

/** Suma de cada nutriente extra y cuántos registros lo traen: el total solo vale para esos. */
export const sumExtras = (items: Nutrients[]) =>
  EXTRAS.map((e) => {
    const known = items.flatMap((i) => i[e.key] ?? [])
    return { ...e, value: known.reduce((a, v) => a + v, 0), known: known.length }
  })

/**
 * ¿La energía declarada cuadra con 4·P + 4·C + 9·G? Devuelve la estimada si se aleja mucho, o null si cuadra o falta un dato.
 * Es solo un aviso: fibra, alcohol y polioles explican diferencias reales, y la etiqueta manda.
 */
export function energyMismatch(m: Macros) {
  if (MACROS.some((k) => m[k] == null)) return null
  const est = 4 * m.protein_g! + 4 * m.carbs_g! + 9 * m.fat_g!
  return Math.abs(est - m.kcal!) > Math.max(20, 0.2 * Math.max(est, m.kcal!)) ? est : null
}

/** Suma de lo conocido + cuántos registros no tienen ese dato (para mostrar "incompleto"). */
export type Total = { value: number; missing: number }
export function sum(items: Macros[]): Record<MacroKey, Total> {
  const out = {} as Record<MacroKey, Total>
  for (const k of MACROS) {
    out[k] = { value: 0, missing: 0 }
    for (const it of items) {
      const v = it[k]
      if (v == null) out[k].missing++
      else out[k].value += v
    }
  }
  return out
}

/** Hay registros y ninguno trae el dato: no es cero, es desconocido. */
export const isUnknown = (t: Total) => t.missing > 0 && t.value === 0

/** Restante y exceso por separado; sin meta (null o 0) no hay progreso. */
export function progress(target: number | null | undefined, consumed: number) {
  if (!target || target <= 0) return null
  return {
    remaining: Math.max(0, target - consumed),
    excess: Math.max(0, consumed - target),
    ratio: Math.min(1, consumed / target),
  }
}

const PER_G = { protein_g: 4, carbs_g: 4, fat_g: 9 } as const

/**
 * Reparto de un aro (0 a 1): cuánto se llena con lo comido y qué tramo le toca a cada macro.
 * Con meta, el aro completo es la meta (o lo comido, si la pasó). Sin meta, el aro es lo comido.
 * Si falta el dato de algún macro, ese hueco queda sin repartir en vez de inflar a los demás.
 */
export function ringParts(t: Record<MacroKey, Total>, goalKcal?: number | null) {
  const keys = ['protein_g', 'carbs_g', 'fat_g'] as const
  const energy = keys.map((k) => t[k].value * PER_G[k])
  const sum = energy.reduce((a, e) => a + e, 0)
  // Contra una meta solo cuenta la energía anotada: deducirla de los macros diría algo distinto que el número.
  const eaten = t.kcal.value || (goalKcal ? 0 : sum)
  const all = keys.some((k) => t[k].missing) ? Math.max(sum, eaten) : sum
  const fill = eaten > 0 ? (goalKcal && goalKcal > 0 ? Math.min(1, eaten / goalKcal) : 1) : 0
  let at = 0
  const macros = keys.map((key, i) => {
    const part = { key, at, len: all > 0 ? (energy[i] / all) * fill : 0 }
    at += part.len
    return part
  })
  return { fill, macros, unknown: { at, len: Math.max(0, fill - at) } }
}

/**
 * Receta → valores por 100 g del plato terminado. Si algún ingrediente no tiene un dato,
 * ese dato de la receta queda desconocido (no se suma como cero).
 * yieldG = peso final (cocido); por defecto, la suma de ingredientes.
 */
export function recipePer100(ingredients: { per100: Nutrients; grams: number }[], yieldG?: number) {
  const total = ingredients.reduce((a, i) => a + i.grams, 0)
  const finalG = yieldG && yieldG > 0 ? yieldG : total
  if (!ingredients.length || !(finalG > 0)) return null
  const total100 = (k: MacroKey | ExtraKey) =>
    ingredients.some((i) => i.per100[k] == null) ? null : ingredients.reduce((a, i) => a + i.per100[k]! * i.grams, 0) / finalG
  const out = {} as Nutrients
  for (const k of MACROS) out[k] = total100(k)
  for (const { key } of EXTRAS) {
    const v = total100(key)
    if (v != null) out[key] = v
  }
  return { per100: out, yieldG: finalG }
}

/** Factores de actividad habituales (estimación editable, no medición). */
export const ACTIVITY = [
  { factor: 1.2, label: 'Sedentario' },
  { factor: 1.375, label: 'Ligero (1–3 días/semana)' },
  { factor: 1.55, label: 'Moderado (3–5 días/semana)' },
  { factor: 1.725, label: 'Alto (6–7 días/semana)' },
] as const

/**
 * Mifflin–St Jeor (adultos): 10·kg + 6.25·cm − 5·edad + c, con c = +5 o −161 según la
 * variante de la fórmula que el usuario elija. Devuelve gasto estimado = BMR × actividad.
 * Solo una hipótesis inicial: no aplica a menores, embarazo ni condiciones clínicas.
 */
export function estimateTdee(p: { kg: number; cm: number; age: number; c: 5 | -161; activity: number }) {
  if (p.kg < 30 || p.kg > 300 || p.cm < 120 || p.cm > 230 || p.age < 18 || p.age > 100) return null
  const bmr = 10 * p.kg + 6.25 * p.cm - 5 * p.age + p.c
  return { bmr, tdee: bmr * p.activity, proteinRange: [1.4 * p.kg, 2.0 * p.kg] as const }
}
