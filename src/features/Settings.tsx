import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { db, exportAll, goalFor, prefs, type Goal } from '../data/db'
import { parseBackup, restoreBackup } from '../data/backup'
import { defaultItem, REST_PRESETS, setPrefs } from '../data/training'
import { localDate } from '../lib/dates'
import { parseNum } from '../lib/parseNum'
import { getTheme, setTheme } from '../lib/theme'
import { download } from '../lib/download'
import { consentLog } from '../data/consent'
import { AccountCard, PrivacyCard } from './Account'
import { PushCard } from './PushCard'

const FIELDS = [
  ['kcal', 'Energía (kcal)'],
  ['protein_g', 'Proteína (g)'],
  ['carbs_g', 'Carbohidratos (g)'],
  ['fat_g', 'Grasas (g)'],
  ['water_ml', 'Agua (ml)'],
] as const
type Key = (typeof FIELDS)[number][0]

export function Settings() {
  const today = localDate()
  const [vals, setVals] = useState<Record<string, string>>({})
  const [swing, setSwing] = useState(0)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    goalFor(today).then((g) => g && (setVals(Object.fromEntries(FIELDS.map(([k]) => [k, g[k]?.toString() ?? '']))), setSwing(g.swing ?? 0)))
  }, [today])

  const nums = Object.fromEntries(FIELDS.map(([k]) => [k, parseNum(vals[k] ?? '')])) as Record<Key, number | null>
  const invalid = Object.values(nums).some((n) => Number.isNaN(n))

  async function save(e: FormEvent) {
    e.preventDefault()
    if (invalid) return
    const goal: Goal = { validFrom: today, ...nums, ...(swing && { swing }) }
    await db.goals.put(goal) // desde hoy; los días anteriores conservan su meta
    setSaved(true)
  }

  const [theme, pickTheme] = useState(getTheme)
  const sound = useLiveQuery(() => prefs.get('prefs').then((p) => p?.sound ?? true))
  const restSec = useLiveQuery(() => defaultItem().then((d) => d.restSec))
  const [restored, setRestored] = useState('')

  async function restore(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target
    const file = input.files?.[0]
    if (!file) return
    try {
      const b = parseBackup(await file.text())
      if (confirm(`La copia tiene ${b.total} registros. Se añadirán y, si ya existen, quedarán como en la copia. No se borra nada más. ¿Restaurar?`)) {
        await restoreBackup(b)
        setRestored('Copia restaurada.')
      }
    } catch (err) {
      setRestored(err instanceof Error ? err.message : 'No se pudo restaurar la copia.')
    }
    input.value = '' // permite elegir el mismo archivo otra vez
  }

  const exportJson = async () => download(`smart-fitness-${today}.json`, JSON.stringify({ ...(await exportAll()), aceptaciones: consentLog() }, null, 2), 'application/json')

  return (
    <>
      <header className="page-head">
        <h1>Ajustes</h1>
      </header>

      <AccountCard />

      <PushCard />

      <section className="card">
        <h2>Tu perfil y objetivo</h2>
        <p className="muted small">Responde de nuevo las preguntas (peso, talla, objetivo…) para recalcular tus metas desde hoy.</p>
        <Link className="btn" to="/bienvenida">
          Rehacer cuestionario
        </Link>
      </section>

      <form className="card" onSubmit={save}>
        <h2>Metas diarias</h2>
        <p className="muted small">Se aplican desde hoy. Los días anteriores conservan la meta que tenían. Deja en blanco lo que no quieras medir.</p>
        <div className="grid2">
          {FIELDS.map(([k, label]) => (
            <label key={k} className="field">
              {label}
              <input
                inputMode="decimal"
                value={vals[k] ?? ''}
                onChange={(e) => (setVals({ ...vals, [k]: e.target.value }), setSaved(false))}
                aria-invalid={Number.isNaN(nums[k])}
              />
            </label>
          ))}
        </div>
        <label className="field">
          Carbohidratos según el día
          <select value={swing} onChange={(e) => (setSwing(Number(e.target.value)), setSaved(false))}>
            <option value={0}>Igual todos los días</option>
            <option value={200}>Algo más si entreno: 200 kcal</option>
            <option value={400}>Más si entreno: 400 kcal</option>
          </select>
        </label>
        {swing > 0 && (
          <p className="muted small">
            {nums.kcal && nums.carbs_g ? `Entre un día de entreno y uno de descanso habrá hasta ${swing} kcal de diferencia, y el promedio de la semana sigue siendo tu meta. Los días de entreno salen de tu agenda y de lo que registras: si cambian, se reparte otra vez toda esa semana.` : 'Para esto hacen falta metas de energía y de carbohidratos.'}
          </p>
        )}
        {invalid && <p className="error">Revisa los números: deben ser 0 o mayores.</p>}
        <div className="actions">
          <button className="btn primary" disabled={invalid}>
            Guardar metas
          </button>
        </div>
        {saved && (
          <p role="status" className="muted">
            Metas guardadas.
          </p>
        )}
      </form>

      <section className="card">
        <h2>Apariencia</h2>
        <div className="segmented" role="group" aria-label="Tema">
          {(['auto', 'claro', 'oscuro'] as const).map((t) => (
            <button key={t} aria-pressed={theme === t} onClick={() => (setTheme(t), pickTheme(t))}>
              {{ auto: 'Automático', claro: 'Claro', oscuro: 'Oscuro' }[t]}
            </button>
          ))}
        </div>
        <p className="muted small">Automático sigue el modo de tu teléfono. Se guarda solo en este dispositivo.</p>
      </section>

      <section className="card">
        <h2>Entrenamiento</h2>
        <label className="field">
          Descanso entre series
          <select value={restSec ?? ''} onChange={({ target: { value } }) => void setPrefs(() => ({ restSec: Number(value) }))}>
            {REST_PRESETS.map((s) => (
              <option key={s} value={s}>
                {Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')} min
              </option>
            ))}
          </select>
        </label>
        <p className="muted small">Se usa al añadir ejercicios nuevos. Tus rutinas conservan el descanso que ya tienen.</p>
        <label className="casilla">
          <input type="checkbox" checked={sound ?? true} onChange={({ target: { checked } }) => void setPrefs(() => ({ sound: checked }))} /> Sonido al terminar el descanso
        </label>
        <p className="muted small">Suena con la app abierta, sin cortar tu música.</p>
      </section>

      <section className="card">
        <h2>Tus datos</h2>
        <p className="muted small">Descarga una copia de todo lo que hay en este dispositivo, o recupera una anterior. Las fotos de progreso no van en la copia: guárdalas desde su pantalla.</p>
        <button className="btn" onClick={exportJson}>
          Exportar (JSON)
        </button>
        <label className="btn">
          Restaurar una copia
          <input className="sr-only" type="file" accept="application/json,.json" onChange={restore} />
        </label>
        {restored && <p role="status">{restored}</p>}
      </section>

      <PrivacyCard />
    </>
  )
}
