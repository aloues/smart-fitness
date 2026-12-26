import { expect, it } from 'vitest'
import type { Occurrence } from '../data/agenda'
import type { Food, MealItem, Session } from '../data/db'
import { dayLine, groupMeals, mealsDone, nextUp, proteinIdea, rankFoods } from './day'

const D = '2026-12-10'
const at = (h: number, m = 0) => new Date(2026, 11, 10, h, m).toISOString()
const meal = (p: Partial<MealItem>): MealItem => ({ id: 'x', localDate: D, mealType: 'almuerzo', foodId: 'f', foodName: 'F', grams: 100, kcal: 500, protein_g: 30, carbs_g: 50, fat_g: 10, createdAt: at(13, 10), ...p })
const occ = (id: string, type: string, start: string, end: string, p: object = {}, o: Partial<Occurrence> = {}) => ({ ev: { id, type, title: id, routineId: null, mealType: null, ...p }, date: D, start, end, status: 'planificado', auto: false, ...o }) as unknown as Occurrence
const kinds = (l: ReturnType<typeof dayLine>) => l.map((e) => (e.kind === 'comida' || e.kind === 'falta' ? `${e.kind}:${e.mealType}` : `${e.kind}:${e.key}`))

it('la hora de una comida es la indicada, la del registro de ese día o desconocida', () => {
  expect(groupMeals([meal({})])[0].time).toBe('13:10')
  expect(groupMeals([meal({ time: '12:30' }), meal({ time: '14:00' })])[0]).toMatchObject({ time: '12:30', at: 750 })
  // Anotado al día siguiente: no se inventa la hora
  expect(groupMeals([meal({ createdAt: new Date(2026, 11, 11, 9).toISOString() })])[0].time).toBeNull()
  expect(groupMeals([meal({ createdAt: '' })])[0].time).toBeNull()
  // Dos snacks a distinta hora son dos platos
  expect(groupMeals([meal({ mealType: 'snack', time: '10:30' }), meal({ mealType: 'snack', time: '17:00' })])).toHaveLength(2)
})

it('la línea no repite lo planificado que ya ocurrió y ofrece las comidas que faltan', () => {
  const session = { id: 's', routineId: null, startedAt: at(18, 30), endedAt: at(19, 40), status: 'terminada' } as Session
  const line = dayLine({
    meals: [meal({})],
    sessions: [session],
    occurrences: [occ('trabajo', 'trabajo', '09:00', '17:30'), occ('almuerzo', 'comida', '13:00', '13:30', { mealType: 'almuerzo' }, { auto: true, status: 'hecho' }), occ('gym', 'gym', '18:30', '19:45', {}, { auto: true, status: 'hecho' }), occ('cena', 'comida', '21:00', '21:30', { mealType: 'cena' })],
    nowMin: 20 * 60,
  })
  expect(kinds(line)).toEqual(['falta:desayuno', 'evento:trabajo', 'comida:almuerzo', 'sesion:s', 'ahora:ahora', 'evento:cena'])
  expect(nextUp(line, 20 * 60)?.key).toBe('cena')
  expect(nextUp(line, 22 * 60)).toBeUndefined()
})

it('una sesión en curso reemplaza al entreno planificado de la misma rutina, no a otro', () => {
  const active = { id: 's', routineId: 'push', startedAt: at(18, 30), endedAt: null, status: 'activa' } as Session
  const line = (routineId: string) => kinds(dayLine({ meals: [], sessions: [active], occurrences: [occ('gym', 'gym', '18:30', '19:45', { routineId })], nowMin: null }))
  expect(line('push')).not.toContain('evento:gym')
  expect(line('pierna')).toContain('evento:gym')
})

it('la idea de proteína sale del historial, cabe en la energía que queda y calla si no hay nada útil', () => {
  const pollo = meal({ foodName: 'Pollo', protein_g: 45, kcal: 300 })
  const lomo = meal({ foodName: 'Lomo', protein_g: 50, kcal: 800 })
  const atun = meal({ foodName: 'Atún', protein_g: 40, kcal: 180 })
  expect(proteinIdea(60, 400, [lomo, atun, pollo])?.foodName).toBe('Pollo')
  expect(proteinIdea(35, 400, [pollo, atun])?.foodName).toBe('Atún') // ambos cubren: gana el de menos kcal
  expect(proteinIdea(60, 100, [pollo, lomo, atun])).toBeNull()
  expect(proteinIdea(5, 400, [pollo])).toBeNull()
  expect(proteinIdea(60, 400, [meal({ protein_g: null })])).toBeNull()
})

it('primero lo habitual de esa comida, con su última cantidad', () => {
  const food = (id: string, servingG?: number) => ({ id, name: id, servingG }) as Food
  const r = rankFoods([food('arroz'), food('avena'), food('nuevo', 180.4)], [meal({ foodId: 'avena', mealType: 'desayuno', grams: 60, createdAt: at(7) }), meal({ foodId: 'avena', mealType: 'desayuno', grams: 80, createdAt: at(8) }), meal({ foodId: 'arroz', grams: 200, createdAt: at(13) })], 'desayuno')
  expect(r.map((x) => [x.food.id, x.grams])).toEqual([['avena', 80], ['arroz', 200], ['nuevo', 180]])
  expect(r.map((x) => x.usual)).toEqual([true, false, false]) // una sola vez no es costumbre
})

it('un snack registrado cumple solo el planificado más cercano', () => {
  const planned = [{ id: 'am', start: '10:00', mealType: 'snack' as const }, { id: 'pm', start: '17:00', mealType: 'snack' as const }, { id: 'cena', start: '21:00', mealType: 'cena' as const }]
  const snack = (time?: string) => meal({ mealType: 'snack', time, createdAt: '' })
  expect([...mealsDone(planned, [snack('16:30')])]).toEqual(['pm'])
  expect([...mealsDone(planned, [snack()])]).toEqual(['am'])
  expect([...mealsDone(planned, [snack('10:10'), snack('10:40'), snack('11:00')])].sort()).toEqual(['am', 'pm'])
  expect([...mealsDone(planned, [meal({ mealType: 'cena' })])]).toEqual(['cena'])
})
