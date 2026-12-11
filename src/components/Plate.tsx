import type { CSSProperties } from 'react'
import { ringParts, type MacroKey, type Macros, type Total } from '../domain/nutrition'

export const fmt = (n: number) => Math.round(n).toLocaleString('es-PE')

export const MACRO_UI = [
  { key: 'protein_g', name: 'proteína', color: 'var(--rojo)' },
  { key: 'carbs_g', name: 'carbohidratos', color: 'var(--azul)' },
  { key: 'fat_g', name: 'grasa', color: 'var(--ama)' },
] as const

type Totals = Record<MacroKey, Total>
const R = 42

/** Aro de energía. El tramo gris claro es energía comida de la que no se sabe el macro. */
export function Ring({ parts }: { parts: ReturnType<typeof ringParts> }) {
  const arc = (at: number, len: number) => ({ cx: 50, cy: 50, r: R, pathLength: 100, strokeDasharray: `${len * 100} 100`, strokeDashoffset: -at * 100 })
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      <circle cx="50" cy="50" r={R} className="fondo" />
      {parts.unknown.len > 0.001 && <circle {...arc(parts.unknown.at, parts.unknown.len)} className="sin-dato" />}
      {/* Una rendija separa los tramos para que se distingan sin depender del color. */}
      {parts.macros.map(({ key, at, len }) => len > 0 && <circle key={key} {...arc(at, len > 0.02 ? len - 0.01 : len)} stroke={MACRO_UI.find((m) => m.key === key)!.color} />)}
    </svg>
  )
}

/** Una comida como disco: el aro reparte su energía por macro y el tamaño crece con las kcal. */
export function Plate({ t, size }: { t: Totals; size?: number }) {
  const kcal = t.kcal.value
  return (
    <span className="plato" style={{ '--s': `${size ?? 48 + Math.round(20 * Math.min(1, kcal / 900))}px` } as CSSProperties}>
      <Ring parts={ringParts(t)} />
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
