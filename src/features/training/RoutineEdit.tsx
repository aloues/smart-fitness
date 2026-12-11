import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react'
import { db, type RoutineItem } from '../../data/db'
import { defaultItem } from '../../data/training'
import { move } from '../../lib/move'
import { ExercisePicker } from './ExercisePicker'

type NumKey = 'sets' | 'repMin' | 'repMax' | 'restSec' | 'targetRir'
const NUMS: [NumKey, string][] = [
  ['sets', 'Series'],
  ['repMin', 'Reps mín.'],
  ['repMax', 'Reps máx.'],
  ['restSec', 'Descanso (s)'],
  ['targetRir', 'RIR objetivo'],
]

export function RoutineEdit() {
  const { id } = useParams()
  const isNew = id === 'nueva'
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [items, setItems] = useState<RoutineItem[]>([])
  const [picking, setPicking] = useState(false)
  const [loaded, setLoaded] = useState(isNew)
  const names = useLiveQuery(() => db.exercises.toArray().then((all) => new Map(all.map((e) => [e.id, e.name]))), [])

  useEffect(() => {
    if (isNew) return
    db.routines.get(id!).then((r) => {
      if (r) {
        setName(r.name)
        setItems(r.items)
      }
      setLoaded(true)
    })
  }, [id, isNew])

  const set = (i: number, k: NumKey, raw: string) => {
    const n = raw === '' ? null : Math.max(0, Math.round(Number(raw)))
    setItems(items.map((it, j) => (j === i ? { ...it, [k]: k === 'targetRir' ? n : (n ?? 0) } : it)))
  }
  const errors = items.some((it) => it.sets < 1 || it.repMin < 1 || it.repMax < it.repMin)
  const valid = name.trim() && items.length > 0 && !errors

  async function save() {
    if (!valid) return
    await db.routines.put({ id: isNew ? crypto.randomUUID() : id!, name: name.trim(), items, updatedAt: new Date().toISOString() })
    navigate('/entrenar')
  }

  async function remove() {
    if (!confirm(`¿Eliminar la rutina "${name}"? Las sesiones ya hechas se conservan.`)) return
    await db.routines.delete(id!)
    navigate('/entrenar')
  }

  if (!loaded) return <p className="muted">Cargando…</p>

  if (picking)
    return (
      <ExercisePicker
        onCancel={() => setPicking(false)}
        onPick={async (e) => {
          setItems([...items, { exerciseId: e.id, ...(await defaultItem()) }])
          setPicking(false)
        }}
      />
    )

  return (
    <>
      <header className="page-head">
        <h1>{isNew ? 'Nueva rutina' : 'Editar rutina'}</h1>
      </header>
      <section className="card">
        <label className="field">
          Nombre de la rutina
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej.: Push" />
        </label>
      </section>

      {items.map((it, i) => (
        <section key={`${it.exerciseId}-${i}`} className="card">
          <div className="list-row">
            <h2>{names?.get(it.exerciseId) ?? 'Ejercicio'}</h2>
            <span className="row-actions">
              <button className="icon-btn" onClick={() => setItems(move(items, i, -1))} disabled={i === 0} aria-label="Subir">
                <ArrowUp size={18} aria-hidden />
              </button>
              <button className="icon-btn" onClick={() => setItems(move(items, i, 1))} disabled={i === items.length - 1} aria-label="Bajar">
                <ArrowDown size={18} aria-hidden />
              </button>
              <button className="icon-btn" onClick={() => setItems(items.filter((_, j) => j !== i))} aria-label="Quitar ejercicio">
                <Trash2 size={18} aria-hidden />
              </button>
            </span>
          </div>
          <div className="grid3">
            {NUMS.map(([k, label]) => (
              <label key={k} className="field">
                {label}
                <input type="number" inputMode="numeric" min={0} value={it[k] ?? ''} onChange={(e) => set(i, k, e.target.value)} />
              </label>
            ))}
          </div>
          {it.repMax < it.repMin && <p className="error">Las reps máximas deben ser mayores o iguales a las mínimas.</p>}
        </section>
      ))}

      <section className="card">
        <button className="btn" onClick={() => setPicking(true)}>
          Añadir ejercicio
        </button>
        {items.length === 0 && <p className="muted small">Añade al menos un ejercicio.</p>}
        <div className="actions">
          {!isNew && (
            <button className="btn ghost danger" onClick={remove}>
              Eliminar rutina
            </button>
          )}
          <button className="btn primary" onClick={save} disabled={!valid}>
            Guardar rutina
          </button>
        </div>
      </section>
    </>
  )
}
