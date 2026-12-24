import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
import App from '../../App'
import { db } from '../../data/db'
import { SEED_EXERCISES } from '../../data/exercises'
import { ENGLISH, matchExercise } from '../../data/importWorkouts'
import { toHHMM, toMin } from '../../domain/schedule'
import { lastSetsFor } from '../../data/training'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  await db.exercises.bulkAdd(SEED_EXERCISES)
})

it('rutinas a medida: cambian con las respuestas, se guardan con la agenda y se deshacen', async () => {
  const u = userEvent.setup()
  window.location.hash = '#/entrenar/medida'
  render(<App />)
  expect(await screen.findByRole('region', { name: 'Cuerpo completo C' })).toBeInTheDocument()
  await u.selectOptions(screen.getByLabelText('Días por semana'), '4')
  await u.selectOptions(screen.getByLabelText('Con qué entrenas'), 'mancuernas')
  expect(within(screen.getByRole('region', { name: 'Torso A' })).getByText('Press de banca con mancuernas')).toBeInTheDocument()
  expect(screen.queryByRole('region', { name: 'Cuerpo completo A' })).toBeNull()
  const min = Number(/unos (\d+) min/.exec(screen.getByRole('region', { name: 'Pierna A' }).textContent!)![1])
  const shown = toHHMM(toMin('18:30') + min)
  await u.click(screen.getByLabelText('Ponerlas también en mi agenda'))
  await u.click(screen.getByRole('button', { name: 'Añadir las 4 rutinas' }))
  // Va primero la que la agenda tenga para hoy, así que el orden depende del día
  expect((await screen.findAllByRole('button', { name: /^Iniciar / })).map((b) => b.getAttribute('aria-label')).sort()).toEqual(['Iniciar Pierna A', 'Iniciar Pierna B', 'Iniciar Torso A', 'Iniciar Torso B'])
  const events = await db.events.toArray()
  expect(events.map((e) => e.weekdays[0]).sort()).toEqual([0, 1, 3, 4])
  // Pierna A lleva ejercicios por lado: la agenda reserva lo mismo que se mostró.
  expect(events.find((e) => e.title === 'Pierna A')!.end).toBe(shown)
  expect(new Set(events.map((e) => e.routineId))).toEqual(new Set((await db.routines.toArray()).map((r) => r.id)))
  await u.click(screen.getByRole('button', { name: 'Deshacer' }))
  await expect.poll(async () => [await db.routines.count(), await db.events.count()]).toEqual([0, 0])
})

it('cada nombre en inglés apunta a un ejercicio que existe y ninguno a dos', () => {
  const ids = new Set(SEED_EXERCISES.map((e) => e.id))
  expect(Object.keys(ENGLISH).filter((k) => !ids.has(`ex-${k}`))).toEqual([])
  const names = Object.values(ENGLISH).flat()
  expect(new Set(names).size).toBe(names.length)
  expect(matchExercise('Bench Press (Barbell)', SEED_EXERCISES)?.id).toBe('ex-press-banca')
  expect(matchExercise('Bench Press (Cable)', SEED_EXERCISES)).toBeUndefined()
})

it('importar de Strong: pregunta la unidad, junta con lo de la app, no duplica y se deshace', async () => {
  const u = userEvent.setup()
  const csv = `Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
2025-01-15 18:30:00,Legs,1h 5m,Squat (Barbell),1,100,5,0,0,,,
2025-01-15 18:30:00,Legs,1h 5m,Pistol Squat,1,0,8,0,0,,,`
  const pick = async () => u.upload(await screen.findByLabelText('Elegir archivo .csv'), new File([csv], 's.csv', { type: 'text/csv' }))
  window.location.hash = '#/entrenar/importar'
  render(<App />)
  await pick()
  const go = await screen.findByRole('button', { name: 'Añadir a mi historial' })
  expect(go).toBeDisabled()
  await u.click(screen.getByRole('button', { name: 'Libras' }))
  await u.selectOptions(screen.getByLabelText('Pistol Squat'), 'Nuevo: Cuádriceps')
  await u.click(go)
  expect(await screen.findByText('1 entreno añadido')).toBeInTheDocument()
  expect((await lastSetsFor('ex-sentadilla'))![0]).toMatchObject({ weightKg: 45.36, reps: 5 })
  const [s] = await db.sessions.toArray()
  expect(s).toMatchObject({ localDate: '2025-01-15', status: 'terminada', name: 'Legs' })
  expect(Date.parse(s.endedAt!) - Date.parse(s.startedAt)).toBe(65 * 6e4)
  expect(s.items[1].workSets[0].weightKg).toBeNull() // 0 en el archivo es «sin peso», no cero kilos
  expect((await db.exercises.get(s.items[1].exerciseId))).toMatchObject({ name: 'Pistol Squat', muscle: 'Cuádriceps', custom: true })
  expect(await db.outbox.get(`sessions|${s.id}`)).toBeDefined()

  await u.click(await screen.findByRole('link', { name: 'Traer de Hevy o Strong' }))
  await pick()
  expect(await screen.findByText('No hay entrenos nuevos')).toBeInTheDocument()
  await u.click(screen.getByRole('button', { name: 'Deshacer' }))
  await expect.poll(async () => [await db.sessions.count(), await db.exercises.filter((e) => e.custom).count()]).toEqual([0, 0])
})
