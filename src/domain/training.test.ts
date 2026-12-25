import { describe, expect, it } from 'vitest'
import { bestE1rm, e1rm, ease, estimateMin, movedKg, platesPerSide, repRecords, restRemaining, suggestNext, tonnage, type WorkSet, completeSet, nextInGroup, sessionRecords, setName, toggleGroup, totalTonnage, warmups } from './training'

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

it('marcar una serie rellena las siguientes vacías, sin tocar las que ya tienen dato', () => {
  const w = (p: Partial<WorkSet> = {}): WorkSet => ({ type: 'efectiva', weightKg: null, reps: null, rir: null, completedAt: null, ...p })
  const out = completeSet([w(), w(), w({ weightKg: 40, reps: 12 }), w({ reps: 12 })], 0, { weightKg: 50, reps: 10 }, 't')
  expect(out.map((x) => [x.weightKg, x.reps, x.completedAt])).toEqual([[50, 10, 't'], [50, 10, null], [40, 12, null], [50, 10, null]])
  expect(completeSet([w({ reps: 12 }), w({ reps: 9 })], 0, { reps: 11 }, 't')[1].reps).toBe(9)
})

it('una marca exige haber hecho antes el ejercicio y superar el máximo estimado', () => {
  const item = (exerciseId: string, weightKg: number) => ({ exerciseId, name: exerciseId, workSets: [{ type: 'efectiva' as const, weightKg, reps: 5, rir: null, completedAt: 't' }] })
  const out = sessionRecords([item('banca', 62.5), item('remo', 50), item('nuevo', 30)], [item('banca', 60), item('remo', 50)])
  expect(out.map((r) => r.name)).toEqual(['banca'])
})

it('por lado cuenta los dos lados y la ayuda de la máquina no es carga ni marca', () => {
  const workSets = [set(20, 10)]
  expect(totalTonnage([{ workSets }, { workSets, perSide: true }, { workSets, assist: true }])).toBe(600)
  expect(suggestNext([set(20, 12)], { repMax: 12, targetRir: null, incrementKg: 5, assist: true })?.weightKg).toBe(15)
  expect(suggestNext([set(5, 12), set(0, 12)], { repMax: 12, targetRir: null, incrementKg: 5, assist: true })).toBeNull()
  expect(suggestNext([set(5, 12), set(null, 12)], { repMax: 12, targetRir: null, incrementKg: 5, assist: true })).toBeNull()
  expect(sessionRecords([{ exerciseId: 'a', name: 'a', workSets: [set(30, 5)], assist: true }], [{ exerciseId: 'a', workSets }])).toEqual([])
})

it('superserie: pasa al siguiente del grupo y descansa al cerrar la ronda, aunque uno tenga menos series', () => {
  const it2 = (group: string | undefined, ...done: boolean[]) => ({ group, workSets: done.map((x) => set(10, 10, { completedAt: x ? 't' : null })) })
  expect(nextInGroup([it2('g', true, false), it2('g', false, false)], 0)).toEqual({ to: 1, rest: false })
  expect(nextInGroup([it2('g', true, false), it2('g', true, false)], 1)).toEqual({ to: 0, rest: true })
  expect(nextInGroup([it2('g', true, false), it2('g', true)], 0)).toEqual({ to: 0, rest: true })
  expect(nextInGroup([it2('g', true), it2('g', true)], 1)).toBeNull()
  expect(nextInGroup([it2('g', true, false), it2(undefined, false)], 0)).toBeNull()
})

it('unir y separar una superserie', () => {
  const a = toggleGroup([{}, {}, {}] as { group?: string }[], 1, 'g')
  expect(a.map((x) => x.group)).toEqual(['g', 'g', undefined])
  expect(toggleGroup(a, 2).map((x) => x.group)).toEqual(['g', 'g', 'g'])
  expect(toggleGroup(a, 1).map((x) => x.group)).toEqual([undefined, undefined, undefined])
  // Unir dos superseries une a todos: A–B + C–D
  expect(toggleGroup([{ group: 'x' }, { group: 'x' }, { group: 'y' }, { group: 'y' }], 2).map((x) => x.group)).toEqual(['x', 'x', 'x', 'x'])
  // Separar B de A en A–B–C: B y C siguen juntos y A queda solo
  expect(toggleGroup(toggleGroup(a, 2), 1, 'n').map((x) => x.group)).toEqual([undefined, 'n', 'n'])
  expect(toggleGroup([{}, { group: 'h' }, { group: 'h' }], 1).map((x) => x.group)).toEqual(['h', 'h', 'h'])
})

