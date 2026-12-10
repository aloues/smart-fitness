import { describe, expect, it } from 'vitest'
import { bestE1rm, e1rm, platesPerSide, repRecords, restRemaining, suggestNext, tonnage, type WorkSet } from './training'

const set = (weightKg: number | null, reps: number | null, extra: Partial<WorkSet> = {}): WorkSet => ({
  type: 'efectiva',
  weightKg,
  reps,
  rir: null,
  completedAt: '2026-12-09T10:00:00Z',
  ...extra,
})

describe('entrenamiento', () => {
  it('G1: 3×10×50 kg = 1500 kg; calentamientos y series no completadas no cuentan', () => {
    const sets = [set(50, 10), set(50, 10), set(50, 10), set(20, 10, { type: 'calentamiento' }), set(50, 10, { completedAt: null })]
    expect(tonnage(sets)).toBe(1500)
  })

  it('e1RM Epley solo en rango válido; 1 rep = carga real', () => {
    expect(e1rm(100, 1)).toBe(100)
    expect(e1rm(90, 6)).toBeCloseTo(108)
    expect(e1rm(100, 12)).toBeNull()
    expect(e1rm(null, 5)).toBeNull()
    expect(bestE1rm([set(60, 10), set(70, 5)])).toBeCloseTo(81.67, 1)
  })

  it('G4: RIR vacío con RIR objetivo → sin sugerencia', () => {
    expect(suggestNext([set(50, 12), set(50, 12)], { repMax: 12, targetRir: 2, incrementKg: 2.5 })).toBeNull()
  })

  it('doble progresión: sube solo si todas llegan al tope', () => {
    const rule = { repMax: 12, targetRir: 2, incrementKg: 2.5 }
    expect(suggestNext([set(50, 12, { rir: 2 }), set(50, 12, { rir: 3 })], rule)?.weightKg).toBe(52.5)
    expect(suggestNext([set(50, 12, { rir: 2 }), set(50, 10, { rir: 2 })], rule)?.weightKg).toBe(50)
    expect(suggestNext([set(50, 12, { rir: 1 }), set(50, 12, { rir: 2 })], rule)?.weightKg).toBe(50)
    expect(suggestNext([set(50, 12), set(55, 12)], { ...rule, targetRir: null })).toBeNull()
    expect(suggestNext([], rule)).toBeNull()
  })

  it('G5: el descanso se calcula desde la marca de tiempo', () => {
    const now = 1_000_000
    expect(restRemaining(now + 90_000, now)).toBe(90)
    expect(restRemaining(now + 90_000, now + 200_000)).toBe(0)
  })
})

describe('récords y discos', () => {
  it('discos por lado con barra de 20 kg', () => {
    expect(platesPerSide(100)).toEqual({ perSide: [25, 15], remainder: 0 })
    expect(platesPerSide(62.5)).toEqual({ perSide: [20, 1.25], remainder: 0 })
    expect(platesPerSide(20)).toEqual({ perSide: [], remainder: 0 })
    expect(platesPerSide(61)?.remainder).toBe(1) // no se puede exacto
    expect(platesPerSide(10)).toBeNull()
  })

  it('mejor peso por repeticiones, sin calentamientos', () => {
    expect(repRecords([set(60, 10), set(70, 5), set(65, 10), set(100, 5, { type: 'calentamiento' }), set(72.5, 5)])).toEqual([
      [5, 72.5],
      [10, 65],
    ])
  })
})
