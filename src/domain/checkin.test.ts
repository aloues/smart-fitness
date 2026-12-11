import { describe, expect, it } from 'vitest'
import { shiftDate } from '../lib/dates'
import { checkIn } from './checkin'

const today = '2026-12-11'
const profile = { objective: 'perder' as const, age: 30, heightCm: 180, c: 5 as const, activity: 1.55 }
const weights = (before: number, now: number) => [10, 8, 3, 1].map((d) => ({ date: shiftDate(today, -d), kg: d > 6 ? before : now }))
const food = (kcal: number, days = 14) => Array.from({ length: days }, (_, i) => ({ date: shiftDate(today, -i - 1), kcal }))
const run = (o: Partial<Parameters<typeof checkIn>[0]>) => checkIn({ today, weights: weights(80, 80), kcalByDay: food(2200), goalKcal: 2200, profile, ...o })

describe('revisión semanal', () => {
  it('propone 5 % menos si el peso no baja y se cumple la meta', () => expect(run({})).toMatchObject({ kind: 'ajuste', delta: -110, kcal: 2090 }))
  it('propone comer más si baja demasiado rápido', () => expect(run({ weights: weights(80, 78.5) })).toMatchObject({ kind: 'ajuste', delta: 110 }))
  it('en rumbo no propone nada', () => expect(run({ weights: weights(80, 79.6) }).kind).toBe('en-rumbo'))
  it('si come más que la meta, primero cumplirla', () => expect(run({ kcalByDay: food(2600) }).kind).toBe('seguir-meta'))
  it('si el registro contradice al peso, pide revisarlo en vez de mover la meta', () => {
    expect(run({ kcalByDay: food(1400) }).kind).toBe('revisar-registro')
    expect(run({ weights: weights(80, 78), kcalByDay: food(2600) }).kind).toBe('revisar-registro')
  })
  it('dos pesajes el mismo día son un día, y los días a medias no cuentan', () => {
    const twice = [7, 7, 0, 0].map((d) => ({ date: shiftDate(today, -d), kg: 80 }))
    expect(run({ weights: twice }).kind).toBe('faltan-datos')
    expect(run({ weights: weights(80, 78), kcalByDay: food(300) }).kind).toBe('faltan-datos')
  })
  it('da 2 semanas a una meta recién cambiada', () => {
    expect(run({ goalFrom: shiftDate(today, -13) }).kind).toBe('faltan-datos')
    expect(run({ goalFrom: shiftDate(today, -14) }).kind).toBe('ajuste')
  })
  it('no decide con pocos pesajes o pocos registros', () => {
    expect(run({ weights: weights(80, 80).slice(1) }).kind).toBe('faltan-datos')
    expect(run({ kcalByDay: food(2200, 7) }).kind).toBe('faltan-datos')
    expect(run({ goalKcal: null }).kind).toBe('faltan-datos')
  })
  it('nunca baja del metabolismo basal', () => {
    expect(run({ goalKcal: 1800, kcalByDay: food(1800) })).toMatchObject({ kind: 'ajuste', delta: -20 }) // basal 1780
    expect(run({ goalKcal: 1780, kcalByDay: food(1780) }).kind).toBe('en-rumbo')
  })
})
