import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, ClipboardList, Pencil, Play, Plus, SlidersHorizontal } from 'lucide-react'
import { ExerciseThumb } from '../../components/ExerciseArt'
import { fmt } from '../../components/Plate'
import { Swipe } from '../../components/Swipe'
import { toast } from '../../components/Toast'
import { db, prefs, type Routine, type Session } from '../../data/db'
import { occurrencesOn } from '../../data/agenda'
import { activeSession, endSession, finishedSessions, setPrefs, startSession } from '../../data/training'
import { EASY_AFTER, hardWeeks, recovery, TIRED, weekStart } from '../../domain/progress'
import { estimateMin, leftOpen, movedKg } from '../../domain/training'
import { useNow } from '../../lib/clock'
import { localDate, longDate } from '../../lib/dates'
import { LogPast } from './LogPast'
import { removeSession } from './removeSession'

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
  const [params, setParams] = useSearchParams()
  const [past, setPast] = useState(false)
  const today = localDate()
  const half = Math.floor(useNow(true, 60_000) / 1_800_000) // la recuperación avanza aunque no se registre nada
  const data = useLiveQuery(async () => {
    const [active, routines, done, exercises, day, p] = await Promise.all([activeSession(), db.routines.orderBy('name').toArray(), finishedSessions(), db.exercises.toArray(), occurrencesOn(today), prefs.get('prefs')])
    const byId = new Map(exercises.map((e) => [e.id, e]))
    return { active, routines, done, day, byId, week: p?.easyWeek, tired: recovery(done, (id) => byId.get(id)).filter((m) => m.pct < TIRED) }
  }, [today, half])
  if (!data) return <p className="muted" data-carga>Cargando…</p>
  const { active, done, byId } = data
  const monday = weekStart(today)
  const answered = data.week?.monday === monday ? data.week : undefined
  const hard = answered ? 0 : hardWeeks(done, today)
  const setEasy = (on: boolean) => {
    const before = data.week
    void setPrefs(() => ({ easyWeek: { monday, on } }))
    toast(on ? 'Semana suave hasta el domingo' : 'Sigues con tus pesos de siempre', () => setPrefs(() => ({ easyWeek: before })))
  }
  const last = (id: string) => done.find((s) => s.routineId === id)
  // Primero la que la agenda tiene para hoy; si no hay, la que lleva más tiempo sin hacerse.
  const planned = data.day.find((o) => o.ev.type === 'gym' && o.status === 'planificado' && data.routines.some((r) => r.id === o.ev.routineId))?.ev.routineId
  const [next, ...others] = [...data.routines].sort(
    (a, b) => Number(b.id === planned) - Number(a.id === planned) || (last(a.id)?.startedAt ?? '').localeCompare(last(b.id)?.startedAt ?? '') || a.updatedAt.localeCompare(b.updatedAt),
  )
  const trained = done.some((s) => s.localDate === today)
  // Solo los músculos principales de la rutina: los de apoyo casi siempre están algo cansados.
  const tired = next ? data.tired.filter((m) => next.items.some((i) => byId.get(i.exerciseId)?.muscle === m.muscle)) : []
  const closePast = () => (setPast(false), params.has('anotar') && setParams({}, { replace: true }))

  const start = async (routineId: string | null) => {
    await startSession(routineId ? ((await db.routines.get(routineId)) ?? null) : null)
    navigate('/entrenar/sesion')
  }
  const close = async (s: Session) => {
    // Sin ninguna serie hecha no hay nada que guardar: se descarta.
    const some = s.items.some((i) => i.workSets.some((w) => w.completedAt))
    await endSession(s.id, some ? 'terminada' : 'cancelada')
    if (some) navigate(`/entrenar/resumen/${s.id}`)
    else toast('Entreno vacío descartado', () => db.transaction('rw', db.sessions, async () => void ((await activeSession()) || (await db.sessions.update(s.id, { status: 'activa', endedAt: null })))))
  }
  const facts = (r: Routine) => {
    const l = last(r.id)
    return `${r.items.length === 1 ? '1 ejercicio' : `${r.items.length} ejercicios`}, unos ${minutes(r, l)} min. ${l ? `Última vez, ${ago(l.localDate)}` : 'Aún sin hacer'}`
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
            <span>{active.endedAt ? 'Lo estás corrigiendo' : leftOpen(active) ? `Quedó abierto desde ${ago(active.localDate)}, ${time(active.startedAt)}` : `En curso desde las ${time(active.startedAt)}`}</span>
            <b>{active.name}</b>
          </div>
          <Link className="btn primary" to="/entrenar/sesion">
            Continuar
          </Link>
          {leftOpen(active) && (
            <button className="link" onClick={() => void close(active)}>
              Ya terminé: cerrarlo
            </button>
          )}
        </section>
      )}

      {!next && <p className="notice">Aún no tienes rutinas. Añade las que ya están listas, arma unas a tu medida, crea una tuya o empieza un entreno libre.</p>}
      {next && !active && (
        <section className="card rutina toca" aria-label={next.name}>
          <div>
            <p className="muted">{next.id === planned ? 'Hoy te toca' : trained ? 'Hoy ya entrenaste. La próxima' : 'Te toca'}</p>
            <h2 className="ancho">{next.name}</h2>
            <p className="muted small">{facts(next)}</p>
          </div>
          <Link className="icon-btn" to={`/entrenar/rutina/${next.id}`} aria-label={`Editar ${next.name}`}>
            <Pencil size={18} aria-hidden />
          </Link>
          <div className="tira" aria-hidden>
            {next.items.slice(0, next.items.length > 5 ? 4 : 5).map((i, n) => (
              <ExerciseThumb key={n} id={i.exerciseId} size={52} />
            ))}
            {next.items.length > 5 && <b>+{next.items.length - 4}</b>}
          </div>
          <p className="small dos">{next.items.map((i) => byId.get(i.exerciseId)?.name).filter(Boolean).join(', ')}</p>
          {tired.length > 0 && (
            <p className="small">
              <b>Aún en recuperación:</b> {tired.map((m) => `${m.muscle.toLowerCase()} ${m.pct} %`).join(', ')}. Es una estimación: si te sientes bien, entrena.
            </p>
          )}
          <button className="btn primary block" onClick={() => void start(next.id)} aria-label={`Iniciar ${next.name}`}>
            <Play size={20} fill="currentColor" aria-hidden /> Empezar
          </button>
        </section>
      )}

      {answered?.on ? (
        <p className="notice">
          <b>Semana suave hasta el domingo.</b> Cada entreno sale con la mitad de series y cerca de 10 % menos de peso.{' '}
          <button className="link" onClick={() => setEasy(false)}>
            Quitarla
          </button>
        </p>
      ) : (
        hard >= EASY_AFTER && (
          <section className="card" aria-label="Semana suave">
            <h2>Te vendría bien una semana suave</h2>
            <p>
              Llevas {hard === 12 ? '12 o más' : hard} semanas fuertes seguidas. Bajar una semana ayuda a recuperarte y a seguir subiendo. Tus rutinas no cambian: solo hasta el domingo salen con la mitad de series y cerca de 10 % menos de peso.
            </p>
            <div className="actions">
              <button className="btn ghost" onClick={() => setEasy(false)}>
                Ahora no
              </button>
              <button className="btn" onClick={() => setEasy(true)}>
                Hacer semana suave
              </button>
            </div>
          </section>
        )
      )}

      {(active ? data.routines : others).length > 0 && (
        <section className="card" aria-label="Otras rutinas">
          <h2>{active ? 'Tus rutinas' : 'O elige otra'}</h2>
          <ul className="list">
            {(active ? data.routines : others).map((r) => (
              <li key={r.id} className="fila-rutina">
                <Link to={`/entrenar/rutina/${r.id}`} aria-label={`Editar ${r.name}`}>
                  <b>{r.name}</b>
                  <span className="muted small">{facts(r)}</span>
                </Link>
                {!active && (
                  <button className="icon-btn lleno" onClick={() => void start(r.id)} aria-label={`Iniciar ${r.name}`}>
                    <Play size={18} fill="currentColor" aria-hidden />
                  </button>
                )}
              </li>
            ))}
          </ul>
          {active && <p className="muted small">Termina la sesión en curso para iniciar otra.</p>}
        </section>
      )}

      <div className="grid2">
        <button className="btn" onClick={() => void start(null)} disabled={!!active}>
          Entreno libre
        </button>
        <button className="btn" onClick={() => setPast(true)} disabled={!!active}>
          Entreno pasado
        </button>
      </div>
      {(past || params.has('anotar')) && !active && <LogPast routines={next ? [next, ...others] : []} routineId={params.get('anotar') ?? undefined} date={params.get('fecha') ?? undefined} at={params.get('hora') ?? undefined} onClose={closePast} />}

      <details className="card dia" open={!next}>
        <summary>Añadir o crear rutinas</summary>
        <div className="pila">
          <Link className={`btn block${next ? '' : ' primary'}`} to="/entrenar/programa">
            <ClipboardList size={18} aria-hidden /> Rutinas listas para 5 días
          </Link>
          <Link className="btn block" to="/entrenar/medida">
            <SlidersHorizontal size={18} aria-hidden /> Rutinas a tu medida
          </Link>
          <Link className="btn block" to="/entrenar/rutina/nueva">
            <Plus size={18} aria-hidden /> Nueva rutina
          </Link>
        </div>
      </details>

      <section className="card">
        <h2>Historial</h2>
        {done.length === 0 ? (
          <p className="muted">Todavía no terminas ninguna sesión.</p>
        ) : (
          <ul className="list">
            {done.slice(0, 10).map((s) => {
              const sets = s.items.flatMap((i) => i.workSets)
              const n = sets.filter((w) => w.completedAt && w.type !== 'calentamiento').length
              const min = s.endedAt ? Math.round((Date.parse(s.endedAt) - Date.parse(s.startedAt)) / 60000) || null : null
              return (
                <li key={s.id}>
                  <Swipe onDelete={() => removeSession(s)}>
                  <Link className="list-row" to={`/entrenar/resumen/${s.id}`} style={{ textDecoration: 'none', padding: '8px 0' }}>
                    <span>
                      <b>{s.name}</b> <span className="muted small">{longDate(s.localDate)}</span>
                      <br />
                      <span className="muted small">
                        {min && `${min} min, `}{n === 1 ? '1 serie' : `${n} series`}{movedKg(s.items) != null && `, ${fmt(movedKg(s.items)!)} kg`}
                      </span>
                    </span>
                    <ChevronRight size={18} aria-hidden />
                  </Link>
                  </Swipe>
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
