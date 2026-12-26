import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
import App from '../App'
import { db, favorites } from '../data/db'
import { IDEA, listFavorites, logFavorite, saveFavorite, saveIdea } from '../data/favorites'
import { SEED_EXERCISES } from '../data/exercises'

beforeEach(async () => {
  cleanup()
  await Promise.all(db.tables.map((t) => t.clear()))
  await db.exercises.bulkAdd(SEED_EXERCISES)
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
})

it('el batido de ejemplo se guarda y luego se registra con un toque desde «+», y se puede deshacer', async () => {
  const u = userEvent.setup()
  window.location.hash = '#/nutricion/agregar?modo=buscar'
  render(<App />)
  await u.click(await screen.findByRole('button', { name: `Guardar ${IDEA.name} como favorita` }))
  expect(await screen.findByRole('button', { name: `Poner ${IDEA.name} en el plato` })).toBeInTheDocument()

  window.location.hash = '#/'
  await u.click(await screen.findByRole('button', { name: 'Registrar' }))
  const row = await screen.findByRole('button', { name: `Registrar ${IDEA.name} ahora` })
  await u.click(row)
  await u.click(row) // el segundo toque, con la hoja ya cerrada, no la repite
  const undo = await screen.findByRole('button', { name: 'Deshacer' })
  const items = await db.mealItems.toArray()
  expect(items).toHaveLength(4)
  expect(Math.round(items.reduce((a, i) => a + i.kcal!, 0))).toBe(533)
  await u.click(undo)
  await expect.poll(() => db.mealItems.count()).toBe(0)
})

it('una favorita usa los valores corregidos, conserva lo desconocido y no se duplica por el nombre', async () => {
  await saveIdea()
  const id = (await db.foods.filter((f) => f.name === 'Leche light').first())!.id
  await db.foods.update(id, { protein_g: 3, kcal: null, source: 'etiqueta' })
  const [fav] = await listFavorites()
  const milk = (await logFavorite(fav, new Date(2026, 11, 11, 8, 5))).find((i) => i.foodId === id)!
  expect(milk).toMatchObject({ mealType: 'desayuno', localDate: '2026-12-11', time: '08:05', kcal: null })
  expect(milk.protein_g).toBeCloseTo(3.09)

  const undo = await saveFavorite(` ${IDEA.name.toUpperCase()} `, fav.items.slice(0, 1))
  expect(await favorites.where('id').startsWith('fav:').count()).toBe(1)
  expect((await listFavorites())[0].items).toHaveLength(1)
  await undo()
  expect((await listFavorites())[0].items).toHaveLength(4)

  // Volver a guardar el ejemplo no repite sus alimentos ni borra la corrección.
  await saveIdea()
  expect(await db.foods.count()).toBe(4)
  expect((await db.foods.get(id))!.protein_g).toBe(3)
})

it('al añadir comida sale primero lo que se repite en esa comida; al buscar, una sola lista', async () => {
  const u = userEvent.setup()
  const v = { kcal: 100, protein_g: 5, carbs_g: 10, fat_g: 2 }
  await db.foods.bulkAdd(['Avena', 'Yuca'].map((name) => ({ ...v, id: name, name, source: 'personal' as const, createdAt: '' })))
  await db.mealItems.bulkAdd([1, 2].map((d) => ({ ...v, id: `m${d}`, foodId: 'Yuca', foodName: 'Yuca', grams: 150, localDate: `2026-12-0${d}`, mealType: 'cena' as const, createdAt: `2026-12-0${d}T20:00:00Z` })))
  window.location.hash = '#/nutricion/agregar?modo=buscar&comida=cena'
  render(<App />)
  const usual = await screen.findByRole('region', { name: 'Lo que sueles comer' })
  expect(within(usual).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Poner Yuca, 150 g, en el plato'])
  expect(screen.getAllByRole('button', { name: /^Poner Yuca/ })).toHaveLength(1)
  await u.type(screen.getByPlaceholderText('Buscar en mis alimentos'), 'a')
  expect(screen.queryByRole('region', { name: 'Lo que sueles comer' })).toBeNull()
  expect(screen.getAllByRole('button', { name: /^Poner .* en el plato$/ })).toHaveLength(2)
})

it('una comida ya registrada se guarda como favorita y al ponerla en el plato trae lo mismo', async () => {
  const u = userEvent.setup()
  const base = { localDate: '2026-12-10', mealType: 'almuerzo' as const, createdAt: '2026-12-10T13:00:00Z', protein_g: 30, carbs_g: 40, fat_g: null }
  await db.mealItems.bulkAdd([{ ...base, id: 'a', foodId: 'ia', foodName: 'Arroz con pollo', grams: 250, kcal: 400 }])
  window.location.hash = '#/nutricion?fecha=2026-12-10'
  render(<App />)
  await u.click(await screen.findByRole('button', { name: 'Guardar almuerzo como favorita' }))
  await u.type(screen.getByLabelText('Nombre de la favorita'), 'El de siempre{Enter}')
  expect(await screen.findByText('Favorita guardada: El de siempre')).toBeInTheDocument()

  window.location.hash = '#/nutricion/agregar?modo=buscar&comida=cena'
  await u.click(await screen.findByRole('button', { name: 'Poner El de siempre en el plato' }))
  const plate = screen.getByRole('region', { name: 'Tu plato' })
  expect(within(plate).getByLabelText('Gramos de Arroz con pollo')).toHaveValue('250')
  await u.click(within(plate).getByRole('button', { name: 'Guardar cena' }))
  await expect.poll(() => db.mealItems.where('localDate').above('2026-12-10').count()).toBe(1)
  const copy = (await db.mealItems.where('localDate').above('2026-12-10').first())!
  expect(copy).toMatchObject({ mealType: 'cena', grams: 250, fat_g: null })
  expect(copy.kcal).toBeCloseTo(400)
})
