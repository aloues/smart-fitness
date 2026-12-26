import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, useNavigate } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowUp, Check, ChevronDown, EllipsisVertical, Eye, Flame, Link2, Link2Off, List, Pause, Play, Plus, Repeat2, StickyNote, Trash2, X } from 'lucide-react'
import { ExerciseThumb } from '../../components/ExerciseArt'
import { db, prefs, type Exercise, type Session, type SessionItem } from '../../data/db'
import { Sheet } from '../../components/Sheet'
import { Swipe } from '../../components/Swipe'
import { toast } from '../../components/Toast'
import { activeSession, BAR_KG, defaultItem, easeFor, endRest, endSession, finishSet, lastSetsFor, patchItems, REST_PRESETS, sessionItem, setPrefs, shiftRest, toggleRest } from '../../data/training'
import { isWarm, lastActivity, leftOpen, platesPerSide, restRemaining, setName, suggestNext, toggleGroup, warmups, type SetType, type WorkSet } from '../../domain/training'
import { useAwake } from '../../lib/awake'
import { readyBell, useRestBell } from '../../lib/bell'
import { clock, useNow } from '../../lib/clock'
import { localDate, longDate } from '../../lib/dates'
import { move } from '../../lib/move'
import { parseNum } from '../../lib/parseNum'
import { ExercisePicker } from './ExercisePicker'
import { HowToSheet } from './HowTo'
import { NoteField, useNote } from './NoteField'

const TYPES: SetType[] = ['calentamiento', 'efectiva', 'dropset', 'fallo', 'backoff']
const TYPE_LABEL: Record<SetType, string> = { calentamiento: 'Calentamiento (C)', efectiva: 'Efectiva', dropset: 'Drop set (D)', fallo: 'Al fallo (F)', backoff: 'Back-off (B)' }
// Letra visible en la insignia de la serie (las efectivas muestran su número).
const SHORT: Partial<Record<SetType, string>> = { calentamiento: 'C', dropset: 'D', fallo: 'F', backoff: 'B' }
const fmtSet = (w: WorkSet) => `${w.weightKg ?? '—'} kg × ${w.reps ?? '—'}`
/** El orden guardado pudo cambiar en otra pestaña: se busca el ejercicio, no su posición. -1 si ya no está. */
const indexOf = (items: SessionItem[], cur: number, id: string) => (items[cur]?.exerciseId === id ? cur : items.findIndex((x) => x.exerciseId === id))
const cap = (t: string) => t[0].toUpperCase() + t.slice(1)
const pending = (i: SessionItem) => i.workSets.some((w) => !w.completedAt)

