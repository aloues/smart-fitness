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
