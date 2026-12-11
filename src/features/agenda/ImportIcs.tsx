import { useState, type ChangeEvent } from 'react'
import { toast } from '../../components/Toast'
import { db, type CalendarEvent } from '../../data/db'
import { fromIcs, type IcsImport } from '../../lib/ics'
import { localDate, longDate } from '../../lib/dates'

/** Traer eventos de otro calendario: primero se ve qué entra y qué no, y recién después se guarda. */
export function ImportIcs() {
  const [found, setFound] = useState<(IcsImport & { fresh: CalendarEvent[] }) | null>(null)
  const [error, setError] = useState('')

  async function read(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    setError('')
    setFound(null)
    try {
      const r = await fromIcs(await file.text())
      const have = new Set(await db.events.toCollection().primaryKeys())
      const seen = new Set<string>()
      setFound({ ...r, fresh: r.events.filter((ev) => !have.has(ev.id) && !seen.has(ev.id) && seen.add(ev.id)) })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo leer el archivo.')
    }
  }
  async function save() {
    const list = found!.fresh
    await db.transaction('rw', db.events, () => db.events.bulkPut(list))
    setFound(null)
    toast(list.length === 1 ? '1 evento añadido' : `${list.length} eventos añadidos`, () => db.events.bulkDelete(list.map((x) => x.id)))
  }
  const repeated = found ? found.events.length - found.fresh.length : 0

  return (
    <section className="card">
      <h2>Traer de otro calendario</h2>
      <p className="muted small">Elige un archivo .ics exportado de Google Calendar, Apple u Outlook. Se lee en tu teléfono y solo se guardan el título y el horario.</p>
      <label className="btn">
        Elegir archivo .ics
        <input className="sr-only" type="file" accept=".ics,text/calendar" onChange={read} />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {found && (
        <div role="status">
          <p>
            <b>{found.fresh.length === 0 ? 'No hay eventos nuevos.' : found.fresh.length === 1 ? '1 evento nuevo.' : `${found.fresh.length} eventos nuevos.`}</b>
            {repeated > 0 && ` ${repeated} ya estaban y no se tocan.`}
            {found.past > 0 && ` ${found.past} ya pasaron y se dejan fuera.`}
          </p>
          <ul className="list scroll holgada">
            {found.fresh.map((ev) => (
              <li key={ev.id} className="list-row">
                <span>
                  <b>{ev.title}</b>
                  <br />
                  <span className="muted small">
                    {ev.startDate < localDate() ? 'desde antes' : longDate(ev.startDate)}, {ev.allDay ? 'todo el día' : `${ev.start}–${ev.end}`}
                    {ev.weekdays.length > 0 && ', se repite'}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          {found.skipped.length > 0 && (
            <details>
              <summary>{found.skipped.length === 1 ? '1 no se puede traer' : `${found.skipped.length} no se pueden traer`}</summary>
              <ul className="list scroll">
                {found.skipped.map((s, i) => (
                  <li key={i} className="list-row">
                    <span>
                      {s.title} <span className="muted small">{s.why}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <div className="actions">
            <button className="btn ghost" onClick={() => setFound(null)}>
              Cancelar
            </button>
            <button className="btn primary" disabled={!found.fresh.length} onClick={() => void save()}>
              Añadir a mi agenda
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
