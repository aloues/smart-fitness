import { expect, it } from 'vitest'
import { SEED_EXERCISES } from '../data/exercises'
import { generate, type PlanAnswers } from './generator'
import { estimateMin } from './training'

const byId = new Map(SEED_EXERCISES.map((e) => [e.id, e]))
const all: PlanAnswers[] = (['musculo', 'fuerza', 'salud'] as const).flatMap((goal) =>
  (['gimnasio', 'mancuernas', 'cuerpo'] as const).flatMap((place) =>
    ([2, 3, 4, 5, 6] as const).flatMap((days) => ([30, 45, 60, 75] as const).flatMap((minutes) => [true, false].map((beginner) => ({ goal, place, days, minutes, beginner })))),
  ),
)

it('las 360 combinaciones dan rutinas completas, con el equipo elegido y dentro del tiempo', () => {
  const allowed = { gimnasio: null, mancuernas: ['Mancuernas', 'Peso corporal'], cuerpo: ['Peso corporal'] }
  // Estos figuran con mancuernas en la biblioteca, pero se hacen igual sin peso.
  const noLoad = ['ex-sentadilla-bulgara', 'ex-zancada-atras', 'ex-zancadas', 'ex-rumano-una-pierna']
  for (const a of all) {
    const plan = generate(a, SEED_EXERCISES)
    const at = JSON.stringify(a)
    expect(plan, at).toHaveLength(a.days)
    for (const d of plan) {
      expect(d.items.length, at + d.name).toBeGreaterThanOrEqual(2)
      expect(new Set(d.items.map((i) => i.exerciseId)).size, at).toBe(d.items.length)
      const ex = d.items.map((i) => ({ ...i, ...byId.get(i.exerciseId)! }))
      if (d.items.length > 3) expect(estimateMin(ex), at + d.name).toBeLessThanOrEqual(a.minutes)
      const ok = allowed[a.place]
      if (ok) expect(ex.filter((e) => !ok.includes(e.equipment) && !(a.place === 'cuerpo' && noLoad.includes(e.id))).map((e) => e.id), at).toEqual([])
      if (a.beginner) expect(d.items.every((i) => i.repMin >= 8 && i.targetRir === 3), at).toBe(true)
    }
    const muscles = new Set(plan.flatMap((d) => d.items.map((i) => byId.get(i.exerciseId)!.muscle)))
    for (const m of ['Pecho', 'Espalda', 'Cuádriceps']) expect(muscles, at).toContain(m)
    expect(muscles.has('Isquios') || muscles.has('Glúteos'), at).toBe(true)
  }
})

it('fuerza usa menos repeticiones y más descanso; con más tiempo entran más ejercicios', () => {
  const base: PlanAnswers = { goal: 'fuerza', place: 'gimnasio', days: 4, minutes: 45, beginner: false }
  const [torso] = generate(base, SEED_EXERCISES)
  expect(torso.items[0]).toMatchObject({ exerciseId: 'ex-press-banca', repMin: 4, repMax: 6, restSec: 180, sets: 3 })
  expect(generate({ ...base, minutes: 75 }, SEED_EXERCISES)[0].items.length).toBeGreaterThan(torso.items.length)
})
