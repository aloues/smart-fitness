import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { goBack } from '../../components/Back'
import { db, MEAL_TYPES, type CalendarEvent, type EventType, type MealType } from '../../data/db'
import { occurrencesOn } from '../../data/agenda'
import { freeSlots, toHHMM, toMin } from '../../domain/schedule'
import { localDate } from '../../lib/dates'
import { EVENT_TYPES } from './types'

const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

export function EventForm() {
  const { id } = useParams()
  const isNew = id === 'nuevo'
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const routines = useLiveQuery(() => db.routines.orderBy('name').toArray(), [])
  const [ev, setEv] = useState<CalendarEvent | null>(() =>
    isNew
      ? {
          id: crypto.randomUUID(),
          title: params.get('titulo') ?? '',
          type: 'gym',
          startDate: params.get('fecha') ?? localDate(),
          start: params.get('inicio') ?? '18:00',
          end: params.get('fin') ?? '19:00',
          weekdays: [],
          until: null,
          routineId: params.get('rutina'),
          mealType: null,
          overrides: {},
          createdAt: new Date().toISOString(),
        }
      : null,
  )
  const [wasAllDay, setWasAllDay] = useState(false)
  useEffect(() => {
    if (isNew) return
    void db.events.get(id!).then((e) => {
      // Uno suelto que se pospuso: se edita la hora que se ve, y lo guardado ya no queda tapado por ella.
      const o = e && !e.weekdays.length ? e.overrides[e.startDate] : undefined
      setEv(e ? { ...e, ...(o && { start: o.start ?? e.start, end: o.end ?? e.end, overrides: { [e.startDate]: { status: o.status } } }) } : null)
      setWasAllDay(!!e?.allDay)
    })
  }, [id, isNew])

  if (!ev) return <p className="muted">{isNew ? 'Cargando…' : 'Cargando… (si no aparece, el evento ya no existe)'}</p>

  const set = (patch: Partial<CalendarEvent>) => setEv({ ...ev, ...patch })
  const badTime = !ev.allDay && toMin(ev.end) <= toMin(ev.start)
  const badUntil = !!ev.until && ev.until < ev.startDate
  const valid = !badTime && !badUntil
  // Sin título, el nombre sale de lo elegido: escribir es opcional.
  const name = (ev.type === 'gym' && routines?.find((r) => r.id === ev.routineId)?.name) || (ev.type === 'comida' && MEAL_TYPES.find((m) => m.id === ev.mealType)?.label) || EVENT_TYPES[ev.type]
  // Cambiar el inicio mueve el fin: la duración se conserva.
  const startAt = (start: string) => set({ start, end: badTime ? toHHMM(Math.min(toMin(start) + 60, 1439)) : toHHMM(Math.min(toMin(start) + toMin(ev.end) - toMin(ev.start), 1439)) })

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    await db.events.put({ ...ev!, title: ev!.title.trim() || name, ...(ev!.allDay && { start: '00:00', end: '23:59' }), until: ev!.weekdays.length ? ev!.until : null })
    navigate(`/agenda?fecha=${ev!.startDate}`)
  }

  async function remove() {
    if (!confirm(`¿Eliminar "${ev!.title}"${ev!.weekdays.length ? ' en todas sus repeticiones' : ''}?`)) return
    await db.events.delete(ev!.id)
    navigate('/agenda')
  }

  return (
    <form className="card" onSubmit={save}>
      <h1>{isNew ? 'Nuevo evento' : 'Editar evento'}</h1>
      <div className="tipos" role="group" aria-label="Tipo">
        {(Object.keys(EVENT_TYPES) as EventType[]).map((k) => (
          <button type="button" key={k} className={`ev-${k}`} aria-pressed={ev.type === k} onClick={() => ev.type !== k && set({ type: k, routineId: null, mealType: null })}>
            {EVENT_TYPES[k]}
          </button>
        ))}
      </div>
      <label className="field">
        Título
        <input value={ev.title} onChange={(e) => set({ title: e.target.value })} placeholder={name} />
      </label>
      {ev.type === 'gym' && (
        <label className="field">
          Rutina (opcional)
          <select value={ev.routineId ?? ''} onChange={(e) => set({ routineId: e.target.value || null })}>
            <option value="">Cualquiera / entreno libre</option>
            {routines?.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {ev.type === 'comida' && (
        <label className="field">
          Comida del diario
          <select value={ev.mealType ?? ''} onChange={(e) => set({ mealType: (e.target.value || null) as MealType | null })}>
            <option value="">Ninguna</option>
            {MEAL_TYPES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="field">
          Fecha
          <input type="date" value={ev.startDate} onChange={(e) => e.target.value && set({ startDate: e.target.value })} />
      </label>
      <label className="casilla">
        <input type="checkbox" checked={!!ev.allDay} onChange={(e) => set(e.target.checked ? { allDay: true } : { allDay: undefined, ...(wasAllDay && { start: '18:00', end: '19:00' }) })} /> Todo el día
      </label>
      {!ev.allDay && <div className="grid2">
        <label className="field">
          Inicio
          <input type="time" value={ev.start} onChange={(e) => e.target.value && startAt(e.target.value)} />
        </label>
        <label className="field">
          Fin
          <input type="time" value={ev.end} onChange={(e) => e.target.value && set({ end: e.target.value })} aria-invalid={badTime} />
        </label>
      </div>}
      {badTime && <p className="error">El fin debe ser después del inicio (mismo día).</p>}

      {!ev.allDay && <SlotFinder key={ev.startDate} date={ev.startDate} skip={ev.id} onPick={(start, end) => set({ start, end })} />}

      <fieldset className="days">
        <legend>Repetir cada semana</legend>
        {DAYS.map((d, i) => (
          <label key={d} className="day-toggle">
            <input
              type="checkbox"
              checked={ev.weekdays.includes(i)}
              onChange={(e) => set({ weekdays: e.target.checked ? [...ev.weekdays, i].sort() : ev.weekdays.filter((x) => x !== i) })}
            />
            <span>{d}</span>
          </label>
        ))}
      </fieldset>
      {ev.weekdays.length > 0 && (
        <label className="field">
          Repetir hasta (opcional)
          <input type="date" value={ev.until ?? ''} min={ev.startDate} onChange={(e) => set({ until: e.target.value || null })} aria-invalid={badUntil} />
        </label>
      )}
      {badUntil && <p className="error">La fecha final debe ser igual o posterior a la de inicio.</p>}
      {!isNew && ev.weekdays.length > 0 && <p className="muted small">Los cambios se aplican a todas las repeticiones. Para cambiar un solo día, toca el evento en la agenda.</p>}

      <div className="actions">
        {!isNew && (
          <button type="button" className="btn ghost danger" onClick={remove}>
            Eliminar
          </button>
        )}
        <button type="button" className="btn ghost" onClick={() => goBack(navigate, '/agenda')}>
          Cancelar
        </button>
        <button className="btn primary" disabled={!valid}>
          Guardar
        </button>
      </div>
    </form>
  )
}

/** Propone horas libres de ese día y las pone en el formulario. */
function SlotFinder({ date, skip, onPick }: { date: string; skip: string; onPick: (start: string, end: string) => void }) {
  const [duration, setDuration] = useState(60)
  const [slots, setSlots] = useState<{ start: number; end: number }[] | null>(null)

  async function find() {
    const busy = (await occurrencesOn(date)).filter((o) => o.ev.id !== skip && o.status !== 'omitido' && !o.ev.allDay).map((o) => ({ start: toMin(o.start), end: toMin(o.end) }))
    const now = new Date()
    const notBefore = date === localDate() ? now.getHours() * 60 + now.getMinutes() : undefined
    setSlots(freeSlots(busy, { from: toMin('06:00'), to: toMin('22:00'), duration, buffer: 15, notBefore }))
  }

  return (
    <details className="hueco">
      <summary>Buscar hueco libre</summary>
      <div className="pila">
        <p className="muted small">Entre 06:00 y 22:00, con 15 min de margen con lo demás.</p>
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
          <button type="button" className="btn" onClick={() => void find()}>
            Buscar
          </button>
        </div>
        {slots && (
          <div role="status">
            {slots.length === 0 ? (
              <p className="muted">{date === localDate() ? `No queda un hueco de ${duration} min hoy desde ahora hasta las 22:00.` : `No hay un hueco de ${duration} min este día.`}</p>
            ) : (
              <div className="row-actions wrap">
                {slots.map((s) => (
                  <button type="button" key={s.start} className="btn num" onClick={() => onPick(toHHMM(s.start), toHHMM(s.end))}>
                    {toHHMM(s.start)}–{toHHMM(s.end)}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </details>
  )
}
