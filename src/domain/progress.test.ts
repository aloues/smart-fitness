import { describe, expect, it } from 'vitest'
import { attendance, dailyAverage, hardWeeks, movingAvg, muscleLevel, planVsDone, recovery, setsByMuscle, weekly, weekStart } from './progress'
import type { WorkSet } from './training'

const done = (weightKg: number, reps: number, type: WorkSet['type'] = 'efectiva'): WorkSet => ({ type, weightKg, reps, rir: null, completedAt: 'x' })

describe('progreso', () => {
  it('media móvil de 7 días usa solo los registros de la ventana', () => {
    const avg = movingAvg([
      { date: '2026-12-01', value: 80 },
      { date: '2026-12-03', value: 82 },
      { date: '2026-12-09', value: 78 },
    ])
    expect(avg.map((p) => p.value)).toEqual([80, 81, 80]) // 12-09: ventana 12-03..12-09
  })

  it('semanas empiezan en lunes y las vacías valen 0', () => {
    expect(weekStart('2026-12-09')).toBe('2026-12-07')
    expect(weekStart('2026-12-13')).toBe('2026-12-07') // domingo
    const w = weekly([{ localDate: '2026-12-08', items: [{ exerciseId: 'a', workSets: [done(50, 10), done(50, 10), done(20, 10, 'calentamiento')] }] }], '2026-12-09', 3)
    expect(w).toEqual([
      { week: '2026-11-23', sessions: 0, tonnage: 0 },
      { week: '2026-11-30', sessions: 0, tonnage: 0 },
      { week: '2026-12-07', sessions: 1, tonnage: 1000 },
    ])
  })

  it('series efectivas por músculo sin calentamientos', () => {
    const s = [{ localDate: '2026-12-08', items: [{ exerciseId: 'press', workSets: [done(50, 10), done(20, 10, 'calentamiento')] }, { exerciseId: 'remo', workSets: [done(40, 10), done(40, 10)] }] }]
    expect(setsByMuscle(s, (id) => ({ press: { muscle: 'Pecho' }, remo: { muscle: 'Espalda', secondary: ['Bíceps'] } })[id])).toEqual([
      { muscle: 'Espalda', direct: 2, support: 0 },
      { muscle: 'Pecho', direct: 1, support: 0 },
      { muscle: 'Bíceps', direct: 0, support: 2 },
    ])
    // Intensidad del mapa: por semana, con el apoyo a la mitad
    expect([0, 1, 5, 10, 20].map((direct) => muscleLevel({ direct, support: 0 }))).toEqual([0, 1, 2, 3, 4])
    expect(muscleLevel({ direct: 16, support: 8 }, 4)).toBe(2)
  })

  it('promedio nutricional ignora días sin registro (no son 0 kcal)', () => {
    const items = [
      { localDate: '2026-12-08', kcal: 2000, protein_g: 120 },
      { localDate: '2026-12-09', kcal: 1000, protein_g: null },
      { localDate: '2026-12-09', kcal: 500, protein_g: 40 },
    ]
    expect(dailyAverage(items, ['2026-12-07', '2026-12-08', '2026-12-09'])).toEqual({ loggedDays: 2, kcal: 1750, protein_g: 80 })
    expect(dailyAverage([], ['2026-12-07']).kcal).toBeNull()
  })

  it('un dato desconocido no baja el promedio ni se muestra como 0', () => {
    const items = [
      { localDate: '2026-12-08', kcal: 2000, protein_g: 120 },
      { localDate: '2026-12-09', kcal: 1800, protein_g: null },
    ]
    expect(dailyAverage(items, ['2026-12-08', '2026-12-09'])).toEqual({ loggedDays: 2, kcal: 1900, protein_g: 120 })
    expect(dailyAverage(items, ['2026-12-09'])).toEqual({ loggedDays: 1, kcal: 1800, protein_g: null })
  })
})

