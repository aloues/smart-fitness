import { useNavigate } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarClock, CheckCheck, Play, Timer, X } from 'lucide-react'
import { Sheet } from '../../components/Sheet'
import { toast } from '../../components/Toast'
import { freeDay, moveEvent, setOverride } from '../../data/agenda'
import { db } from '../../data/db'
import { startSession } from '../../data/training'
import { estimateMin } from '../../domain/training'
import { weekday } from '../../domain/schedule'
import { shorten } from '../../domain/week'
import { shiftDate } from '../../lib/dates'
import { DAYS } from './Program'

export interface Planned {
  evId: string
  date: string
  time: string
  name: string
  routineId: string | null
}

/** Salidas para un entreno que no se hizo o que hoy cuesta: hacerlo corto, moverlo, anotarlo o saltarlo. */
export function NotToday({ plan, today, onClose }: { plan: Planned; today: string; onClose: () => void }) {
  const navigate = useNavigate()
  const late = plan.date < today
  const data = useLiveQuery(async () => {
    const [routine, to] = await Promise.all([plan.routineId ? db.routines.get(plan.routineId) : undefined, freeDay(today)])
    return { routine, to }
  }, [plan.routineId, today])
  const routine = data?.routine
  const short = routine && shorten(routine.items)
  const mins = short && estimateMin(short)
  const start = async (cut: boolean) => {
    if (late) await moveEvent(plan.evId, plan.date, today)
    await startSession(routine ?? null, null, cut)
    navigate('/entrenar/sesion')
  }
  const day = data && (data.to.date === shiftDate(today, 1) ? 'mañana' : `el ${DAYS[weekday(data.to.date)].toLowerCase()}`)

  return (
    <Sheet title={late ? `${plan.name}, del ${DAYS[weekday(plan.date)].toLowerCase()}` : '¿Sin tiempo o sin ganas?'} onClose={onClose}>
      {(close) =>
        data && (
          <div className="salidas">
            {late && (
              <button onClick={() => void start(false)}>
                <Play size={22} aria-hidden />
                <span>
                  <b>Hacerlo hoy</b>
                  <span className="muted small">Empieza ahora, completo</span>
                </span>
              </button>
            )}
            {short && mins! + 10 <= estimateMin(routine.items) && (
              <button onClick={() => void start(true)}>
                <Timer size={22} aria-hidden />
                <span>
                  <b>Hacer la versión corta</b>
                  <span className="muted small">
                    {short.length} ejercicios, unos {mins} min. Cuenta como hecho
                  </span>
                </span>
              </button>
            )}
            {late && (
              <button onClick={() => navigate(`/entrenar?anotar=${plan.routineId ?? ''}&fecha=${plan.date}&hora=${plan.time}`, { replace: true })}>
                <CheckCheck size={22} aria-hidden />
                <span>
                  <b>Ya lo hice</b>
                  <span className="muted small">Se llena con tus pesos de la última vez</span>
                </span>
              </button>
            )}
            <button
              onClick={async () => {
                const undo = await moveEvent(plan.evId, plan.date, data.to.date)
                close()
                toast(`${plan.name} pasa a ${day}`.replace(' a el ', ' al '), undo)
              }}
            >
              <CalendarClock size={22} aria-hidden />
              <span>
                <b>{`Pasarlo a ${day}`.replace(' a el ', ' al ')}</b>
                <span className="muted small">{data.to.free ? 'Ese día no tienes entreno' : 'Ese día ya tienes otro entreno'}</span>
              </span>
            </button>
            <button
              onClick={async () => {
                const before = (await db.events.get(plan.evId))?.overrides[plan.date]
                await setOverride(plan.evId, plan.date, { status: 'omitido' })
                close()
                toast(`${plan.name}: saltado solo esta vez`, () => setOverride(plan.evId, plan.date, { status: before?.status }))
              }}
            >
              <X size={22} aria-hidden />
              <span>
                <b>Saltarlo</b>
                <span className="muted small">Solo esta vez. La próxima semana sigue igual</span>
              </span>
            </button>
          </div>
        )
      }
    </Sheet>
  )
}
