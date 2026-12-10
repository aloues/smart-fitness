import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
import App from '../App'
import { db } from '../data/db'
import { localDate, shiftDate } from '../lib/dates'

const food = (id: string, name: string, kcal: number, protein_g: number) => ({ id, name, kcal, protein_g, carbs_g: 0, fat_g: 0, source: 'personal' as const, createdAt: '' })

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  await db.foods.bulkAdd([food('pollo', 'Pollo crudo', 100, 20), food('arroz', 'Arroz crudo', 100, 0)])
})

it('receta en porciones (N6), editar cantidad y copiar de ayer', async () => {
  const u = userEvent.setup()
  const today = localDate()
  await db.mealItems.add({ id: 'y', localDate: shiftDate(today, -1), mealType: 'desayuno', foodId: 'arroz', foodName: 'Arroz crudo', grams: 50, kcal: 50, protein_g: 0, carbs_g: 0, fat_g: 0, createdAt: '' })
  window.location.hash = `#/nutricion/agregar?comida=almuerzo&fecha=${today}`
  render(<App />)

  // Receta: 600 g pollo + 200 g arroz = 800 kcal, 4 porciones → 200 kcal/porción
  await u.click(await screen.findByRole('button', { name: 'Crear receta' }))
  await u.type(screen.getByLabelText('Nombre'), 'Arroz con pollo')
  await u.selectOptions(screen.getByLabelText('Ingrediente 1'), 'pollo')
  await u.type(screen.getAllByLabelText('Gramos')[0], '600')
  await u.click(screen.getByRole('button', { name: 'Añadir ingrediente' }))
  await u.selectOptions(screen.getByLabelText('Ingrediente 2'), 'arroz')
  await u.type(screen.getAllByLabelText('Gramos')[1], '200')
  const porciones = screen.getByLabelText('Porciones')
  await u.clear(porciones)
  await u.type(porciones, '4')
  expect(screen.getByRole('status')).toHaveTextContent('Por porción (200 g): 200 kcal · Proteína 30 g')
  await u.click(screen.getByRole('button', { name: 'Guardar receta' }))

  // Se registra por porciones: 1 porción
  expect(await screen.findByLabelText('Porciones (1 = 200 g)')).toHaveValue('1')
  await u.click(screen.getByRole('button', { name: 'Guardar' }))
  expect(await screen.findByText(/200 kcal · P 30/)).toBeInTheDocument()

  // Editar cantidad: 200 g → 300 g reescala a 300 kcal
  await u.click(screen.getByRole('button', { name: 'Cambiar cantidad de Arroz con pollo' }))
  const g = screen.getByLabelText('Arroz con pollo (g)')
  await u.clear(g)
  await u.type(g, '300')
  await u.click(screen.getByRole('button', { name: 'OK' }))
  expect(await screen.findByText(/300 kcal · P 45/)).toBeInTheDocument()

  // Copiar el desayuno de ayer
  const desayuno = screen.getByRole('heading', { name: 'Desayuno' }).closest('section')!
  await u.click(within(desayuno).getByRole('button', { name: 'Copiar de ayer (1)' }))
  expect(await within(desayuno).findByText(/50 kcal/)).toBeInTheDocument()
  expect(await db.mealItems.where('localDate').equals(today).count()).toBe(2)
})

it('estimación de metas (N-02): calcula y copia al formulario sin guardar', async () => {
    const user = userEvent.setup()
    window.location.hash = '#/ajustes'
    render(<App />)
    const summary = await screen.findByText('¿No sabes qué meta poner?')
    await user.click(summary)
    const est = within(summary.closest('details')!)
    await user.type(est.getByLabelText('Peso (kg)'), '80')
    await user.type(est.getByLabelText('Estatura (cm)'), '180')
    await user.type(est.getByLabelText('Edad (años)'), '30')
    await user.selectOptions(est.getByLabelText('Actividad'), '1.55')
    expect(est.getByText('2,759 kcal')).toBeInTheDocument()
    await user.click(est.getByRole('button', { name: 'Usar en mis metas' }))
    expect(screen.getAllByLabelText('Energía (kcal)').at(-1)).toHaveValue('2759')
    expect(screen.getAllByLabelText('Proteína (g)').at(-1)).toHaveValue('112')
    expect(await db.goals.count()).toBe(0)
})
