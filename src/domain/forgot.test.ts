import { expect, it } from 'vitest'
import type { Occurrence } from '../data/agenda'
import type { MealItem } from '../data/db'
import { exifDate } from '../lib/photoDate'
import { checkAiItem } from './aiMeal'
import { dayLine, forgotten } from './day'
import { endTime, leftOpen, type WorkSet } from './training'

const at = (h: number) => new Date(2026, 11, 1, h).toISOString()
const set = (completedAt: string | null): WorkSet => ({ type: 'efectiva', weightKg: 40, reps: 8, rir: null, completedAt })

it('un entreno olvidado abierto termina con su última serie, no al día siguiente', () => {
  const s = { startedAt: at(18), endedAt: null, items: [{ workSets: [set(at(19)), set(null)] }] }
  expect(leftOpen(s, Date.parse(at(20)))).toBe(false)
  expect(endTime(s, Date.parse(at(20)))).toBe(at(20))
  expect(leftOpen(s, Date.parse(at(22)))).toBe(true)
  expect(endTime(s, Date.parse(at(22)))).toBe(at(19))
  // Corregir uno viejo no cambia su hora de fin
  expect(endTime({ ...s, endedAt: at(20) }, Date.parse(at(23)))).toBe(at(20))
})

it('lo olvidado de ayer: el gym planificado y las comidas, solo si ese día se llevó la cuenta', () => {
  const meal = (mealType: MealItem['mealType']) => ({ id: mealType, mealType, localDate: '2026-12-01', time: '08:00', grams: 1, foodName: 'x' }) as MealItem
  const gym = { ev: { id: 'g', type: 'gym', title: 'Pecho', mealType: null }, start: '18:00', end: '19:00', status: 'planificado', auto: false } as unknown as Occurrence
  const line = (meals: MealItem[], occurrences: Occurrence[]) => forgotten(dayLine({ meals, sessions: [], occurrences, nowMin: null }))
  expect(line([meal('desayuno')], [gym])).toMatchObject({ gym: { ev: { title: 'Pecho' } }, meals: ['almuerzo', 'cena'] })
  expect(line([], [])).toEqual({ gym: undefined, meals: [] })
  expect(line([], [{ ...gym, status: 'omitido' }]).gym).toBeUndefined()
})

it('IA: las kcal no pueden ser menos que sus macros; si son más, puede ser alcohol y solo se marca', () => {
  const i = { name: 'x', grams: 100, confidence: 0.9 }
  const rice = { ...i, kcal: 130, protein_g: 2.7, carbs_g: 28, fat_g: 0.3 }
  expect(checkAiItem(rice)).toBe(rice)
  expect(checkAiItem({ ...i, kcal: 100, protein_g: 27, carbs_g: 0, fat_g: 14 })).toMatchObject({ kcal: 234, confidence: 0.4 })
  expect(checkAiItem({ ...i, kcal: 231, protein_g: 0, carbs_g: 0, fat_g: 0 })).toMatchObject({ kcal: 231, confidence: 0.4 }) // pisco
  expect(checkAiItem({ ...i, kcal: 400, protein_g: 60, carbs_g: 60, fat_g: 10 })).toMatchObject({ kcal: 400, confidence: 0.4 })
  expect(checkAiItem({ ...i, kcal: null, protein_g: 5, carbs_g: 5, fat_g: 5 }).kcal).toBeNull()
})

it('lee la fecha que la cámara deja en la foto', () => {
  expect(exifDate('Exif\0\0 2026:11:30 13:05:10\0')).toEqual(new Date(2026, 10, 30, 13, 5, 10))
  expect(exifDate('sin fecha')).toBeNull()
})
