import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowUp, Check, Pause, Play, Plus, Trash2 } from 'lucide-react'
import { db, type Session, type SessionItem } from '../../data/db'
import { activeSession, defaultItem, endSession, lastSetsFor, saveItems, sessionItem, shiftRest, toggleRest } from '../../data/training'
import { platesPerSide, restRemaining, suggestNext, type SetType, type WorkSet } from '../../domain/training'
import { move } from '../../lib/move'
import { parseNum } from '../../lib/parseNum'
import { ExercisePicker } from './ExercisePicker'

const TYPES: SetType[] = ['calentamiento', 'efectiva', 'dropset', 'fallo', 'backoff']
const TYPE_LABEL: Record<SetType, string> = { calentamiento: 'Calentamiento (C)', efectiva: 'Efectiva', dropset: 'Drop set (D)', fallo: 'Al fallo (F)', backoff: 'Back-off (B)' }
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
const fmtSet = (w: WorkSet) => `${w.weightKg ?? '—'} kg × ${w.reps ?? '—'}`

/** Reloj solo para mostrar (los cálculos usan marcas de tiempo). 250 ms para no verse desfasado. */
function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [active])
  return now
}

export function SessionScreen() {
  const s = useLiveQuery(() => activeSession().then((x) => x ?? null))
  const navigate = useNavigate()
  const [picking, setPicking] = useState(false)
  const now = useNow(!!s)

  if (s === undefined) return <p className="muted">Cargando…</p>
  if (s === null)
    return (
      <p className="notice">
        No hay ninguna sesión en curso. <Link to="/entrenar">Ir a Entrenar</Link>
      </p>
    )

  const setItems = (items: SessionItem[], restEndAt?: number | null) => saveItems(s.id, items, restEndAt)

  if (picking)
    return (
      <ExercisePicker
        onCancel={() => setPicking(false)}
        onPick={async (e) => {
          await setItems([...s.items, await sessionItem(e, await defaultItem())])
          setPicking(false)
        }}
      />
    )

  async function finish() {
    const pending = s!.items.flatMap((i) => i.workSets).filter((w) => !w.completedAt).length
    if (pending && !confirm(`Hay ${pending} series sin marcar como hechas. No se guardarán como realizadas. ¿Terminar igual?`)) return
    await endSession(s!.id, 'terminada')
    navigate('/entrenar')
  }

  async function cancel() {
    if (!confirm('¿Descartar esta sesión? No se guardará en el historial.')) return
    await endSession(s!.id, 'cancelada')
    navigate('/entrenar')
  }

  const elapsed = Math.max(0, Math.floor((now - Date.parse(s.startedAt)) / 1000))

  return (
    <>
      <header className="page-head">
        <h1>{s.name}</h1>
        <p className="muted num">Tiempo: {clock(elapsed)}</p>
      </header>

      <RestBar session={s} now={now} />

      {s.items.length === 0 && <p className="notice">Añade un ejercicio para empezar.</p>}

      {s.items.map((item, i) => (
        <ItemCard
          key={`${item.exerciseId}-${i}`}
          item={item}
          first={i === 0}
          last={i === s.items.length - 1}
          onChange={(next, restEndAt) => setItems(s.items.map((it, j) => (j === i ? next : it)), restEndAt)}
          onMove={(d) => setItems(move(s.items, i, d))}
          onRemove={() => confirm(`¿Quitar ${item.name} de esta sesión?`) && setItems(s.items.filter((_, j) => j !== i))}
        />
      ))}

      <section className="card">
        <button className="btn" onClick={() => setPicking(true)}>
          <Plus size={18} aria-hidden /> Añadir ejercicio
        </button>
        <div className="actions">
          <button className="btn ghost danger" onClick={cancel}>
            Descartar
          </button>
          <button className="btn primary" onClick={finish}>
            Terminar sesión
          </button>
        </div>
      </section>
    </>
  )
}

