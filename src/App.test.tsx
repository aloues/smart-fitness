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
  await u.click(screen.getByRole('button', { name: 'Crear alimento nuevo' }))
  await u.type(screen.getByLabelText('Nombre'), 'Alimento ficticio')
  await u.type(screen.getByLabelText('Energía (kcal)'), '100')
  await u.type(screen.getByLabelText('Proteína (g)'), '70')
  await u.click(screen.getByRole('button', { name: 'Guardar alimento' }))

  const qty = await screen.findByLabelText('Cantidad (g)')
  await u.clear(qty)
  await u.type(qty, '150')
  await u.click(screen.getByRole('button', { name: 'Guardar' }))

  // Diario: 150 g → 150 kcal, 105 g proteína
  expect(await screen.findByText(/150 kcal · P 105/)).toBeInTheDocument()

  await u.click(screen.getByRole('button', { name: 'Eliminar Alimento ficticio' }))
  expect(await screen.findByText(/Eliminado: Alimento ficticio/)).toBeInTheDocument()
  await u.click(screen.getByRole('button', { name: 'Deshacer' }))
  expect(await screen.findByText(/150 kcal · P 105/)).toBeInTheDocument()

  await u.click(screen.getByRole('link', { name: 'Hoy' }))
  const resumen = await screen.findByRole('region', { name: 'Resumen del día' })
  expect(await within(resumen).findByText('35 g')).toBeInTheDocument()
  expect(within(resumen).getByText('Proteína restante')).toBeInTheDocument()
  expect(within(resumen).getByText('2,350')).toBeInTheDocument()
  expect(within(resumen).getByText('kcal restantes')).toBeInTheDocument()
  // Carbs y grasas sin dato: se dice, no se cuenta como cero
  expect(within(resumen).getByText('Carbohidratos · sin meta')).toBeInTheDocument()
  expect(within(resumen).getAllByText('1 registro sin este dato')).toHaveLength(2)
})
