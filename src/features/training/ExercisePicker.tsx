import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Exercise } from '../../data/db'
import { EQUIPMENT, MUSCLES } from '../../data/exercises'
import { parseNum } from '../../lib/parseNum'

/** Buscar en la biblioteca o crear un ejercicio propio. */
export function ExercisePicker({ onPick, onCancel }: { onPick: (e: Exercise) => void; onCancel: () => void }) {
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const [muscle, setMuscle] = useState('')
  const all = useLiveQuery(() => db.exercises.orderBy('name').toArray(), [])
  const q = query.trim().toLowerCase()
  const matches = all?.filter((e) => (!muscle || e.muscle === muscle) && `${e.name} ${e.muscle} ${e.equipment}`.toLowerCase().includes(q)) ?? []

  if (creating) return <NewExercise initialName={query} onCreated={onPick} onCancel={() => setCreating(false)} />

  return (
    <section className="card" aria-label="Elegir ejercicio">
      <label className="field">
        Buscar ejercicio
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
      </label>
      <label className="field">
        Músculo
        <select value={muscle} onChange={(e) => setMuscle(e.target.value)}>
          <option value="">Todos</option>
          {MUSCLES.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      {all && matches.length === 0 && <p className="muted">Sin coincidencias.</p>}
      <ul className="list scroll">
        {matches.map((e) => (
          <li key={e.id}>
            <button className="list-row pick" onClick={() => onPick(e)}>
              <span>{e.name}</span>
              <span className="muted small">
                {e.muscle}, {e.equipment.toLowerCase()}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="actions">
        <button className="btn ghost" onClick={onCancel}>
          Volver
        </button>
        <button className="btn" onClick={() => setCreating(true)}>
          Crear ejercicio
        </button>
      </div>
    </section>
  )
}

function NewExercise({ initialName, onCreated, onCancel }: { initialName: string; onCreated: (e: Exercise) => void; onCancel: () => void }) {
  const [name, setName] = useState(initialName)
  const [muscle, setMuscle] = useState('')
  const [equipment, setEquipment] = useState('')
  const [inc, setInc] = useState('2,5')
  const [perSide, setPerSide] = useState(false)
  const [assist, setAssist] = useState(false)
  const incrementKg = parseNum(inc)
  const valid = name.trim() && incrementKg != null && incrementKg > 0

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    if (!valid) return
    const ex: Exercise = {
      id: crypto.randomUUID(),
      name: name.trim(),
      muscle: muscle.trim() || 'Sin grupo',
      equipment: equipment.trim() || 'Sin especificar',
      incrementKg: incrementKg!,
      custom: true,
      ...(perSide && { perSide }),
      ...(assist && { assist }),
    }
    await db.exercises.add(ex)
    onCreated(ex)
  }

  return (
    <form className="card" onSubmit={submit}>
      <h2>Nuevo ejercicio</h2>
      <label className="field">
        Nombre
        <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
      </label>
      <div className="grid2">
        <label className="field">
          Músculo principal
          <select value={muscle} onChange={(e) => setMuscle(e.target.value)}>
            <option value="">Elegir</option>
            {MUSCLES.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Equipo o máquina
          <input value={equipment} onChange={(e) => setEquipment(e.target.value)} list="equipos" />
          <datalist id="equipos">
            {EQUIPMENT.map((x) => (
              <option key={x} value={x} />
            ))}
          </datalist>
        </label>
      </div>
      <label className="field">
        Salto mínimo de peso (kg)
        <input inputMode="decimal" value={inc} onChange={(e) => setInc(e.target.value)} aria-invalid={!(incrementKg! > 0)} />
      </label>
      <p className="muted small">El salto mínimo es el menor aumento posible en esa máquina o barra. Se usa para sugerir el siguiente peso.</p>
      <label className="casilla">
        <input type="checkbox" checked={perSide} onChange={(e) => setPerSide(e.target.checked)} /> Se hace un lado a la vez
      </label>
      <label className="casilla">
        <input type="checkbox" checked={assist} onChange={(e) => setAssist(e.target.checked)} /> La máquina ayuda (el peso es la ayuda)
      </label>
      <div className="actions">
        <button type="button" className="btn ghost" onClick={onCancel}>
          Volver
        </button>
        <button className="btn primary" disabled={!valid}>
          Guardar ejercicio
        </button>
      </div>
    </form>
  )
}
