import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowUp, Link2, Link2Off, Plus, Trash2 } from 'lucide-react'
import { db, type RoutineItem } from '../../data/db'
import { ExerciseThumb } from '../../components/ExerciseArt'
import { Back } from '../../components/Back'
import { toast } from '../../components/Toast'
import { defaultItem } from '../../data/training'
import { toggleGroup } from '../../domain/training'
import { clock } from '../../lib/clock'
import { move } from '../../lib/move'
import { parseNum } from '../../lib/parseNum'
import { ExercisePicker } from './ExercisePicker'

type NumKey = 'sets' | 'repMin' | 'repMax' | 'restSec' | 'targetRir'
const NUMS: [NumKey, string][] = [
  ['sets', 'Series'],
  ['repMin', 'Reps mín.'],
  ['repMax', 'Reps máx.'],
  ['restSec', 'Descanso, s'],
  ['targetRir', 'En reserva'],
]

export function RoutineEdit() {
  const { id } = useParams()
  const isNew = !id
  const { key } = useLocation()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  // `k` solo existe en el borrador: identifica la fila aunque se mueva o el ejercicio se repita.
  const [items, setItems] = useState<(RoutineItem & { k: string })[]>([])
  const [picking, setPicking] = useState(false)
  const [saved, setSaved] = useState('["",[]]')
  const [loaded, setLoaded] = useState(isNew)
  const [program, setProgram] = useState<string>()
  const names = useLiveQuery(() => db.exercises.toArray().then((all) => new Map(all.map((e) => [e.id, e.name]))), [])

  useEffect(() => {
    if (isNew) return
    db.routines.get(id!).then((r) => {
      if (r) {
        setName(r.name)
        setProgram(r.program)
        setItems(r.items.map((it) => ({ ...it, k: crypto.randomUUID() })))
        setSaved(JSON.stringify([r.name, r.items]))
      }
      setLoaded(true)
    })
  }, [id, isNew])

  const set = (i: number, k: NumKey, raw: string) => {
    const n = raw === '' ? null : Math.max(0, Math.round(Number(raw)))
    setItems(items.map((it, j) => (j === i ? { ...it, [k]: k === 'targetRir' ? n : (n ?? 0) } : it)))
  }
  /** NaN = escrito pero no válido: no se guarda hasta corregirlo. */
  const setKg = (i: number, raw: string) => {
    const n = parseNum(raw)
    setItems(items.map((it, j) => (j === i ? { ...it, weightKg: n != null && n > 1000 ? NaN : n } : it)))
  }
  const isBad = (it: RoutineItem) => it.sets < 1 || it.repMin < 1 || it.repMax < it.repMin || Number.isNaN(it.weightKg)
  const errors = items.some(isBad)
  const valid = name.trim() && items.length > 0 && !errors

  const plain = () => items.map(({ k: _k, ...it }) => it)

  async function save() {
    if (!valid) return
    await db.routines.put({ id: isNew ? crypto.randomUUID() : id!, name: name.trim(), items: plain(), updatedAt: new Date().toISOString(), ...(program && { program }) })
    // Al terminar de editar se vuelve a la rutina; si se abrió directo aquí, a Entrenar.
    if (isNew || key === 'default') navigate('/entrenar')
    else navigate(-1)
  }

  /** Parte de lo guardado: la copia es un punto de partida para variar sin perder la original. */
  async function duplicate() {
    if (!valid) return
    const copy = crypto.randomUUID()
    await db.routines.put({ id: copy, name: `${name.trim()} (copia)`, items: plain(), updatedAt: new Date().toISOString() })
    toast(`Creada: ${name.trim()} (copia)`)
    navigate('/entrenar')
  }

  async function remove() {
    if (!confirm(`¿Eliminar la rutina "${name}"? Las sesiones ya hechas se conservan.`)) return
    await db.routines.delete(id!)
    navigate('/entrenar')
  }

  if (!loaded) return <p className="muted" data-carga>Cargando…</p>

  if (picking)
    return (
      <ExercisePicker
        onCancel={() => setPicking(false)}
        onPick={async (e) => {
          setItems([...items, { exerciseId: e.id, ...(await defaultItem()), k: crypto.randomUUID() }])
          setPicking(false)
        }}
      />
    )

  return (
    <>
      <Back unsaved={JSON.stringify([name, plain()]) !== saved} />
      <header className="page-head">
        <h1>{isNew ? 'Nueva rutina' : 'Editar rutina'}</h1>
      </header>
      <section className="card">
        <label className="field">
          Nombre de la rutina
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej.: Push" />
        </label>
      </section>

      {items.map((it, i) => {
        const name = names?.get(it.exerciseId) ?? 'Ejercicio'
        const linked = i > 0 && !!it.group && it.group === items[i - 1].group
        const bad = isBad(it)
        return (
          // Cerrado se lee la rutina completa de un vistazo; se abre solo lo que se quiere ajustar.
          <details key={it.k} className={`card plegable${linked ? ' unida' : ''}`}>
            <summary>
              <ExerciseThumb id={it.exerciseId} size={68} />
              <span>
                <b>{name}</b>
                <span className={bad ? 'error small' : 'muted small'}>
                  {bad ? 'Revisa los números' : `${it.sets} × ${it.repMin === it.repMax ? it.repMin : `${it.repMin} a ${it.repMax}`}, descanso ${clock(it.restSec)}`}
                  {linked && ', en superserie'}
                </span>
              </span>
            </summary>
            <div className="grid3">
              {NUMS.map(([k, label]) => (
                <label key={k} className="field">
                  {label}
                  <input type="number" inputMode="numeric" min={0} value={it[k] ?? ''} onChange={(e) => set(i, k, e.target.value)} />
                </label>
              ))}
              <label className="field">
                Inicio, kg
                <input inputMode="decimal" defaultValue={it.weightKg ?? ''} aria-invalid={Number.isNaN(it.weightKg)} onChange={(e) => setKg(i, e.target.value)} />
              </label>
            </div>
            {Number.isNaN(it.weightKg) && <p className="error">El peso debe ser un número entre 0 y 1000.</p>}
            {it.repMax < it.repMin && <p className="error">Las reps máximas deben ser mayores o iguales a las mínimas.</p>}
            {i > 0 && (
              <button className="btn" onClick={() => setItems(toggleGroup(items, i))} aria-pressed={linked}>
                {linked ? <Link2Off size={18} aria-hidden /> : <Link2 size={18} aria-hidden />}
                {linked ? 'Separar de' : 'Superserie con'} {names?.get(items[i - 1].exerciseId)}
              </button>
            )}
            <div className="actions">
              <button className="btn ghost danger" onClick={() => setItems(items.filter((_, j) => j !== i))}>
                <Trash2 size={18} aria-hidden /> Quitar
              </button>
              <button className="icon-btn lleno" onClick={() => setItems(move(items, i, -1))} disabled={i === 0} aria-label={`Subir ${name}`}>
                <ArrowUp size={18} aria-hidden />
              </button>
              <button className="icon-btn lleno" onClick={() => setItems(move(items, i, 1))} disabled={i === items.length - 1} aria-label={`Bajar ${name}`}>
                <ArrowDown size={18} aria-hidden />
              </button>
            </div>
          </details>
        )
      })}

      <section className="card">
        <button className="btn" onClick={() => setPicking(true)}>
          <Plus size={18} aria-hidden /> Añadir ejercicio
        </button>
        {items.length === 0 && <p className="muted small">Añade al menos un ejercicio.</p>}
        <div className="actions">
          {!isNew && (
            <>
              <button className="btn ghost danger" onClick={remove}>
                Eliminar rutina
              </button>
              <button className="btn" onClick={() => void duplicate()} disabled={!valid}>
                Duplicar
              </button>
            </>
          )}
          <button className="btn primary" onClick={save} disabled={!valid}>
            Guardar rutina
          </button>
        </div>
      </section>
    </>
  )
}
