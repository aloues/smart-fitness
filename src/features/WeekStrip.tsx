import { useKept } from '../lib/useKept'
import { db } from '../data/db'
import { weekday } from '../domain/schedule'
import { localDate, longDate, shiftDate } from '../lib/dates'

/** La semana de `date`: elegir un día y ver de un vistazo en cuáles se entrenó. */
export function WeekStrip({ date, onPick }: { date: string; onPick: (d: string) => void }) {
  const monday = shiftDate(date, -weekday(date))
  const days = Array.from({ length: 7 }, (_, i) => shiftDate(monday, i))
  const trained = useKept('entrenados', () => db.sessions.where('status').equals('terminada').toArray().then((s) => new Set(s.map((x) => x.localDate))))
  const today = localDate()
  return (
    <nav className="sem" aria-label="Días de la semana">
      {days.map((d, i) => {
        const si = trained?.has(d)
        return (
          <button key={d} className={si ? 'si' : undefined} aria-current={d === date ? 'date' : undefined} aria-label={`${d === today ? 'Hoy, ' : ''}${longDate(d)}${si ? ', entrenaste' : ''}`} onClick={() => onPick(d)}>
            {'LMXJVSD'[i]}
            <i aria-hidden />
          </button>
        )
      })}
    </nav>
  )
}
