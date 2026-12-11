import { useState, type ChangeEvent } from 'react'
import { useNavigate } from 'react-router'
import { toast } from '../../components/Toast'
import { db, type Exercise } from '../../data/db'
import { MUSCLES } from '../../data/exercises'
import { importedKeys, matchExercise, saveWorkouts, type Choices } from '../../data/importWorkouts'
import { readWorkouts, type CsvImport } from '../../domain/workoutCsv'
import { longDate } from '../../lib/dates'

type Found = { csv: CsvImport; fresh: number; names: string[]; unsure: string[]; all: Exercise[] }

/** Traer el historial de Hevy o Strong: se ve qué entra y a qué ejercicio va cada nombre antes de guardar. */
export function ImportWorkouts() {
  const navigate = useNavigate()
  const [found, setFound] = useState<Found | null>(null)
  const [choices, setChoices] = useState<Choices>({})
  const [unit, setUnit] = useState<'kg' | 'lb' | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function read(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    setError('')
    setFound(null)
    try {
      const csv = readWorkouts(await file.text())
      const [all, have] = await Promise.all([db.exercises.orderBy('name').toArray(), importedKeys()])
      const names = [...new Set(csv.workouts.flatMap((w) => w.items.map((i) => i.name)))]
      const guess = new Map(names.map((n) => [n, matchExercise(n, all)?.id]))
      setChoices(Object.fromEntries(names.map((n) => [n, guess.get(n) ?? 'nuevo:'])))
      setUnit(csv.unit)
      setFound({ csv, all, names, unsure: names.filter((n) => !guess.get(n)), fresh: csv.workouts.filter((w) => !have.has(w.key)).length })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo leer el archivo.')
    }
  }

  async function save() {
    setBusy(true)
    try {
      const { added, undo } = await saveWorkouts(found!.csv, choices, unit!)
      toast(added === 1 ? '1 entreno añadido' : `${added} entrenos añadidos`, undo)
      navigate('/entrenar')
    } catch {
      setError('No se pudo guardar. No se añadió nada.')
      setBusy(false)
    }
  }

  const row = (n: string) => (
    <li key={n}>
      <label className="field">
        {n}
        <select value={choices[n]} onChange={(e) => setChoices({ ...choices, [n]: e.target.value })}>
          <option value="omitir">No traer</option>
          <optgroup label="Crear como ejercicio tuyo">
            <option value="nuevo:">Nuevo, sin grupo muscular</option>
            {MUSCLES.map((m) => (
              <option key={m} value={`nuevo:${m}`}>
                Nuevo: {m}
              </option>
            ))}
          </optgroup>
          <optgroup label="Es este de la app">
            {found!.all.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </optgroup>
        </select>
      </label>
    </li>
  )
  const csv = found?.csv
  const dates = csv?.workouts.map((w) => w.date).sort() ?? []
  const sure = found?.names.filter((n) => !found.unsure.includes(n)) ?? []

  return (
    <>
      <header className="page-head">
        <h1>Traer entrenos</h1>
      </header>
      <section className="card">
        <p>Exporta tu historial desde los ajustes de Hevy o Strong y elige aquí el archivo .csv. Se lee en tu teléfono y primero ves qué va a entrar.</p>
        <label className="btn primary">
          Elegir archivo .csv
          <input className="sr-only" type="file" accept=".csv,text/csv" onChange={read} />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </section>

      {found && csv && (
        <>
          <section className="card" role="status">
            <h2>{found.fresh === 0 ? 'No hay entrenos nuevos' : found.fresh === 1 ? `1 entreno nuevo de ${csv.app}` : `${found.fresh} entrenos nuevos de ${csv.app}`}</h2>
            {dates.length > 0 && (
              <p className="muted small">
                Del {longDate(dates[0])} de {dates[0].slice(0, 4)} al {longDate(dates.at(-1)!)} de {dates.at(-1)!.slice(0, 4)}.
              </p>
            )}
            {csv.workouts.length > found.fresh && <p className="muted small">{csv.workouts.length - found.fresh} ya estaban y no se tocan.</p>}
            {csv.timed.length > 0 && <p className="muted small">No se traen por medirse en tiempo o distancia: {csv.timed.join(', ')}.</p>}
            {csv.bad > 0 && <p className="warn small">{csv.bad === 1 ? '1 fila no se pudo leer y queda fuera.' : `${csv.bad} filas no se pudieron leer y quedan fuera.`}</p>}
          </section>

          {found.fresh > 0 && (
            <>
              {!csv.unit && (
                <section className="card">
                  <h2>¿En qué unidad están los pesos?</h2>
                  <p className="muted small">El archivo no lo dice. Es la que usabas en {csv.app}; aquí se guarda en kilos.</p>
                  <div className="segmented" role="group" aria-label="Unidad del archivo">
                    <button aria-pressed={unit === 'kg'} onClick={() => setUnit('kg')}>
                      Kilos
                    </button>
                    <button aria-pressed={unit === 'lb'} onClick={() => setUnit('lb')}>
                      Libras
                    </button>
                  </div>
                </section>
              )}
              {found.unsure.length > 0 && (
                <section className="card">
                  <h2>Ejercicios que no reconocemos</h2>
                  <p className="muted small">Si alguno ya está en la app con otro nombre, elígelo para que su historial siga junto. Si no, se crea.</p>
                  <ul className="list holgada">{found.unsure.map(row)}</ul>
                </section>
              )}
              {sure.length > 0 && (
                <details className="card dia">
                  <summary>{sure.length === 1 ? '1 ejercicio reconocido' : `${sure.length} ejercicios reconocidos`}</summary>
                  <ul className="list holgada">{sure.map(row)}</ul>
                </details>
              )}
              {found.names.some((n) => choices[n] === 'omitir') && <p className="warn small">Lo marcado «No traer» no se podrá añadir después a estos entrenos, salvo que uses «Deshacer» y los traigas otra vez.</p>}
              <button className="btn primary block" disabled={!unit || busy || found.names.every((n) => choices[n] === 'omitir')} onClick={() => void save()}>
                {busy ? 'Guardando…' : 'Añadir a mi historial'}
              </button>
              {!unit && <p className="muted small">Elige primero la unidad.</p>}
            </>
          )}
        </>
      )}
    </>
  )
}
