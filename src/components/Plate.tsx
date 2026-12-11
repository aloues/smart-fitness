import type { CSSProperties } from 'react'
import type { MacroKey, Macros, Total } from '../domain/nutrition'

export const fmt = (n: number) => Math.round(n).toLocaleString('es-PE')

export const MACRO_UI = [
  { key: 'protein_g', name: 'proteína', color: 'var(--rojo)', perG: 4 },
  { key: 'carbs_g', name: 'carbohidratos', color: 'var(--azul)', perG: 4 },
  { key: 'fat_g', name: 'grasa', color: 'var(--ama)', perG: 9 },
] as const

type Totals = Record<MacroKey, Total>
const R = 42
const C = 2 * Math.PI * R

/** Una comida como disco: el aro reparte su energía por macro (gris = sin dato) y el tamaño crece con las kcal. */
export function Plate({ t, size }: { t: Totals; size?: number }) {
  const kcal = t.kcal.value
  const known = MACRO_UI.map((m) => ({ ...m, e: t[m.key].value * m.perG }))
  const sum = known.reduce((a, m) => a + m.e, 0)
  // Si falta algún macro, el hueco hasta las kcal conocidas queda gris en vez de repartirse.
  const all = Math.max(sum, MACRO_UI.some((m) => t[m.key].missing) ? kcal : sum)
  return (
    <span className="plato" style={{ '--s': `${size ?? 48 + Math.round(20 * Math.min(1, kcal / 900))}px` } as CSSProperties}>
      <svg viewBox="0 0 100 100" aria-hidden>
        <circle cx="50" cy="50" r={R} stroke="var(--border)" />
        {all > 0 &&
          known.map((m, i) => {
            const len = (m.e / all) * C
            const at = (known.slice(0, i).reduce((a, x) => a + x.e, 0) / all) * C
            return len > 0 && <circle key={m.key} cx="50" cy="50" r={R} stroke={m.color} strokeDasharray={`${Math.max(0, len - 2)} ${C}`} strokeDashoffset={-at} />
          })}
      </svg>
      <b aria-hidden>{t.kcal.missing && !kcal ? '?' : fmt(kcal)}</b>
      <span className="sr-only">{t.kcal.missing && !kcal ? 'Energía sin dato' : `${fmt(kcal)} kcal`}</span>
    </span>
  )
}

/** Los tres macros con su color y su nombre (el nombre va oculto a la vista, no a los lectores de pantalla). */
export function MacroLine({ m, long }: { m: Macros; long?: boolean }) {
  return (
    <span className="mx">
      {MACRO_UI.map(({ key, name, color }) => (
        <span key={key}>
          <i style={{ '--c': color } as CSSProperties} aria-hidden />
          {m[key] == null ? 'sin dato' : `${fmt(m[key])} g`}
          <span className={long ? 'muted' : 'sr-only'}> de {name}</span>
        </span>
      ))}
    </span>
  )
}

/** Total → macros para mostrar: si ningún registro tiene el dato, es desconocido y no cero. */
export const shown = (t: Totals, n: number): Macros => {
  const v = (k: MacroKey) => (t[k].missing === n ? null : t[k].value)
  return { kcal: v('kcal'), protein_g: v('protein_g'), carbs_g: v('carbs_g'), fat_g: v('fat_g') }
}
