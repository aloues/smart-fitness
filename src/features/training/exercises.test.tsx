import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
import App from '../../App'
import { db } from '../../data/db'
import { SEED_EXERCISES } from '../../data/exercises'
import { HOWTO } from '../../data/howto'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  await db.exercises.bulkAdd([...SEED_EXERCISES, { id: 'mio', name: 'Remo del parque', muscle: 'Espalda', equipment: 'Banda', incrementKg: 1, custom: true }])
})

it('cada ejercicio de la biblioteca tiene su dibujo y sus indicaciones, y no sobra ninguno', () => {
  const ids = SEED_EXERCISES.map((e) => e.id.slice(3)).sort()
  expect(Object.keys(HOWTO).sort()).toEqual(ids)
  expect(Object.keys(import.meta.glob('/public/ejercicios/*.webp')).map((f) => f.split('/').at(-1)!.slice(0, -5)).sort()).toEqual(ids)
})

it('la biblioteca se busca sin tildes, se filtra por músculo y equipo, y abre la ficha', async () => {
  const u = userEvent.setup()
  window.location.hash = '#/entrenar/ejercicios'
  render(<App />)
  await u.type(await screen.findByRole('searchbox', { name: 'Buscar ejercicio' }), 'jalon')
  expect(screen.getAllByRole('link', { name: /Jalón/ })).toHaveLength(3)
  expect(screen.queryByRole('link', { name: /Sentadilla/ })).not.toBeInTheDocument()

  // Por el nombre que se usa en el gimnasio, aunque la app lo llame de otra forma.
  await u.clear(screen.getByRole('searchbox'))
  await u.type(screen.getByRole('searchbox'), 'peck deck')
  expect(screen.getAllByRole('link', { name: /Aperturas en máquina/ })).toHaveLength(1)

  await u.clear(screen.getByRole('searchbox'))
  await u.selectOptions(screen.getByLabelText('Músculo'), 'Espalda')
  await u.selectOptions(screen.getByLabelText('Equipo'), 'Banda')
  expect(within(screen.getByRole('region', { name: 'Espalda' })).getAllByRole('link')).toHaveLength(1)

  // Uno propio no tiene dibujo ni indicaciones: la ficha no las inventa.
  await u.click(screen.getByRole('link', { name: /Remo del parque/ }))
  expect(await screen.findByRole('heading', { name: 'Remo del parque' })).toBeInTheDocument()
  expect(screen.queryByRole('region', { name: 'Cómo se hace' })).not.toBeInTheDocument()

  // Al volver sigue el mismo filtro.
  window.history.back()
  expect(await screen.findByLabelText('Equipo')).toHaveValue('Banda')

  window.location.hash = '#/entrenar/ejercicio/ex-press-banca'
  expect(await screen.findByRole('img', { name: /Dibujo de Press de banca/ })).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Cómo se hace' })).toBeInTheDocument()
  await u.click(screen.getByRole('button', { name: 'Ver las dos posiciones quietas' }))
  expect(screen.getByRole('button', { name: 'Ver el movimiento' })).toBeInTheDocument()
})

it('lo que no está se puede crear desde la búsqueda', async () => {
  const u = userEvent.setup()
  window.location.hash = '#/entrenar/ejercicios'
  render(<App />)
  await u.type(await screen.findByRole('searchbox', { name: 'Buscar ejercicio' }), 'Trineo')
  await u.click(screen.getByRole('button', { name: 'Crear «Trineo»' }))
  await u.click(within(screen.getByRole('heading', { name: 'Nuevo ejercicio' }).closest('form')!).getByRole('button', { name: 'Volver' }))
  expect(screen.getByRole('searchbox')).toHaveValue('Trineo') // cancelar no pierde lo buscado
  await u.click(screen.getByRole('button', { name: 'Crear «Trineo»' }))
  await u.selectOptions(screen.getByLabelText('Músculo principal'), 'Cuádriceps')
  await u.click(screen.getByRole('button', { name: 'Guardar ejercicio' }))
  expect(await screen.findByRole('heading', { name: 'Trineo' })).toBeInTheDocument()
  window.history.back()
  expect(await screen.findByRole('searchbox')).toHaveValue('Trineo')
})

it('al editar una rutina, mover un ejercicio abierto no lo cierra y lo guardado no lleva datos del borrador', async () => {
  const u = userEvent.setup()
  const item = { sets: 3, repMin: 8, repMax: 12, restSec: 180, targetRir: 2 }
  await db.routines.add({ id: 'r', name: 'Doble', updatedAt: '', items: [{ exerciseId: 'ex-sentadilla', ...item }, { exerciseId: 'ex-prensa', ...item }] })
  window.location.hash = '#/entrenar/rutina/r/editar'
  render(<App />)
  await u.click(await screen.findByText('Prensa de piernas'))
  await u.click(screen.getByRole('button', { name: 'Subir Prensa de piernas' }))
  expect(screen.getByText('Prensa de piernas').closest('details')).toHaveAttribute('open')
  await u.click(screen.getByRole('button', { name: 'Guardar rutina' }))
  await screen.findByRole('heading', { name: 'Entrenar' })
  expect((await db.routines.get('r'))!.items).toEqual([{ exerciseId: 'ex-prensa', ...item }, { exerciseId: 'ex-sentadilla', ...item }])
})
