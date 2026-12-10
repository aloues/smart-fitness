import { Link } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { occurrencesOn } from '../../data/agenda'

/** Lo que queda pendiente hoy en la agenda (máx. 3). No aparece si no hay nada. */
export function UpNext({ date }: { date: string }) {
  const pending =
    useLiveQuery(async () => {
      const now = new Date().toTimeString().slice(0, 5)
      return (await occurrencesOn(date)).filter((o) => o.status === 'planificado' && o.end >= now).slice(0, 3)
    }, [date]) ?? []
  if (!pending.length) return null
  return (
    <section className="card" aria-label="Próximo en tu agenda">
      <div className="list-row">
        <h2>Próximo</h2>
        <Link className="btn ghost" to="/agenda">
          Ver agenda
        </Link>
      </div>
      <ul className="list">
        {pending.map((o) => (
          <li key={o.ev.id} className="list-row">
            <span>
              <span className="num muted">{o.start}</span> {o.ev.title}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
