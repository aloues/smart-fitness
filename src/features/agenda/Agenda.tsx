import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, ChevronLeft, ChevronRight, EllipsisVertical, Pencil, Plus } from 'lucide-react'
import { countsOn, occurrencesOn, postpone, setOverride, type Occurrence } from '../../data/agenda'
import { db } from '../../data/db'
import { activeSession, startSession } from '../../data/training'
import { conflicts, freeSlots, toHHMM, toMin, weekday } from '../../domain/schedule'
import { localDate, longDate, shiftDate, shiftMonth } from '../../lib/dates'
import { download } from '../../lib/download'
import { toIcs } from '../../lib/ics'
import { ImportIcs } from './ImportIcs'
import { GoogleCalendar } from './GoogleCalendar'
import { gcalPending } from '../../data/gcal'
import { EVENT_TYPES } from './types'

const LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const STATUS_LABEL = { hecho: 'Hecho', omitido: 'Omitido' }

export function Agenda() {
  const [pending] = useState(gcalPending) // se vuelve de Google: el resultado tiene que verse
  const [params, setParams] = useSearchParams()
  const date = params.get('fecha') ?? localDate()
  const month = params.get('vista') === 'mes'
  const go = (d: string, m = month) => setParams({ fecha: d, ...(m && { vista: 'mes' }) })
  // Por semana, la del día; por mes, las semanas completas que lo contienen.
  const from = month ? `${date.slice(0, 8)}01` : date
  const monday = shiftDate(from, -weekday(from))
  const days = Array.from({ length: 42 }, (_, i) => shiftDate(monday, i)).filter((_, i, all) => (month ? all[i - (i % 7)] < shiftMonth(from, 1) : i < 7))
  const move = (n: number) => go(month ? shiftMonth(date, n) : shiftDate(date, n * 7))
  const unit = month ? 'Mes' : 'Semana'

  const data = useLiveQuery(async () => {
    const [day, counts, active] = await Promise.all([occurrencesOn(date), countsOn(days), activeSession()])
    return { day, counts, active }
  }, [date, month])

  return (
    <>
      <header className="page-head">
        <h1>Agenda</h1>
        <div className="date-nav">
          <button className="icon-btn" onClick={() => move(-1)} aria-label={`${unit} anterior`}>
            <ChevronLeft aria-hidden />
          </button>
          <span className="cap">{date === localDate() ? 'Hoy' : longDate(date)}</span>
          <button className="icon-btn" onClick={() => move(1)} aria-label={`${unit} siguiente`}>
            <ChevronRight aria-hidden />
          </button>
        </div>
      </header>

      <div className="segmented" role="group" aria-label="Vista">
        <button aria-pressed={!month} onClick={() => go(date, false)}>
          Semana
        </button>
        <button aria-pressed={month} onClick={() => go(date, true)}>
          Mes
        </button>
      </div>
      {month && <h2 className="cap">{new Date(`${from}T12:00`).toLocaleDateString('es-PE', { month: 'long', year: 'numeric' })}</h2>}

      <nav className={month ? 'week mes' : 'week'} aria-label={month ? 'Días del mes' : 'Días de la semana'}>
        {month &&
          LETTERS.map((l) => (
            <span key={l} className="small muted" aria-hidden>
              {l}
            </span>
          ))}
        {days.map((d, i) => (
          <button key={d} className={[d === date && 'on', month && d.slice(0, 7) !== date.slice(0, 7) && 'fuera', d === localDate() && 'hoy'].filter(Boolean).join(' ') || undefined} aria-current={d === date ? 'date' : undefined} onClick={() => go(d)} aria-label={`${longDate(d)}, ${data?.counts.get(d) ?? 0} eventos`}>
            {!month && <span className="small">{LETTERS[i]}</span>}
            <strong className="num">{Number(d.slice(8))}</strong>
            <span className={`dot${data?.counts.get(d) ? '' : ' empty'}`} aria-hidden />
          </button>
        ))}
      </nav>

      {!data ? <p className="muted" data-carga>Cargando…</p> : <DayList list={data.day} canStart={!data.active} />}

      <Link className="btn block" to={`/agenda/evento/nuevo?fecha=${date}`}>
        <Plus size={20} aria-hidden /> Nuevo evento
      </Link>

      {data && <SlotFinder key={date} date={date} list={data.day} />}

      <details className="card dia" open={!!pending}>
        <summary>Google Calendar y otros calendarios</summary>
        <GoogleCalendar />
        <ExportIcs />
        <ImportIcs />
      </details>
    </>
  )
}

