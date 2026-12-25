// Revisión semanal: compara la tendencia del peso con el objetivo y PROPONE un ajuste pequeño. Nunca cambia metas sola.
import { estimateTdee } from './nutrition'
import type { Objective, Profile } from './plan'

/** Cambio de peso por semana que se considera en rumbo (% del peso corporal). Rangos prudentes de uso común, no clínicos. */
const RANGE: Record<Objective, [number, number]> = { perder: [-1, -0.25], mantener: [-0.25, 0.25], ganar: [0.1, 0.5] }
const STEP = 0.05 // 5 % de las kcal, como mucho 150
const r10 = (n: number) => Math.round(n / 10) * 10

type Input = {
  today: string
  weights: { date: string; kg: number }[]
  /** Energía registrada por día, solo días completos con algún registro. */
  kcalByDay: { date: string; kcal: number }[]
  goalKcal: number | null | undefined
  /** Desde cuándo rige la meta: una recién puesta todavía no se refleja en el peso. */
  goalFrom?: string
  profile: Pick<Profile, 'objective' | 'age' | 'heightCm' | 'c' | 'activity'>
}
export type CheckIn =
  | { kind: 'faltan-datos'; need: string }
  | { kind: 'en-rumbo' | 'seguir-meta' | 'revisar-registro'; pct: number; why: string }
  | { kind: 'ajuste'; pct: number; why: string; kcal: number; delta: number }

const age = (date: string, today: string) => Math.round((Date.parse(today) - Date.parse(date)) / 86_400_000)
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length
const pctText = (p: number) => `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p).toFixed(1)} % por semana`

export function checkIn({ today, weights, kcalByDay, goalKcal, goalFrom, profile }: Input): CheckIn {
  if (!goalKcal) return { kind: 'faltan-datos', need: 'Pon tu meta de kcal en Ajustes.' }
  const since = goalFrom ? age(goalFrom, today) : 14
  if (since < 14) return { kind: 'faltan-datos', need: `Tu meta es ${since === 0 ? 'de hoy' : since === 1 ? 'de ayer' : `de hace ${since} días`}. Dale 2 semanas antes de juzgarla; mientras, pésate al menos 2 días por semana.` }
  // Un valor por día: pesarse dos veces la misma mañana no son dos días.
  const perDay = [...new Set(weights.map((w) => w.date))].map((date) => ({ date, kg: mean(weights.filter((w) => w.date === date).map((w) => w.kg)) }))
  const week = (from: number) => perDay.filter((w) => age(w.date, today) >= from && age(w.date, today) < from + 7).map((w) => w.kg)
  const [now, before] = [week(0), week(7)]
  if (now.length < 2 || before.length < 2) return { kind: 'faltan-datos', need: 'Pésate al menos 2 días por semana durante 2 semanas: un solo día sube y baja por el agua.' }
  const pct = ((mean(now) - mean(before)) / mean(before)) * 100
  const [lo, hi] = RANGE[profile.objective]
  if (pct >= lo && pct <= hi) return { kind: 'en-rumbo', pct, why: `Tu peso va a ${pctText(pct)}, dentro de lo que buscas.` }

  // Un día con menos de la mitad de la meta casi siempre está a medio anotar: no dice cuánto se comió.
  const logged = kcalByDay.filter((d) => age(d.date, today) >= 1 && age(d.date, today) <= 14 && d.kcal >= goalKcal / 2)
  if (logged.length < 8) return { kind: 'faltan-datos', need: `Tu peso va a ${pctText(pct)}. Para saber si cambiar la meta, registra el día completo al menos 8 de 14 días (llevas ${logged.length}; un día con menos de la mitad de tu meta se toma como incompleto).` }
  const eaten = mean(logged.map((d) => d.kcal))
  const up = pct < lo // pierde de más o gana de menos → comer más
  // Si lo comido ya está del lado que explica el resultado, mover la meta no arregla nada: primero cumplirla.
  if (up ? eaten < goalKcal * 0.9 : eaten > goalKcal * 1.1)
    return { kind: 'seguir-meta', pct, why: `Tu peso va a ${pctText(pct)}, pero registras unas ${r10(eaten)} kcal y tu meta es ${r10(goalKcal)}. Antes de cambiarla, intenta acercarte a ella.` }

  // Lo registrado contradice al peso: lo más probable es que falten comidas o cantidades, no que la meta esté mal.
  if (up ? eaten > goalKcal * 1.1 : eaten < goalKcal * 0.9)
    return { kind: 'revisar-registro', pct, why: `Tu peso va a ${pctText(pct)}, pero registras unas ${r10(eaten)} kcal, ${up ? 'más' : 'menos'} que tu meta de ${r10(goalKcal)}. No cuadra: revisa si ${up ? 'alguna cantidad está de más' : 'te faltan comidas, bebidas o aceite por anotar'} antes de cambiar la meta.` }

  const est = estimateTdee({ kg: mean(now), cm: profile.heightCm, age: profile.age, c: profile.c, activity: profile.activity })
  let delta = r10(Math.min(150, goalKcal * STEP)) * (up ? 1 : -1)
  // Nunca se propone comer menos que el metabolismo basal estimado.
  if (est && delta < 0) delta = -Math.max(0, Math.min(-delta, Math.floor((goalKcal - est.bmr) / 10) * 10))
  if (!delta) return { kind: 'en-rumbo', pct, why: `Tu peso va a ${pctText(pct)}. Tu meta ya está en el mínimo prudente: no conviene bajarla más. Si te preocupa, consulta a un nutricionista.` }
  return { kind: 'ajuste', pct, delta, kcal: goalKcal + delta, why: `Tu peso va a ${pctText(pct)} y comes cerca de tu meta. Para ${{ perder: 'bajar', mantener: 'mantenerte', ganar: 'subir' }[profile.objective]} a un ritmo prudente, prueba ${Math.abs(delta)} kcal ${delta > 0 ? 'más' : 'menos'} al día.` }
}