function RestBar({ session, now }: { session: Session; now: number }) {
  const paused = session.restPausedMs != null
  const left = paused ? Math.ceil(session.restPausedMs! / 1000) : session.restEndAt ? restRemaining(session.restEndAt, now) : 0
  const wasRunning = useRef(false)
  useEffect(() => {
    if (left > 0) wasRunning.current = true
    else if (wasRunning.current) {
      wasRunning.current = false
      navigator.vibrate?.(300) // solo con la app abierta y si el navegador lo permite
    }
  }, [left])
  if (!left) return null
  const skip = () => {
    wasRunning.current = false // saltar no es terminar: no vibra
    return saveItems(session.id, session.items, null)
  }
  return (
    <div className="rest" role="timer" aria-label="Descanso">
      <span className="num">
        {paused ? 'En pausa' : 'Descanso'} {clock(left)}
      </span>
      <span className="row-actions">
        <button className="btn" aria-label="Quitar 30 segundos" onClick={() => shiftRest(session, -30_000)}>
          −30
        </button>
        <button className="btn" aria-label={paused ? 'Reanudar descanso' : 'Pausar descanso'} onClick={() => toggleRest(session)}>
          {paused ? <Play size={18} aria-hidden /> : <Pause size={18} aria-hidden />}
        </button>
        <button className="btn" aria-label="Añadir 30 segundos" onClick={() => shiftRest(session, 30_000)}>
          +30
        </button>
        <button className="btn ghost" onClick={skip}>
          Saltar
        </button>
      </span>
    </div>
  )
}

type CardProps = {
  item: SessionItem
  first: boolean
  last: boolean
  onChange: (item: SessionItem, restEndAt?: number | null) => void
  onMove: (d: number) => void
  onRemove: () => void
}

function ItemCard({ item, first, last, onChange, onMove, onRemove }: CardProps) {
  const prev = useLiveQuery(() => lastSetsFor(item.exerciseId).then((x) => x ?? []), [item.exerciseId])
  const prevWork = prev?.filter((w) => w.type !== 'calentamiento') ?? []
  const tip = prevWork.length ? suggestNext(prevWork, { repMax: item.repMax, targetRir: item.targetRir, incrementKg: item.incrementKg }) : null
  const isBar = useLiveQuery(() => db.exercises.get(item.exerciseId).then((e) => e?.equipment === 'Barra'), [item.exerciseId])
  const nextKg = item.workSets.find((w) => !w.completedAt && w.type !== 'calentamiento')?.weightKg
  const plates = isBar && nextKg != null ? platesPerSide(nextKg) : null

  // Al completar una serie, las siguientes vacías copian su peso y reps (marcar = 1 toque).
  const setAt = (i: number, w: WorkSet, restEndAt?: number | null) =>
    onChange(
      {
        ...item,
        workSets: item.workSets.map((x, j) => {
          if (j === i) return w
          const fill = j > i && w.completedAt && !x.completedAt && x.weightKg == null && x.reps == null
          return fill ? { ...x, weightKg: w.weightKg, reps: w.reps } : x
        }),
      },
      restEndAt,
    )
  const addSet = () => {
    const base = item.workSets.at(-1)
    onChange({ ...item, workSets: [...item.workSets, { type: 'efectiva', weightKg: base?.weightKg ?? null, reps: base?.reps ?? null, rir: null, completedAt: null }] })
  }

  return (
    <section className="card" aria-label={item.name}>
      <div className="list-row">
        <h2>
          <Link to={`/entrenar/ejercicio/${item.exerciseId}`}>{item.name}</Link>
        </h2>
        <span className="row-actions">
          <button className="icon-btn" onClick={() => onMove(-1)} disabled={first} aria-label={`Subir ${item.name}`}>
            <ArrowUp size={18} aria-hidden />
          </button>
          <button className="icon-btn" onClick={() => onMove(1)} disabled={last} aria-label={`Bajar ${item.name}`}>
            <ArrowDown size={18} aria-hidden />
          </button>
          <button className="icon-btn" onClick={onRemove} aria-label={`Quitar ${item.name}`}>
            <Trash2 size={18} aria-hidden />
          </button>
        </span>
      </div>
      <p className="muted small">
        Objetivo: {item.sets} × {item.repMin}–{item.repMax}
        {item.targetRir != null && ` · RIR ${item.targetRir}`} · descanso {item.restSec} s
        <br />
        {prevWork.length ? `Última vez: ${prevWork.map(fmtSet).join(', ')}` : 'Primera vez con este ejercicio.'}
      </p>
      {plates && (
        <p className="muted small">
          Discos por lado para {nextKg} kg (barra de 20 kg): {plates.perSide.length ? plates.perSide.join(' + ') : 'solo la barra'}
          {plates.remainder > 0 && ` · faltan ${plates.remainder} kg para ser exacto`}
        </p>
      )}
      {tip && (
        <p className="tip small">
          Sugerencia: {tip.weightKg} kg. {tip.reason}
        </p>
      )}
      <div className="set-head small muted" aria-hidden>
        <span>Serie</span>
        <span>Previa</span>
        <span>KG</span>
        <span>Repes</span>
        <span>RIR</span>
        <Check size={16} />
      </div>
      {item.workSets.map((w, i) => (
        <SetRow key={i} n={i + 1} set={w} prev={prev?.[i]} onSave={(next, startRest) => setAt(i, next, startRest ? Date.now() + item.restSec * 1000 : undefined)} />
      ))}
      <button className="btn ghost" onClick={addSet}>
        <Plus size={18} aria-hidden /> Serie
      </button>
    </section>
  )
}