function ExportIcs() {
  const [alarm, setAlarm] = useState('')
  return (
      <section className="card">
        <h2>Llevar a otro calendario</h2>
        <p className="muted small">Descarga tus eventos (solo título y horario) para importarlos en Google Calendar, Apple o Outlook. Los cambios de hora de un solo día no se incluyen.</p>
        <label className="field">
          Aviso antes de cada evento
          <select value={alarm} onChange={(e) => setAlarm(e.target.value)}>
            <option value="">Sin aviso</option>
            {[5, 10, 30, 60].map((m) => (
              <option key={m} value={m}>
                {m} min antes
              </option>
            ))}
          </select>
        </label>
        {alarm && <p className="muted small">El aviso lo da tu calendario, aunque Smart Fitness esté cerrada. Algunos, como Google Calendar, pueden usar su propio aviso en lugar de este.</p>}
        <button className="btn" onClick={async () => download('smart-fitness.ics', toIcs(await db.events.toArray(), new Date(), alarm ? Number(alarm) : null), 'text/calendar')}>
          Exportar .ics
        </button>
      </section>
  )
}

function DayList({ list, canStart }: { list: Occurrence[]; canStart: boolean }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState<string | null>(null)
  // Un evento de todo el día no ocupa horas: se le da un intervalo vacío.
  const clash = conflicts(list.map((o) => (o.ev.allDay ? { start: -1, end: -1 } : { start: toMin(o.start), end: toMin(o.end) })))
  const today = localDate()

  if (!list.length) return <p className="notice">Nada planificado este día.</p>

  const start = async (o: Occurrence) => {
    await startSession(o.ev.routineId ? ((await db.routines.get(o.ev.routineId)) ?? null) : null)
    navigate('/entrenar/sesion')
  }

  return (
    <section className="card" aria-label="Eventos del día">
      <ul className="list">
        {list.map((o, i) => {
          const { ev } = o
          const todo = o.status === 'planificado'
          const meal = ev.type === 'comida' && ev.mealType
          const gym = ev.type === 'gym' && o.date === today && canStart
          const more = open === ev.id
          const done = (
            <button className="btn" onClick={() => setOverride(ev.id, o.date, { status: 'hecho' })}>
              Hecho
            </button>
          )
          // A la vista queda lo que se hace casi siempre. Lo demás se abre con los tres puntos.
          return (
            <li key={ev.id} className={`event ${o.status}`}>
              <div className="event-fila">
                <p className="num small">
                  {ev.allDay ? (
                    <span className="muted">Todo el día</span>
                  ) : (
                    <>
                      <b>{o.start}</b>
                      <span className="muted">
                        <span className="sr-only">a </span>
                        {o.end}
                      </span>
                    </>
                  )}
                </p>
                <p>
                  <strong>{ev.routineId ? <Link to={`/entrenar/rutina/${ev.routineId}`}>{ev.title}</Link> : ev.title}</strong>
                  {!ev.title.toLowerCase().includes(EVENT_TYPES[ev.type].toLowerCase()) && <span className="muted small">{EVENT_TYPES[ev.type]}</span>}
                </p>
                {!todo ? (
                  <span className={`chip ${o.status}`}>{STATUS_LABEL[o.status as 'hecho' | 'omitido']}</span>
                ) : gym ? (
                  <button className="btn primary" onClick={() => void start(o)}>
                    Iniciar
                  </button>
                ) : meal ? (
                  <Link className="btn" to={`/nutricion/agregar?comida=${ev.mealType}&fecha=${o.date}`}>
                    Registrar
                  </Link>
                ) : (
                  done
                )}
                <button className="icon-btn" aria-label={`Más opciones de ${ev.title}`} aria-expanded={more} onClick={() => setOpen(more ? null : ev.id)}>
                  <EllipsisVertical size={20} aria-hidden />
                </button>
              </div>
              {clash.has(i) && (
                <p className="warn small">
                  <AlertTriangle size={16} aria-hidden /> Se cruza con otro evento.
                </p>
              )}
              {o.auto && <p className="muted small">{ev.type === 'gym' ? 'Marcado por una sesión terminada.' : 'Marcado porque registraste esa comida.'}</p>}
              {more && (
                <div className="mas-op">
                  {todo && gym && done}
                  {todo && !ev.allDay && (
                    <button className="btn" onClick={() => postpone(o, 30)} aria-label={`Posponer ${ev.title} 30 minutos`}>
                      +30 min
                    </button>
                  )}
                  {todo && (
                    <button className="btn" onClick={() => setOverride(ev.id, o.date, { status: 'omitido' })}>
                      Omitir
                    </button>
                  )}
                  {!o.auto && !todo && (
                    <button className="btn" onClick={() => setOverride(ev.id, o.date, { status: undefined })}>
                      Deshacer
                    </button>
                  )}
                  <Link className="btn" to={`/agenda/evento/${ev.id}`} aria-label={`Editar ${ev.title}`}>
                    <Pencil size={18} aria-hidden /> Editar
                  </Link>
                </div>
              )}
            </li>
          )
        })}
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
