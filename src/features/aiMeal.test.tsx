import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'
import { analyzeMeal, handPhoto, readLabel, setAiConsent } from '../data/ai'
import { db } from '../data/db'
import { AddFood } from './AddFood'

vi.mock('../data/sync', async (o) => ({ ...(await o<object>()), cloud: {} }))
vi.mock('./useSession', () => ({ useSession: () => ({ user: { id: 'u' } }) }))
vi.mock('../lib/image', () => ({ compressPhoto: async () => ({ base64: 'x', mimeType: 'image/jpeg' }) }))
vi.mock('../data/ai', async (o) => ({ ...(await o<object>()), analyzeMeal: vi.fn(), readLabel: vi.fn() }))

const items = [
  { name: 'Arroz', grams: 150, kcal: 130, protein_g: 2.7, carbs_g: 28, fat_g: 0.3, confidence: 0.9 },
  { name: 'Salsa', grams: 20, kcal: null, protein_g: null, carbs_g: null, fat_g: null, confidence: 0.2 },
]
const open = () =>
  render(
    <MemoryRouter initialEntries={['/nutricion/agregar?modo=foto&comida=almuerzo&fecha=2026-12-01']}>
      <AddFood />
    </MemoryRouter>,
  )

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  vi.mocked(analyzeMeal).mockReset()
  URL.createObjectURL = () => 'blob:x'
  URL.revokeObjectURL = () => {}
  localStorage.removeItem('sf-consents')
})

it('la foto tomada antes espera el permiso, propone alimentos y no guarda nada hasta confirmar', async () => {
  const u = userEvent.setup()
  vi.mocked(analyzeMeal).mockResolvedValue(items)
  await db.foods.add({ id: 'a', name: 'arroz', kcal: 100, protein_g: 2, carbs_g: 20, fat_g: 0, source: 'personal', createdAt: '' })
  handPhoto(new File(['x'], 'plato.jpg', { type: 'image/jpeg' }))
  open()
  expect(await screen.findByText('Antes de usar la IA')).toBeInTheDocument()
  expect(analyzeMeal).not.toHaveBeenCalled()

  await u.click(screen.getByRole('button', { name: 'Acepto, usar IA' }))
  expect(await screen.findByLabelText('Gramos de arroz')).toHaveValue('150')
  expect(screen.getByText('150 kcal, con tus valores')).toBeInTheDocument() // 150 g × 100 kcal propios, no los 130 estimados
  expect(screen.getByText('kcal sin dato, poco seguro, revísalo')).toBeInTheDocument()
  expect(await db.mealItems.count()).toBe(0)

  await u.click(screen.getByRole('button', { name: 'Quitar Salsa' }))
  await u.click(screen.getByRole('button', { name: 'Guardar almuerzo' }))
  await vi.waitFor(async () => expect(await db.mealItems.toArray()).toMatchObject([{ foodId: 'a', grams: 150, kcal: 150, mealType: 'almuerzo', localDate: '2026-12-01' }]))
})

it('si la IA falla, lo dice y se puede reintentar con la misma foto', async () => {
  const u = userEvent.setup()
  setAiConsent('u', true)
  vi.mocked(analyzeMeal).mockRejectedValueOnce(new Error('La IA está saturada.')).mockResolvedValueOnce(items)
  handPhoto(new File(['x'], 'plato.jpg', { type: 'image/jpeg' }))
  open()
  expect(await screen.findByText('La IA está saturada.')).toBeInTheDocument()
  await u.click(screen.getByRole('button', { name: 'Reintentar con la misma foto' }))
  expect(await screen.findByLabelText('Gramos de Arroz')).toBeInTheDocument()
  expect(screen.queryByText('La IA está saturada.')).not.toBeInTheDocument()
})

it('lee una etiqueta por porción: pide permiso, llena el formulario y guarda por 100 g solo tras revisar', async () => {
  const u = userEvent.setup()
  vi.mocked(readLabel).mockResolvedValue({ name: 'Galletas', brand: 'Marca', base: 'porcion', servingG: null, values: { kcal: 140, protein_g: 2, sodium_mg: 90 } })
  render(
    <MemoryRouter initialEntries={['/nutricion/agregar?modo=buscar']}>
      <AddFood />
    </MemoryRouter>,
  )
  await u.click(await screen.findByRole('button', { name: 'Crear alimento' }))
  await u.click(screen.getByRole('button', { name: 'Leer la etiqueta con una foto' }))
  expect(readLabel).not.toHaveBeenCalled()
  await u.click(screen.getByRole('button', { name: 'Acepto, usar IA' }))
  await u.upload(screen.getByLabelText('Leer la etiqueta con una foto'), new File(['x'], 'e.jpg', { type: 'image/jpeg' }))
  expect(await screen.findByLabelText('Energía (kcal)')).toHaveValue('140')
  expect(screen.getByLabelText('Nombre')).toHaveValue('Galletas')
  expect(screen.getByLabelText('Grasas (g)')).toHaveValue('') // no estaba en la etiqueta: desconocido
  expect(screen.getByRole('button', { name: 'Guardar alimento' })).toBeDisabled() // falta el peso de la porción
  await u.type(screen.getByLabelText('Gramos de la porción'), '28')
  await u.click(screen.getByRole('button', { name: 'Guardar alimento' }))
  await vi.waitFor(async () => expect(await db.foods.toArray()).toMatchObject([{ name: 'Galletas', source: 'etiqueta', kcal: expect.closeTo(500), fat_g: null, servingG: 28 }]))
})
