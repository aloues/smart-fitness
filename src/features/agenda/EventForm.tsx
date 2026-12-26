import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { goBack } from '../../components/Back'
import { db, MEAL_TYPES, type CalendarEvent, type EventType, type MealType } from '../../data/db'
import { toMin } from '../../domain/schedule'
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
    if (!isNew) db.events.get(id!).then((e) => (setEv(e ?? null), setWasAllDay(!!e?.allDay)))
  }, [id, isNew])

  if (!ev) return <p className="muted">{isNew ? 'Cargando…' : 'Cargando… (si no aparece, el evento ya no existe)'}</p>

  const set = (patch: Partial<CalendarEvent>) => setEv({ ...ev, ...patch })
  const badTime = !ev.allDay && toMin(ev.end) <= toMin(ev.start)
  const badUntil = !!ev.until && ev.until < ev.startDate
  const valid = ev.title.trim() && !badTime && !badUntil

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    await db.events.put({ ...ev!, title: ev!.title.trim(), ...(ev!.allDay && { start: '00:00', end: '23:59' }), until: ev!.weekdays.length ? ev!.until : null })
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
      <label className="field">
        Título
        <input value={ev.title} onChange={(e) => set({ title: e.target.value })} required autoFocus={isNew} placeholder="Ej.: Gym, Almuerzo, Reunión" />
      </label>
      <label className="field">
        Tipo
        <select value={ev.type} onChange={(e) => set({ type: e.target.value as EventType, routineId: null, mealType: null })}>
          {Object.entries(EVENT_TYPES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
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
          <input type="time" value={ev.start} onChange={(e) => e.target.value && set({ start: e.target.value })} />
        </label>
        <label className="field">
          Fin
          <input type="time" value={ev.end} onChange={(e) => e.target.value && set({ end: e.target.value })} aria-invalid={badTime} />
        </label>
      </div>}
      {badTime && <p className="error">El fin debe ser después del inicio (mismo día).</p>}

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
      {!isNew && ev.weekdays.length > 0 && <p className="muted small">Los cambios se aplican a todas las repeticiones. Para cambiar un solo día, usa "+30 min" u "Omitir" en la agenda.</p>}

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
