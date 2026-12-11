import type { CSSProperties } from 'react'
import type { Goal } from '../data/db'
import { progress, ringParts, type MacroKey, type Total } from '../domain/nutrition'
import { fmt, MACRO_UI, Ring } from './Plate'

/** El plato del día: el aro se llena con lo comido, repartido por macro, y el hueco es lo que queda hasta la meta. */
export function DayPlate({ totals, goal, count }: { totals: Record<MacroKey, Total>; goal: Goal | undefined; count: number }) {
  // Ningún registro trae el dato: es desconocido. Un cero anotado sí es un cero.
  const isUnknown = (t: Total) => count > 0 && t.missing === count
  const eaten = totals.kcal.value
  const unknown = isUnknown(totals.kcal)
  const some = totals.kcal.missing > 0 // falta alguno: lo comido es un mínimo y lo que queda, un máximo
  const kcal = progress(goal?.kcal, eaten)
  return (
    <div className="dia-plato">
      <div className="aro">
        {/* Con energía desconocida se pasa una meta cualquiera: el aro queda vacío en vez de deducirla de los macros. */}
        <Ring parts={ringParts(totals, unknown ? 1 : goal?.kcal)} />
        <p>
          <b className="ancho">{unknown ? '?' : fmt(kcal ? kcal.excess || kcal.remaining : eaten)}</b>
          {unknown ? 'kcal sin dato' : kcal ? (kcal.excess ? some ? 'kcal de más, al menos' : 'kcal de más' : some ? 'kcal como mucho' : 'kcal te quedan') : some ? 'kcal, al menos' : 'kcal comidas'}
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
                  {isUnknown(totals[key]) ? (
                    'sin dato'
                  ) : p?.excess ? (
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
      {kcal && !unknown && (
        <p className="muted">
          Comiste {some && 'al menos '}<b>{fmt(eaten)}</b> de {fmt(goal!.kcal!)} kcal
        </p>
      )}
    </div>
  )
}