/** Energía aproximada de 1 kg de peso corporal. Valor de uso común; en la práctica varía. */
const KCAL_KG = 7700
export type Spend =
  | { kind: 'faltan-datos'; weighed: number; logged: number; need: string }
  | { kind: 'no-cuadra' }
  | { kind: 'gasto'; kcal: number; margin: number; eaten: number; perWeek: number }
export const SPEND_DAYS = 28

/**
 * Gasto real: lo que se comió menos lo que el cuerpo guardó o soltó, según la tendencia del peso en 4 semanas.
 * No usa fórmulas de edad o talla. Supone que los días sin anotar se comió parecido, y por eso pide la mayoría de los días.
 */
export function realSpend({ today, weights, kcalByDay, goalKcal, bmr }: Pick<Input, 'today' | 'weights' | 'kcalByDay' | 'goalKcal'> & { bmr?: number }): Spend {
  const inside = (date: string, from: number) => age(date, today) >= from && age(date, today) < SPEND_DAYS + from
  const days = [...new Set(weights.map((w) => w.date))].filter((d) => inside(d, 0)).sort()
  const pts = days.map((d) => ({ x: -age(d, today), y: mean(weights.filter((w) => w.date === d).map((w) => w.kg)) }))
  const span = pts.length ? pts.at(-1)!.x - pts[0].x : 0
  // Solo cuenta lo comido entre el primer y el último pesaje, y los días anotados enteros.
  const food = kcalByDay.filter((d) => inside(d.date, 0) && d.date >= days[0] && d.date < days[days.length - 1] && d.kcal >= (goalKcal ? goalKcal / 2 : 800))
  const lack = (need: string): Spend => ({ kind: 'faltan-datos', weighed: pts.length, logged: food.length, need })
  if (pts.length < 8 || span < 14) return lack('Hacen falta 8 días con pesaje repartidos en 2 semanas o más.')
  if (food.length < Math.max(10, span * 0.6)) return lack('Hacen falta más días con toda la comida anotada: al menos 6 de cada 10.')
  const [mx, my] = [mean(pts.map((p) => p.x)), mean(pts.map((p) => p.y))]
  const sxx = pts.reduce((a, p) => a + (p.x - mx) ** 2, 0)
  const slope = pts.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0) / sxx
  const noise = pts.reduce((a, p) => a + (p.y - my - slope * (p.x - mx)) ** 2, 0) / (pts.length - 2) / sxx
  const eaten = mean(food.map((d) => d.kcal))
  const foodNoise = food.reduce((a, d) => a + (d.kcal - eaten) ** 2, 0) / (food.length - 1) / food.length
  // 2 errores estándar: cubre cerca del 95 % de la variación por agua y por días distintos, no los errores al anotar.
  const margin = Math.max(100, Math.ceil((2 * Math.sqrt(noise * KCAL_KG ** 2 + foodNoise)) / 50) * 50)
  if (margin > 500) return lack('Tu peso sube y baja mucho de un día a otro. Pésate siempre a la misma hora, en ayunas.')
  const kcal = Math.round((eaten - slope * KCAL_KG) / 50) * 50
  if (kcal > 6000 || kcal < (bmr ?? 1000)) return { kind: 'no-cuadra' }
  return { kind: 'gasto', kcal, margin, eaten: r10(eaten), perWeek: Math.round(slope * 70) / 10 }
}
