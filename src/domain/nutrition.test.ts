import { describe, expect, it } from 'vitest'
import { progress, scale, sum } from './nutrition'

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

  it('rechaza cantidades imposibles', () => {
    expect(() => scale(ficticio, 0)).toThrow(RangeError)
    expect(() => scale(ficticio, -5)).toThrow(RangeError)
  })
})
