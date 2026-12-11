import { expect, it } from 'vitest'
import { readWorkouts } from '../domain/workoutCsv'
import { db } from './db'
import { saveWorkouts } from './importWorkouts'

it('el mismo archivo en dos teléfonos da los mismos ids: al sincronizar no se duplica', async () => {
  const csv = readWorkouts('Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps\n2025-01-15 18:30:00,Legs,5m,Mi ejercicio raro,1,50,5')
  const phone = async () => {
    await Promise.all([db.sessions.clear(), db.exercises.clear()])
    await saveWorkouts(csv, { 'Mi ejercicio raro': 'nuevo:' }, 'kg')
    return [(await db.sessions.toArray()).map((s) => s.id), (await db.exercises.toArray()).map((e) => e.id)]
  }
  expect(await phone()).toEqual(await phone())
})
