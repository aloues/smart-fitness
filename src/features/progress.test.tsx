import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
import App from '../App'
import { db } from '../data/db'
import { SEED_EXERCISES } from '../data/exercises'
import { localDate, shiftDate } from '../lib/dates'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  await db.exercises.bulkAdd(SEED_EXERCISES)
  window.location.hash = '#/progreso'
})

it('peso con tendencia, promedios nutricionales y volumen semanal', async () => {
  const u = userEvent.setup()
  const today = localDate()
  await db.mealItems.bulkAdd([
    { id: 'm1', localDate: today, mealType: 'almuerzo', foodId: 'f', foodName: 'x', grams: 100, kcal: 2000, protein_g: 150, carbs_g: null, fat_g: null, createdAt: '' },
  ])
  await db.sessions.add({
    id: 's1', routineId: null, name: 'Libre', localDate: today, startedAt: `${today}T10:00:00`, endedAt: `${today}T11:00:00`, status: 'terminada', restEndAt: null,
    items: [{ exerciseId: 'ex-sentadilla', name: 'Sentadilla', incrementKg: 5, sets: 3, repMin: 5, repMax: 8, restSec: 120, targetRir: null, workSets: [{ type: 'efectiva', weightKg: 100, reps: 5, rir: null, completedAt: 'x' }] }],
  })
  render(<App />)

  expect(await screen.findByText('Registra al menos dos días para ver la tendencia.')).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: shiftDate(today, -3) } })
  await u.type(screen.getByLabelText('Peso (kg)'), '80,4')
  await u.click(screen.getByRole('button', { name: 'Guardar' }))
  fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: today } })
  await u.type(screen.getByLabelText('Peso (kg)'), '79,6')
  await u.click(screen.getByRole('button', { name: 'Guardar' }))

  expect(await screen.findByRole('img', { name: 'Peso corporal: 2 registros, último 79.6 kg' })).toBeInTheDocument()
  await u.click(screen.getByRole('button', { name: 'Ver tabla' }))
  expect(screen.getByText('80.4 kg')).toBeInTheDocument()

  // Valores imposibles no se guardan
  await u.type(screen.getByLabelText('Peso (kg)'), '900')
  expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled()

  await u.click(screen.getByRole('button', { name: 'Comida' }))
  expect(screen.getByText('2,000 kcal')).toBeInTheDocument()
  // Cada columna de la semana dice su día y lleva a él; un día vacío no es un día de 0 kcal
  expect(screen.getByRole('link', { name: /: 2,000 kcal$/ })).toHaveAttribute('href', `#/nutricion?fecha=${today}`)
  expect(screen.getAllByRole('link', { name: /: sin registros$/ })).toHaveLength(6)
  expect(screen.getByText('1 / 7')).toBeInTheDocument()
  await u.click(screen.getByRole('button', { name: 'Entreno' }))
  expect(screen.getByRole('img', { name: 'Tonelaje por semana, 8 semanas' })).toBeInTheDocument()
  expect(screen.getByText('Cuádriceps')).toBeInTheDocument()
})

it('revisión semanal: propone un ajuste, lo aplica solo al aceptar y se puede deshacer', async () => {
  const u = userEvent.setup()
  const today = localDate()
  await db.profile.put({ id: 'me', objective: 'perder', c: 5, age: 30, heightCm: 180, weightKg: 85, activity: 1.55, updatedAt: '' })
  await db.goals.put({ validFrom: shiftDate(today, -30), kcal: 2500, protein_g: 170, carbs_g: 280, fat_g: 70, water_ml: null })
  await db.bodyMetrics.bulkAdd([1, 3, 8, 10].map((n) => ({ id: `p${n}`, localDate: shiftDate(today, -n), weightKg: 85, waistCm: null, recordedAt: '' })))
  await db.mealItems.bulkAdd(Array.from({ length: 10 }, (_, i) => ({ id: `c${i}`, localDate: shiftDate(today, -i - 1), mealType: 'almuerzo' as const, foodId: 'f', foodName: 'x', grams: 100, kcal: 2500, protein_g: null, carbs_g: null, fat_g: null, createdAt: '' })))
  render(<App />)
  await u.click(await screen.findByRole('button', { name: 'Usar la meta nueva' }))
  expect(await screen.findByText(/Esta semana cambiaste tu meta en −130 kcal/)).toBeInTheDocument()
  expect(await db.goals.get(today)).toMatchObject({ kcal: 2370, carbs_g: 248, protein_g: 170 })
  await u.click(screen.getByRole('button', { name: 'Deshacer' }))
  expect(await screen.findByRole('button', { name: 'Usar la meta nueva' })).toBeInTheDocument()
  expect(await db.goals.get(today)).toBeUndefined()
})
