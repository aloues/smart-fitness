import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, ClipboardList, Play, Plus, SlidersHorizontal } from 'lucide-react'
import { ExerciseThumb } from '../../components/ExerciseArt'
import { fmt } from '../../components/Plate'
import { Swipe } from '../../components/Swipe'
import { toast } from '../../components/Toast'
import { db, prefs, type Session } from '../../data/db'
import { nextGym, trainingWeek } from '../../data/agenda'
import { myWeek } from '../../data/programs'
import { activeSession, endSession, finishedSessions, setPrefs, startSession } from '../../data/training'
import { EASY_AFTER, hardWeeks, recovery, TIRED, weekStart } from '../../domain/progress'
import { leftOpen, movedKg } from '../../domain/training'
import { weekday } from '../../domain/schedule'
import { useNow } from '../../lib/clock'
import { localDate, longDate, shiftDate } from '../../lib/dates'
import { ago, facts, focus } from './facts'
import { LogPast } from './LogPast'
import { NotToday } from './NotToday'
import { DAYS } from './Program'
import { Week } from './Week'
import { WeekForm } from './WeekForm'
import { removeSession } from './removeSession'

const time = (iso: string) => new Date(iso).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false })

/** Quien prefiere entrenar sin días fijos no vuelve a ver la propuesta; «Elegir días» sigue en su semana. */
export const NO_WEEK = 'sf-sin-semana'

