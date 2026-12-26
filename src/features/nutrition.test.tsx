import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
import App from '../App'
import { db } from '../data/db'
import { withBasics } from '../data/foodCatalog'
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
  await screen.findByText('Pollo crudo') // esperar a que termine la carga inicial
  await u.click(screen.getByRole('button', { name: 'Crear receta' }))
  await u.type(await screen.findByLabelText('Nombre'), 'Arroz con pollo')
  await u.selectOptions(screen.getByLabelText('Ingrediente 1'), 'pollo')
  await u.type(screen.getAllByLabelText('Gramos')[0], '600')
  await u.click(screen.getByRole('button', { name: 'Añadir ingrediente' }))
  await u.selectOptions(screen.getByLabelText('Ingrediente 2'), 'arroz')
  await u.type(screen.getAllByLabelText('Gramos')[1], '200')
  const porciones = screen.getByLabelText('Porciones')
  await u.clear(porciones)
  await u.type(porciones, '4')
  expect(screen.getAllByRole('status').map((x) => x.textContent)).toContainEqual(expect.stringContaining('Por porción (200 g): 200 kcal, 30 g de proteína'))
  await u.click(screen.getByRole('button', { name: 'Guardar receta' }))

  // Entra al plato con una porción, y − / + se mueven de porción en porción
  expect(await screen.findByLabelText('Gramos de Arroz con pollo')).toHaveValue('200')
  await u.click(screen.getByRole('button', { name: 'Más Arroz con pollo' }))
  expect(screen.getByLabelText('Gramos de Arroz con pollo')).toHaveValue('400')
  await u.click(screen.getByRole('button', { name: 'Menos Arroz con pollo' }))
  // Se puede sumar otro alimento antes de guardar, y quitarlo
  await u.click(screen.getByRole('button', { name: /Poner Arroz crudo, 50 g/ }))
  expect(screen.getByText('2 alimentos')).toBeInTheDocument()
  await u.click(screen.getByRole('button', { name: 'Quitar Arroz crudo' }))
  await u.click(screen.getByRole('button', { name: 'Guardar almuerzo' }))
  expect(await screen.findByText('200 g, 200 kcal')).toBeInTheDocument()

  // Editar cantidad: 200 g → 300 g reescala a 300 kcal
  await u.click(screen.getByRole('button', { name: 'Editar Arroz con pollo' }))
  const g = screen.getByLabelText('Arroz con pollo (g)')
  await u.clear(g)
  await u.type(g, '300')
  await u.click(screen.getByRole('button', { name: 'Guardar' }))
  expect(await screen.findByText('300 g, 300 kcal')).toBeInTheDocument()

  // Copiar el desayuno de ayer
  const desayuno = screen.getByRole('heading', { name: 'Desayuno' }).closest('section')!
  await u.click(within(desayuno).getByRole('button', { name: 'Copiar de ayer (1)' }))
  expect(await within(desayuno).findByText('50 g, 50 kcal')).toBeInTheDocument()
  expect(await db.mealItems.where('localDate').equals(today).count()).toBe(2)
})

it('se encuentra un alimento básico sin crearlo ni poner tildes, y el corregido manda', async () => {
  const u = userEvent.setup()
  window.location.hash = '#/nutricion/agregar?comida=cena&modo=buscar'
  render(<App />)
  await u.type(await screen.findByPlaceholderText('Buscar un alimento'), 'platano')
  await u.click(await screen.findByRole('button', { name: 'Poner Plátano de seda, 118 g, en el plato' }))
  await u.click(screen.getByRole('button', { name: /Plátano de seda/, expanded: false }))
  await u.click(screen.getByRole('button', { name: 'Corregir valores de Plátano de seda' }))
  const kcal = screen.getByLabelText('Energía (kcal)')
  await u.clear(kcal)
  await u.type(kcal, '100')
  await u.click(screen.getByRole('button', { name: 'Guardar cambios' }))
  await u.click(await screen.findByRole('button', { name: 'Guardar cena' }))
  expect(await screen.findByText('118 g, 118 kcal')).toBeInTheDocument()
  expect(await db.foods.get('cat-platano')).toMatchObject({ kcal: 100, source: 'personal' })
  expect(withBasics(await db.foods.toArray()).filter((f) => f.id === 'cat-platano')).toHaveLength(1)
})

it('tus alimentos: corregir una receta con un ingrediente borrado, y borrar con deshacer', async () => {
  const u = userEvent.setup()
  const item = (foodId: string, name: string, grams: number) => ({ foodId, name, grams })
  await db.foods.add({ ...food('guiso', 'Guiso', 75, 15), source: 'receta', servingG: 200, recipe: { items: [item('pollo', 'Pollo crudo', 300), item('zz', 'Salsa', 100)], yieldG: 400, servings: 2 } })
  window.location.hash = '#/nutricion/alimentos'
  render(<App />)
  await u.click(await screen.findByRole('button', { name: /^Guiso/ }))
  expect(screen.getByText(/Ya no tienes guardado: Salsa/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled()
  expect(screen.getByLabelText('Peso cocido (g)')).toHaveValue('') // era la suma de los ingredientes
  await u.click(screen.getByRole('button', { name: 'Quitar ingrediente 2' }))
  await u.click(screen.getByRole('button', { name: 'Guardar cambios' }))
  await expect.poll(async () => (await db.foods.get('guiso'))!.kcal).toBe(100)
  expect(await db.foods.get('guiso')).toMatchObject({ servingG: 150, recipe: { yieldG: 300, servings: 2 } })

  await u.click(await screen.findByRole('button', { name: /^Pollo crudo/ }))
  await u.click(screen.getByRole('button', { name: 'Borrar alimento' }))
  await expect.poll(() => db.foods.get('pollo')).toBeUndefined()
  await u.click(await screen.findByRole('button', { name: 'Deshacer' }))
  expect(await screen.findByRole('button', { name: /^Pollo crudo/ })).toBeInTheDocument()
})
