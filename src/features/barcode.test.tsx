import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../App'
import { db } from '../data/db'

const CODE = '3017620422003'
const reply = (status: number, body: unknown = {}) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })))

beforeEach(async () => {
  cleanup()
  await Promise.all(db.tables.map((t) => t.clear()))
  await db.profile.add({ id: 'me' } as never)
  window.location.hash = '#/nutricion/agregar?modo=codigo&comida=snack'
})
afterEach(() => void vi.unstubAllGlobals())

const search = async (u: ReturnType<typeof userEvent.setup>, code = CODE) => {
  await u.type(await screen.findByLabelText('O escribe los números'), code)
  await u.click(screen.getByRole('button', { name: 'Buscar producto' }))
}

it('trae el producto, se revisa antes de guardar y la segunda vez no pregunta a internet', async () => {
  const u = userEvent.setup()
  reply(200, { product: { product_name: 'Crema de cacao', brands: 'Marca', serving_quantity: 15, nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9, sodium_100g: 0.04 } } })
  render(<App />)
  await search(u)
  expect(await screen.findByRole('heading', { name: 'Revisa el producto' })).toBeInTheDocument()
  expect(await db.foods.count()).toBe(0)
  await u.click(screen.getByRole('button', { name: 'Por porción' }))
  expect(screen.getByLabelText('Energía (kcal)')).toHaveValue('80.85')
  await u.click(screen.getByRole('button', { name: 'Guardar alimento' }))
  expect(await screen.findByLabelText('Gramos de Crema de cacao (Marca)')).toHaveValue('15')
  const [saved] = await db.foods.toArray()
  expect(saved).toMatchObject({ barcode: CODE, source: 'openfoodfacts', kcal: 539, sodium_mg: 40 })
  expect(saved.fiber_g).toBeUndefined()

  await search(u)
  // El mismo producto suma otra porción a su fila, y la cámara queda lista para otro
  await vi.waitFor(() => expect(screen.getByLabelText('Gramos de Crema de cacao (Marca)')).toHaveValue('30'))
  expect(screen.getByLabelText('O escribe los números')).toBeInTheDocument()
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('si no está en la base se copia la etiqueta por porción; un código mal escrito no se busca', async () => {
  const u = userEvent.setup()
  reply(404)
  render(<App />)
  await search(u, '3017620422004')
  expect(await screen.findByText(/Ese código no es válido/)).toBeInTheDocument()
  expect(fetch).not.toHaveBeenCalled()
  await u.clear(screen.getByLabelText('O escribe los números'))
  await search(u)
  await u.click(await screen.findByRole('button', { name: 'Copiar etiqueta' }))
  await u.type(screen.getByLabelText('Nombre'), 'Galleta')
  await u.click(screen.getByRole('button', { name: 'Por porción' }))
  await u.type(screen.getByLabelText('Gramos de la porción'), '40')
  await u.type(screen.getByLabelText('Energía (kcal)'), '180')
  await u.type(screen.getByLabelText('Sodio (mg)'), '100')
  await u.click(screen.getByRole('button', { name: 'Guardar alimento' }))
  await screen.findByLabelText('Gramos de Galleta')
  expect((await db.foods.toArray())[0]).toMatchObject({ kcal: 450, sodium_mg: 250, protein_g: null, servingG: 40, source: 'etiqueta', barcode: CODE })

  // Un dato mal copiado se corrige desde el plato
  await u.click(screen.getByRole('button', { name: 'Corregir valores de Galleta' }))
  const kcal = screen.getByLabelText('Energía (kcal)')
  // Cambiar de base convierte lo que se ve, no reinterpreta los números
  await u.click(screen.getByRole('button', { name: 'Por porción' }))
  expect(kcal).toHaveValue('180')
  await u.click(screen.getByRole('button', { name: 'Por 100 g' }))
  expect(kcal).toHaveValue('450')
  await u.clear(kcal)
  await u.type(kcal, '400')
  await u.click(screen.getByRole('button', { name: 'Por porción' }))
  expect(kcal).toHaveValue('160')
  await u.click(screen.getByRole('button', { name: 'Por 100 g' }))
  await u.clear(kcal)
  await u.type(kcal, '400')
  await u.click(screen.getByRole('button', { name: 'Guardar cambios' }))
  expect((await screen.findAllByText(/^160 kcal/)).length).toBeGreaterThan(0)
})
