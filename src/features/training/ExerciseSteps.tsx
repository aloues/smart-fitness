import { useState } from 'react'
import { ExerciseThumb } from '../../components/ExerciseArt'
import type { RoutineItem } from '../../data/db'
import { HowToSheet } from './HowTo'

/** Los ejercicios en el orden en que se hacen: número, las dos posiciones del dibujo, series y con cuánto se empieza. Tocar uno enseña cómo se hace. */
export function ExerciseSteps({ items, names, last }: { items: RoutineItem[]; names: Map<string, string>; /** Peso de la última vez. */ last?: Map<string, number | null> }) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <>
      <ol className="ejs pasos">
        {items.map((i, n) => {
          const name = names.get(i.exerciseId) ?? 'Ejercicio'
          const kg = last?.get(i.exerciseId)
          const mates = i.group ? items.flatMap((x, k) => (k !== n && x.group === i.group ? [k + 1] : [])) : []
          return (
            <li key={`${i.exerciseId}-${n}`}>
              <button className="ej" onClick={() => setOpen(i.exerciseId)}>
                <b className="num">{n + 1}</b>
                <ExerciseThumb id={i.exerciseId} size={66} both />
                <span>
                  <b>{name}</b>
                  <span className="muted small">
                    {i.sets} × {i.repMin === i.repMax ? i.repMin : `${i.repMin} a ${i.repMax}`}
                    {mates.length > 0 && `, en superserie con el ${mates.join(' y el ')}`}
                    {/* Sin redondear: 57.5 no es 58. */}
                    {kg != null ? <i>Última vez {kg}{'\u00a0'}kg</i> : !last?.has(i.exerciseId) && i.weightKg != null && <i>Empieza con {i.weightKg}{'\u00a0'}kg</i>}
                  </span>
                  <span className="sr-only">Ver cómo se hace</span>
                </span>
              </button>
            </li>
          )
        })}
      </ol>
      {open && <HowToSheet id={open} name={names.get(open) ?? 'Ejercicio'} onClose={() => setOpen(null)} />}
    </>
  )
}
