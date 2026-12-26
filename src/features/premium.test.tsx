// Calentamiento, recuperación, semana suave, gasto real, metas por día y reporte: que cada botón haga lo que dice.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import App from '../App'
import { dayGoal } from '../data/agenda'
import { db, goalFor, prefs, type Session } from '../data/db'
import { SEED_EXERCISES } from '../data/exercises'
import { lastSetsFor, startSession } from '../data/training'
import { weekStart } from '../domain/progress'
import { localDate, shiftDate } from '../lib/dates'

const today = localDate()
const monday = weekStart(today)
beforeEach(async () => {
  cleanup()
  await Promise.all(db.tables.map((t) => t.clear()))
  await db.exercises.bulkAdd(SEED_EXERCISES)
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})
const open = (hash: string) => ((window.location.hash = hash), render(<App />))

const plan = { exerciseId: 'ex-press-banca', sets: 4, repMin: 5, repMax: 8, restSec: 60, targetRir: null }
const routine = { id: 'r1', name: 'Empuje', items: [plan], updatedAt: '' }
const session = (date: string, kg = 100, extra: Partial<Session> = {}): Session => {
  const at = new Date(`${date}T10:00`).toISOString()
  return { id: crypto.randomUUID(), routineId: 'r1', name: 'Empuje', localDate: date, startedAt: at, endedAt: at, status: 'terminada', restEndAt: null, items: [{ ...plan, name: 'Press de banca', incrementKg: 2.5, workSets: Array.from({ length: 4 }, () => ({ type: 'efectiva' as const, weightKg: kg, reps: 8, rir: null, completedAt: at })) }], ...extra }
}
const event = (type: 'gym' | 'comida', weekdays: number[], extra = {}) => ({ id: crypto.randomUUID(), title: type, type, start: '00:01', end: '00:02', startDate: shiftDate(monday, -7), until: null, weekdays, routineId: null, mealType: type === 'comida' ? ('cena' as const) : null, overrides: {}, createdAt: '', ...extra })

it('calentamiento: un toque lo añade antes de las series, con su número aparte, y se puede deshacer', async () => {
  const u = userEvent.setup()
  await db.routines.add(routine)
  await db.sessions.add(session(shiftDate(today, -7)))
  await startSession(routine)
  open('#/entrenar/sesion')
  await u.click(await screen.findByRole('button', { name: 'Añadir calentamiento: 20, 50, 70, 85 kg' }))
  expect(await screen.findByLabelText('Peso calentamiento 4 (kg)')).toHaveValue('85')
  expect(screen.getByLabelText('Peso serie 1 (kg)')).toHaveValue('100')
  expect(screen.queryByRole('button', { name: /^Añadir calentamiento/ })).not.toBeInTheDocument()

  await u.click(screen.getByRole('button', { name: /^Calentamiento 1 hecho: 20 kg × 10/ }))
  await screen.findByRole('button', { name: 'Desmarcar calentamiento 1' })
  // Calentar no pone descanso ni pregunta la reserva
  expect((await db.sessions.where('status').equals('activa').first())!.restEndAt).toBeNull()
  expect(screen.queryByRole('group', { name: /reserva/ })).not.toBeInTheDocument()
  // Deshacer quita lo que falta y respeta lo hecho
  await u.click(screen.getByRole('button', { name: 'Deshacer' }))
  await waitFor(() => expect(screen.queryByLabelText('Peso calentamiento 2 (kg)')).not.toBeInTheDocument())
  expect(screen.getByRole('button', { name: 'Desmarcar calentamiento 1' })).toBeInTheDocument()
})

it('semana suave: se propone tras 6 semanas fuertes, aligera el entreno y no cambia los pesos de después', async () => {
  const u = userEvent.setup()
  await db.routines.add(routine)
  await db.sessions.bulkAdd([1, 2, 3, 4, 5, 6].flatMap((n) => [session(shiftDate(monday, -7 * n)), session(shiftDate(monday, -7 * n + 2))]))
  open('#/entrenar')
  await u.click(await screen.findByRole('button', { name: 'Hacer semana suave' }))
  expect(await screen.findByText('Semana suave hasta el domingo.')).toBeInTheDocument()
  await u.click(screen.getByRole('button', { name: 'Iniciar Empuje' }))
  expect(await screen.findByText('Semana suave.')).toBeInTheDocument()
  const s = (await db.sessions.where('status').equals('activa').first())!
  expect(s).toMatchObject({ easy: true, items: [{ sets: 2, workSets: [{ weightKg: 90 }, { weightKg: 90 }] }] })
  expect((await db.routines.get('r1'))!.items[0].sets).toBe(4)
  // La siguiente vez manda lo de antes de la semana suave
  await db.sessions.update(s.id, { status: 'terminada', items: s.items.map((i) => ({ ...i, workSets: i.workSets.map((w) => ({ ...w, completedAt: 'x' })) })) })
  expect((await lastSetsFor('ex-press-banca'))![0].weightKg).toBe(100)
})

