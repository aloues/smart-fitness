import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import App from '../App'
import { Guard } from '../components/Guard'
import { db, type Session } from '../data/db'
import { SEED_EXERCISES } from '../data/exercises'
import { finishSet, startSession } from '../data/training'
import { localDate, shiftDate } from '../lib/dates'

const today = localDate()
const yesterday = shiftDate(today, -1)

beforeEach(async () => {
  cleanup()
  localStorage.removeItem('sf-olvidos')
  await Promise.all(db.tables.map((t) => t.clear()))
  await db.exercises.bulkAdd(SEED_EXERCISES)
})

const item = (exerciseId: string, name: string, n = 1) => ({ exerciseId, name, sets: n, repMin: 5, repMax: 8, restSec: 60, targetRir: null, incrementKg: 2.5, workSets: Array.from({ length: n }, () => ({ type: 'efectiva' as const, weightKg: 40, reps: 8, rir: null, completedAt: null as string | null })) })
const session = (o: Partial<Session>): Session => ({ id: 's', routineId: null, name: 'Pecho', localDate: today, startedAt: new Date().toISOString(), endedAt: null, status: 'activa', items: [item('ex-press-banca', 'Press de banca', 2), item('ex-remo-barra', 'Remo con barra')], restEndAt: null, ...o })
const swipe = (el: Element, dx: number) => {
  fireEvent.pointerDown(el, { pointerType: 'touch', isPrimary: true, clientX: 300, clientY: 10 })
  fireEvent.pointerMove(el, { pointerType: 'touch', isPrimary: true, clientX: 300 + dx, clientY: 10 })
  fireEvent.pointerUp(el, { pointerType: 'touch', isPrimary: true, clientX: 300 + dx, clientY: 10 })
}

it('entreno: borrar una serie deslizando, pasar solo al siguiente y marcar lo olvidado al terminar', async () => {
  const u = userEvent.setup()
  await db.sessions.add(session({}))
  window.location.hash = '#/entrenar/sesion'
  render(<App />)
  swipe(await screen.findByLabelText('Peso serie 2 (kg)'), -250)
  await waitFor(() => expect(screen.queryByLabelText('Peso serie 2 (kg)')).toBeNull())
  // Se puede deshacer también aquí, donde no hay pestañas
  await u.click(screen.getByRole('button', { name: 'Deshacer' }))
  expect(await screen.findByLabelText('Peso serie 2 (kg)')).toBeInTheDocument()

  await u.click(screen.getByRole('button', { name: 'Marcar serie 1 como hecha' }))
  await u.click(await screen.findByRole('button', { name: 'Marcar serie 2 como hecha' }))
  expect(await screen.findByRole('region', { name: 'Remo con barra' })).toBeInTheDocument()
  // La reserva de la última serie se sigue preguntando y va al ejercicio correcto
  await u.click(within(screen.getByRole('group', { name: 'Repeticiones en reserva de la serie 2' })).getByRole('button', { name: '1' }))
  await waitFor(async () => expect((await db.sessions.get('s'))!.items[0].workSets[1].rir).toBe(1))

  await u.click(screen.getByRole('button', { name: 'Terminar sesión' }))
  await u.click(screen.getByRole('button', { name: 'Sí, marcar la que falta y terminar' }))
  expect(await screen.findByText('series efectivas')).toBeInTheDocument()
  const s = (await db.sessions.get('s'))!
  expect(s.status).toBe('terminada')
  expect(s.items.flatMap((i) => i.workSets).every((w) => w.completedAt)).toBe(true)

  // Corregir lo reabre con su misma hora de fin
  await u.click(screen.getByRole('button', { name: 'Corregir' }))
  await u.click(await screen.findByRole('button', { name: 'Terminar sesión' }))
  await screen.findByRole('button', { name: 'Corregir' })
  expect((await db.sessions.get('s'))!.endedAt).toBe(s.endedAt)
})

it('un doble toque no abre dos sesiones', async () => {
  await Promise.all([startSession(null), startSession(null)])
  expect(await db.sessions.count()).toBe(1)
})

it('ayer se olvidó el gym: desde Hoy se anota con lo de la última vez y en su fecha', async () => {
  const u = userEvent.setup()
  const { workSets: _w, name: _n, incrementKg: _i, ...plan } = item('ex-press-banca', 'x', 2)
  await db.routines.add({ id: 'r', name: 'Pecho', items: [plan], updatedAt: '' })
  const done = item('ex-press-banca', 'Press de banca', 2)
  done.workSets.forEach((w) => ((w.completedAt = '2026-01-01T10:00:00Z'), (w.weightKg = 55)))
  await db.sessions.add(session({ id: 'old', routineId: 'r', localDate: '2026-01-01', startedAt: '2026-01-01T10:00:00Z', endedAt: '2026-01-01T11:00:00Z', status: 'terminada', items: [done] }))
  await db.events.add({ id: 'e', title: 'Día de pecho', type: 'gym', start: '18:00', end: '19:00', routineId: 'r', mealType: null, overrides: {}, createdAt: '', startDate: yesterday, weekdays: [], until: null })
  window.location.hash = '#/'
  render(<App />)
  await u.click(await screen.findByRole('link', { name: 'Lo hice' }))
  await u.click(await screen.findByRole('button', { name: 'Revisar las series' }))
  expect(await screen.findByLabelText('Peso serie 1 (kg)')).toHaveValue('55')
  await u.click(screen.getByRole('button', { name: 'Terminar sesión' }))
  await screen.findByRole('button', { name: 'Corregir' })
  const s = (await db.sessions.toArray()).find((x) => x.id !== 'old')!
  expect(s).toMatchObject({ status: 'terminada', localDate: yesterday, routineId: 'r' })
  expect(s.items[0].workSets.every((w) => w.completedAt && w.weightKg === 55)).toBe(true)
})

