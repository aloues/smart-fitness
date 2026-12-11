import type { CSSProperties } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { GlassWater, Minus, User } from 'lucide-react'
import { fmt, MACRO_UI } from '../components/Plate'
import { db, type Goal } from '../data/db'
import { nextUp, proteinIdea } from '../domain/day'
import { progress, type MacroKey, type Total } from '../domain/nutrition'
import { toMin } from '../domain/schedule'
import { useNow } from '../lib/clock'
import { localDate, longDate, shiftDate } from '../lib/dates'
import { DayLine, mealLabel, useDayLine, useStart } from './DayLine'
import { useDay } from './useDay'
import { drinkWater } from './water'
import { WeekStrip } from './WeekStrip'

export function Today() {
  const [params, setParams] = useSearchParams()
  const now = new Date(useNow(true, 20_000))
  const today = localDate(now)
  const date = params.get('fecha') ?? today
  const nowMin = date === today ? now.getHours() * 60 + now.getMinutes() : null
  const day = useDay(date)
  const plan = useDayLine(date, day?.items, nowMin)
  const history = useLiveQuery(() => db.mealItems.where('localDate').between(shiftDate(today, -45), today, true, true).toArray(), [today])
  const start = useStart()
  if (!day || !plan) return <p className="muted">Cargando…</p>

  const { totals, goal } = day
  const kcal = progress(goal?.kcal, totals.kcal.value)
  const next = nowMin != null && !plan.active ? nextUp(plan.line, nowMin) : undefined
  const missing = progress(goal?.protein_g, totals.protein_g.value)?.remaining ?? 0
  const item = nowMin != null && history ? proteinIdea(missing, kcal?.remaining ?? null, history) : null
  const wait = next && nowMin != null ? toMin(next.time) - nowMin : 0

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{date === today ? 'Hoy' : <span className="cap">{longDate(date)}</span>}</h1>
          {date === today ? (
            <p className="muted cap">{longDate(date)}</p>
          ) : (
            <button className="link" onClick={() => setParams({})}>
              Volver a hoy
            </button>
          )}
        </div>
        <Link to="/ajustes" className="avatar" aria-label="Ajustes">
          <User size={21} aria-hidden />
        </Link>
      </header>

      <WeekStrip date={date} onPick={(d) => setParams(d === today ? {} : { fecha: d })} />

      {!goal && (
        <p className="notice">
          Aún no tienes metas. <Link to="/ajustes">Configurar metas</Link>
        </p>
      )}

      <section aria-label="Resumen del día" className="resumen">
        <b className="ancho kcal">{fmt(kcal ? kcal.excess || kcal.remaining : totals.kcal.value)}</b>
        <p>
          {kcal ? (kcal.excess ? 'kcal por encima de la meta' : 'kcal restantes') : 'kcal consumidas, sin meta'}
          {kcal && <span className="muted">{` de ${fmt(goal!.kcal!)}`}</span>}
        </p>
        <DayBar totals={totals} goal={goal} water={day.water_ml} />
        <Missing totals={totals} />
        <div className="agua">
          <p>
            <b>{fmt(day.water_ml)}</b> <span className="muted">{goal?.water_ml ? `de ${fmt(goal.water_ml)} ml de agua` : 'ml de agua'}</span>
          </p>
          <button
            className="icon-btn lleno"
            aria-label="Quitar 250 ml de agua"
            disabled={!day.water_ml}
            onClick={async () => {
              const last = await db.waterLogs.where('localDate').equals(date).last()
              if (last) await db.waterLogs.delete(last.id)
            }}
          >
            <Minus size={20} aria-hidden />
          </button>
          <button className="btn" aria-label="Añadir 250 ml de agua" onClick={() => void drinkWater(date)}>
            <GlassWater size={18} aria-hidden /> 250 ml
          </button>
        </div>
      </section>

      {next && (
        <section className="sigue" aria-label="Lo siguiente">
          <div>
            <span>{wait > 90 ? `A las ${next.time}` : wait > 0 ? `${next.time}, en ${wait} min` : `${next.time}, es ahora`}</span>
            <b>{next.occ.ev.title}</b>
            <span>hasta las {next.end}</span>
          </div>
          {next.occ.ev.type === 'gym' ? (
            <button className="btn primary" onClick={() => void start(next.occ.ev)}>
              Empezar
            </button>
          ) : (
            <Link className="btn primary" to={`/nutricion/agregar?comida=${next.occ.ev.mealType}&fecha=${date}`} aria-label={`Registrar ${mealLabel(next.occ.ev.mealType!).toLowerCase()}`}>
              Registrar
            </Link>
          )}
        </section>
      )}

      <DayLine date={date} line={plan.line} canStart={!plan.active && date === today} idea={item && { missing, item }} />
    </>
  )
}

type Totals = Record<MacroKey, Total>
const HEIGHT = { protein_g: 138, carbs_g: 138, fat_g: 114 }

/** La barra del día: un disco por macro y otro de agua, que se cargan con lo registrado. */
export function DayBar({ totals, goal, water }: { totals: Totals; goal: Goal | undefined; water: number }) {
  const cols = [
    ...MACRO_UI.map((m) => ({ ...m, label: m.key === 'carbs_g' ? 'carbos' : m.name, value: totals[m.key].value, target: goal?.[m.key], h: HEIGHT[m.key], unit: (n: number) => `${fmt(n)} g` })),
    { key: 'water', name: 'agua', label: 'agua', color: 'var(--vivo)', value: water, target: goal?.water_ml, h: 88, unit: (n: number) => `${(Math.round(n / 50) / 20).toLocaleString('es-PE')} L` },
  ].map((c) => ({ ...c, p: progress(c.target, c.value) }))
  return (
    <>
      <div className="barra" aria-hidden>
        {cols.map((c) => (
          <div key={c.key} className={c.p ? 'disco' : 'disco libre'} style={{ '--c': c.color, '--h': `${c.h}px` } as CSSProperties}>
            {c.p && <i style={{ '--v': c.p.ratio } as CSSProperties} />}
          </div>
        ))}
      </div>
      <div className="eti">
        <span aria-hidden>{cols.some((c) => c.p) ? 'Faltan' : 'Van'}</span>
        {cols.map((c) => (
          <p key={c.key}>
            <b>{c.p ? (c.p.excess ? `+${c.unit(c.p.excess)}` : c.unit(c.p.remaining)) : c.unit(c.value)}</b>
            {c.label}
            {!c.p ? ', sin meta' : c.p.excess ? ' de más' : <span className="sr-only"> por completar</span>}
          </p>
        ))}
      </div>
    </>
  )
}

/** Lo desconocido se dice: un registro sin dato no cuenta como cero. */
export function Missing({ totals }: { totals: Totals }) {
  const gaps = [{ key: 'kcal' as const, name: 'kcal' }, ...MACRO_UI].filter((m) => totals[m.key].missing > 0)
  if (!gaps.length) return null
  const n = Math.max(...gaps.map((g) => totals[g.key].missing))
  return (
    <p className="muted small" style={{ marginTop: 8 }}>
      {n === 1 ? '1 registro no tiene' : `${n} registros no tienen`} {gaps.map((g) => g.name).join(', ')}: el total puede ser mayor.
    </p>
  )
}
