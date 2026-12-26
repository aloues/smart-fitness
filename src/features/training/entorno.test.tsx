import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
import App from '../../App'
import { nextGym, trainingWeek } from '../../data/agenda'
import { db, type CalendarEvent, type Session } from '../../data/db'
import { weekStart } from '../../domain/progress'
import { localDate, shiftDate } from '../../lib/dates'
import { lastWeights } from './facts'

const today = localDate()
const item = (exerciseId: string) => ({ exerciseId, sets: 3, repMin: 8, repMax: 12, restSec: 60, targetRir: 2 })
const event = (id: string, startDate: string, extra: Partial<CalendarEvent> = {}): CalendarEvent => ({ id, title: 'Empuje', type: 'gym', startDate, start: '18:30', end: '19:30', weekdays: [], until: null, routineId: 'r', mealType: null, overrides: {}, createdAt: '', ...extra })
const session = (id: string, date: string, routineId = 'r'): Session => ({
  id, routineId, name: 'Empuje', localDate: date, startedAt: `${date}T18:00:00`, endedAt: `${date}T19:00:00`, status: 'terminada', restEndAt: null,
  items: [{ ...item('ex-press-banca'), name: 'Press de banca', incrementKg: 2.5, workSets: [{ type: 'efectiva', weightKg: 57.5, reps: 8, rir: 2, completedAt: `${date}T18:10:00` }] }],
})

beforeEach(async () => {
  localStorage.setItem('sf-onboarding', 'omitido')
  await Promise.all(db.tables.filter((t) => t.name !== 'exercises').map((t) => t.clear()))
  await db.goals.put({ validFrom: '2026-01-01', kcal: 2000, protein_g: 150, carbs_g: null, fat_g: null, water_ml: null })
  await db.routines.add({ id: 'r', name: 'Empuje', updatedAt: '', items: [item('ex-press-banca'), item('ex-press-militar')] })
})

it('la semana junta lo hecho y lo previsto sin repetirlo, y el próximo entreno no es el de hoy', async () => {
  const monday = weekStart('2026-12-16')
  await db.sessions.add(session('s', monday))
  await db.events.bulkAdd([event('hecho', monday), event('luego', shiftDate(monday, 3)), event('omitido', shiftDate(monday, 4), { overrides: { [shiftDate(monday, 4)]: { status: 'omitido' } } }), event('otra', shiftDate(monday, 7)), event('todo', shiftDate(monday, 5), { allDay: true, start: '00:00', end: '23:59' })])
  expect((await trainingWeek('2026-12-16')).map((r) => [r.date, r.done, r.sessionId])).toEqual([[monday, true, 's'], [shiftDate(monday, 3), false, null], [shiftDate(monday, 5), false, null]])
  expect((await nextGym(monday))?.ev.id).toBe('luego')
  expect((await nextGym(shiftDate(monday, 5)))?.ev.id).toBe('otra')
  expect(await nextGym(shiftDate(monday, 7))).toBeNull()
})

it('una rutina se mira en orden, enseña cómo se hace cada ejercicio y se pone en la agenda ya rellena', async () => {
  const u = userEvent.setup()
  await db.sessions.add(session('s', shiftDate(today, -8)))
  window.location.hash = '#/entrenar/rutina/r'
  render(<App />)
  expect(await screen.findByRole('heading', { name: 'Empuje' })).toBeInTheDocument()
  const steps = within(screen.getByRole('region', { name: 'Ejercicios en orden' })).getAllByRole('button')
  expect(steps).toHaveLength(2)
  expect(steps[0]).toHaveAccessibleName(/^1 ?Press de banca.*3 × 8 a 12.*Ver cómo se hace$/)
  expect(steps[1]).toHaveAccessibleName(/^2 ?Press militar/)
  expect(steps[0]).toHaveTextContent('Última vez 57.5')
  await u.click(steps[0])
  expect(await screen.findByRole('region', { name: 'Cómo se hace' })).toBeInTheDocument()
  await u.click(screen.getByRole('button', { name: 'Cerrar' }))
  await u.click(screen.getByRole('link', { name: 'Ponerla en mi agenda' }))
  expect(await screen.findByLabelText('Título')).toHaveValue('Empuje')
  await u.click(screen.getByRole('button', { name: /Guardar/ }))
  await waitFor(async () => expect(await db.events.toArray()).toMatchObject([{ title: 'Empuje', type: 'gym', routineId: 'r', start: '18:30' }]))
  // La agenda lleva de vuelta a la rutina.
  await u.click(await screen.findByRole('button', { name: /^Empuje/ }))
  expect(await screen.findByRole('link', { name: 'Ver rutina' })).toHaveAttribute('href', '#/entrenar/rutina/r')
})

