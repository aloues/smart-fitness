import { describe, expect, it } from 'vitest'
import { estimateTdee, isUnknown, progress, recipePer100, ringParts, scale, sum } from './nutrition'

const ficticio = { kcal: 100, protein_g: 10, carbs_g: 20, fat_g: null }

describe('motor nutricional', () => {
  it('N1: 150 g de un alimento de 100 kcal/100 g = 150 kcal; 200 g = 200 kcal', () => {
    expect(scale(ficticio, 150).kcal).toBe(150)
    expect(scale(ficticio, 200).kcal).toBe(200)
    expect(sum([scale(ficticio, 150), scale(ficticio, 50)]).kcal).toEqual({ value: 200, missing: 0 })
  })

  it('N2: restante y exceso separados', () => {
    expect(progress(140, 105)).toMatchObject({ remaining: 35, excess: 0 })
    expect(progress(140, 150)).toMatchObject({ remaining: 0, excess: 10, ratio: 1 })
  })

  it('sin meta no divide por cero', () => {
    expect(progress(0, 50)).toBeNull()
    expect(progress(null, 50)).toBeNull()
  })

  it('N3: un dato faltante queda desconocido, no cero', () => {
    expect(scale(ficticio, 150).fat_g).toBeNull()
    expect(sum([scale(ficticio, 100), { ...ficticio, fat_g: 5 }]).fat_g).toEqual({ value: 5, missing: 1 })
  })

  it('aro del día: se llena según la meta y se reparte por la energía de cada macro', () => {
    const t = sum([{ kcal: 1000, protein_g: 100, carbs_g: 100, fat_g: 200 / 9 }])
    const r = ringParts(t, 2000)
    expect(r.fill).toBe(0.5)
    expect(r.macros.map((m) => +m.len.toFixed(3))).toEqual([0.2, 0.2, 0.1])
    expect(r.macros.map((m) => +m.at.toFixed(3))).toEqual([0, 0.2, 0.4])
    expect(ringParts(t).fill).toBe(1) // sin meta, el aro es lo comido
    expect(ringParts(t, 800).fill).toBe(1) // pasarse no da más de una vuelta
    expect(ringParts(sum([]), 2000)).toMatchObject({ fill: 0, macros: [{ len: 0 }, { len: 0 }, { len: 0 }] })
  })

  it('aro del día: la energía sin macro conocido no se reparte entre los demás', () => {
    const r = ringParts(sum([{ kcal: 1000, protein_g: 50, carbs_g: null, fat_g: null }]), 2000)
    expect(r.fill).toBe(0.5)
    expect(r.macros[0].len).toBeCloseTo(0.1)
    expect(r.unknown.len).toBeCloseTo(0.4)
    // Sin energía anotada, el aro no avanza hacia la meta aunque se conozca la proteína.
    const sinKcal = sum([{ kcal: null, protein_g: 25, carbs_g: null, fat_g: null }])
    expect(ringParts(sinKcal, 2000).fill).toBe(0)
    expect(isUnknown(sinKcal.kcal)).toBe(true)
    expect(isUnknown(sinKcal.protein_g)).toBe(false)
  })

  it('rechaza cantidades imposibles', () => {
    expect(() => scale(ficticio, 0)).toThrow(RangeError)
    expect(() => scale(ficticio, -5)).toThrow(RangeError)
  })
})

describe('recetas', () => {
  it('N6: rendimiento 4 porciones, 800 kcal totales → 200 kcal por porción', () => {
    const r = recipePer100([
      { per100: { kcal: 100, protein_g: 10, carbs_g: 10, fat_g: 2 }, grams: 600 },
      { per100: { kcal: 100, protein_g: 0, carbs_g: 25, fat_g: 0 }, grams: 200 },
    ])!
    expect(r.yieldG).toBe(800)
    const porcion = scale(r.per100, r.yieldG / 4)
    expect(porcion.kcal).toBeCloseTo(200)
    expect(porcion.protein_g).toBeCloseTo(15)
  })

  it('peso cocido distinto al crudo cambia la densidad, no el total', () => {
    const r = recipePer100([{ per100: { kcal: 350, protein_g: 7, carbs_g: 78, fat_g: 1 }, grams: 200 }], 500)!
    expect(r.per100.kcal).toBeCloseTo(140)
    expect(scale(r.per100, 500).kcal).toBeCloseTo(700)
  })

  it('ingrediente sin dato → ese dato de la receta es desconocido', () => {
    const r = recipePer100([
      { per100: { kcal: 100, protein_g: null, carbs_g: 10, fat_g: 1 }, grams: 100 },
      { per100: { kcal: 50, protein_g: 5, carbs_g: 5, fat_g: 0 }, grams: 100 },
    ])!
    expect(r.per100.protein_g).toBeNull()
    expect(r.per100.kcal).toBe(75)
    expect(recipePer100([])).toBeNull()
  })
})

describe('estimación inicial', () => {
  it('Mifflin–St Jeor × actividad; fuera de rango adulto → null', () => {
    const r = estimateTdee({ kg: 80, cm: 180, age: 30, c: 5, activity: 1.55 })!
    expect(r.bmr).toBe(1780) // 800 + 1125 − 150 + 5
    expect(r.tdee).toBeCloseTo(2759)
    expect(r.proteinRange).toEqual([112, 160])
    expect(estimateTdee({ kg: 60, cm: 165, age: 30, c: -161, activity: 1.2 })!.bmr).toBe(1320.25)
    expect(estimateTdee({ kg: 60, cm: 165, age: 16, c: 5, activity: 1.2 })).toBeNull()
  })
})
