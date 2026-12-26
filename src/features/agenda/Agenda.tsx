import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ChevronLeft, ChevronRight, EllipsisVertical, Plus } from 'lucide-react'
import { Sheet } from '../../components/Sheet'
import { occurrencesIn, type Occurrence } from '../../data/agenda'
import { db } from '../../data/db'
import { gcalPending } from '../../data/gcal'
import { activeSession } from '../../data/training'
import { weekday } from '../../domain/schedule'
import { localDate, longDate, shiftDate, shiftMonth } from '../../lib/dates'
import { download } from '../../lib/download'
import { toIcs } from '../../lib/ics'
import { useKept } from '../../lib/useKept'
import { EventSheet } from './EventSheet'
import { GoogleCalendar } from './GoogleCalendar'
import { HourGrid } from './HourGrid'
import { ImportIcs } from './ImportIcs'
import { MonthGrid } from './MonthGrid'
import { Subscribe } from './Subscribe'

const VIEWS = { dia: 'Día', semana: 'Semana', mes: 'Mes' }
const UNIT = { dia: 'Día', semana: 'Semana', mes: 'Mes' }
type View = keyof typeof VIEWS
const LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const VIEW_KEY = 'sf-agenda-vista'
const isView = (v: string | null): v is View => !!v && v in VIEWS

/** La agenda, como un calendario: se ve la hora de cada cosa, los huecos y lo que se cruza. */
export function Agenda() {
  const [pending] = useState(gcalPending) // se vuelve de Google: el resultado tiene que verse
  const [others, setOthers] = useState(!!pending)
  const [open, setOpen] = useState<{ id: string; date: string; n: number } | null>(null)
  const [params, setParams] = useSearchParams()
  const today = localDate()
  const date = params.get('fecha') ?? today
  const asked = params.get('vista')
  const saved = localStorage.getItem(VIEW_KEY)
  // Un enlace a un día concreto enseña ese día.
  const view: View = isView(asked) ? asked : params.has('fecha') ? 'dia' : isView(saved) ? saved : 'dia'
  const go = (d: string, v = view) => setParams({ fecha: d, vista: v }, { replace: true })
  const change = (v: View) => (localStorage.setItem(VIEW_KEY, v), go(date, v))
  const move = (n: number) => go(view === 'mes' ? shiftMonth(date, n) : shiftDate(date, view === 'dia' ? n : n * 7))

  // Por mes, las semanas completas que lo contienen; si no, la semana del día.
  const month = view === 'mes'
  const from = month ? `${date.slice(0, 8)}01` : date
  const monday = shiftDate(from, -weekday(from))
  const days = Array.from({ length: 42 }, (_, i) => shiftDate(monday, i)).filter((_, i, all) => (month ? all[i - (i % 7)] < shiftMonth(from, 1) : i < 7))
  const data = useKept('agenda', async () => {
    const [byDay, active] = await Promise.all([occurrencesIn(days), activeSession()])
    return { byDay, active }
  }, [days[0], days.length])

  const title = new Date(`${date}T12:00`).toLocaleDateString('es-PE', { month: 'long', ...(date.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) })
  const count = (d: string) => data?.byDay.get(d)?.length ?? 0
  const label = (d: string) => `${longDate(d)}, ${count(d) === 1 ? '1 evento' : `${count(d)} eventos`}`
  const show = (o: Occurrence) => setOpen({ id: o.ev.id, date: o.date, n: Date.now() })
  const picked = open && data?.byDay.get(open.date)?.find((o) => o.ev.id === open.id)

  return (
    <div className="agenda">
      <header className="page-head junto">
        <h1 className="cap">
          <span className="sr-only">Agenda, </span>
          {title}
        </h1>
        <div className="row-actions">
          <button className="icon-btn" onClick={() => go(today)} aria-label="Ir a hoy">
            <span className="hoja-dia num" aria-hidden>
              {Number(today.slice(8))}
            </span>
          </button>
          <button className="icon-btn" onClick={() => setOthers(true)} aria-label="Google Calendar y otros calendarios">
            <EllipsisVertical size={22} aria-hidden />
          </button>
          <Link className="icon-btn lleno" to={`/agenda/evento/nuevo?fecha=${date}`} aria-label="Nuevo evento">
            <Plus size={22} aria-hidden />
          </Link>
        </div>
      </header>

      <div className="agenda-vista">
        <div className="segmented" role="group" aria-label="Vista">
          {(Object.keys(VIEWS) as View[]).map((v) => (
            <button key={v} aria-pressed={v === view} onClick={() => change(v)}>
              {VIEWS[v]}
            </button>
          ))}
        </div>
        <div className="date-nav">
          <button className="icon-btn" onClick={() => move(-1)} aria-label={`${UNIT[view]} anterior`}>
            <ChevronLeft aria-hidden />
          </button>
          <button className="icon-btn" onClick={() => move(1)} aria-label={`${UNIT[view]} siguiente`}>
            <ChevronRight aria-hidden />
          </button>
        </div>
      </div>

      {!month && (
        <nav className={`dias-cab ${view}`} aria-label="Días de la semana">
          {days.map((d, i) => (
            <button key={d} className={d === today ? 'hoy' : undefined} aria-current={d === date ? 'date' : undefined} onClick={() => go(d, 'dia')} aria-label={label(d)}>
              <span className="small">{LETTERS[i]}</span>
              <strong className="num">{Number(d.slice(8))}</strong>
              {view === 'dia' && <span className={`dot${count(d) ? '' : ' empty'}`} aria-hidden />}
            </button>
          ))}
        </nav>
      )}

      {!data ? (
        <p className="muted" data-carga>Cargando…</p>
      ) : month ? (
        <MonthGrid days={days} date={date} today={today} byDay={data.byDay} label={label} onPick={(d) => go(d, 'dia')} onMove={move} />
      ) : (
        <HourGrid key={view} days={view === 'dia' ? [date] : days} today={today} byDay={data.byDay} onOpen={show} onMove={move} />
      )}

      {/* Una ficha tarda un instante en bajar: la que se abra mientras tanto es otra y no la cierra la anterior. */}
      {picked && <EventSheet key={open!.n} o={picked} list={data!.byDay.get(picked.date)!} canStart={!data!.active} onClose={() => setOpen((now) => (now === open ? null : now))} />}
      {others && (
        <Sheet title="Otros calendarios" onClose={() => setOthers(false)}>
          {() => (
            <div className="pila otros-cal">
              <Subscribe />
              <GoogleCalendar />
              <ExportIcs />
              <ImportIcs />
            </div>
          )}
        </Sheet>
      )}
    </div>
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