export function SessionScreen() {
  const s = useLiveQuery(() => activeSession().then((x) => x ?? null))
  const navigate = useNavigate()
  const [picking, setPicking] = useState<'nuevo' | 'cambio' | null>(null)
  const [chosen, setChosen] = useState<number | null>(null)
  const [closing, setClosing] = useState(false)
  const [listing, setListing] = useState(false)
  const strip = useRef<HTMLElement>(null)
  useAwake()
  // El ejercicio actual siempre a la vista en la tira, aunque la rutina sea larga.
  useEffect(() => {
    const on = strip.current?.querySelector<HTMLElement>('[aria-current]')
    if (on) strip.current!.scrollLeft = on.offsetLeft - (strip.current!.clientWidth - on.clientWidth) / 2
  })

  if (s === undefined) return <p className="muted" data-carga>Cargando…</p>
  if (s === null)
    return (
      <p className="notice">
        No hay ninguna sesión en curso. <Link to="/entrenar">Ir a Entrenar</Link>
      </p>
    )

  // Sin elección propia se abre en el primer ejercicio con series por hacer.
  const auto = s.items.findIndex(pending)
  const cur = Math.min(chosen ?? (auto < 0 ? s.items.length - 1 : auto), s.items.length - 1)
  const item = s.items[cur] as SessionItem | undefined

  if (picking)
    return (
      <ExercisePicker
        like={picking === 'cambio' ? s.items[cur]?.exerciseId : undefined}
        onCancel={() => setPicking(null)}
        onPick={async (e: Exercise) => {
          const make = async (plan: Parameters<typeof sessionItem>[1]) => {
            const x = await sessionItem(e, plan)
            return s.easy ? easeFor(x, e, await prefs.get('prefs')) : x
          }
          if (picking === 'cambio' && item) {
            const next = await make(s.easy ? { ...item, sets: item.sets * 2 } : item) // las suyas ya estaban a la mitad
            await patchItems(s.id, (items) => items.map((x, j) => (j === indexOf(items, cur, item.exerciseId) ? next : x)))
          } else {
            const next = await make(await defaultItem())
            await patchItems(s.id, (items) => [...items, next])
            setChosen(s.items.length)
          }
          setPicking(null)
        }}
      />
    )

  const sets = s.items.flatMap((i) => i.workSets)
  const left = sets.filter((w) => !w.completedAt).length
  const markable = sets.filter((w) => !w.completedAt && w.reps).length
  async function finish(all = false) {
    await endSession(s!.id, 'terminada', all)
    navigate(`/entrenar/resumen/${s!.id}`, { replace: true })
  }
  const askFinish = () => (left || !sets.length ? setClosing(true) : void finish())

  async function cancel() {
    if (!confirm(s!.endedAt ? '¿Quitar este entreno del historial?' : '¿Descartar esta sesión? No se guardará en el historial.')) return
    await endSession(s!.id, 'cancelada')
    navigate('/entrenar', { replace: true })
  }

  return (
    <>
      <header className="ses-cab">
        <Link className="icon-btn lleno" to="/" aria-label="Minimizar sesión">
          <ChevronDown aria-hidden />
        </Link>
        <div>
          <h1 style={{ fontSize: '1.05rem' }}>{s.name}</h1>
          {s.endedAt ? <span className="muted small cap">{longDate(s.localDate)}</span> : <Elapsed from={s.startedAt} />}
        </div>
        <button className="btn" onClick={askFinish} aria-label="Terminar sesión">
          {s.endedAt ? 'Guardar' : 'Terminar'}
        </button>
      </header>

      {leftOpen(s) && (
        <p className="notice">
          Quedó abierto: lo último fue el {longDate(localDate(new Date(lastActivity(s))))}. Si ya terminaste, ciérralo; se guarda con la hora de tu última serie.{' '}
          <button className="link" onClick={askFinish}>
            Cerrarlo
          </button>
        </p>
      )}

      {s.items.length > 1 && (
        <div className="recorrido">
          <nav ref={strip} className="prog" aria-label="Ejercicios de la sesión">
            {s.items.map((i, n) => (
              <button key={`${i.exerciseId}-${n}`} aria-label={i.name} aria-current={n === cur ? 'true' : undefined} onClick={() => setChosen(n)}>
                <ExerciseThumb id={i.exerciseId} size={46} />
                <i className="av" style={{ '--v': i.workSets.length ? i.workSets.filter((w) => w.completedAt).length / i.workSets.length : 0 } as CSSProperties} />
              </button>
            ))}
          </nav>
          <button className="icon-btn lleno" aria-label="Ver todos los ejercicios" aria-haspopup="dialog" onClick={() => setListing(true)}>
            <List size={20} aria-hidden />
          </button>
        </div>
      )}

      {item ? (
        <ItemView key={`${item.exerciseId}-${cur}`} session={s} cur={cur} item={item} onGo={setChosen} onSwap={() => setPicking('cambio')} onAdd={() => setPicking('nuevo')} onFinish={askFinish} onCancel={() => void cancel()} />
      ) : (
        <>
          <p className="notice">Añade un ejercicio para empezar.</p>
          <button className="btn primary block" onClick={() => setPicking('nuevo')}>
            <Plus size={20} aria-hidden /> Añadir ejercicio
          </button>
          <button className="btn ghost danger" onClick={() => void cancel()}>
            Descartar sesión
          </button>
        </>
      )}

      {listing && (
        <Sheet title={s.name} onClose={() => setListing(false)}>
          {(close) => (
            <ol className="ejs pasos">
              {s.items.map((i, n) => {
                const n1 = i.workSets.filter((w) => w.completedAt).length
                return (
                  <li key={`${i.exerciseId}-${n}`}>
                    <button className="ej" aria-current={n === cur ? 'true' : undefined} onClick={() => (setChosen(n), close())} aria-label={`Ir a ${i.name}, ${n1} de ${i.workSets.length} series`}>
                      <b className="num">{n + 1}</b>
                      <ExerciseThumb id={i.exerciseId} size={66} both />
                      <span>
                        <b>{i.name}</b>
                        <span className="muted small">{n1 && n1 === i.workSets.length ? 'Hecho' : `${n1} de ${i.workSets.length} series`}{n === cur && ', estás aquí'}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ol>
          )}
        </Sheet>
      )}

      {closing && (
        <Sheet title={!sets.length ? 'No hay nada que guardar' : left === 1 ? 'Falta marcar 1 serie' : `Faltan marcar ${left} series`} onClose={() => setClosing(false)}>
          {(close) => (
            <div className="pila">
              {markable > 0 && (
                <>
                  <p className="muted">¿Las hiciste y olvidaste marcarlas? Se guardan con el peso y las repeticiones que ves en cada una.{left > markable && ` Las otras ${left - markable} no tienen repeticiones escritas y quedan sin hacer.`}</p>
                  <button className="btn primary block" onClick={() => void finish(true)}>
                    <Check size={20} aria-hidden /> Sí, marcar {markable === 1 ? 'la que falta' : `las ${markable}`} y terminar
                  </button>
                </>
              )}
              {left < sets.length && (
                <button className="btn block" onClick={() => void finish()}>
                  Terminar sin ellas
                </button>
              )}
              <button className="btn ghost" onClick={close}>
                Seguir entrenando
              </button>
              {left === sets.length && (
                <button className="btn ghost danger" onClick={() => void cancel()}>
                  Descartar sesión
                </button>
              )}
            </div>
          )}
        </Sheet>
      )}
    </>
  )
}

function Elapsed({ from }: { from: string }) {
  const now = useNow(true, 1000)
  return <span className="muted small">{clock(Math.max(0, Math.floor((now - Date.parse(from)) / 1000)))} de entreno</span>
}

type ViewProps = { session: Session; cur: number; item: SessionItem; onGo: (n: number | null) => void; onSwap: () => void; onAdd: () => void; onFinish: () => void; onCancel: () => void }

function ItemView({ session: s, cur, item, onGo, onSwap, onAdd, onFinish, onCancel }: ViewProps) {
  const prev = useLiveQuery(() => lastSetsFor(item.exerciseId).then((x) => x ?? []), [item.exerciseId])
  const isBar = useLiveQuery(() => db.exercises.get(item.exerciseId).then((e) => e?.equipment === 'Barra'), [item.exerciseId])
  const pref = useLiveQuery(() => prefs.get('prefs'), [])
  const bar = pref?.barKg?.[item.exerciseId] ?? BAR_KG
  const note = useNote(item.exerciseId)
  const setBar = (kg: number) => setPrefs((p) => ({ barKg: { ...p.barKg, [item.exerciseId]: kg } }))
  const [how, setHow] = useState(false)
  const [rirFor, setRirFor] = useState<number | null>(null)
  const menu = useRef<HTMLDialogElement>(null)
  const check = useRef<HTMLButtonElement>(null)

  const prevWork = prev?.filter((w) => !isWarm(w)) ?? []
  // En una semana suave no se propone subir. Con una serie ya hecha, el peso de hoy lo decidió la persona.
  const tip = prevWork.length && !s.easy && !item.workSets.some((w) => w.completedAt && !isWarm(w)) ? suggestNext(prevWork, { repMax: item.repMax, targetRir: item.targetRir, incrementKg: item.incrementKg, assist: item.assist }) : null
  const target = item.workSets.findIndex((w) => !w.completedAt)
  const set = item.workSets[target] as WorkSet | undefined
  const kg = (set ?? item.workSets.at(-1))?.weightKg
  const plates = isBar && kg != null ? platesPerSide(kg, bar) : null
  // Solo antes de empezar el ejercicio, y con un peso al que llegar.
  const workKg = item.workSets.find((w) => !isWarm(w))?.weightKg
  const warm = workKg && isBar !== undefined && !item.assist && !item.workSets.some((w) => isWarm(w) || w.completedAt) ? warmups(workKg, item.incrementKg, isBar ? bar : undefined) : []

  // El siguiente con series por hacer; si no queda ninguno más adelante, el primero que se saltó.
  const ahead = s.items.findIndex((i, n) => n > cur && pending(i))
  const nextItem = ahead >= 0 ? ahead : s.items.findIndex((i, n) => n !== cur && pending(i))

  const at = (items: SessionItem[]) => indexOf(items, cur, item.exerciseId)
  const shift = (d: number) => patchItems(s.id, (items) => (at(items) < 0 ? items : move(items, at(items), d))).then(() => onGo(cur + d))
  const patch = (fn: (it: SessionItem) => SessionItem, restEndAt?: number | null) => patchItems(s.id, (items) => items.map((x, j) => (j === at(items) ? fn(x) : x)), restEndAt)
  const patchSet = (i: number, p: Partial<WorkSet>) => patch((it) => ({ ...it, workSets: it.workSets.map((w, j) => (j === i ? { ...w, ...p } : w)) }))
  async function complete(i: number, p: Partial<WorkSet>) {
    readyBell()
    setRirFor(null)
    const to = await finishSet(s.id, at, i, p)
    // Hecha la última serie se pasa solo al siguiente; el descanso corre y la reserva se sigue preguntando ahí.
    if (to != null) onGo(to)
    else if (nextItem >= 0 && item.workSets.every((w, j) => j === i || w.completedAt)) onGo(nextItem)
  }

  async function removeSet(i: number) {
    const gone = item.workSets[i]
    await patch((it) => ({ ...it, workSets: it.workSets.filter((_, j) => j !== i) }))
    toast(isWarm(gone) ? 'Calentamiento borrado' : `${cap(setName(item.workSets, i))} borrada`, () => patch((it) => ({ ...it, workSets: it.workSets.toSpliced(i, 0, gone) })))
  }

  // «Anterior» compara calentamiento con calentamiento y serie con serie.
  const prevOf = (i: number) => {
    const kind = isWarm(item.workSets[i])
    return prev?.filter((w) => isWarm(w) === kind)[item.workSets.slice(0, i).filter((w) => isWarm(w) === kind).length]
  }
  async function addWarm() {
    await patch((it) => (it.workSets.some((w) => isWarm(w)) ? it : { ...it, workSets: [...warm, ...it.workSets] }))
    toast('Calentamiento añadido', () => patch((it) => ({ ...it, workSets: it.workSets.filter((w) => !isWarm(w) || w.completedAt) })))
  }

  // La serie recién hecha es la que se recuerda, aunque ya se haya pasado al siguiente ejercicio.
  const latest = s.items.flatMap((it, n) => it.workSets.map((w, i) => ({ it, n, w, i }))).reduce<{ it: SessionItem; n: number; w: WorkSet; i: number } | null>((a, x) => (x.w.completedAt && (!a || x.w.completedAt >= a.w.completedAt!) ? x : a), null)
  const asked = rirFor != null && item.workSets[rirFor] ? { it: item, n: cur, w: item.workSets[rirFor], i: rirFor } : s.endedAt ? null : latest
  const setRir = (rir: number | null) =>
    patchItems(s.id, (items) => items.map((x, j) => (j === indexOf(items, asked!.n, asked!.it.exerciseId) ? { ...x, workSets: x.workSets.map((w, k) => (k === asked!.i ? { ...w, rir } : w)) } : x)))
  const rir = asked?.w.completedAt && !isWarm(asked.w) && (
    <div className="rir" role="group" aria-label={`Repeticiones en reserva de la ${setName(asked.it.workSets, asked.i)}`}>
      <span>
        {cap(setName(asked.it.workSets, asked.i))}
        {asked.n !== cur && ` de ${asked.it.name}`}: ¿cuántas más podías?
      </span>
      {[0, 1, 2, 3, 4].map((v) => (
        <button key={v} aria-pressed={asked.w.rir === v} onClick={() => void setRir(asked.w.rir === v ? null : v)}>
          {v === 4 ? '4+' : v}
        </button>
      ))}
    </div>
  )
  const partners = item.group ? s.items.filter((i, n) => n !== cur && i.group === item.group).map((i) => i.name) : []
  const linked = cur > 0 && !!item.group && item.group === s.items[cur - 1].group
  const resting = s.restPausedMs != null || !!s.restEndAt
  const then = set ? fmtSet(set) : nextItem >= 0 ? s.items[nextItem].name : 'terminar'

  return (
    <>
      <section className="ejer" aria-label={item.name}>
        <div className="ejer-cab">
          <h2 className="ancho">{item.name}</h2>
          <button className="icon-btn lleno" aria-label={`Opciones de ${item.name}`} aria-haspopup="dialog" onClick={() => menu.current?.showModal()}>
            <EllipsisVertical size={20} aria-hidden />
          </button>
        </div>
        <div className="ver">
          <button onClick={() => setHow(true)} aria-label={`Ver cómo se hace ${item.name}`} aria-haspopup="dialog">
            <ExerciseThumb id={item.exerciseId} size={84} both />
            <Eye size={18} aria-hidden />
          </button>
          <p className="small">
            <b>
              {item.sets} series de {item.repMin} a {item.repMax}
            </b>
            {item.perSide && ' por lado'}.{item.targetRir != null && ` Para cuando aún podrías ${item.targetRir} más.`}
            {prev && !prevWork.length && ' Es tu primera vez.'}
          </p>
        </div>
        {how && <HowToSheet id={item.exerciseId} name={item.name} onClose={() => setHow(false)} />}
        {note && (
          <p className="nota">
            <StickyNote size={18} aria-hidden /> {note}
          </p>
        )}
        {partners.length > 0 && (
          <p className="tip small">
            <b>Superserie con {partners.join(' y ')}.</b> Alterna sin descansar; el descanso va al cerrar la ronda.
          </p>
        )}
        {s.easy && cur === 0 && <p className="tip small"><b>Semana suave.</b> La mitad de series y cerca de 10 % menos de peso. La próxima vuelves a tus pesos de siempre.</p>}
        {item.assist && <p className="tip small">El peso es la ayuda de la máquina: cuanto menos, más difícil.</p>}
        {plates && <Bar {...plates} kg={kg!} bar={bar} />}
        <div className="tab">
          <div className="set-head" aria-hidden>
            <span>Serie</span>
            <span>Anterior</span>
            <span>kg</span>
            <span>Reps</span>
            <span />
          </div>
          {item.workSets.map((w, i) => (
            <Swipe key={i} onDelete={() => removeSet(i)}>
            <SetRow
              onRemove={() => void removeSet(i)}
              name={setName(item.workSets, i)}
              set={w}
              prev={prevOf(i)}
              active={i === target}
              check={i === target ? check : undefined}
              onSave={(p) => void patchSet(i, p)}
              onDone={(p) => void complete(i, p)}
              onRir={() => setRirFor(i)}
            />
            </Swipe>
          ))}
        </div>
        {warm.length > 0 && (
          <button className="btn ghost" onClick={() => void addWarm()}>
            <Flame size={18} aria-hidden /> Añadir calentamiento: {warm.map((w) => w.weightKg).join(', ')} kg
          </button>
        )}
        <button className="btn ghost" onClick={() => void patch((it) => ({ ...it, workSets: [...it.workSets, { type: 'efectiva', weightKg: it.workSets.at(-1)?.weightKg ?? null, reps: it.workSets.at(-1)?.reps ?? null, rir: null, completedAt: null }] }))}>
          <Plus size={18} aria-hidden /> Añadir serie
        </button>
        {tip && (
          <p className="tip small">
            <b>Sugerencia: {tip.weightKg} kg.</b> {tip.reason}
            {item.workSets.some((w) => !w.completedAt && !isWarm(w) && w.weightKg !== tip.weightKg) && (
              <>
                {' '}
                <button className="link" onClick={() => void patch((it) => ({ ...it, workSets: it.workSets.map((w) => (w.completedAt || isWarm(w) ? w : { ...w, weightKg: tip.weightKg })) }))}>
                  Usar {tip.weightKg} kg
                </button>
              </>
            )}
          </p>
        )}
      </section>

      {resting ? (
        <RestPanel session={s} total={item.restSec} then={then} sound={pref?.sound}>
          {rir}
        </RestPanel>
      ) : (
        <div className="panel">
          {rir}
          {set ? (
            <>
              <div className="aj">
                <Step label="peso" text={`${set.weightKg ?? '—'} kg`} value={set.weightKg} by={item.incrementKg || 2.5} max={1000} onChange={(weightKg) => void patchSet(target, { weightKg })} />
                <Step label="repeticiones" text={`${set.reps ?? '—'} reps`} value={set.reps} by={1} max={200} onChange={(reps) => void patchSet(target, { reps })} />
              </div>
              <button
                className="btn serie"
                // Pulsa el botón de la fila: usa lo que se está escribiendo y su misma validación. Si falta un dato, lleva a él.
                onClick={() => (check.current?.disabled ? check.current.parentElement!.querySelector<HTMLInputElement>('[aria-invalid="true"], [inputmode="numeric"]')!.focus() : check.current?.click())}
              >
                {set.reps ? `${cap(setName(item.workSets, target))} ${isWarm(set) ? 'hecho' : 'hecha'}: ${fmtSet(set)}` : 'Pon cuántas repeticiones hiciste'}
              </button>
            </>
          ) : nextItem >= 0 ? (
            <button className="btn serie" onClick={() => onGo(nextItem)}>
              Siguiente: {s.items[nextItem].name}
            </button>
          ) : (
            <button className="btn primary block" onClick={onFinish}>
              {s.endedAt ? 'Guardar entreno' : 'Cerrar entreno'}
            </button>
          )}
        </div>
      )}

      <dialog ref={menu} className="hoja" aria-label={`Opciones de ${item.name}`} onClick={(e) => e.target === e.currentTarget && menu.current?.close()}>
        <div className="hoja-cab">
          <h2>{item.name}</h2>
          <button className="icon-btn lleno" aria-label="Cerrar" onClick={() => menu.current?.close()}>
            <X size={20} aria-hidden />
          </button>
        </div>
        <NoteField id={item.exerciseId} />
        <label className="field" style={{ marginTop: 12 }}>
          Descanso de este ejercicio
          <select value={item.restSec} onChange={({ target: { value } }) => void patch((it) => ({ ...it, restSec: Number(value) }))}>
            {[...new Set([...REST_PRESETS, item.restSec])].sort((a, b) => a - b).map((sec) => (
              <option key={sec} value={sec}>
                {clock(sec)} min
              </option>
            ))}
          </select>
        </label>
        {isBar && (
          <label className="field" style={{ marginTop: 12 }}>
            Peso de la barra
            <select value={bar} onChange={(e) => void setBar(Number(e.target.value))}>
              {[5, 7.5, 10, 12.5, 15, 20, 25].map((n) => (
                <option key={n} value={n}>
                  {n} kg
                </option>
              ))}
            </select>
          </label>
        )}
        <ul className="list" onClick={() => menu.current?.close()}>
          {cur > 0 && <Option Icon={linked ? Link2Off : Link2} text={linked ? `Separar de ${s.items[cur - 1].name}` : `Superserie con ${s.items[cur - 1].name}`} onClick={() => void patchItems(s.id, (items) => toggleGroup(items, at(items)))} />}
          <Option Icon={Repeat2} text="Cambiar por otro ejercicio" onClick={onSwap} />
          <Option Icon={Plus} text="Añadir otro ejercicio" onClick={onAdd} />
          <Option Icon={ArrowUp} text="Hacerlo antes" disabled={cur === 0} onClick={() => void shift(-1)} />
          <Option Icon={ArrowDown} text="Hacerlo después" disabled={cur === s.items.length - 1} onClick={() => void shift(1)} />
          <Option Icon={Trash2} text="Quitar de esta sesión" onClick={() => confirm(`¿Quitar ${item.name} de esta sesión?`) && void patchItems(s.id, (items) => items.filter((_, j) => j !== at(items))).then(() => onGo(null))} />
          <Option Icon={X} text="Descartar toda la sesión" danger onClick={onCancel} />
        </ul>
      </dialog>
    </>
  )
}

const Option = ({ Icon, text, danger, disabled, onClick }: { Icon: typeof X; text: string; danger?: boolean; disabled?: boolean; onClick: () => void }) => (
  <li>
    <button className={`btn ghost${danger ? ' danger' : ''}`} style={{ width: '100%', justifyContent: 'flex-start', minHeight: 52 }} disabled={disabled} onClick={onClick}>
      <Icon size={20} aria-hidden /> {text}
    </button>
  </li>
)

const DISC: Record<number, [color: string, h: number, w: number]> = { 25: ['#d42a20', 74, 29], 20: ['#1f5fe0', 74, 27], 15: ['#8a6500', 74, 24], 10: ['#14804a', 74, 22], 5: ['#565d68', 54, 20], 2.5: ['#b42318', 46, 20], 1.25: ['#3d434c', 40, 22] }

/** La barra cargada tal como se ve desde un lado, para no hacer cuentas. */
function Bar({ perSide, remainder, kg, bar }: { perSide: number[]; remainder: number; kg: number; bar: number }) {
  const text = `${perSide.length ? `${perSide.join(' + ')} kg por lado` : 'Solo la barra'}, barra de ${bar} kg${remainder > 0 ? `. Faltan ${remainder} kg para ser exacto` : ''}`
  return (
    <div>
      <div className="carga" role="img" aria-label={`Para ${kg} kg: ${text}`}>
        {perSide.map((d, i) => (
          <span key={`${i}-${d}`} className="d" style={{ '--c': DISC[d][0], height: DISC[d][1], width: DISC[d][2], fontSize: d < 5 ? '.62rem' : undefined } as CSSProperties}>
            {d}
          </span>
        ))}
      </div>
      <p className="muted small" aria-hidden>
        {text}
      </p>
    </div>
  )
}

function Step({ label, text, value, by, max, onChange }: { label: string; text: string; value: number | null; by: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="paso" role="group" aria-label={`Ajustar ${label}`}>
      <button aria-label={`Menos ${label}`} disabled={!value || value - by < 0} onClick={() => onChange(Math.round((value! - by) * 100) / 100)}>
        −
      </button>
      <b>{text}</b>
      <button aria-label={`Más ${label}`} disabled={(value ?? 0) + by > max} onClick={() => onChange(Math.round(((value ?? 0) + by) * 100) / 100)}>
        +
      </button>
    </div>
  )
}

function RestPanel({ session, total, then, sound, children }: { session: Session; total: number; then: string; sound?: boolean; children: React.ReactNode }) {
  const paused = session.restPausedMs != null
  const now = useNow(!paused)
  useRestBell(session.restEndAt, now, sound)
  const left = paused ? Math.ceil(session.restPausedMs! / 1000) : restRemaining(session.restEndAt ?? 0, now)
  useEffect(() => {
    if (left > 0) return
    void endRest(session.id, session.restEndAt)
    // Solo al llegar a cero; saltar o quitar tiempo cierra el descanso sin pasar por aquí.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left > 0])
  return (
    <div className="panel desc" role="timer" aria-label="Descanso" style={{ '--r': Math.min(1, left / total) } as CSSProperties}>
      <div className="t">
        <b className="ancho">
          <span className="sr-only">Descanso </span>
          {clock(left)}
        </b>
        <span>
          {paused ? 'En pausa. ' : ''}Luego: {then}
        </span>
      </div>
      {children}
      <div className="bt">
        <button aria-label="Quitar 30 segundos" onClick={() => void shiftRest(session.id, -30_000)}>
          −30 s
        </button>
        <button aria-label={paused ? 'Reanudar descanso' : 'Pausar descanso'} onClick={() => (readyBell(), void toggleRest(session.id))}>
          {paused ? <Play size={20} aria-hidden /> : <Pause size={20} aria-hidden />}
        </button>
        <button aria-label="Añadir 30 segundos" onClick={() => void shiftRest(session.id, 30_000)}>
          +30 s
        </button>
        <button onClick={() => void endRest(session.id)}>Saltar</button>
      </div>
    </div>
  )
}

const str = (n: number | null) => (n == null ? '' : String(n))

type RowProps = { onRemove: () => void; check?: React.Ref<HTMLButtonElement>; name: string; set: WorkSet; prev?: WorkSet; active: boolean; onSave: (p: Partial<WorkSet>) => void; onDone: (p: Partial<WorkSet>) => void; onRir: () => void }

function SetRow({ onRemove, check, name, set, prev, active, onSave, onDone, onRir }: RowProps) {
  const [kg, setKg] = useState(str(set.weightKg))
  const [reps, setReps] = useState(str(set.reps))
  // Los botones − y + cambian el valor guardado: el campo lo sigue solo si ese dato cambió fuera de aquí.
  const [seen, setSeen] = useState(set)
  if (seen !== set) {
    setSeen(set)
    if (seen.weightKg !== set.weightKg && parseNum(kg) !== set.weightKg) setKg(str(set.weightKg))
    if (seen.reps !== set.reps && parseNum(reps) !== set.reps) setReps(str(set.reps))
  }
  const p = { weightKg: parseNum(kg), reps: parseNum(reps) }
  const badKg = Number.isNaN(p.weightKg) || (p.weightKg ?? 0) > 1000
  const badReps = Number.isNaN(p.reps) || (p.reps ?? 0) > 200 || (p.reps != null && !Number.isInteger(p.reps))
  const bad = badKg || badReps
  const done = !!set.completedAt
  const prevText = prev?.weightKg != null && prev.reps != null ? `${prev.weightKg} × ${prev.reps}` : '–'
  const label = name
  const commit = () => !bad && (p.weightKg !== set.weightKg || p.reps !== set.reps) && onSave(p)

  return (
    <div className={`set-row${done ? ' done' : active ? ' act' : ''}`}>
      <span className={`set-badge t-${set.type}`}>
        <span aria-hidden>{SHORT[set.type] ?? name.split(' ')[1]}</span>
        <select value={set.type} onChange={(e) => (e.target.value === 'borrar' ? onRemove() : onSave({ type: e.target.value as SetType }))} aria-label={`Tipo de ${label}`}>
          {TYPES.map((t) => (
            <option key={t} value={t}>
              {TYPE_LABEL[t]}
            </option>
          ))}
          <option value="borrar">Borrar esta serie</option>
        </select>
      </span>
      {done && !isWarm(set) ? (
        <button className="link plain prev" style={{ textAlign: 'center' }} onClick={onRir} aria-label={`Cambiar reserva de ${label}: ${set.rir ?? 'sin dato'}`}>
          {set.rir == null ? prevText : `+${set.rir === 4 ? '4 o más' : set.rir}`}
        </button>
      ) : (
        <span className="prev">{prevText}</span>
      )}
      <input inputMode="decimal" value={kg} placeholder="–" onChange={(e) => setKg(e.target.value)} onFocus={(e) => e.target.select()} onBlur={commit} aria-label={`Peso ${label} (kg)`} aria-invalid={badKg} />
      <input inputMode="numeric" value={reps} placeholder="–" onChange={(e) => setReps(e.target.value)} onFocus={(e) => e.target.select()} onBlur={commit} aria-label={`Repeticiones ${label}`} aria-invalid={badReps} />
      <button ref={check} className="chk" onClick={() => (done ? onSave({ completedAt: null }) : onDone(p))} disabled={bad || (!done && !p.reps)} aria-label={done ? `Desmarcar ${label}` : `Marcar ${label} como hecha`} aria-pressed={done}>
        <Check size={23} strokeWidth={3} aria-hidden />
      </button>
    </div>
  )
}
