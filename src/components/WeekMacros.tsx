import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { ringParts, sum } from '../domain/nutrition'
import type { MealItem } from '../data/db'
import { weekday } from '../domain/schedule'
import { longDate } from '../lib/dates'
import { fmt, MACRO_UI } from './Plate'

/** Los últimos días en columnas: alto = kcal, repartidas por macro. Cada una abre ese día en Nutrición. */
export function WeekMacros({ dates, items, goal }: { dates: string[]; items: MealItem[]; goal?: number | null }) {
  const days = dates.map((date) => {
    const of = items.filter((i) => i.localDate === date)
    return { date, n: of.length, t: sum(of) }
  })
  const top = Math.max(goal ?? 0, ...days.map((d) => d.t.kcal.value)) * 1.08
  if (!days.some((d) => d.n)) return null
  return (
    <div className="semana" style={{ '--meta': goal ? goal / top : 0 } as CSSProperties}>
      {!!goal && <span className="meta-linea" aria-hidden />}
      <ol>
        {days.map(({ date, n, t }) => {
          const { macros, unknown } = ringParts(t, top || 1)
          const sinDato = n > 0 && t.kcal.missing === n
          return (
            <li key={date}>
              <Link to={`/nutricion?fecha=${date}`} aria-label={`${longDate(date)}: ${!n ? 'sin registros' : sinDato ? 'kcal sin dato' : `${t.kcal.missing ? 'al menos ' : ''}${fmt(t.kcal.value)} kcal`}`}>
                <span className="col" aria-hidden>
                  {unknown.len > 0.001 && <i style={{ '--v': unknown.len, '--c': 'var(--acero2)' } as CSSProperties} />}
                  {[...macros].reverse().map((m) => m.len > 0 && <i key={m.key} style={{ '--v': m.len, '--c': MACRO_UI.find((x) => x.key === m.key)!.color } as CSSProperties} />)}
                </span>
                <span aria-hidden>{'LMXJVSD'[weekday(date)]}</span>
                <small aria-hidden>{!n ? '—' : sinDato ? '?' : `${t.kcal.missing ? '≥' : ''}${fmt(t.kcal.value)}`}</small>
              </Link>
            </li>
          )
        })}
      </ol>
      <p className="mx small muted">
        {MACRO_UI.map((m) => (
          <span key={m.key}>
            <i style={{ '--c': m.color } as CSSProperties} aria-hidden /> {m.name}
          </span>
        ))}
        {!!goal && (
          <span>
            <i className="raya" aria-hidden /> meta
          </span>
        )}
      </p>
    </div>
  )
}
