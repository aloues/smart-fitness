import type { CSSProperties } from 'react'
import type { Goal } from '../data/db'
import { progress, ringParts, type MacroKey, type Total } from '../domain/nutrition'
import { fmt, MACRO_UI, Ring } from './Plate'

/** El plato del día: el aro se llena con lo comido, repartido por macro, y el hueco es lo que queda hasta la meta. */
export function DayPlate({ totals, goal }: { totals: Record<MacroKey, Total>; goal: Goal | undefined }) {
  const eaten = totals.kcal.value
  const kcal = progress(goal?.kcal, eaten)
  return (
    <div className="dia-plato">
      <div className="aro">
        <Ring parts={ringParts(totals, goal?.kcal)} />
        <p>
          <b className="ancho">{fmt(kcal ? kcal.excess || kcal.remaining : eaten)}</b>
          {kcal ? (kcal.excess ? 'kcal de más' : 'kcal te quedan') : 'kcal comidas'}
        </p>
      </div>
      <div className="macros">
        {MACRO_UI.map(({ key, name, color }) => {
          const value = totals[key].value
          const p = progress(goal?.[key], value)
          return (
            <div key={key} className="nutri">
              <p>
                <span className="cap">{key === 'carbs_g' ? 'carbos' : name}</span>
                <span className="small">
                  {p?.excess ? (
                    <b>{fmt(p.excess)} g de más</b>
                  ) : (
                    <>
                      <b>{fmt(value)}</b> {p ? `de ${fmt(goal![key]!)} g` : 'g, sin meta'}
                    </>
                  )}
                </span>
              </p>
              <div className="riel" style={{ '--c': color, '--v': p?.ratio ?? 0 } as CSSProperties} aria-hidden>
                <i />
              </div>
            </div>
          )
        })}
      </div>
      {kcal && (
        <p className="muted">
          Comiste <b>{fmt(eaten)}</b> de {fmt(goal!.kcal!)} kcal
        </p>
      )}
    </div>
  )
}
