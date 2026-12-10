import { Link } from 'react-router'
import { Beef, ClipboardList, Droplet, Flame, GlassWater, Minus, Plus, Wheat } from 'lucide-react'
import { addWater, db, MEAL_TYPES, type MealType } from '../data/db'
import { progress, type Total } from '../domain/nutrition'
import { localDate, longDate } from '../lib/dates'
import { Ring } from '../components/Ring'
import { useDay } from './useDay'
import { UpNext } from './agenda/UpNext'

const fmt = (n: number) => Math.round(n).toLocaleString('es-PE')
const missingNote = (n: number) => (n > 0 ? `${n} registro${n > 1 ? 's' : ''} sin este dato` : null)

/** Comida sugerida según la hora, para el botón «+». */
function mealByHour(h = new Date().getHours()): MealType {
  return h < 11 ? 'desayuno' : h < 16 ? 'almuerzo' : h < 19 ? 'snack' : 'cena'
}

export function Today() {
  const date = localDate()
  const day = useDay(date)
  if (!day) return <p className="muted">Cargando…</p>
  const { totals, goal } = day
  const kcal = progress(goal?.kcal, totals.kcal.value)

  return (
    <>
      <header className="page-head">
        <h1>Hoy</h1>
        <p className="muted cap">{longDate(date)}</p>
      </header>

      {!goal && (
        <p className="notice">
          Aún no tienes metas. <Link to="/ajustes">Configurar metas</Link>
        </p>
      )}

      <section aria-label="Resumen del día" className="today-grid">
        <div className="card hero">
          <div>
            <p className="hero-num num">{fmt(kcal ? (kcal.excess || kcal.remaining) : totals.kcal.value)}</p>
            <p>{kcal ? (kcal.excess ? 'kcal por encima de la meta' : 'kcal restantes') : 'kcal consumidas · sin meta'}</p>
            {kcal && <p className="muted small num">{`${fmt(totals.kcal.value)} de ${fmt(goal!.kcal!)} kcal`}</p>}
            {totals.kcal.missing > 0 && <p className="muted small">{missingNote(totals.kcal.missing)}</p>}
          </div>
          <Ring ratio={kcal?.ratio ?? null} color={kcal?.excess ? 'var(--error)' : 'var(--c-energy)'} size={104} stroke={11}>
            <Flame size={24} />
          </Ring>
        </div>
        <div className="macro-cards">
          <MacroCard label="Proteína" total={totals.protein_g} target={goal?.protein_g} color="var(--c-protein)" Icon={Beef} />
          <MacroCard label="Carbohidratos" total={totals.carbs_g} target={goal?.carbs_g} color="var(--c-carbs)" Icon={Wheat} />
          <MacroCard label="Grasas" total={totals.fat_g} target={goal?.fat_g} color="var(--c-fat)" Icon={Droplet} />
        </div>
        <div className="card water-card">
          <Ring ratio={progress(goal?.water_ml, day.water_ml)?.ratio ?? null} color="var(--c-water)" size={52} stroke={6}>
            <GlassWater size={16} />
          </Ring>
          <div>
            <strong>Agua</strong>
            <p className="muted small num">
              {fmt(day.water_ml)}
              {goal?.water_ml ? ` / ${fmt(goal.water_ml)}` : ''} ml
            </p>
          </div>
          <button
            className="icon-btn round"
            aria-label="Quitar 250 ml de agua"
            disabled={!day.water_ml}
            onClick={async () => {
              const last = await db.waterLogs.where('localDate').equals(date).last()
              if (last) await db.waterLogs.delete(last.id)
            }}
          >
            <Minus aria-hidden />
          </button>
          <button className="icon-btn round solid" aria-label="Añadir 250 ml de agua" onClick={() => addWater(250, date)}>
            <Plus aria-hidden />
          </button>
        </div>
      </section>

      <UpNext date={date} />

      <Link to="/plan" className="card link-card">
        <ClipboardList aria-hidden />
        <span>
          <strong>Mi plan de comidas</strong>
          <span className="muted small"> · sugerencia del día según tus metas</span>
        </span>
      </Link>

      <section className="card">
        <h2>Comidas</h2>
        <ul className="list">
          {MEAL_TYPES.map((m) => {
            const items = day.items.filter((i) => i.mealType === m.id)
            const kcal = items.reduce((a, i) => a + (i.kcal ?? 0), 0)
            return (
              <li key={m.id} className="list-row">
                <span>
                  {m.label}
                  <span className="muted"> · {items.length ? `${Math.round(kcal)} kcal` : 'sin registrar'}</span>
                </span>
                <Link className="btn ghost" to={`/nutricion/agregar?comida=${m.id}&fecha=${date}`} aria-label={`Añadir a ${m.label}`}>
                  <Plus size={18} aria-hidden /> Añadir
                </Link>
              </li>
            )
          })}
        </ul>
      </section>

      <div className="fab-space" aria-hidden />
      <Link className="fab" to={`/nutricion/agregar?comida=${mealByHour()}&fecha=${date}`} aria-label="Registrar comida">
        <Plus size={28} aria-hidden />
      </Link>
    </>
  )
}

function MacroCard({ label, total, target, color, Icon }: { label: string; total: Total; target: number | null | undefined; color: string; Icon: typeof Beef }) {
  const p = progress(target, total.value)
  return (
    <div className="macro-card">
      <p className="macro-card-num num">{fmt(p ? p.excess || p.remaining : total.value)} g</p>
      <p className="small">{!p ? `${label} · sin meta` : p.excess ? `${label} de más` : `${label} restante`}</p>
      {total.missing > 0 && <p className="muted small">{missingNote(total.missing)}</p>}
      <Ring ratio={p?.ratio ?? null} color={p?.excess ? 'var(--error)' : color} size={60} stroke={7}>
        <Icon size={16} />
      </Ring>
    </div>
  )
}