const str = (n: number | null) => (n == null ? '' : String(n))
// Letra visible en la insignia de la serie (las efectivas muestran su número).
const SHORT: Partial<Record<SetType, string>> = { calentamiento: 'C', dropset: 'D', fallo: 'F', backoff: 'B' }

function SetRow({ n, set, prev, onSave }: { n: number; set: WorkSet; prev?: WorkSet; onSave: (w: WorkSet, startRest?: boolean) => void }) {
  const [kg, setKg] = useState(str(set.weightKg))
  const [reps, setReps] = useState(str(set.reps))
  const [rir, setRir] = useState(str(set.rir))
  // Precarga desde fuera: solo cuando la serie pasa de "sin dato" a "con dato" y el campo está vacío.
  // Nunca rellena un campo que el usuario acaba de borrar para reescribirlo.
  const [seen, setSeen] = useState(set)
  if (seen !== set) {
    setSeen(set)
    if (kg === '' && seen.weightKg == null && set.weightKg != null) setKg(str(set.weightKg))
    if (reps === '' && seen.reps == null && set.reps != null) setReps(str(set.reps))
  }
  const parsed = { weightKg: parseNum(kg), reps: parseNum(reps), rir: parseNum(rir) }
  const tooBig = (parsed.weightKg ?? 0) > 1000 || (parsed.reps ?? 0) > 200 || (parsed.rir ?? 0) > 10
  const bad = Object.values(parsed).some((v) => Number.isNaN(v)) || (parsed.reps != null && !Number.isInteger(parsed.reps)) || tooBig
  const done = !!set.completedAt
  const label = `serie ${n}`

  const commit = (extra: Partial<WorkSet> = {}, startRest = false) => !bad && onSave({ ...set, ...parsed, ...extra }, startRest)
  const toggle = () => {
    if (done) return commit({ completedAt: null })
    if (!parsed.reps || parsed.reps < 1) return
    commit({ completedAt: new Date().toISOString() }, set.type !== 'calentamiento')
  }

  return (
    <div className={`set-row${done ? ' done' : ''}`}>
      <span className={`set-badge t-${set.type}`}>
        <span aria-hidden>{SHORT[set.type] ?? n}</span>
        <select value={set.type} onChange={(e) => onSave({ ...set, ...(bad ? {} : parsed), type: e.target.value as SetType })} aria-label={`Tipo de ${label}`}>
        {TYPES.map((t) => (
          <option key={t} value={t}>
            {TYPE_LABEL[t]}
          </option>
        ))}
        </select>
      </span>
      <span className="prev num" title={prev ? 'Misma serie la última vez' : undefined}>
        {prev?.weightKg != null && prev.reps != null ? `${prev.weightKg}×${prev.reps}` : '–'}
      </span>
      <input inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} onBlur={() => commit()} aria-label={`Peso ${label} (kg)`} aria-invalid={Number.isNaN(parsed.weightKg) || (parsed.weightKg ?? 0) > 1000} />
      <input inputMode="numeric" value={reps} onChange={(e) => setReps(e.target.value)} onBlur={() => commit()} aria-label={`Repeticiones ${label}`} aria-invalid={Number.isNaN(parsed.reps) || (parsed.reps ?? 0) > 200} />
      <input inputMode="numeric" value={rir} onChange={(e) => setRir(e.target.value)} onBlur={() => commit()} aria-label={`RIR ${label}`} aria-invalid={Number.isNaN(parsed.rir) || (parsed.rir ?? 0) > 10} />
      <button className={`icon-btn check${done ? ' on' : ''}`} onClick={toggle} disabled={bad || (!done && !parsed.reps)} aria-label={done ? `Desmarcar ${label}` : `Marcar ${label} como hecha`} aria-pressed={done}>
        <Check size={20} aria-hidden />
      </button>
    </div>
  )
}
