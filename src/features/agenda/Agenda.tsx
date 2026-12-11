import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, ChevronLeft, ChevronRight, Pencil, Plus } from 'lucide-react'
import { occurrencesOn, postpone, setOverride, type Occurrence } from '../../data/agenda'
import { db } from '../../data/db'
import { activeSession, startSession } from '../../data/training'
import { conflicts, freeSlots, toHHMM, toMin, weekday } from '../../domain/schedule'
import { localDate, longDate, shiftDate } from '../../lib/dates'
import { download } from '../../lib/download'
import { toIcs } from '../../lib/ics'
import { ImportIcs } from './ImportIcs'
import { EVENT_TYPES } from './types'

const LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const STATUS_LABEL = { hecho: 'Hecho', omitido: 'Omitido' }

export function Agenda() {
  const [params, setParams] = useSearchParams()
  const date = params.get('fecha') ?? localDate()
  const go = (d: string) => setParams({ fecha: d })
  const monday = shiftDate(date, -weekday(date))
  const week = Array.from({ length: 7 }, (_, i) => shiftDate(monday, i))

  const data = useLiveQuery(async () => {
    const [day, counts, active] = await Promise.all([occurrencesOn(date), Promise.all(week.map((d) => occurrencesOn(d).then((o) => o.length))), activeSession()])
    return { day, counts, active }
  }, [date])

  return (
    <>
      <header className="page-head">
        <h1>Agenda</h1>
        <div className="date-nav">
          <button className="icon-btn" onClick={() => go(shiftDate(date, -7))} aria-label="Semana anterior">
            <ChevronLeft aria-hidden />
          </button>
          <span className="cap">{date === localDate() ? 'Hoy' : longDate(date)}</span>
          <button className="icon-btn" onClick={() => go(shiftDate(date, 7))} aria-label="Semana siguiente">
            <ChevronRight aria-hidden />
          </button>
        </div>
      </header>

      <nav className="week" aria-label="Días de la semana">
        {week.map((d, i) => (
          <button key={d} className={d === date ? 'on' : undefined} aria-current={d === date ? 'date' : undefined} onClick={() => go(d)} aria-label={`${longDate(d)}, ${data?.counts[i] ?? 0} eventos`}>
            <span className="small">{LETTERS[i]}</span>
            <strong className="num">{Number(d.slice(8))}</strong>
            <span className={`dot${data?.counts[i] ? '' : ' empty'}`} aria-hidden />
          </button>
        ))}
      </nav>

      {!data ? <p className="muted">Cargando…</p> : <DayList list={data.day} canStart={!data.active} />}

      <div className="actions">
        <Link className="btn primary" to={`/agenda/evento/nuevo?fecha=${date}`}>
          <Plus size={18} aria-hidden /> Nuevo evento
        </Link>
      </div>

      {data && <SlotFinder key={date} date={date} list={data.day} />}

      <section className="card">
        <h2>Llevar a otro calendario</h2>
        <p className="muted small">Descarga tus eventos (solo título y horario) para importarlos en Google Calendar, Apple o Outlook. Los cambios de hora de un solo día no se incluyen.</p>
        <button className="btn" onClick={async () => download('smart-fitness.ics', toIcs(await db.events.toArray()), 'text/calendar')}>
          Exportar .ics
        </button>
      </section>
      <ImportIcs />
    </>
  )
}

