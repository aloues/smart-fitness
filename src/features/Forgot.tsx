import { useState } from 'react'
import { Link } from 'react-router'
import { X } from 'lucide-react'
import type { MealItem } from '../data/db'
import { forgotten } from '../domain/day'
import { mealLabel, useDayLine } from './DayLine'
import { localDate } from '../lib/dates'
import { NotToday } from './training/NotToday'

const SEEN = 'sf-olvidos'

/** Lo que ayer quedó sin anotar, para completarlo con un toque. Se pregunta una vez por día. */
export function Forgot({ yesterday, meals }: { yesterday: string; meals: MealItem[] | undefined }) {
  const plan = useDayLine(yesterday, meals, null)
  const [seen, setSeen] = useState(() => localStorage.getItem(SEEN))
  const [out, setOut] = useState(false)
  if (!plan || seen === yesterday) return null
  const { gym, meals: missing } = forgotten(plan.line)
  if (!gym && !missing.length) return null
  const list = missing.map((m) => mealLabel(m).toLowerCase()).join(' y ')
  return (
    <section className="card" aria-label="Quedó sin anotar">
      <div className="list-row">
        <h2>¿Se te pasó anotar algo ayer?</h2>
        <button className="icon-btn" aria-label="No, nada más" onClick={() => (localStorage.setItem(SEEN, yesterday), setSeen(yesterday))}>
          <X size={20} aria-hidden />
        </button>
      </div>
      {gym && (
        <div className="list-row">
          <span>
            Tenías <b>{gym.ev.title}</b>
          </span>
          <span className="row-actions">
            <button className="btn ghost" onClick={() => setOut(true)} disabled={plan.active}>
              No fui
            </button>
            {!plan.active && (
              <Link className="btn" to={`/entrenar?anotar=${gym.ev.routineId ?? ''}&fecha=${yesterday}&hora=${gym.start}`}>
                Lo hice
              </Link>
            )}
          </span>
        </div>
      )}
      {out && gym && <NotToday plan={{ evId: gym.ev.id, date: yesterday, time: gym.start, name: gym.ev.title, routineId: gym.ev.routineId }} today={localDate()} onClose={() => setOut(false)} />}
      {missing.length > 0 && (
        <div className="list-row">
          <span>Sin registrar: {list}</span>
          <Link className="btn" to={`/nutricion/agregar?comida=${missing[0]}&fecha=${yesterday}`} aria-label={`Añadir ${mealLabel(missing[0]).toLowerCase()} de ayer`}>
            Añadir
          </Link>
        </div>
      )}
    </section>
  )
}
