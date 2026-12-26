import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useParams } from 'react-router'
import { Bell, ChevronRight, Database, Dumbbell, ShieldCheck, SunMoon, Target, User } from 'lucide-react'
import { fmt } from '../components/Plate'
import { db, exportAll, goalFor, prefs, type Goal } from '../data/db'
import { parseBackup, restoreBackup } from '../data/backup'
import { defaultItem, REST_PRESETS, setPrefs } from '../data/training'
import { localDate } from '../lib/dates'
import { parseNum } from '../lib/parseNum'
import { getTheme, setTheme } from '../lib/theme'
import { download } from '../lib/download'
import { consentLog } from '../data/consent'
import { AccountCard, PrivacyCard, useSyncState } from './Account'
import { pushState } from '../data/push'
import { cloud } from '../data/sync'
import { PushCard } from './PushCard'
import { useSession } from './useSession'

const FIELDS = [
  ['kcal', 'Energía (kcal)'],
  ['protein_g', 'Proteína (g)'],
  ['carbs_g', 'Carbohidratos (g)'],
  ['fat_g', 'Grasas (g)'],
  ['water_ml', 'Agua (ml)'],
] as const
type Key = (typeof FIELDS)[number][0]

const THEMES = { auto: 'Automático', claro: 'Claro', oscuro: 'Oscuro' }
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min`

const GROUPS = {
  cuenta: { title: 'Cuenta', Icon: User, Body: AccountCard },
  avisos: { title: 'Avisos', Icon: Bell, Body: PushCard },
  metas: { title: 'Objetivo y metas', Icon: Target, Body: Goals },
  entreno: { title: 'Entrenamiento', Icon: Dumbbell, Body: Workout },
  apariencia: { title: 'Apariencia', Icon: SunMoon, Body: Look },
  datos: { title: 'Tus datos', Icon: Database, Body: Backup },
  privacidad: { title: 'Privacidad y documentos', Icon: ShieldCheck, Body: PrivacyCard },
}
type Group = keyof typeof GROUPS
const CARDS: Group[][] = [cloud ? ['cuenta', 'avisos'] : ['cuenta'], ['metas', 'entreno', 'apariencia'], ['datos', 'privacidad']]

/** Una lista corta que dice cómo está cada cosa; cada fila abre lo suyo. */
export function Settings() {
  const { grupo = '' } = useParams()
  const session = useSession()
  const sync = useSyncState()
  const goal = useLiveQuery(() => goalFor(localDate()))
  const p = useLiveQuery(async () => ({ sound: (await prefs.get('prefs'))?.sound ?? true, restSec: (await defaultItem()).restSec }))
  if (Object.hasOwn(GROUPS, grupo)) {
    const { title, Body } = GROUPS[grupo as Group]
    return (
      <>
        <header className="page-head">
          <h1>{title}</h1>
        </header>
        <Body />
      </>
    )
  }
  const now: Record<Group, string> = {
    cuenta: !cloud ? 'Solo en este dispositivo' : session && (sync.status === 'error' || sync.status === 'otra-cuenta') ? 'No se está respaldando' : session === undefined ? '' : (session?.user.email ?? 'Sin iniciar sesión'),
    avisos: session && pushState() === 'activo' ? 'Activados en este teléfono' : 'Apagados en este teléfono',
    metas: [goal?.kcal != null && `${fmt(goal.kcal)} kcal`, goal?.protein_g != null && `${fmt(goal.protein_g)} g de proteína`].filter(Boolean).join(', ') || 'Sin metas de energía ni proteína',
    entreno: p ? `Descanso de ${mmss(p.restSec)}, ${p.sound ? 'con' : 'sin'} sonido` : '',
    apariencia: THEMES[getTheme()],
    datos: 'Exportar o restaurar una copia',
    privacidad: session ? 'Permisos y borrar la cuenta' : 'Términos y lo que aceptaste',
  }
  return (
    <>
      <header className="page-head">
        <h1>Ajustes</h1>
      </header>
      {CARDS.map((ids) => (
        <div key={ids[0]} className="card ajustes">
          <ul className="list">
            {ids.map((id) => {
              const { title, Icon } = GROUPS[id]
              return (
                <li key={id}>
                  <Link className="list-row ajuste" to={`/ajustes/${id}`}>
                    <Icon size={22} aria-hidden />
                    <span>
                      <b>{title}</b>
                      <span className="muted small">{now[id]}</span>
                    </span>
                    <ChevronRight size={18} aria-hidden />
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </>
  )
}

function Goals() {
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

  return (
    <>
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
        <h2>Tu perfil y objetivo</h2>
        <p className="muted small">Responde de nuevo las preguntas (peso, talla, objetivo…) para recalcular tus metas desde hoy.</p>
        <Link className="btn" to="/bienvenida">
          Rehacer cuestionario
        </Link>
      </section>
    </>
  )
}

function Look() {
  const [theme, pickTheme] = useState(getTheme)
  return (
    <section className="card" aria-label="Apariencia">
      <div className="segmented" role="group" aria-label="Tema">
        {(['auto', 'claro', 'oscuro'] as const).map((t) => (
          <button key={t} aria-pressed={theme === t} onClick={() => (setTheme(t), pickTheme(t))}>
            {THEMES[t]}
          </button>
        ))}
      </div>
      <p className="muted small">Automático sigue el modo de tu teléfono. Se guarda solo en este dispositivo.</p>
    </section>
  )
}

function Workout() {
  const sound = useLiveQuery(() => prefs.get('prefs').then((p) => p?.sound ?? true))
  const restSec = useLiveQuery(() => defaultItem().then((d) => d.restSec))
  return (
    <section className="card" aria-label="Entrenamiento">
      <label className="field">
        Descanso entre series
        <select value={restSec ?? ''} onChange={({ target: { value } }) => void setPrefs(() => ({ restSec: Number(value) }))}>
          {REST_PRESETS.map((s) => (
            <option key={s} value={s}>
              {mmss(s)}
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
  )
}

function Backup() {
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

  const exportJson = async () => download(`smart-fitness-${localDate()}.json`, JSON.stringify({ ...(await exportAll()), aceptaciones: consentLog() }, null, 2), 'application/json')

  return (
    <section className="card" aria-label="Tus datos">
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
  )
}