it('duración estimada: cuenta series, descansos y lados; la superserie descansa una vez por ronda', () => {
  const it3 = { sets: 3, restSec: 120 }
  expect(estimateMin([])).toBe(0)
  expect(estimateMin([it3, it3, it3])).toBe(25) // 9×40 s + 8 descansos de 2 min + 2 cambios = 24 min
  expect(estimateMin([{ ...it3, group: 'a' }, { ...it3, group: 'a' }, it3])).toBeLessThan(25)
  // 5 series con 1 de pareja: descansa en cada una de las 5 rondas, como la sesión
  expect(estimateMin([{ sets: 5, restSec: 180, group: 'a' }, { sets: 1, restSec: 180, group: 'a' }])).toBe(15)
  expect(estimateMin([{ sets: 3, restSec: 300, group: 'a' }, { sets: 1, restSec: 60, group: 'a' }])).toBe(10)
  expect(estimateMin([{ ...it3, sets: 5, perSide: true }])).toBeGreaterThan(estimateMin([{ ...it3, sets: 5 }]))
})

it('sin carga anotada los kilos movidos son desconocidos, no cero', () => {
  expect(movedKg([{ workSets: [set(null, 10)] }])).toBeNull()
  expect(movedKg([{ workSets: [set(40, 10)], assist: true }])).toBeNull()
  expect(movedKg([{ workSets: [set(0, 10)] }])).toBe(0)
  expect(movedKg([{ workSets: [set(40, 10), set(null, 8)] }])).toBe(400)
})

it('calentamiento: barra sola y luego 50, 70 y 85 %, con pesos que se pueden cargar y siempre por debajo del de trabajo', () => {
  const w = (...a: Parameters<typeof warmups>) => warmups(...a).map((s) => [s.weightKg, s.reps])
  expect(w(100, 2.5, 20)).toEqual([[20, 10], [50, 8], [70, 5], [85, 3]])
  expect(w(62.5, 2.5, 20)).toEqual([[20, 10], [30, 8], [42.5, 5], [52.5, 3]])
  expect(w(30, 2.5, 20)).toEqual([[20, 10], [25, 3]]) // el 50 y el 70 % caen en la barra
  expect(w(35, 2.5, 20)).toEqual([[20, 10], [27.5, 3]]) // de 20 a 22,5 no vale la pena parar
  expect(w(20, 2.5, 20)).toEqual([]) // ya es la barra sola
  expect(w(22, 2)).toEqual([[10, 8], [14, 5], [18, 3]])
  expect(w(2, 2)).toEqual([])
  expect(w(40, 0)).toEqual([[20, 8], [27.5, 5], [32.5, 3]]) // sin salto conocido, 2,5 kg
  for (let kg = 1; kg < 200; kg += 0.5) for (const bar of [undefined, 20]) expect(warmups(kg, 2.5, bar).every((s, i, a) => s.weightKg! < kg && s.weightKg! > (a[i - 1]?.weightKg ?? 0))).toBe(true)
})
it('las series de calentamiento se numeran aparte y su peso no pasa a las efectivas', () => {
  const sets = [set(20, 10, { type: 'calentamiento', completedAt: null }), set(null, null, { completedAt: null }), set(null, null, { completedAt: null })]
  expect(sets.map((_, i) => setName(sets, i))).toEqual(['calentamiento 1', 'serie 1', 'serie 2'])
  expect(completeSet(sets, 0, {}, 'x').map((s) => s.weightKg)).toEqual([20, null, null])
  expect(completeSet(sets, 1, { weightKg: 50, reps: 8 }, 'x').map((s) => s.weightKg)).toEqual([20, 50, 50])
})
it('semana suave: mitad de series y 10 % menos, sin bajar de un salto ni tocar la ayuda', () => {
  const it4 = { sets: 4, incrementKg: 2.5, workSets: [set(100, 8), set(100, 8), set(100, 8), set(100, 8)] }
  expect(ease(it4)).toMatchObject({ sets: 2, workSets: [{ weightKg: 90 }, { weightKg: 90 }] })
  expect(ease({ ...it4, sets: 3 }).workSets).toHaveLength(2)
  expect(ease({ ...it4, workSets: [set(2, 8)] }).workSets[0].weightKg).toBe(2)
  expect(ease({ ...it4, workSets: [set(20, 8), set(22.5, 8)] }, 20).workSets.map((s) => s.weightKg)).toEqual([20, 20]) // la barra sola ya pesa 20
  expect(ease({ ...it4, assist: true }).workSets[0].weightKg).toBe(100)
  expect(ease({ ...it4, workSets: [set(null, 8)] }).workSets[0].weightKg).toBeNull()
})
