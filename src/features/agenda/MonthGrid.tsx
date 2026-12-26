import { useRef } from 'react'
import type { Occurrence } from '../../data/agenda'
import { useSideSwipe } from '../../lib/useSideSwipe'

/** El mes entero: qué hay cada día, con su nombre. Tocar un día lo abre por horas. */
export function MonthGrid({ days, date, today, byDay, label, onPick, onMove }: { days: string[]; date: string; today: string; byDay: Map<string, Occurrence[]>; label: (d: string) => string; onPick: (d: string) => void; onMove: (n: number) => void }) {
  const ref = useRef<HTMLElement>(null)
  const swipe = useSideSwipe(ref, date.slice(0, 7), onMove)
  return (
    <div className="mes-caja" {...swipe}>
      <div className="mes-letras small muted" aria-hidden>
        {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((l) => (
          <span key={l}>{l}</span>
        ))}
      </div>
      <nav className="mes" ref={ref} aria-label="Días del mes">
        {days.map((d) => {
          const list = byDay.get(d) ?? []
          return (
            <button key={d} className={[d.slice(0, 7) !== date.slice(0, 7) && 'fuera', d === today && 'hoy'].filter(Boolean).join(' ') || undefined} aria-current={d === date ? 'date' : undefined} onClick={() => onPick(d)} aria-label={label(d)}>
              <strong className="num">{Number(d.slice(8))}</strong>
              {list.slice(0, list.length > 4 ? 3 : 4).map((o) => (
                <span key={o.ev.id} className={`ev ev-${o.ev.type} ${o.status}`}>
                  {o.ev.title}
                </span>
              ))}
              {list.length > 4 && <span className="mas-ev">+{list.length - 3}</span>}
            </button>
          )
        })}
      </nav>
    </div>
  )
}
