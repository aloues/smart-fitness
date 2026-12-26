import { useState, type CSSProperties, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { useKept } from '../lib/useKept'
import { Briefcase, CalendarDays, ChevronDown, Dumbbell, GlassWater, Moon, Plus, Utensils } from 'lucide-react'
import { fmt, MacroLine, Plate, shown } from '../components/Plate'
import { toast } from '../components/Toast'
import { occurrencesOn } from '../data/agenda'
import { db, MEAL_TYPES, type CalendarEvent, type EventType, type MealItem, type MealType } from '../data/db'
import { startSession } from '../data/training'
import { dayLine, type Entry } from '../domain/day'
import { sum } from '../domain/nutrition'
import { toHHMM, toMin } from '../domain/schedule'
import { EditItem } from './EditItem'
import { movedKg } from '../domain/training'

export const mealLabel = (m: MealType) => (m === 'snack' ? 'Snack' : MEAL_TYPES.find((x) => x.id === m)!.label)
const ICON: Record<EventType, typeof Moon> = { gym: Dumbbell, comida: Utensils, agua: GlassWater, descanso: Moon, trabajo: Briefcase, otro: CalendarDays }
const addTo = (m: MealType, date: string) => `/nutricion/agregar?comida=${m}&fecha=${date}`

/** undefined mientras carga. `nowMin` es null en días que no son hoy. */
export function useDayLine(date: string, meals: MealItem[] | undefined, nowMin: number | null) {
  const data = useKept('linea', async () => {
    const [sessions, occurrences] = await Promise.all([db.sessions.where('localDate').equals(date).or('status').equals('activa').filter((s) => s.status !== 'cancelada').toArray(), occurrencesOn(date)])
    return { sessions, occurrences }
  }, [date])
  if (!data || !meals) return undefined
  const active = data.sessions.some((s) => s.status === 'activa')
  return { active, line: dayLine({ meals, nowMin, occurrences: data.occurrences.filter((o) => !o.ev.allDay), sessions: data.sessions.filter((s) => s.localDate === date) }) }
}

/** Empieza la rutina del evento (o un entreno libre) y abre la sesión. */
export function useStart() {
  const navigate = useNavigate()
  return async (ev: CalendarEvent) => {
    await startSession(ev.routineId ? ((await db.routines.get(ev.routineId)) ?? null) : null)
    navigate('/entrenar/sesion')
  }
}

export function DayLine({ date, line, canStart, card, idea }: { date: string; line: Entry[]; canStart: boolean; /** Lo que ya tiene su botón arriba, en la tarjeta. */ card?: string; idea: { missing: number; item: MealItem } | null }) {
  const start = useStart()
  // La idea acompaña a la próxima comida; si ya no queda ninguna, cierra la línea.
  const now = line.findIndex((e) => e.kind === 'ahora')
  const next = now < 0 ? undefined : line.slice(now).find((e) => e.kind === 'falta' || (e.kind === 'evento' && e.occ.ev.mealType && e.occ.status === 'planificado'))
  const ideaMeal = next?.kind === 'falta' ? next.mealType : next?.kind === 'evento' ? next.occ.ev.mealType! : 'snack'
  const tip = idea && <Idea {...idea} date={date} mealType={ideaMeal} />

  return (
    <ol className="eje" aria-label="Tu día">
      {line.map((e) => {
        if (e.kind === 'ahora')
          return (
            <li key={e.key} className="ahora">
              <span className="sr-only">Ahora, </span>
              {e.time}
            </li>
          )
        if (e.kind === 'comida') return <Meal key={e.key} e={e} date={date} />
        if (e.kind === 'falta')
          return (
            <Row key={e.key} icon={<Utensils size={19} aria-hidden />} look="vacio" extra={e === next && tip}>
              <div className="fila">
                <div>
                  <h3>{mealLabel(e.mealType)}</h3>
                  <p className="muted small">Sin registrar</p>
                </div>
                <Link className="icon-btn lleno" to={addTo(e.mealType, date)} aria-label={`Añadir a ${mealLabel(e.mealType)}`}>
                  <Plus size={20} aria-hidden />
                </Link>
              </div>
            </Row>
          )
        if (e.kind === 'sesion') {
          const sets = e.session.items.flatMap((i) => i.workSets)
          const done = sets.filter((w) => w.completedAt && w.type !== 'calentamiento').length
          const min = e.session.endedAt ? Math.round((Date.parse(e.session.endedAt) - Date.parse(e.session.startedAt)) / 60000) : null
          return (
            <Row key={e.key} time={e.time} min={min ?? 60} icon={<Dumbbell size={19} aria-hidden />} look={min == null ? 'gym' : 'hecho'}>
              <h3>
                <Link to={min == null ? '/entrenar/sesion' : `/entrenar/resumen/${e.session.id}`}>{e.session.name}</Link>
              </h3>
              <p className="muted small">{min == null ? `En curso, ${done} de ${sets.length} series` : `${min} min, ${done} series${movedKg(e.session.items) == null ? '' : `, ${fmt(movedKg(e.session.items)!)} kg movidos`}`}</p>
            </Row>
          )
        }
        const { ev, status } = e.occ
        const Icon = ICON[ev.type]
        const started = line.indexOf(e) < now
        return (
          <Row key={e.key} time={e.time} min={toMin(e.end) - toMin(e.time)} icon={<Icon size={19} aria-hidden />} look={status === 'hecho' ? 'hecho' : status === 'omitido' ? 'vacio' : ev.type === 'gym' ? 'gym' : ''} cls={status} extra={e === next && tip}>
            <div className="fila">
              <div>
                <h3>
                  <Link to={ev.routineId ? `/entrenar/rutina/${ev.routineId}` : `/agenda?fecha=${date}`}>{ev.title}</Link>
                </h3>
                <p className="muted small">{status === 'planificado' ? `hasta las ${e.end}` : status === 'hecho' ? 'Hecho' : 'Omitido'}</p>
              </div>
              {status === 'planificado' && ev.type === 'gym' && canStart && (started || e.key !== card) && (
                <span className="row-actions wrap" style={started ? { gridColumn: '1 / -1' } : undefined}>
                  <button className="btn" onClick={() => void start(ev)} aria-label={`Empezar ${ev.title}`}>
                    Empezar
                  </button>
                  {started && (
                    <Link className="btn ghost" to={`/entrenar?anotar=${ev.routineId ?? ''}&fecha=${date}&hora=${e.time}`} aria-label={`Anotar ${ev.title}, ya lo hice`}>
                      Ya lo hice
                    </Link>
                  )}
                </span>
              )}
              {status === 'planificado' && ev.mealType && (
                <Link className="icon-btn lleno" to={addTo(ev.mealType, date)} aria-label={`Añadir a ${mealLabel(ev.mealType)}`}>
                  <Plus size={20} aria-hidden />
                </Link>
              )}
            </div>
          </Row>
        )
      })}
      {!next && tip && <li>{tip}</li>}
    </ol>
  )
}

/** La altura del bloque sigue a la duración, con un tope para que el día quepa. */
function Row({ time, min = 0, icon, look, cls, extra, children }: { time?: string; min?: number; icon: ReactNode; look: string; cls?: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <li className={cls}>
      {time ? <time>{time}</time> : <span />}
      <span className="pieza">
        <span className={`blq ${look}`} style={{ '--h': `${Math.min(116, Math.max(46, min * 0.8))}px` } as CSSProperties}>
          {icon}
        </span>
      </span>
      <div className="tx">{children}</div>
      {extra}
    </li>
  )
}

function Meal({ e, date }: { e: Extract<Entry, { kind: 'comida' }>; date: string }) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<MealItem | null>(null)
  const t = sum(e.items)
  return (
    <li>
      {e.time ? <time>{e.time}</time> : <span />}
      <span className="pieza">
        <Plate t={t} />
      </span>
      <div className="tx">
        <h3>
          <button className="pick fila" aria-expanded={open} onClick={() => setOpen(!open)} style={{ padding: 0, minHeight: 28 }}>
            {mealLabel(e.mealType)}
            <ChevronDown size={18} aria-hidden style={{ rotate: open ? '180deg' : undefined }} />
          </button>
        </h3>
        {!open && <p className="muted small dos">{e.items.map((i) => i.foodName).join(', ')}</p>}
        <MacroLine m={shown(t, e.items.length)} />
        {open && (
          <>
            <ul className="list small">
              {e.items.map((i) => (
                <li key={i.id}>
                  <button className="list-row pick" onClick={() => setEditing(i)} aria-label={`Editar ${i.foodName}`}>
                    <span>
                      {i.foodName} <span className="muted">{fmt(i.grams)} g</span>
                    </span>
                    <span>{i.kcal == null ? 'sin dato' : `${fmt(i.kcal)} kcal`}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="row-actions wrap">
              <Link className="btn" to={addTo(e.mealType, date)} aria-label={`Añadir a ${mealLabel(e.mealType)}`}>
                Añadir
              </Link>
              <Link className="btn ghost" to={`/nutricion?fecha=${date}`}>
                Ver el día
              </Link>
            </div>
          </>
        )}
        {editing && <EditItem item={editing} onClose={() => setEditing(null)} />}
      </div>
    </li>
  )
}

function Idea({ missing, item, date, mealType }: { missing: number; item: MealItem; date: string; mealType: MealType }) {
  async function log() {
    const id = crypto.randomUUID()
    const now = new Date()
    await db.mealItems.add({ ...item, id, localDate: date, mealType, time: toHHMM(now.getHours() * 60 + now.getMinutes()), createdAt: now.toISOString() })
    toast(`${item.foodName} en ${mealLabel(mealType).toLowerCase()}`, () => db.mealItems.delete(id))
  }
  return (
    <div className="idea">
      <p>
        Te faltan <b>{fmt(missing)} g de proteína</b>. {item.foodName}, {fmt(item.grams)} g, te da {fmt(item.protein_g!)} g.
      </p>
      <button className="link" onClick={() => void log()}>
        Registrar en {mealLabel(mealType).toLowerCase()}
      </button>
    </div>
  )
}
