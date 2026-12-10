import { Link, useNavigate } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { Play, Plus } from 'lucide-react'
import { db } from '../../data/db'
import { activeSession, finishedSessions, startSession } from '../../data/training'
import { tonnage } from '../../domain/training'
import { longDate } from '../../lib/dates'

const time = (iso: string) => new Date(iso).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })

export function Training() {
  const navigate = useNavigate()
  const data = useLiveQuery(async () => {
    const [active, routines, done] = await Promise.all([activeSession(), db.routines.orderBy('name').toArray(), finishedSessions()])
    return { active, routines, recent: done.slice(0, 10) }
  })
  if (!data) return <p className="muted">Cargando…</p>
  const { active, routines, recent } = data

  const start = async (routineId: string | null) => {
    await startSession(routineId ? ((await db.routines.get(routineId)) ?? null) : null)
    navigate('/entrenar/sesion')
  }

  return (
    <>
      <header className="page-head">
        <h1>Entrenar</h1>
      </header>

      {active && (
        <section className="card accent">
          <div className="list-row">
            <span>
              <strong>{active.name}</strong>
              <br />
              <span className="muted small">En curso desde las {time(active.startedAt)}</span>
            </span>
            <Link className="btn primary" to="/entrenar/sesion">
              Continuar
            </Link>
          </div>
        </section>
      )}

      <section className="card">
        <h2>Rutinas</h2>
        {routines.length === 0 && <p className="muted">Aún no tienes rutinas. Crea una o empieza un entreno libre.</p>}
        <ul className="list">
          {routines.map((r) => (
            <li key={r.id} className="list-row">
              <span>
                {r.name}
                <span className="muted small"> · {r.items.length} ejercicios</span>
              </span>
              <span className="row-actions">
                <Link className="btn ghost" to={`/entrenar/rutina/${r.id}`}>
                  Editar
                </Link>
                <button className="btn" onClick={() => start(r.id)} disabled={!!active} aria-label={`Iniciar ${r.name}`}>
                  <Play size={16} aria-hidden /> Iniciar
                </button>
              </span>
            </li>
          ))}
        </ul>
        {active && routines.length > 0 && <p className="muted small">Termina la sesión en curso para iniciar otra.</p>}
        <div className="actions">
          <Link className="btn ghost" to="/entrenar/rutina/nueva">
            <Plus size={18} aria-hidden /> Nueva rutina
          </Link>
          <button className="btn" onClick={() => start(null)} disabled={!!active}>
            Entreno libre
          </button>
        </div>
      </section>

      <section className="card">
        <div className="list-row">
          <h2>Historial</h2>
          <Link className="btn ghost" to="/entrenar/ejercicios">
            Ejercicios
          </Link>
        </div>
        {recent.length === 0 ? (
          <p className="muted">Todavía no terminas ninguna sesión.</p>
        ) : (
          <ul className="list">
            {recent.map((s) => {
              const sets = s.items.flatMap((i) => i.workSets)
              const done = sets.filter((w) => w.completedAt && w.type !== 'calentamiento').length
              const min = s.endedAt ? Math.round((Date.parse(s.endedAt) - Date.parse(s.startedAt)) / 60000) : null
              return (
                <li key={s.id} className="list-row">
                  <span>
                    {s.name}
                    <br />
                    <span className="muted small cap">
                      {longDate(s.localDate)} · {min ?? '—'} min · {done} series · {Math.round(tonnage(sets)).toLocaleString('es-PE')} kg
                    </span>
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </>
  )
}
