import { useState, type CSSProperties } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useKept } from '../lib/useKept'
import { GlassWater, Minus, User } from 'lucide-react'
import { DayPlate } from '../components/DayPlate'
import { fmt, MACRO_UI } from '../components/Plate'
import { db } from '../data/db'
import { nextUp, proteinIdea } from '../domain/day'
import { progress, type MacroKey, type Total } from '../domain/nutrition'
import { toMin } from '../domain/schedule'
import { useNow } from '../lib/clock'
import { localDate, longDate, shiftDate } from '../lib/dates'
import { Forgot } from './Forgot'
import { myWeek } from '../data/programs'
import { NotToday } from './training/NotToday'
import { NO_WEEK } from './training/Training'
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
  const history = useKept('historial', () => db.mealItems.where('localDate').between(shiftDate(today, -45), today, true, true).toArray(), [today])
  const before = useDay(shiftDate(today, -1))
  const start = useStart()
  const [skip, setSkip] = useState(false)
  const loose = useKept('sin-dia', async () => (await db.routines.count()) > 0 && !(await myWeek()).set)
  if (!day || !plan) return <p className="muted" data-carga>Cargando…</p>

  const { totals, goal } = day
  const next = nowMin != null && !plan.active ? nextUp(plan.line, nowMin) : undefined
  const missing = progress(goal?.protein_g, totals.protein_g.value)?.remaining ?? 0
  const item = nowMin != null && history ? proteinIdea(missing, progress(goal?.kcal, totals.kcal.value)?.remaining ?? null, history) : null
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
          Aún no tienes metas. <Link to="/ajustes/metas">Configurar metas</Link>
        </p>
      )}

      {loose && date === today && !localStorage.getItem(NO_WEEK) && (
        <p className="notice">
          Tus rutinas aún no tienen día. <Link to="/entrenar">Elegir días</Link>
        </p>
      )}

      <section aria-label="Resumen del día" className="resumen">
        <DayPlate totals={totals} goal={goal} count={day.items.length} />
        <Missing totals={totals} />
        <Shift goal={goal} />
        <div className="agua">
          <div>
            <p>
              <b>{fmt(day.water_ml)}</b> <span className="muted">{goal?.water_ml ? `de ${fmt(goal.water_ml)} ml de agua` : 'ml de agua'}</span>
            </p>
            {!!goal?.water_ml && <Glasses ml={day.water_ml} goal={goal.water_ml} />}
          </div>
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
            {next.occ.ev.routineId && (
              <Link className="link" to={`/entrenar/rutina/${next.occ.ev.routineId}`}>
                Ver ejercicios
              </Link>
            )}
          </div>
          {next.occ.ev.type === 'gym' && (
            <button className="link" style={{ order: 1 }} onClick={() => setSkip(true)}>
              ¿Sin tiempo o sin ganas?
            </button>
          )}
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

      {date === today && <Forgot yesterday={shiftDate(today, -1)} meals={before?.items} />}

      {skip && next && <NotToday plan={{ evId: next.occ.ev.id, date, time: next.time, name: next.occ.ev.title, routineId: next.occ.ev.routineId }} today={today} onClose={() => setSkip(false)} />}

      <DayLine date={date} line={plan.line} canStart={!plan.active && date === today} card={next?.key} idea={item && { missing, item }} />
    </>
  )
}

type Totals = Record<MacroKey, Total>
/** Un vaso de 250 ml por cada parte de la meta (12 como mucho, para que quepan). */
const Glasses = ({ ml, goal }: { ml: number; goal: number }) => (
  <div className="vasos" aria-hidden>
    {Array.from({ length: Math.min(12, Math.ceil(goal / 250)) }, (_, i) => (
      <i key={i} style={{ '--v': Math.min(1, Math.max(0, ml / 250 - i)) } as CSSProperties} />
    ))}
  </div>
)

/** Por qué la meta de hoy no es la de siempre. */
export const Shift = ({ goal }: { goal?: { shift: number } }) =>
  goal?.shift ? (
    <p className="muted small" style={{ marginTop: 8 }}>
      {goal.shift > 0 ? `Día de entreno: ${goal.shift} kcal más, en carbohidratos.` : `Día de descanso: ${-goal.shift} kcal menos, en carbohidratos.`}
    </p>
  ) : null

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
