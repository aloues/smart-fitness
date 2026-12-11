import { Link, useNavigate } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, ClipboardList, Pencil, Play, Plus, SlidersHorizontal } from 'lucide-react'
import { ExerciseThumb } from '../../components/ExerciseArt'
import { fmt } from '../../components/Plate'
import { db, type Routine, type Session } from '../../data/db'
import { activeSession, finishedSessions, startSession } from '../../data/training'
import { estimateMin, movedKg } from '../../domain/training'
import { localDate, longDate } from '../../lib/dates'

const time = (iso: string) => new Date(iso).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false })

/** Días desde la última vez, en palabras. */
const ago = (date: string) => {
  const n = Math.round((Date.parse(localDate()) - Date.parse(date)) / 864e5)
  return n <= 0 ? 'hoy' : n === 1 ? 'ayer' : `hace ${n} días`
}

/** Lo que tardó la última vez; si nunca se hizo, una estimación. */
const minutes = (r: Routine, last?: Session) => (last?.endedAt ? Math.max(5, Math.round((Date.parse(last.endedAt) - Date.parse(last.startedAt)) / 3e5) * 5) : estimateMin(r.items))

export function Training() {
  const navigate = useNavigate()
  const data = useLiveQuery(async () => {
    const [active, routines, done, exercises] = await Promise.all([activeSession(), db.routines.orderBy('name').toArray(), finishedSessions(), db.exercises.toArray()])
    return { active, routines, done, names: new Map(exercises.map((e) => [e.id, e.name])) }
  })
  if (!data) return <p className="muted" data-carga>Cargando…</p>
  const { active, done, names } = data
  const last = (id: string) => done.find((s) => s.routineId === id)
  // Primero la rutina que lleva más tiempo sin hacerse: es la que toca.
  const routines = [...data.routines].sort((a, b) => (last(a.id)?.startedAt ?? '').localeCompare(last(b.id)?.startedAt ?? '') || a.updatedAt.localeCompare(b.updatedAt))

  const start = async (routineId: string | null) => {
    await startSession(routineId ? ((await db.routines.get(routineId)) ?? null) : null)
    navigate('/entrenar/sesion')
  }

  return (
    <>
      <header className="page-head">
        <h1>Entrenar</h1>
        <Link className="btn" to="/entrenar/ejercicios">
          Ejercicios
        </Link>
      </header>

      {active && (
        <section className="sigue" aria-label="Sesión en curso">
          <div>
            <span>En curso desde las {time(active.startedAt)}</span>
            <b>{active.name}</b>
          </div>
          <Link className="btn primary" to="/entrenar/sesion">
            Continuar
          </Link>
        </section>
      )}

      {routines.length === 0 && <p className="notice">Aún no tienes rutinas. Añade las que ya están listas, arma unas a tu medida, crea una tuya o empieza un entreno libre.</p>}
      {routines.map((r) => {
        const l = last(r.id)
        return (
          <section key={r.id} className="card rutina" aria-label={r.name}>
            <div>
              <h3 className="ancho">{r.name}</h3>
              <p className="muted small">
                {r.items.length === 1 ? '1 ejercicio' : `${r.items.length} ejercicios`}, unos {minutes(r, l)} min. {l ? `Última vez, ${ago(l.localDate)}` : 'Aún sin hacer'}
              </p>
            </div>
            <span className="row-actions">
              <Link className="icon-btn" to={`/entrenar/rutina/${r.id}`} aria-label={`Editar ${r.name}`}>
                <Pencil size={18} aria-hidden />
              </Link>
              {!active && (
                <button className="icon-btn" style={{ width: 54, height: 54, background: 'var(--boton)', color: '#fff' }} onClick={() => void start(r.id)} aria-label={`Iniciar ${r.name}`}>
                  <Play size={22} fill="currentColor" aria-hidden />
                </button>
              )}
            </span>
            <div className="tira">
              {r.items.slice(0, r.items.length > 5 ? 4 : 5).map((i, n) => (
                <ExerciseThumb key={n} id={i.exerciseId} size={52} />
              ))}
              {r.items.length > 5 && <b aria-hidden>+{r.items.length - 4}</b>}
            </div>
            <p className="small dos">{r.items.map((i) => names.get(i.exerciseId)).filter(Boolean).join(', ')}</p>
          </section>
        )
      })}
      {active && routines.length > 0 && <p className="muted small">Termina la sesión en curso para iniciar otra.</p>}
      <div className="grid2">
        <Link className="btn" to="/entrenar/rutina/nueva">
          <Plus size={18} aria-hidden /> Nueva rutina
        </Link>
        <button className="btn" onClick={() => void start(null)} disabled={!!active}>
          Entreno libre
        </button>
      </div>
      <Link className={`btn block${routines.length ? '' : ' primary'}`} to="/entrenar/programa">
        <ClipboardList size={18} aria-hidden /> Rutinas listas para 5 días
      </Link>
      <Link className="btn block" to="/entrenar/medida">
        <SlidersHorizontal size={18} aria-hidden /> Rutinas a tu medida
      </Link>

      <section className="card">
        <h2>Historial</h2>
        {done.length === 0 ? (
          <p className="muted">Todavía no terminas ninguna sesión.</p>
        ) : (
          <ul className="list">
            {done.slice(0, 10).map((s) => {
              const sets = s.items.flatMap((i) => i.workSets)
              const n = sets.filter((w) => w.completedAt && w.type !== 'calentamiento').length
              const min = s.endedAt ? Math.round((Date.parse(s.endedAt) - Date.parse(s.startedAt)) / 60000) : null
              return (
                <li key={s.id}>
                  <Link className="list-row" to={`/entrenar/resumen/${s.id}`} style={{ textDecoration: 'none', padding: '8px 0' }}>
                    <span>
                      <b>{s.name}</b> <span className="muted small">{longDate(s.localDate)}</span>
                      <br />
                      <span className="muted small">
                        {min ?? '—'} min, {n} series{movedKg(s.items) != null && `, ${fmt(movedKg(s.items)!)} kg`}
                      </span>
                    </span>
                    <ChevronRight size={18} aria-hidden />
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
        <Link className="btn" to="/entrenar/importar">
          Traer de Hevy o Strong
        </Link>
      </section>
    </>
  )
}
