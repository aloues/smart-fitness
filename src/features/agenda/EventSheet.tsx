import { Link, useNavigate } from 'react-router'
import { AlertTriangle, Pencil } from 'lucide-react'
import { Sheet } from '../../components/Sheet'
import { toast } from '../../components/Toast'
import { changeDay, moveEvent, postpone, type Occurrence } from '../../data/agenda'
import { db } from '../../data/db'
import { startSession } from '../../data/training'
import { conflicts, occursOn, toMin } from '../../domain/schedule'
import { localDate, longDate, shiftDate } from '../../lib/dates'
import { EVENT_TYPES } from './types'

const DAYS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom']

/** Un evento abierto: qué es, cuándo, y lo que se puede hacer con él ese día. */
export function EventSheet({ o, list, canStart, onClose }: { o: Occurrence; list: Occurrence[]; canStart: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const { ev } = o
  const todo = o.status === 'planificado'
  const gym = ev.type === 'gym' && o.date === localDate() && canStart
  const meal = ev.type === 'comida' && ev.mealType
  // Un evento de todo el día no ocupa horas: se le da un intervalo vacío.
  const crossed = conflicts(list.map((x) => (x.ev.allDay || x.status === 'omitido' ? { start: -1, end: -1 } : { start: toMin(x.start), end: toMin(x.end) }))).has(list.indexOf(o))

  return (
    <Sheet title={ev.title} onClose={onClose}>
      {(close) => {
        /** Hace el cambio, cierra y deja «Deshacer» en el aviso. */
        const act = async (text: string, change: Promise<() => unknown>) => {
          const undo = await change
          close()
          toast(text, undo)
        }
        const start = async () => {
          await startSession(ev.routineId ? ((await db.routines.get(ev.routineId)) ?? null) : null)
          navigate('/entrenar/sesion')
        }
        const done = () => void act(`Hecho: ${ev.title}`, changeDay(o, { status: 'hecho' }))
        return (
          <div className="pila">
            <div>
              <p className={`tipo-ev ev-${ev.type}`}>{EVENT_TYPES[ev.type]}</p>
              <p className="cap">
                <b>
                  {longDate(o.date)}, {ev.allDay ? 'todo el día' : `${o.start} a ${o.end}`}
                </b>
              </p>
              {ev.weekdays.length > 0 && <p className="muted small">{ev.weekdays.length === 7 ? 'Se repite todos los días' : `Se repite ${DAYS.filter((_, d) => ev.weekdays.includes(d)).join(', ')}`}</p>}
            </div>
            {crossed && (
              <p className="warn small">
                <AlertTriangle size={16} aria-hidden /> Se cruza con otro evento.
              </p>
            )}
            {!todo && (
              <p>
                <span className={`chip ${o.status}`}>{o.status === 'hecho' ? 'Hecho' : 'Omitido'}</span>
              </p>
            )}
            {o.auto && <p className="muted small">{ev.type === 'gym' ? 'Marcado por una sesión terminada.' : 'Marcado porque registraste esa comida.'}</p>}

            {todo && gym && (
              <button className="btn primary block" onClick={() => void start()}>
                Iniciar
              </button>
            )}
            {todo && meal && (
              <Link className="btn primary block" to={`/nutricion/agregar?comida=${ev.mealType}&fecha=${o.date}`}>
                Registrar
              </Link>
            )}
            {todo && !gym && !meal && (
              <button className="btn primary block" onClick={done}>
                Hecho
              </button>
            )}
            <div className="mas-op">
              {todo && gym && (
                <button className="btn" onClick={done}>
                  Hecho
                </button>
              )}
              {todo && !ev.allDay && toMin(o.end) + 30 < 1440 && (
                <button className="btn" onClick={() => void act(`${ev.title}: 30 min más tarde`, postpone(o, 30))} aria-label={`Posponer ${ev.title} 30 minutos`}>
                  +30 min
                </button>
              )}
              {/* Si mañana ya toca, moverlo lo pondría dos veces. */}
              {todo && !occursOn(ev, shiftDate(o.date, 1)) && (
                <button className="btn" onClick={() => void act(`${ev.title}: pasado al día siguiente`, moveEvent(ev.id, o.date, shiftDate(o.date, 1)))}>
                  Al día siguiente
                </button>
              )}
              {todo && (
                <button className="btn" onClick={() => void act(`Omitido: ${ev.title}`, changeDay(o, { status: 'omitido' }))}>
                  Omitir
                </button>
              )}
              {!todo && !o.auto && (
                <button className="btn" onClick={() => void act(`Por hacer: ${ev.title}`, changeDay(o, { status: undefined }))}>
                  Volver a ponerlo
                </button>
              )}
              {ev.routineId && (
                <Link className="btn" to={`/entrenar/rutina/${ev.routineId}`}>
                  Ver rutina
                </Link>
              )}
              <Link className="btn" to={`/agenda/evento/${ev.id}`} aria-label={`Editar ${ev.title}`}>
                <Pencil size={18} aria-hidden /> Editar
              </Link>
            </div>
          </div>
        )
      }}
    </Sheet>
  )
}