it('«Ahora no» deja de proponerla esta semana', async () => {
  const u = userEvent.setup()
  await db.routines.add(routine)
  await db.sessions.bulkAdd([1, 2, 3, 4, 5, 6].flatMap((n) => [session(shiftDate(monday, -7 * n)), session(shiftDate(monday, -7 * n + 2))]))
  open('#/entrenar')
  await u.click(await screen.findByRole('button', { name: 'Ahora no' }))
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Semana suave' })).not.toBeInTheDocument())
  expect((await prefs.get('prefs'))!.easyWeek).toEqual({ monday, on: false })
  expect((await startSession(routine)).easy).toBeUndefined()
})

it('recuperación: avisa en la rutina que toca y se ve en Progreso', async () => {
  const u = userEvent.setup()
  await db.routines.add(routine)
  const at = new Date(Date.now() - 60_000).toISOString()
  await db.sessions.add(session(today, 100, { startedAt: at, endedAt: at }))
  const first = open('#/entrenar')
  expect(await screen.findByText('Aún en recuperación:')).toBeInTheDocument()
  first.unmount()
  open('#/progreso?ver=entreno')
  await u.click(await screen.findByRole('button', { name: 'Recuperación' }))
  expect(screen.getByRole('img', { name: /^Recuperación: pecho 35 %/ })).toBeInTheDocument()
  expect(screen.getByText('listo en 2 días', { selector: 'li:first-child span' })).toBeInTheDocument()
})

it('gasto real: dice qué falta y, con 4 semanas de datos, cuánto se gasta', async () => {
  await db.profile.put({ id: 'me', objective: 'perder', c: 5, age: 30, heightCm: 180, weightKg: 85, activity: 1.55, updatedAt: '' })
  await db.goals.put({ validFrom: shiftDate(today, -60), kcal: 2300, protein_g: 170, carbs_g: 230, fat_g: 70, water_ml: null })
  const first = open('#/progreso')
  expect(await within(await screen.findByRole('region', { name: 'Revisión semanal' })).findByText(/8 días con pesaje/)).toBeInTheDocument()
  first.unmount()
  // Baja 0,5 kg por semana comiendo 2300: gasta 2850
  await db.bodyMetrics.bulkAdd(Array.from({ length: 28 }, (_, n) => ({ id: `p${n}`, localDate: shiftDate(today, -n), weightKg: 85 + n / 14, waistCm: null, recordedAt: '' })))
  await db.mealItems.bulkAdd(Array.from({ length: 27 }, (_, i) => ({ id: `c${i}`, localDate: shiftDate(today, -i - 1), mealType: 'almuerzo' as const, foodId: 'f', foodName: 'x', grams: 100, kcal: 2300, protein_g: null, carbs_g: null, fat_g: null, createdAt: '' })))
  open('#/progreso')
  const card = await screen.findByRole('group', { name: 'Tu gasto real' })
  expect(await within(card).findByText('2,850 kcal')).toBeInTheDocument()
  expect(card).toHaveTextContent('entre 2,750 y 2,950')
  expect(card).toHaveTextContent('Tu peso−0.5 kgpor semana')
})

it('metas por día: se elige en Ajustes, sube el día de entreno, baja el de descanso y la meta guardada no cambia', async () => {
  const u = userEvent.setup()
  await db.goals.put({ validFrom: shiftDate(today, -60), kcal: 2500, protein_g: 140, carbs_g: 320, fat_g: 75, water_ml: null })
  const wd = (Date.parse(today) - Date.parse(monday)) / 86_400_000
  const rest = shiftDate(monday, (wd + 1) % 7)
  await db.events.add(event('gym', [wd]))
  const first = open('#/ajustes')
  await u.click(await screen.findByRole('link', { name: /^Objetivo y metas\s*2,500 kcal, 140 g de proteína/ }))
  await waitFor(() => expect(screen.getByLabelText('Energía (kcal)')).toHaveValue('2500'))
  await u.selectOptions(screen.getByLabelText('Carbohidratos según el día'), '200')
  await u.click(screen.getByRole('button', { name: 'Guardar metas' }))
  await screen.findByText('Metas guardadas.')
  expect(await goalFor(today)).toMatchObject({ kcal: 2500, swing: 200 })
  expect(await dayGoal(today)).toMatchObject({ kcal: 2670, carbs_g: 363, protein_g: 140 })
  if (rest > today) expect(await dayGoal(rest)).toMatchObject({ kcal: 2470, shift: -30 })
  expect(await dayGoal(shiftDate(today, -1))).toMatchObject({ kcal: 2500, shift: 0 }) // los días anteriores conservan su meta
  first.unmount()
  open('#/')
  expect(await screen.findByText('Día de entreno: 170 kcal más, en carbohidratos.')).toBeInTheDocument()
})

it('lo planeado y lo hecho: cuenta la semana pasada y no reprocha lo que nunca se marca', async () => {
  const u = userEvent.setup()
  await db.events.bulkAdd([event('gym', [0, 2, 4]), { ...event('gym', [0, 1]), type: 'trabajo' as const }])
  await db.sessions.add(session(shiftDate(monday, -7)))
  open('#/progreso?ver=entreno')
  const card = await screen.findByRole('region', { name: 'Lo planeado y lo hecho' })
  await u.click(within(card).getByRole('button', { name: 'La pasada' }))
  expect(await within(card).findByText('1 de 3')).toBeInTheDocument()
  expect(within(card).queryByText('Trabajo')).not.toBeInTheDocument()
})
