import { useState, type ChangeEvent } from 'react'
import { toast } from '../../components/Toast'
import { db, type CalendarEvent } from '../../data/db'
import { fromIcs, type IcsImport } from '../../lib/ics'
import { localDate, longDate } from '../../lib/dates'

/** Días cancelados o movidos de series que ya estaban guardadas y que aquí siguen activos. */
const pendingOmits = (r: IcsImport, have: Map<string, CalendarEvent>) => r.omits.filter(({ id, date }) => have.has(id) && !have.get(id)!.overrides[date])

/** Traer eventos de otro calendario: primero se ve qué entra y qué no, y recién después se guarda. */
export function ImportIcs() {
  const [found, setFound] = useState<(IcsImport & { fresh: CalendarEvent[]; changes: number }) | null>(null)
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
      const have = new Map((await db.events.toArray()).map((ev) => [ev.id, ev]))
      const seen = new Set<string>()
      setFound({ ...r, changes: pendingOmits(r, have).length, fresh: r.events.filter((ev) => !have.has(ev.id) && !seen.has(ev.id) && seen.add(ev.id)) })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo leer el archivo.')
    }
  }
  async function save() {
    const list = found!.fresh
    // Se vuelve a mirar al guardar: entre la vista previa y el toque pudo cambiar la agenda.
    const { fresh: added, omitted } = await db.transaction('rw', db.events, async () => {
      const have = new Map((await db.events.toArray()).map((ev) => [ev.id, ev]))
      const fresh = list.filter((ev) => !have.has(ev.id))
      await db.events.bulkAdd(fresh)
      const omitted = pendingOmits(found!, have)
      for (const { id, date } of omitted) {
        const ev = (await db.events.get(id))!
        await db.events.update(id, { overrides: { ...ev.overrides, [date]: { status: 'omitido' } } })
      }
      return { fresh, omitted }
    })
    setFound(null)
    toast(added.length === 1 ? '1 evento añadido' : added.length ? `${added.length} eventos añadidos` : 'Agenda actualizada', () =>
      db.transaction('rw', db.events, async () => {
        // Lo que se editó después de importar se queda.
        for (const ev of added) if (JSON.stringify(await db.events.get(ev.id)) === JSON.stringify(ev)) await db.events.delete(ev.id)
        for (const { id, date } of omitted) {
          const ev = await db.events.get(id)
          if (!ev || JSON.stringify(ev.overrides[date]) !== '{"status":"omitido"}') continue
          await db.events.update(id, { overrides: Object.fromEntries(Object.entries(ev.overrides).filter(([d]) => d !== date)) })
        }
      }))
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
            {found.changes > 0 && ` ${found.changes === 1 ? '1 día cancelado o movido' : `${found.changes} días cancelados o movidos`} de series que ya tenías.`}
            {found.noEnd > 0 && ` ${found.noEnd === 1 ? '1 no trae' : `${found.noEnd} no traen`} hora de fin: se pone 1 hora.`}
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
            <button className="btn primary" disabled={!found.fresh.length && !found.changes} onClick={() => void save()}>
              {found.fresh.length || !found.changes ? 'Añadir a mi agenda' : 'Actualizar mi agenda'}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
