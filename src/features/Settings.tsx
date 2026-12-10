import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { db, exportAll, goalFor, type Goal } from '../data/db'
import { localDate } from '../lib/dates'
import { parseNum } from '../lib/parseNum'
import { download } from '../lib/download'
import { AccountCard } from './Account'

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
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    goalFor(today).then((g) => g && setVals(Object.fromEntries(FIELDS.map(([k]) => [k, g[k]?.toString() ?? '']))))
  }, [today])

  const nums = Object.fromEntries(FIELDS.map(([k]) => [k, parseNum(vals[k] ?? '')])) as Record<Key, number | null>
  const invalid = Object.values(nums).some((n) => Number.isNaN(n))

  async function save(e: FormEvent) {
    e.preventDefault()
    if (invalid) return
    const goal: Goal = { validFrom: today, ...nums }
    await db.goals.put(goal) // desde hoy; los días anteriores conservan su meta
    setSaved(true)
  }

  const exportJson = async () => download(`smart-fitness-${today}.json`, JSON.stringify(await exportAll(), null, 2), 'application/json')

  return (
    <>
      <header className="page-head">
        <h1>Ajustes</h1>
      </header>

      <AccountCard />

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
        <h2>Tus datos</h2>
        <p className="muted small">Descarga una copia de todo lo que hay en este dispositivo.</p>
        <button className="btn" onClick={exportJson}>
          Exportar (JSON)
        </button>
      </section>
    </>
  )
}