function DayList({ list, canStart }: { list: Occurrence[]; canStart: boolean }) {
  const navigate = useNavigate()
  // Un evento de todo el día no ocupa horas: se le da un intervalo vacío.
  const clash = conflicts(list.map((o) => (o.ev.allDay ? { start: -1, end: -1 } : { start: toMin(o.start), end: toMin(o.end) })))
  const today = localDate()

  if (!list.length) return <p className="notice">Nada planificado este día.</p>

  return (
    <section className="card" aria-label="Eventos del día">
      <ul className="list">
        {list.map((o, i) => (
          <li key={o.ev.id} className={`event ${o.status}`}>
            <div className="list-row">
              <span>
                <span className="num muted small">
                  {o.ev.allDay ? 'Todo el día' : `${o.start}–${o.end}`}
                </span>
                <br />
                <strong>{o.ev.title}</strong> {!o.ev.title.toLowerCase().includes(EVENT_TYPES[o.ev.type].toLowerCase()) && <span className="muted small">{EVENT_TYPES[o.ev.type]}</span>}
              </span>
              <span className="row-actions">
                {o.status !== 'planificado' && <span className={`chip ${o.status}`}>{STATUS_LABEL[o.status]}</span>}
                <Link className="icon-btn" to={`/agenda/evento/${o.ev.id}`} aria-label={`Editar ${o.ev.title}`}>
                  <Pencil size={18} aria-hidden />
                </Link>
              </span>
            </div>
            {clash.has(i) && (
              <p className="warn small">
                <AlertTriangle size={16} aria-hidden /> Se cruza con otro evento.
              </p>
            )}
            {o.auto && <p className="muted small">{o.ev.type === 'gym' ? 'Marcado por una sesión terminada.' : 'Marcado porque registraste esa comida.'}</p>}
            <div className="row-actions wrap">
              {o.status === 'planificado' && (
                <>
                  {o.ev.type === 'gym' && o.date === today && canStart && (
                    <button
                      className="btn primary"
                      onClick={async () => {
                        await startSession(o.ev.routineId ? ((await db.routines.get(o.ev.routineId)) ?? null) : null)
                        navigate('/entrenar/sesion')
                      }}
                    >
                      Iniciar
                    </button>
                  )}
                  {o.ev.type === 'comida' && o.ev.mealType && (
                    <Link className="btn" to={`/nutricion/agregar?comida=${o.ev.mealType}&fecha=${o.date}`}>
                      Registrar
                    </Link>
                  )}
                  {!(o.ev.type === 'comida' && o.ev.mealType) && (
                    <button className="btn" onClick={() => setOverride(o.ev.id, o.date, { status: 'hecho' })}>
                      Hecho
                    </button>
                  )}
                  {!o.ev.allDay && (
                    <button className="btn ghost" onClick={() => postpone(o, 30)} aria-label={`Posponer ${o.ev.title} 30 minutos`}>
                      +30 min
                    </button>
                  )}
                  <button className="btn ghost" onClick={() => setOverride(o.ev.id, o.date, { status: 'omitido' })}>
                    Omitir
                  </button>
                </>
              )}
              {!o.auto && o.status !== 'planificado' && (
                <button className="btn ghost" onClick={() => setOverride(o.ev.id, o.date, { status: undefined })}>
                  Deshacer
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function SlotFinder({ date, list }: { date: string; list: Occurrence[] }) {
  const [duration, setDuration] = useState(60)
  const [slots, setSlots] = useState<{ start: number; end: number }[] | null>(null)

  function find() {
    const busy = list.filter((o) => o.status !== 'omitido' && !o.ev.allDay).map((o) => ({ start: toMin(o.start), end: toMin(o.end) }))
    const now = new Date()
    const notBefore = date === localDate() ? now.getHours() * 60 + now.getMinutes() : undefined
    setSlots(freeSlots(busy, { from: toMin('06:00'), to: toMin('22:00'), duration, buffer: 15, notBefore }))
  }

  return (
    <section className="card">
      <h2>Buscar hueco libre</h2>
      <p className="muted small">Entre 06:00 y 22:00, con 15 min de margen alrededor de lo ya planificado. Solo propone: no mueve nada.</p>
      <div className="row-actions wrap">
        <label className="field inline">
          Duración
          <select value={duration} onChange={(e) => (setDuration(Number(e.target.value)), setSlots(null))}>
            {[30, 45, 60, 90].map((m) => (
              <option key={m} value={m}>
                {m} min
              </option>
            ))}
          </select>
        </label>
        <button className="btn" onClick={find}>
          Buscar
        </button>
      </div>
      {slots &&
        (slots.length === 0 ? (
          <p className="muted" role="status">
            {date === localDate() ? `No queda un hueco de ${duration} min hoy desde ahora hasta las 22:00.` : `No hay un hueco de ${duration} min este día.`}
          </p>
        ) : (
          <ul className="list" role="status">
            {slots.map((s) => (
              <li key={s.start} className="list-row">
                <span className="num">
                  {toHHMM(s.start)}–{toHHMM(s.end)}
                </span>
                <Link className="btn ghost" to={`/agenda/evento/nuevo?fecha=${date}&inicio=${toHHMM(s.start)}&fin=${toHHMM(s.end)}`}>
                  Planificar aquí
                </Link>
              </li>
            ))}
          </ul>
        ))}
    </section>
  )
}
