import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
import App from './App'
import { db } from './data/db'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  window.location.hash = '#/'
})

it('flujo: metas → crear alimento → registrar → Hoy muestra restante, y se puede deshacer al borrar', async () => {
  const u = userEvent.setup()
  render(<App />)

  expect(await screen.findByText(/Aún no tienes metas/)).toBeInTheDocument()

  await u.click(screen.getByRole('link', { name: 'Configurar metas' }))
  await u.type(screen.getByLabelText('Proteína (g)'), '140')
  await u.type(screen.getByLabelText('Energía (kcal)'), '2500')
  await u.click(screen.getByRole('button', { name: 'Guardar metas' }))
  expect(await screen.findByText('Metas guardadas.')).toBeInTheDocument()

  await u.click(screen.getByRole('link', { name: 'Hoy' }))
  await u.click(await screen.findByRole('link', { name: 'Añadir a Almuerzo' }))
  await u.click(await screen.findByRole('button', { name: 'Crear alimento' }))
  await u.type(screen.getByLabelText('Nombre'), 'Alimento ficticio')
  await u.type(screen.getByLabelText('Energía (kcal)'), '100')
  await u.type(screen.getByLabelText('Proteína (g)'), '70')
  await u.click(screen.getByRole('button', { name: 'Guardar alimento' }))

  // Entra al plato; se ve el efecto en la meta antes de guardar
  const qty = await screen.findByLabelText('Gramos de Alimento ficticio')
  await u.clear(qty)
  await u.type(qty, '150')
  expect(screen.getByText('te quedarían 2,350 kcal y 35 g de proteína')).toBeInTheDocument()
  await u.click(screen.getByRole('button', { name: 'Guardar almuerzo' }))

  // Vuelve a Hoy: 150 g → 150 kcal en la línea del día
  const dia = await screen.findByRole('list', { name: 'Tu día' })
  expect(await within(dia).findByText('150 kcal')).toBeInTheDocument()
  expect(within(dia).getByText('Alimento ficticio')).toBeInTheDocument()
  await u.click(screen.getByRole('link', { name: 'Nutrición' }))
  const almuerzo = await screen.findByRole('region', { name: 'Almuerzo' })
  expect(await within(almuerzo).findByText('150 g, 150 kcal')).toBeInTheDocument()

  await u.click(screen.getByRole('button', { name: 'Editar Alimento ficticio' }))
  await u.click(await screen.findByRole('button', { name: 'Borrar' }))
  expect(await screen.findByText(/Borrado: Alimento ficticio/)).toBeInTheDocument()
  await u.click(screen.getByRole('button', { name: 'Deshacer' }))
  expect(await screen.findByText('150 g, 150 kcal')).toBeInTheDocument()

  await u.click(screen.getByRole('link', { name: 'Hoy' }))
  const resumen = await screen.findByRole('region', { name: 'Resumen del día' })
  expect(await within(resumen).findByText('105')).toBeInTheDocument()
  expect(within(resumen).getByText('2,350')).toBeInTheDocument()
  expect(within(resumen).getByText('kcal te quedan')).toBeInTheDocument()
  // Carbs y grasas sin dato: se dice, no se cuenta como cero
  expect(within(resumen).getAllByText('sin dato')).toHaveLength(2)
  expect(within(resumen).getByText('1 registro no tiene carbohidratos, grasa: el total puede ser mayor.')).toBeInTheDocument()
})