export function Training() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [past, setPast] = useState(false)
  const [shown, setShown] = useState(5)
  const [skip, setSkip] = useState(false)
  const [noWeek, setNoWeek] = useState(() => !!localStorage.getItem(NO_WEEK))
  const today = localDate()
  const half = Math.floor(useNow(true, 60_000) / 1_800_000) // la recuperación avanza aunque no se registre nada
  const data = useLiveQuery(async () => {
    const [active, routines, done, exercises, days, after, week, p] = await Promise.all([activeSession(), db.routines.orderBy('name').toArray(), finishedSessions(), db.exercises.toArray(), trainingWeek(today), nextGym(today), myWeek(), prefs.get('prefs')])
    const byId = new Map(exercises.map((e) => [e.id, e]))
    return { active, routines, done, days, after, week, byId, easy: p?.easyWeek, tired: recovery(done, (id) => byId.get(id)).filter((m) => m.pct < TIRED) }
  }, [today, half])
  if (!data) return <p className="muted" data-carga>Cargando…</p>
  const { active, done, byId } = data
  const monday = weekStart(today)
  const answered = data.easy?.monday === monday ? data.easy : undefined
  const hard = answered ? 0 : hardWeeks(done, today)
  const setEasy = (on: boolean) => {
    const before = data.easy
    void setPrefs(() => ({ easyWeek: { monday, on } }))
    toast(on ? 'Semana suave hasta el domingo' : 'Sigues con tus pesos de siempre', () => setPrefs(() => ({ easyWeek: before })))
  }
  const last = (id: string) => done.find((s) => s.routineId === id)
  // Con semana, manda la semana. Sin ella, la que lleva más tiempo sin hacerse.
  const planned = data.days.find((r) => r.date === today && !r.done)
  const oldest = [...data.routines].sort((a, b) => (last(a.id)?.startedAt ?? '').localeCompare(last(b.id)?.startedAt ?? '') || a.updatedAt.localeCompare(b.updatedAt))
  const next = planned ? data.routines.find((r) => r.id === planned.routineId) : data.week.set ? undefined : oldest[0]
  const inWeek = data.week.set ? data.week.days : []
  const others = data.routines.filter((r) => !inWeek.includes(r.id) && (active || r.id !== next?.id))
  const after = data.after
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

      {!data.routines.length && <p className="notice">Aún no tienes rutinas. Añade las que ya están listas, arma unas a tu medida, crea una tuya o empieza un entreno libre.</p>}

      {data.routines.length > 0 && !data.week.set && !noWeek && !active && (
        <section className="card" aria-label="Elige tus días">
          <h2>¿Qué entrenas cada día?</h2>
          <p className="muted">Te proponemos este orden. Cambia lo que quieras: luego verás aquí, en Hoy y en tu agenda qué toca cada día.</p>
          <WeekForm key={data.routines.length} week={data.week} routines={data.routines} byId={byId} />
          <button className="link" onClick={() => (localStorage.setItem(NO_WEEK, '1'), setNoWeek(true))}>
            Prefiero sin días fijos
          </button>
        </section>
      )}

      {!active && (planned || next) && (
        <section className="card rutina toca" aria-label={next?.name ?? planned!.name}>
          <div>
            <p className="muted">{planned ? `Hoy toca${planned.allDay ? '' : `, a las ${planned.time}`}` : trained ? 'Hoy ya entrenaste. La próxima' : 'Te toca'}</p>
            <h2 className="ancho">{next?.name ?? planned!.name}</h2>
            {next && (
              <p className="small">
                <b>{focus(next.items, byId)}</b>
                <br />
                <span className="muted">{facts(next, last(next.id))}</span>
              </p>
            )}
          </div>
          {next && (
            <Link className="tira" to={`/entrenar/rutina/${next.id}`} aria-label={`Ver ${next.name}`}>
              {next.items.slice(0, 4).map((i, n) => (
                <ExerciseThumb key={n} id={i.exerciseId} size={56} />
              ))}
              <span className="small">
                <b>{next.items.length > 4 ? `+${next.items.length - 4}` : 'Ver'}</b>
              </span>
              <ChevronRight size={20} aria-hidden />
            </Link>
          )}
          {tired.length > 0 && (
            <p className="small">
              <b>Aún en recuperación:</b> {tired.map((m) => `${m.muscle.toLowerCase()} ${m.pct} %`).join(', ')}. Es una estimación: si te sientes bien, entrena. <Link to="/progreso">Ver detalle</Link>
            </p>
          )}
          <button className={`btn block${data.week.set || noWeek ? ' primary' : ''}`} onClick={() => void start(next?.id ?? null)} aria-label={`Iniciar ${next?.name ?? planned!.name}`}>
            <Play size={20} fill="currentColor" aria-hidden /> Empezar
          </button>
          {planned && (
            <button className="btn ghost block" onClick={() => setSkip(true)}>
              ¿Sin tiempo o sin ganas?
            </button>
          )}
        </section>
      )}
      {skip && planned && <NotToday plan={{ ...planned, evId: planned.evId! }} today={today} onClose={() => setSkip(false)} />}

      {!active && !planned && data.week.set && (
        <section className="card" aria-label="Hoy">
          <h2>{trained ? 'Hoy ya entrenaste' : 'Hoy descansas'}</h2>
          {after && (
            <div className="list-row">
              <p>
                {after.date === shiftDate(today, 1) ? 'Mañana' : `El ${DAYS[weekday(after.date)].toLowerCase()}`} toca <b>{after.ev.title}</b>
                {!after.ev.allDay && ` a las ${after.start}`}.
              </p>
              <Link className="btn" to={after.ev.routineId ? `/entrenar/rutina/${after.ev.routineId}` : `/agenda?fecha=${after.date}`}>
                Ver
              </Link>
            </div>
          )}
        </section>
      )}

      {data.routines.length > 0 && (data.week.set || noWeek || !!active) && <Week today={today} busy={!!active} week={data.week} routines={data.routines} byId={byId} />}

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

      {others.length > 0 && (
        <section className="card" aria-label="Otras rutinas">
          <h2>{data.week.set ? 'Rutinas sin día' : 'Tus otras rutinas'}</h2>
          <ul className="list">
            {others.map((r) => (
              <li key={r.id} className="fila-rutina">
                <Link to={`/entrenar/rutina/${r.id}`} aria-label={`Ver ${r.name}`}>
                  <b>{r.name}</b>
                  <span className="muted small">{facts(r, last(r.id))}</span>
                  <span className="tira">
                    {r.items.slice(0, 5).map((i, n) => (
                      <ExerciseThumb key={n} id={i.exerciseId} size={48} />
                    ))}
                    {r.items.length > 5 && <b className="small">+{r.items.length - 5}</b>}
                  </span>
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
      {(past || params.has('anotar')) && !active && <LogPast routines={next ? [next, ...oldest.filter((r) => r !== next)] : oldest} routineId={params.get('anotar') ?? undefined} date={params.get('fecha') ?? undefined} at={params.get('hora') ?? undefined} onClose={closePast} />}

      <details className="card dia" open={!data.routines.length}>
        <summary>Añadir o crear rutinas</summary>
        <div className="pila">
          <Link className={`btn block${data.routines.length ? '' : ' primary'}`} to="/entrenar/programa">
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
            {done.slice(0, shown).map((s) => {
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
        {done.length > shown && (
          <button className="btn" onClick={() => setShown(shown + 20)}>
            Ver más
          </button>
        )}
        <Link className="btn" to="/entrenar/importar">
          Traer de Hevy o Strong
        </Link>
      </section>
    </>
  )
}
