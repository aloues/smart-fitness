import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import App from '../../App'
import { moveEvent, occurrencesOn, trainingWeek } from '../../data/agenda'
import { db, type CalendarEvent } from '../../data/db'

// Miércoles 23 de diciembre de 2026, 19:00.
const TODAY = '2026-12-23'
const item = (exerciseId: string) => ({ exerciseId, sets: 3, repMin: 8, repMax: 12, restSec: 120, targetRir: 2 })
const event = (id: string, wd: number, routineId: string, title: string): CalendarEvent => ({ id, title, type: 'gym', startDate: '2026-12-01', start: '18:30', end: '19:30', weekdays: [wd], until: null, routineId, mealType: null, overrides: {}, createdAt: '' })

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T19:00:00`) })
  localStorage.setItem('sf-onboarding', 'omitido')
  await Promise.all(db.tables.filter((t) => t.name !== 'exercises').map((t) => t.clear()))
  await db.routines.bulkAdd(['Empuje', 'Pierna'].map((name) => ({ id: name, name, updatedAt: name, items: ['ex-press-banca', 'ex-press-militar', 'ex-elev-laterales', 'ex-triceps-polea', 'ex-press-inclinado-manc'].map(item) })))
  window.location.hash = '#/entrenar'
  return () => vi.useRealTimers()
})
const at = async (date: string) => (await occurrencesOn(date)).filter((o) => o.status !== 'omitido').map((o) => o.ev.title)

it('hoy toca: dice qué se trabaja y la versión corta cuenta como hecho', async () => {
  const u = userEvent.setup()
  await db.events.bulkAdd([event('lun', 0, 'Pierna', 'Pierna'), event('mie', 2, 'Empuje', 'Empuje')])
  render(<App />)
  const card = within(await screen.findByRole('region', { name: 'Empuje' }))
  expect(card.getByText('Hoy toca, a las 18:30')).toBeInTheDocument()
  expect(card.getByText('Pecho, hombros y tríceps', { exact: false })).toBeInTheDocument()
  await u.click(card.getByRole('button', { name: '¿Sin tiempo o sin ganas?' }))
  await u.click(await screen.findByRole('button', { name: /^Hacer la versión corta/ }))
  await screen.findByRole('button', { name: 'Ver todos los ejercicios' })
  const s = (await db.sessions.toArray())[0]
  expect([s.short, s.items.map((i) => i.workSets.length)]).toEqual([true, [2, 2, 2, 2]])
  await db.sessions.update(s.id, { status: 'terminada', endedAt: s.startedAt })
  expect((await trainingWeek(TODAY)).filter((r) => r.date === TODAY)).toMatchObject([{ name: 'Empuje', done: true }])
})

it('lo que quedó pendiente se pasa a un día libre, y deshacer lo devuelve', async () => {
  const u = userEvent.setup()
  await db.events.bulkAdd([event('lun', 0, 'Pierna', 'Pierna'), event('jue', 3, 'Empuje', 'Empuje')])
  render(<App />)
  expect(await screen.findByRole('heading', { name: 'Hoy descansas' })).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Hoy' })).toHaveTextContent('Mañana toca Empuje a las 18:30')
  await u.click(await screen.findByRole('button', { name: /^Pierna.*Pendiente$/ }))
  await u.click(await screen.findByRole('button', { name: /^Pasarlo al viernes/ }))
  await waitFor(async () => expect(await at('2026-12-25')).toEqual(['Pierna']))
  expect(await at('2026-12-21')).toEqual([])
  expect(await at('2026-12-28')).toEqual(['Pierna']) // la próxima semana sigue igual
  await u.click(await screen.findByRole('button', { name: 'Deshacer' }))
  await waitFor(async () => expect(await at('2026-12-21')).toEqual(['Pierna']))
  expect(await at('2026-12-25')).toEqual([])
})

it('mover respeta la hora cambiada de ese día, y uno suelto se mueve sin duplicarse', async () => {
  await db.events.add({ ...event('lun', 0, 'Pierna', 'Pierna'), overrides: { '2026-12-21': { start: '20:00', end: '21:00' } } })
  const undo = await moveEvent('lun', '2026-12-21', '2026-12-24')
  await moveEvent('lun', '2026-12-21', '2026-12-24') // doble toque
  expect(await db.events.count()).toBe(2)
  const [o] = await occurrencesOn('2026-12-24')
  expect([o.start, o.end]).toEqual(['20:00', '21:00'])
  await moveEvent(o.ev.id, '2026-12-24', '2026-12-26')
  expect([await at('2026-12-24'), await at('2026-12-26'), await db.events.count()]).toEqual([[], ['Pierna'], 2])
  await undo()
  expect((await db.events.toArray()).map((e) => e.overrides)).toEqual([{ '2026-12-21': { start: '20:00', end: '21:00' } }])
})

it('cambiar los días desde la semana, o seguir sin días fijos', async () => {
  const u = userEvent.setup()
  render(<App />)
  expect(await screen.findByLabelText(/^Lunes/)).toHaveDisplayValue('Empuje')
  await u.click(screen.getByRole('button', { name: 'Prefiero sin días fijos' }))
  expect(screen.queryByLabelText(/^Lunes/)).not.toBeInTheDocument()
  await u.click(await screen.findByRole('button', { name: 'Elegir días' }))
  await u.selectOptions(await screen.findByLabelText(/^Lunes/), 'Descanso')
  await u.selectOptions(screen.getByLabelText(/^Viernes/), 'Empuje')
  await u.click(screen.getByRole('button', { name: 'Guardar mi semana' }))
  await waitFor(async () => expect((await db.events.toArray()).map((e) => [e.title, e.weekdays]).sort()).toEqual([['Empuje', [4]], ['Pierna', [3]]]))
  localStorage.removeItem('sf-sin-semana')
})