it('diario: la hoja cambia de comida y borra; el plan ya registrado se puede cambiar y quitar', async () => {
  const u = userEvent.setup()
  await db.goals.put({ validFrom: '2000-01-01', kcal: 2500, protein_g: 150, carbs_g: 280, fat_g: 70, water_ml: null })
  await db.mealItems.add({ id: 'm', localDate: today, mealType: 'desayuno', foodId: 'x', foodName: 'Pan', grams: 40, kcal: 100, protein_g: 4, carbs_g: 20, fat_g: 1, createdAt: new Date(`${today}T07:42`).toISOString() })
  window.location.hash = '#/nutricion'
  render(<App />)
  await u.click(await screen.findByRole('button', { name: 'Editar Pan' }))
  expect(screen.getByLabelText('Hora')).toHaveValue('07:42') // la misma que muestra el diario, aunque nadie la escribió
  await u.click(screen.getByRole('button', { name: 'Doble' }))
  await u.selectOptions(screen.getByLabelText('Comida'), 'cena')
  await u.click(screen.getByRole('button', { name: 'Guardar' }))
  await waitFor(async () => expect(await db.mealItems.get('m')).toMatchObject({ grams: 80, kcal: 200, mealType: 'cena' }))
  // La fila se vuelve a pintar en su nueva comida: deslizar la vieja no haría nada.
  await waitFor(() => expect(screen.getByRole('button', { name: 'Editar Pan' })).toHaveTextContent('80 g'))
  swipe(await screen.findByRole('button', { name: 'Editar Pan' }), -250)
  await waitFor(async () => expect(await db.mealItems.count()).toBe(0))

  window.location.hash = '#/plan'
  await screen.findByRole('heading', { name: 'Plan de comidas' })
  const lunch = within(await screen.findByRole('region', { name: 'Almuerzo' }))
  const foods = async () => (await db.mealItems.toArray()).map((i) => i.foodId).sort().join()
  await u.click(lunch.getByRole('button', { name: 'Registrar almuerzo' }))
  await lunch.findByText('Registrado hoy')
  const first = await foods()
  await u.click(lunch.getByRole('button', { name: 'Otra opción de Almuerzo' }))
  await u.click(await lunch.findByRole('button', { name: 'Cambiar almuerzo' }))
  await lunch.findByText('Registrado hoy')
  expect(await foods()).not.toBe(first)
  expect(new Set((await foods()).split(',')).size).toBe(await db.mealItems.count()) // reemplazó, no duplicó
  await u.click(lunch.getByRole('button', { name: 'Quitar almuerzo del diario' }))
  await waitFor(async () => expect(await db.mealItems.count()).toBe(0))
})

it('si una pantalla falla se ve un aviso con salida, no una pantalla vacía', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const Bad = () => {
    throw new Error('x')
  }
  render(
    <Guard>
      <Bad />
    </Guard>,
  )
  expect(screen.getByRole('button', { name: 'Recargar' })).toBeInTheDocument()
})

it('anotar uno pasado: no usa pesos de después, fecha las series en su día y no admite que termine en el futuro', async () => {
  const set = (weightKg: number, at: Date) => [{ ...item('ex-press-banca', 'Press de banca'), workSets: [{ type: 'efectiva' as const, weightKg, reps: 8, rir: null, completedAt: at.toISOString() }] }]
  const ago = (days: number) => new Date(Date.now() - days * 864e5)
  await db.sessions.bulkAdd([
    session({ id: 'antes', status: 'terminada', startedAt: ago(9).toISOString(), endedAt: ago(9).toISOString(), items: set(40, ago(9)) }),
    session({ id: 'despues', status: 'terminada', startedAt: ago(1).toISOString(), endedAt: ago(1).toISOString(), items: set(60, ago(1)) }),
  ])
  const routine = { id: 'r', name: 'Pecho', updatedAt: '', items: [{ exerciseId: 'ex-press-banca', sets: 1, repMin: 5, repMax: 8, restSec: 60, targetRir: null }] }
  await db.routines.add(routine)
  const past = await startSession(routine, { start: ago(4), minutes: 60 })
  expect(past.items[0].workSets[0].weightKg).toBe(40)
  await db.sessions.update(past.id, { items: past.items.map((i) => ({ ...i, workSets: i.workSets.map((w) => ({ ...w, completedAt: null })) })) })
  await finishSet(past.id, () => 0, 0, {})
  expect((await db.sessions.get(past.id))!.items[0].workSets[0].completedAt).toBe(past.endedAt)

  // «Ya lo hice» de un evento sin rutina es entreno libre, no la primera rutina
  await db.sessions.delete(past.id)
  window.location.hash = `#/entrenar?anotar=&fecha=${today}&hora=23:59`
  render(<App />)
  expect(await screen.findByLabelText('Rutina')).toHaveValue('')
  expect(await screen.findByRole('button', { name: 'Revisar las series' })).toBeDisabled() // la hoja se abre justo después de dibujarse
})