describe('asistencia', () => {
  it('cuadrícula por semana, lunes primero, futuro nulo', () => {
    const g = attendance(['2026-12-08', '2026-12-08', '2026-12-01'], '2026-12-09', 2)
    expect(g[0][0]).toEqual({ date: '2026-11-30', count: 0 })
    expect(g[0][1]).toEqual({ date: '2026-12-01', count: 1 })
    expect(g[1][1]).toEqual({ date: '2026-12-08', count: 2 })
    expect(g[1][2]).toEqual({ date: '2026-12-09', count: 0 })
    expect(g[1][3].count).toBeNull() // jueves 10: futuro
  })
})

const now = Date.parse('2026-12-25T20:00:00Z')
const worked = (hoursAgo: number, sets: number, extra: object = {}) => {
  const at = new Date(now - hoursAgo * 3_600_000).toISOString()
  return { startedAt: at, endedAt: at, localDate: at.slice(0, 10), items: [{ exerciseId: 'press', workSets: Array.from({ length: sets }, () => done(50, 10)) }], ...extra }
}
const press = () => ({ muscle: 'Pecho', secondary: ['Tríceps'] })

it('recuperación: baja con las series, vuelve con las horas y lo de apoyo cuenta la mitad', () => {
  expect(recovery([worked(0, 3)], press, now)).toEqual([{ muscle: 'Pecho', pct: 50, hours: 48 }, { muscle: 'Tríceps', pct: 75, hours: 42 }])
  expect(recovery([worked(24, 3)], press, now)[0]).toEqual({ muscle: 'Pecho', pct: 75, hours: 24 })
  expect(recovery([worked(48, 3)], press, now)).toEqual([])
  expect(recovery([worked(1, 30)], press, now)[0]).toMatchObject({ pct: 0, hours: 95 })
  // Dos días seguidos cansan más que uno, y nunca baja de 0
  expect(recovery([worked(24, 6), worked(0, 6)], press, now)[0].pct).toBe(0)
  expect(recovery([worked(24, 3), worked(0, 3)], press, now)[0].pct).toBe(25)
  // Lo que no se hizo, lo calentado y lo de un ejercicio desconocido no cansan a nadie
  expect(recovery([{ ...worked(0, 0), items: [{ exerciseId: 'press', workSets: [done(20, 10, 'calentamiento')] }] }], press, now)).toEqual([])
  expect(recovery([worked(0, 3)], () => undefined, now)).toEqual([])
})
it('semanas fuertes seguidas: las corta una floja, una suave o una sin entrenar', () => {
  const today = '2026-12-23' // miércoles
  const week = (ago: number, sets = 10, extra = {}) => [0, 2].map((d) => ({ ...worked(0, sets), localDate: new Date(Date.parse('2026-12-21') - (ago * 7 - d) * 86_400_000).toISOString().slice(0, 10), ...extra }))
  const six = [1, 2, 3, 4, 5, 6].flatMap((n) => week(n))
  expect(hardWeeks(six, today)).toBe(6)
  expect(hardWeeks([...six, ...week(0)], today)).toBe(6) // la actual aún no cuenta
  expect(hardWeeks(six.filter((s) => s.localDate < '2026-12-07' || s.localDate >= '2026-12-14'), today)).toBe(1)
  expect(hardWeeks([...week(1), ...week(2), ...week(3, 10, { easy: true }), ...week(4)], today)).toBe(2)
  expect(hardWeeks([...week(1), ...week(2, 5), ...week(3), ...week(4)], today)).toBe(1)
  expect(hardWeeks([], today)).toBe(0)
})
it('planeado y hecho: lo que nunca se marca no sale, y solo se suman minutos de lo hecho', () => {
  const o = (type: string, status: 'hecho' | 'omitido' | 'planificado', start = '18:00', end = '19:30') => ({ ev: { type }, status, start, end })
  expect(planVsDone([o('gym', 'hecho'), o('gym', 'omitido'), o('trabajo', 'planificado'), o('comida', 'planificado'), o('otro', 'hecho', '10:00', '10:20')])).toEqual([
    { type: 'gym', planned: 2, done: 1, minutes: 90 },
    { type: 'comida', planned: 1, done: 0, minutes: 0 },
    { type: 'otro', planned: 1, done: 1, minutes: 20 },
  ])
})
