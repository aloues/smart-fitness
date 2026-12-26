import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
import App from '../../App'
import { occurrencesOn } from '../../data/agenda'
import { db } from '../../data/db'
import { SEED_EXERCISES } from '../../data/exercises'
import { weekday } from '../../domain/schedule'
import { addProgram, PROGRAM } from '../../data/programs'
import { localDate } from '../../lib/dates'
import { endSession, patchItems, startSession } from '../../data/training'

beforeEach(async () => {
  cleanup()
  await Promise.all(db.tables.map((t) => t.clear()))
  await db.exercises.bulkAdd(SEED_EXERCISES)
})

it('cada ejercicio del programa existe y ninguno se repite el mismo día', () => {
  const ids = new Set(SEED_EXERCISES.map((e) => e.id))
  for (const p of PROGRAM) {
    expect(p.items.filter((i) => !ids.has(i.exerciseId))).toEqual([])
    expect(new Set(p.items.map((i) => i.exerciseId)).size).toBe(p.items.length)
    expect(p.items.every((i) => i.targetRir === 2 && i.repMin <= i.repMax)).toBe(true)
  }
})

it('añadir las rutinas, ponerlas en la agenda y empezar Pechito con sus pesos', async () => {
  const u = userEvent.setup()
  window.location.hash = '#/entrenar/programa'
  render(<App />)
  await u.click(await screen.findByText('Pechito', { selector: 'summary span' }))
  await u.click(await screen.findByRole('button', { name: 'Añadir solo Pechito' }))
  await u.click(await screen.findByRole('button', { name: 'Añadir las 4 que faltan' }))
  // Al añadirlas todas lleva a elegir los días, ya propuestos.
  expect(await screen.findByLabelText(/^Lunes/)).toHaveDisplayValue('Pechito')
  expect(screen.getByLabelText(/^Jueves/)).toHaveDisplayValue('Descanso')
  await u.click(screen.getByRole('button', { name: 'Guardar mi semana' }))
  await expect.poll(() => db.events.count()).toBe(5)
  const next = (wd: number) => Array.from({ length: 14 }, (_, i) => new Date(Date.now() + i * 864e5)).find((d) => (d.getDay() + 6) % 7 === wd)!.toLocaleDateString('en-CA')
  expect((await occurrencesOn(next(0))).map((o) => o.ev.title)).toEqual(['Pechito'])
  expect(await occurrencesOn(next(6))).toEqual([])
  // Cada serie arranca en un día suyo: así otros calendarios leen bien el .ics.
  expect((await db.events.toArray()).every((e) => e.weekdays[0] === weekday(e.startDate))).toBe(true)

  // La semana dice qué toca cada día y qué se trabaja.
  const week = within(await screen.findByRole('region', { name: 'Tu semana de entreno' }))
  expect(week.getAllByRole('listitem').map((l) => (/Descanso|Hoy descansas|Sin entreno/.test(l.textContent!) ? null : l.querySelector('b:not(.num)')!.textContent))).toEqual([0, 1, 2, 3, 4, 5, 6].map((d) => (d < weekday(localDate()) ? null : (PROGRAM.find((p) => p.weekday === d)?.name ?? null))))
  await u.click(screen.getByText('Hacer otra rutina'))
  await u.click(await screen.findByRole('button', { name: 'Iniciar Pechito' }))
  expect(await screen.findByLabelText('Peso serie 1 (kg)')).toHaveValue('45')
  const s = (await db.sessions.toArray())[0]
  expect(s.items.slice(0, 4).map((i) => [i.workSets[0].weightKg, i.workSets[0].reps])).toEqual([[45, 10], [20, 10], [12, 10], [null, PROGRAM[0].items[3].repMax]])
})

it('el peso inicial solo vale la primera vez', async () => {
  const [id] = await addProgram(['prog5-pechito'])
  const routine = (await db.routines.get(id))!
  const s = await startSession(routine)
  await patchItems(s.id, (items) => items.map((i) => ({ ...i, workSets: i.workSets.map((w) => ({ ...w, weightKg: 50, reps: 8, completedAt: '2026-12-11T10:00:00Z' })) })))
  await endSession(s.id, 'terminada')
  // Un día que solo se calentó no borra ese recuerdo.
  const warm = await startSession(routine)
  await patchItems(warm.id, (items) => items.map((i) => ({ ...i, workSets: [{ type: 'calentamiento', weightKg: 10, reps: 10, rir: null, completedAt: '2026-12-12T10:00:00Z' }] })))
  await endSession(warm.id, 'terminada')
  expect((await startSession(routine)).items[0].workSets[0]).toMatchObject({ weightKg: 50, reps: 8 })
})

it('volver a añadir no duplica ni pisa lo editado, y el peso inicial acepta decimales', async () => {
  const u = userEvent.setup()
  const [id] = await addProgram(['prog5-pechito'])
  window.location.hash = `#/entrenar/rutina/${id}/editar`
  render(<App />)
  const kg = (await screen.findAllByLabelText('Inicio, kg'))[1]
  expect(kg).toHaveValue('20')
  await u.clear(kg)
  await u.type(kg, 'x')
  expect(screen.getByRole('button', { name: 'Guardar rutina' })).toBeDisabled()
  await u.clear(kg)
  await u.type(kg, '22,5')
  await u.click(screen.getByRole('button', { name: 'Guardar rutina' }))
  await screen.findByRole('button', { name: 'Iniciar Pechito' })
  expect(await addProgram(PROGRAM.map((p) => p.id))).toHaveLength(4)
  expect((await db.routines.get(id))!.items[1].weightKg).toBe(22.5)
})
