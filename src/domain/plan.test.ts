import { describe, expect, it } from 'vitest'
import { goalsFor, MEAL_SHARE, goalOn, planMeal, shopping, solveMeal, totals } from './plan'
import { AISLES, CATALOG, CATALOG_BY_ID, TEMPLATES } from '../data/foodCatalog'
import type { MealType } from '../data/db'

const base = { c: 5 as const, age: 30, heightCm: 180, weightKg: 80, activity: 1.55 }

describe('metas por objetivo', () => {
  it('ajusta kcal y proteína según el objetivo; los macros suman las kcal', () => {
    const keep = goalsFor({ ...base, objective: 'mantener' })!
    expect(keep.kcal).toBe(2760) // 1780 × 1.55 = 2759 → 2760
    expect(keep.protein_g).toBe(128)
    const cut = goalsFor({ ...base, objective: 'perder' })!
    expect(cut.kcal).toBe(2210)
    expect(cut.protein_g).toBe(160)
    expect(goalsFor({ ...base, objective: 'ganar' })!.kcal).toBe(3030)
    for (const g of [keep, cut]) expect(g.protein_g * 4 + g.carbs_g * 4 + g.fat_g * 9).toBeCloseTo(g.kcal, -1)
    expect(keep.water_ml).toBe(2800)
  })
  it('nunca baja del metabolismo basal; datos fuera de rango → null', () => {
    const tiny = goalsFor({ c: -161, age: 60, heightCm: 150, weightKg: 45, activity: 1.2, objective: 'perder' })!
    expect(tiny.kcal).toBeGreaterThanOrEqual(10 * 45 + 6.25 * 150 - 5 * 60 - 161 - 5)
    expect(goalsFor({ ...base, age: 15, objective: 'mantener' })).toBeNull()
  })
})

describe('plan de comidas', () => {
  it('cada opción de cada comida queda a ±15 % de su meta de proteína y kcal', () => {
    const g = goalsFor({ ...base, objective: 'ganar' })!
    for (const [meal, share] of Object.entries(MEAL_SHARE) as [MealType, number][]) {
      const target = { protein_g: g.protein_g * share, carbs_g: g.carbs_g * share, fat_g: g.fat_g * share }
      for (const t of TEMPLATES[meal]) {
        const got = totals(solveMeal(t, CATALOG_BY_ID, target))
        expect(Math.abs(got.protein_g / target.protein_g - 1), `${meal} proteína`).toBeLessThan(0.15)
        expect(Math.abs(got.kcal / (g.kcal * share) - 1), `${meal} kcal`).toBeLessThan(0.15)
      }
    }
  })
})

describe('desayunos con huevo', () => {
  const g = goalsFor({ ...base, weightKg: 110, activity: 1.375, objective: 'perder' })!
  const eat = (v: number, avoid?: string[]) => planMeal('desayuno', '2026-12-25', g, TEMPLATES, CATALOG_BY_ID, v, avoid)!
  it('como mucho 3 huevos, sin pasarse de kcal, y sin yogur si no se come', () => {
    for (const v of [0, 1]) {
      const p = eat(v)
      expect(p.items.find((i) => i.food.id === 'cat-huevo')!.grams).toBeLessThanOrEqual(150)
      expect(p.t.kcal / (g.kcal * MEAL_SHARE.desayuno)).toBeLessThan(1.15)
      expect(p.t.protein_g / (g.protein_g * MEAL_SHARE.desayuno)).toBeGreaterThan(0.9)
      const no = eat(v, ['cat-yogur'])
      expect([no.v, no.items.some((i) => i.food.id === 'cat-yogur')]).toEqual([v, false])
    }
  })
})

describe('semana y compras', () => {
  const g = goalsFor({ ...base, objective: 'mantener' })!
  const meal = (pick?: number, avoid?: string[]) => planMeal('almuerzo', '2026-12-11', g, TEMPLATES, CATALOG_BY_ID, pick, avoid)
  it('cambia de opción cada día y respeta lo que no se come', () => {
    expect(planMeal('almuerzo', '2026-12-12', g, TEMPLATES, CATALOG_BY_ID)!.v).not.toBe(meal()!.v)
    for (const p of [0, 1, 2]) expect(meal(p, ['cat-res', 'cat-pescado'])!.items.map((i) => i.food.id)).toContain('cat-pollo')
    expect(meal(1, ['cat-arroz'])!.v).toBe(1) // la elegida sigue sirviendo: no cambia
    expect(meal(0, ['cat-aceite'])).toBeNull()
  })
  it('la lista suma el mismo alimento y cada alimento tiene su pasillo', () => {
    const all = [...meal(0)!.items, ...meal(0)!.items]
    const list = shopping(all)
    expect(list).toHaveLength(meal(0)!.items.length)
    expect(list[0].grams).toBe(meal(0)!.items[0].grams * 2)
    expect(Object.values(AISLES).flat().sort()).toEqual(CATALOG.map((f) => f.id).sort())
  })
})

it('metas por día de entreno: sube y baja con los carbohidratos y la semana suma lo mismo', () => {
  const goal = { kcal: 2500, protein_g: 140, carbs_g: 320, fat_g: 75, swing: 300 }
  const week = Array.from({ length: 7 }, (_, i) => `2026-12-2${i + 1}`)
  for (let t = 1; t < 7; t++) {
    const days = week.map((d) => goalOn(goal, d, week.slice(0, t)))
    expect(Math.abs(days.reduce((a, d) => a + d.shift, 0))).toBeLessThanOrEqual(35) // solo el redondeo a 10
    expect(days[0].shift).toBeGreaterThan(0)
    expect(days[6].shift).toBeLessThan(0)
    expect(days.every((d) => d.protein_g === 140 && d.fat_g === 75 && Math.abs(d.kcal! - 2500 - (d.carbs_g! - 320) * 4) <= 2)).toBe(true)
  }
  // Sin días de entreno, con los 7, sin la opción o sin meta de carbohidratos, no cambia nada
  for (const g of [goalOn(goal, week[0], []), goalOn(goal, week[0], week), goalOn({ ...goal, swing: undefined }, week[0], [week[0]]), goalOn({ ...goal, carbs_g: null }, week[0], [week[0]])]) expect(g).toMatchObject({ kcal: 2500, shift: 0 })
  // El descanso no baja del metabolismo en reposo; si la meta ya está ahí, no se reparte
  const low = { kcal: 1500, protein_g: 110, carbs_g: 180, fat_g: 40, swing: 400 }
  expect(goalOn(low, week[6], week.slice(0, 6), 1400).kcal).toBe(1400)
  expect(goalOn(low, week[6], week.slice(0, 6), 1500)).toMatchObject({ kcal: 1500, shift: 0 })
  // Con pocos carbohidratos, el descanso conserva la mitad
  expect(goalOn({ ...goal, carbs_g: 60, swing: 400 }, week[6], week.slice(0, 6)).carbs_g).toBeGreaterThanOrEqual(30)
})
