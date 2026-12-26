import { useLayoutEffect, useRef, type MouseEvent } from 'react'
import { useNavigate } from 'react-router'
import { Check } from 'lucide-react'
import type { Occurrence } from '../../data/agenda'
import { lanes, toHHMM, toMin } from '../../domain/schedule'
import { useNow } from '../../lib/clock'
import { longDate } from '../../lib/dates'
import { useSideSwipe } from '../../lib/useSideSwipe'
import { EVENT_TYPES } from './types'

const HOUR = 56 // px: lo mismo que --hora en index.css
const SHORT = 30 // lo que dura menos se dibuja como media hora: si no, no se puede leer ni tocar

/** Uno o siete días por horas. Se toca un hueco para crear ahí y un evento para abrirlo. */
export function HourGrid({ days, today, byDay, onOpen, onMove }: { days: string[]; today: string; byDay: Map<string, Occurrence[]>; onOpen: (o: Occurrence) => void; onMove: (n: number) => void }) {
  const navigate = useNavigate()
  const box = useRef<HTMLDivElement>(null)
  const cols = useRef<HTMLDivElement>(null)
  const clock = new Date(useNow(true, 30_000))
  const now = clock.getHours() * 60 + clock.getMinutes()
  const swipe = useSideSwipe(cols, days[0], onMove)
  const one = days.length === 1
  const at = (d: string) => byDay.get(d) ?? []
  const allDay = days.some((d) => at(d).some((o) => o.ev.allDay))

  // Al abrir se ve lo que importa: ahora si es hoy, o lo primero del día. Al pasar de día se queda en la misma hora.
  useLayoutEffect(() => {
    const first = Math.min(...days.flatMap((d) => at(d).filter((o) => !o.ev.allDay).map((o) => toMin(o.start))), 24 * 60)
    const from = days.includes(today) ? now - 90 : (first === 24 * 60 ? 8 * 60 : first) - 60
    box.current!.scrollTop = (from / 60) * HOUR
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const create = (e: MouseEvent<HTMLElement>, date: string) => {
    if (e.target !== e.currentTarget) return
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top
    const start = Math.min(Math.max(0, Math.floor((y / HOUR) * 2) * 30), 23.5 * 60)
    navigate(`/agenda/evento/nuevo?fecha=${date}&inicio=${toHHMM(start)}&fin=${toHHMM(Math.min(start + 60, 1439))}`)
  }

  const block = (o: Occurrence, style?: React.CSSProperties, tall = false) => (
    <button key={o.ev.id} className={`ev ev-${o.ev.type} ${o.status}${tall ? ' alto' : ''}`} style={style} onClick={() => onOpen(o)}>
      <b>
        {o.status === 'hecho' && <Check size={12} strokeWidth={3} aria-hidden />}
        {o.ev.title}
      </b>
      <span className={one && !o.ev.allDay ? undefined : 'sr-only'}>{o.ev.allDay ? 'Todo el día' : `${o.start} a ${o.end}`}</span>
      <span className="sr-only">
        {EVENT_TYPES[o.ev.type]}
        {o.status === 'hecho' ? ', hecho' : o.status === 'omitido' ? ', omitido' : ''}
      </span>
    </button>
  )

  return (
    <section className={`horas ${one ? 'dia' : 'semana'}`} aria-label={one ? 'Eventos del día' : 'Eventos de la semana'}>
      {allDay && (
        <div className="todo-dia">
          <span className="small muted">Todo el día</span>
          {days.map((d) => (
            <div key={d}>{at(d).filter((o) => o.ev.allDay).map((o) => block(o))}</div>
          ))}
        </div>
      )}
      {one && !at(days[0]).length && <p className="muted small vacio">Nada planificado este día. Toca una hora para añadir algo.</p>}
      <div className="horas-caja" ref={box} tabIndex={0} role="group" aria-label="Horas" {...swipe}>
        <div className="horas-num num" aria-hidden>
          {Array.from({ length: 23 }, (_, i) => (
            <span key={i} style={{ top: (i + 1) * HOUR }}>
              {toHHMM((i + 1) * 60)}
            </span>
          ))}
        </div>
        <div className="horas-dias" ref={cols}>
          {days.map((d) => {
            const list = at(d).filter((o) => !o.ev.allDay)
            const spans = list.map((o) => ({ start: Math.min(toMin(o.start), 1440 - SHORT), end: Math.max(toMin(o.end), toMin(o.start) + SHORT) }))
            const side = lanes(spans)
            return (
              // Con teclado o lector de pantalla se crea desde «Nuevo evento».
              <div key={d} className={d === today ? 'hoy' : undefined} title={one ? undefined : longDate(d)} onClick={(e) => create(e, d)}>
                {list.map((o, i) => {
                  const { lane, of } = side[i]
                  const height = ((Math.min(spans[i].end, 1440) - spans[i].start) / 60) * HOUR - 2
                  return block(o, { top: (spans[i].start / 60) * HOUR, height, left: `${(lane / of) * 100}%`, width: `calc(${100 / of}% - 2px)` }, height > 44)
                })}
                {d === today && <i className="linea-ahora" style={{ top: (now / 60) * HOUR }} aria-hidden />}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