it('al editar una rutina se vuelve a ella', async () => {
  const u = userEvent.setup()
  window.location.hash = '#/entrenar/rutina/r'
  render(<App />)
  await u.click(await screen.findByRole('link', { name: 'Editar Empuje' }))
  await u.clear(await screen.findByLabelText('Nombre de la rutina'))
  await u.type(screen.getByLabelText('Nombre de la rutina'), 'Pecho')
  await u.click(screen.getByRole('button', { name: 'Guardar rutina' }))
  expect(await screen.findByRole('heading', { name: 'Pecho' })).toBeInTheDocument()
})

it('en la sesión se ve la lista completa y se salta a otro ejercicio; al terminar dice qué falta comer y qué toca', async () => {
  const u = userEvent.setup()
  await db.events.add(event('m', shiftDate(today, 1)))
  window.location.hash = '#/entrenar'
  render(<App />)
  await u.click(await screen.findByRole('button', { name: 'Iniciar Empuje' }))
  await u.click(await screen.findByRole('button', { name: 'Ver todos los ejercicios' }))
  await u.click(await screen.findByRole('button', { name: 'Ir a Press militar, 0 de 3 series' }))
  expect(await screen.findByRole('region', { name: 'Press militar' })).toBeInTheDocument()

  // Al cambiarlo salen los del mismo músculo, y al escribir se busca en todos.
  await u.click(screen.getByRole('button', { name: 'Opciones de Press militar' }))
  await u.click(await screen.findByRole('button', { name: 'Cambiar por otro ejercicio' }))
  expect(await screen.findByLabelText('Músculo')).toHaveValue('Hombros')
  expect(screen.queryByRole('button', { name: /^Press militar/ })).not.toBeInTheDocument()
  await u.type(screen.getByRole('searchbox'), 'prensa de piernas')
  await u.click(screen.getByRole('button', { name: 'Ver cómo se hace Prensa de piernas' }))
  expect(await screen.findByRole('region', { name: 'Cómo se hace' })).toBeInTheDocument()
  await u.click(screen.getByRole('button', { name: 'Cerrar' }))
  await u.click(screen.getByRole('button', { name: /^Prensa de piernas/ }))
  expect(await screen.findByRole('region', { name: 'Prensa de piernas' })).toBeInTheDocument()

  await db.sessions.clear()
  await db.sessions.add(session('fin', today))
  window.location.hash = '#/entrenar/resumen/fin'
  const now = await screen.findByRole('region', { name: 'Y ahora' })
  expect(now).toHaveTextContent('te faltan 150 g de proteína')
  expect(now).toHaveTextContent('Próximo entreno: Empuje')
  expect(within(now).getByRole('link', { name: 'Ver' })).toHaveAttribute('href', '#/entrenar/rutina/r')
})

it('el peso de la última vez es el de la última vez, aunque fuera sin carga', () => {
  const at = (kg: number | null) => { const s = session('x', today); s.items[0].workSets[0].weightKg = kg; return s }
  expect(lastWeights([at(0), at(20)]).get('ex-press-banca')).toBe(0)
  expect(lastWeights([at(null), at(20)]).get('ex-press-banca')).toBeNull()
  expect(lastWeights([{ ...at(10), easy: true }, at(20)]).get('ex-press-banca')).toBe(20)
})

it('anotar uno pasado: una rutina borrada queda como libre y «Volver» no reabre el formulario', async () => {
  const u = userEvent.setup()
  window.location.hash = '#/entrenar'
  render(<App />)
  await screen.findByRole('heading', { name: 'Entrenar' })
  window.location.hash = `#/entrenar?anotar=borrada&fecha=${shiftDate(today, -1)}`
  expect(await screen.findByLabelText('Rutina')).toHaveValue('')
  await u.selectOptions(screen.getByLabelText('Rutina'), 'r')
  await u.click(screen.getByLabelText('Rutina').closest('form')!.querySelector('button.primary')!)
  await screen.findByRole('button', { name: 'Ver todos los ejercicios' })
  window.history.back()
  await screen.findByRole('heading', { name: 'Entrenar' })
  expect(window.location.hash).toBe('#/entrenar')
})
