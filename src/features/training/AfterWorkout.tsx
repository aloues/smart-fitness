import { Link } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { nextGym } from '../../data/agenda'
import { fmt } from '../../components/Plate'
import { mealByHour } from '../../domain/day'
import { progress } from '../../domain/nutrition'
import { weekday } from '../../domain/schedule'
import { useDay } from '../useDay'
import { DAYS } from './Program'

/** Al terminar el entreno de hoy: lo que falta comer y cuándo toca el próximo. */
export function AfterWorkout({ today }: { today: string }) {
  const day = useDay(today)
  const next = useLiveQuery(() => nextGym(today), [today])
  if (!day || next === undefined) return null
  const protein = progress(day.goal?.protein_g, day.totals.protein_g.value)?.remaining
  if (!protein && !next) return null
  return (
    <section className="card" aria-label="Y ahora">
      <h2>Y ahora</h2>
      <ul className="list aire">
        {!!protein && (
          <li className="list-row">
            <span>
              Hoy te faltan <b>{fmt(protein)} g de proteína</b>
              {day.totals.protein_g.missing > 0 && ' como mucho'}.
            </span>
            <Link className="btn" to={`/nutricion/agregar?comida=${mealByHour(new Date().getHours())}&fecha=${today}`}>
              Comer
            </Link>
          </li>
        )}
        {next && (
          <li className="list-row">
            <span>
              Próximo entreno: <b>{next.ev.title}</b>, {DAYS[weekday(next.date)].toLowerCase()}
              {!next.ev.allDay && ` a las ${next.start}`}.
            </span>
            <Link className="btn" to={next.ev.routineId ? `/entrenar/rutina/${next.ev.routineId}` : `/agenda?fecha=${next.date}`}>
              Ver
            </Link>
          </li>
        )}
      </ul>
    </section>
  )
}
