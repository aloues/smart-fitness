import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
import App from '../App'
import { db } from '../data/db'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.removeItem('sf-onboarding')
  window.location.hash = '#/'
})

it('registro inicial: objetivo, datos y actividad → guarda perfil, metas y peso', async () => {
  const u = userEvent.setup()
  render(<App />)
  expect(await screen.findByRole('progressbar', { name: 'Paso 1 de 6' })).toBeInTheDocument()
  await u.click(screen.getByRole('button', { name: /Ganar músculo/ }))
  await u.click(screen.getByRole('button', { name: 'Masculina' }))
  await u.type(screen.getByLabelText('¿Cuántos años tienes?'), '30{Enter}')
  await u.type(screen.getByLabelText('¿Cuánto mides?'), '180{Enter}')
  const peso = screen.getByLabelText('¿Cuánto pesas hoy?')
  await u.type(peso, '15')
  expect(screen.getByRole('button', { name: 'Continuar' })).toBeDisabled()
  await u.clear(peso)
  await u.type(peso, '80{Enter}')
  await u.click(screen.getByRole('button', { name: /Moderado/ }))
  expect(screen.getByText('3,030')).toBeInTheDocument()
  expect(screen.getByText('144 g')).toBeInTheDocument() // 1.8 g/kg
  await u.click(screen.getByRole('button', { name: 'Empezar' }))
  expect(await screen.findByRole('navigation', { name: 'Principal' })).toBeInTheDocument()
  expect((await db.goals.toArray())[0]).toMatchObject({ kcal: 3030, protein_g: 144 })
  expect(await db.profile.get('me')).toMatchObject({ objective: 'ganar', weightKg: 80 })
  expect(await db.bodyMetrics.count()).toBe(1)
})

it('se puede omitir y no vuelve a aparecer', async () => {
  const u = userEvent.setup()
  const { unmount } = render(<App />)
  await u.click(await screen.findByRole('button', { name: 'Omitir' }))
  expect(await screen.findByRole('navigation', { name: 'Principal' })).toBeInTheDocument()
  unmount()
  render(<App />)
  expect(await screen.findByRole('navigation', { name: 'Principal' })).toBeInTheDocument()
})

it('plan de comidas: según las metas, registra una comida en el diario', async () => {
  const u = userEvent.setup()
  localStorage.setItem('sf-onboarding', 'omitido')
  await db.goals.put({ validFrom: '2000-01-01', kcal: 2500, protein_g: 150, carbs_g: 280, fat_g: 70, water_ml: null })
  window.location.hash = '#/plan'
  render(<App />)
  const almuerzo = await screen.findByRole('region', { name: 'Almuerzo' })
  await u.click(within(almuerzo).getByRole('button', { name: 'Registrar almuerzo' }))
  expect(await within(almuerzo).findByRole('button', { name: /Registrado/ })).toBeDisabled()
  const items = await db.mealItems.toArray()
  expect(items.length).toBeGreaterThanOrEqual(3)
  expect(items.every((i) => i.mealType === 'almuerzo')).toBe(true)
  const p = items.reduce((a, i) => a + (i.protein_g ?? 0), 0)
  expect(Math.abs(p / (150 * 0.35) - 1)).toBeLessThan(0.15)
})

it('plan semanal: cambia una opción, marca una compra y salta lo que no comes, y todo queda guardado', async () => {
  const u = userEvent.setup()
  localStorage.setItem('sf-onboarding', 'omitido')
  await db.goals.put({ validFrom: '2000-01-01', kcal: 2500, protein_g: 150, carbs_g: 280, fat_g: 70, water_ml: null })
  window.location.hash = '#/plan'
  const { unmount } = render(<App />)
  await u.click(await screen.findByRole('button', { name: 'Semana' }))
  await u.click(screen.getByRole('button', { name: 'La próxima' }))
  const lunch = () => screen.findAllByRole('button', { name: /^Otra opción de Almuerzo/, hidden: true })
  expect(await lunch()).toHaveLength(7)
  const first = () => lunch().then((b) => b[0].closest('li')!.textContent)
  const before = await first()
  await u.click((await lunch())[0])
  await waitFor(async () => expect(await first()).not.toBe(before))

  await u.click(screen.getByRole('button', { name: 'Compras' }))
  const list = () => within(screen.getByRole('region', { name: 'Lista de compras' }))
  await u.click(list().getByRole('checkbox', { name: 'Brócoli' }))
  await waitFor(() => expect(list().getByRole('checkbox', { name: 'Brócoli' })).toBeChecked())
  expect(list().getByRole('checkbox', { name: 'Pechuga de pollo' })).toBeInTheDocument()
  await u.click(screen.getAllByRole('checkbox', { name: 'Pechuga de pollo', hidden: true }).at(-1)!)
  await waitFor(() => expect(list().queryByRole('checkbox', { name: 'Pechuga de pollo' })).toBeNull())

  unmount()
  render(<App />)
  await u.click(await screen.findByRole('button', { name: 'Compras' }))
  await u.click(screen.getByRole('button', { name: 'La próxima' }))
  await waitFor(() => expect(list().getByRole('checkbox', { name: 'Brócoli' })).toBeChecked())
})
