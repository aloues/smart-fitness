// Motor nutricional determinista (MASTER_PROMPT §4.2). null = dato desconocido, nunca cero.

export const MACROS = ['kcal', 'protein_g', 'carbs_g', 'fat_g'] as const
export type MacroKey = (typeof MACROS)[number]
export type Macros = Record<MacroKey, number | null>

/** Valores por 100 g escalados a la cantidad registrada. */
export function scale(per100: Macros, grams: number): Macros {
  if (!(grams > 0) || grams > 5000) throw new RangeError('Cantidad fuera de rango (1–5000 g)')
  const out = {} as Macros
  for (const k of MACROS) {
    const v = per100[k]
    out[k] = v == null ? null : (v * grams) / 100
  }
  return out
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

/** Restante y exceso por separado; sin meta (null o 0) no hay progreso. */
export function progress(target: number | null | undefined, consumed: number) {
  if (!target || target <= 0) return null
  return {
    remaining: Math.max(0, target - consumed),
    excess: Math.max(0, consumed - target),
    ratio: Math.min(1, consumed / target),
  }
}

/**
 * Receta → valores por 100 g del plato terminado. Si algún ingrediente no tiene un dato,
 * ese dato de la receta queda desconocido (no se suma como cero).
 * yieldG = peso final (cocido); por defecto, la suma de ingredientes.
 */
export function recipePer100(ingredients: { per100: Macros; grams: number }[], yieldG?: number) {
  const total = ingredients.reduce((a, i) => a + i.grams, 0)
  const finalG = yieldG && yieldG > 0 ? yieldG : total
  if (!ingredients.length || !(finalG > 0)) return null
  const out = {} as Macros
  for (const k of MACROS) {
    const vals = ingredients.map((i) => (i.per100[k] == null ? null : (i.per100[k]! * i.grams) / 100))
    out[k] = vals.some((v) => v == null) ? null : ((vals as number[]).reduce((a, v) => a + v, 0) * 100) / finalG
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
