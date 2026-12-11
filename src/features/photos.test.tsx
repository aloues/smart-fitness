import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import App from '../App'
import { db, exportAll } from '../data/db'

vi.mock('../lib/image', () => ({ shrinkPhoto: async () => new Uint8Array([1, 2, 3]) }))

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  // jsdom no acepta los bytes que devuelve fake-indexeddb; la imagen real se prueba en e2e/smoke.spec.ts.
  vi.stubGlobal('Blob', class {})
  URL.createObjectURL = () => 'blob:x'
  URL.revokeObjectURL = () => {}
  window.location.hash = '#/progreso/fotos'
})

it('la foto se queda en el dispositivo: ni a la bandeja de subida ni a la copia; borrar se deshace', async () => {
  const u = userEvent.setup()
  await db.photos.add({ id: 'p1', localDate: '2026-01-05', view: 'frente', jpeg: new Uint8Array([9]), createdAt: '' })
  render(<App />)
  expect(await screen.findByRole('img', { name: /^Foto: frente, .*5 de enero de 2026/ })).toBeInTheDocument()
  await u.upload(screen.getByLabelText('Elegir o tomar foto'), new File(['x'], 'a.jpg', { type: 'image/jpeg' }))
  expect(await screen.findByRole('img', { name: /^Después: frente/ })).toBeInTheDocument()
  expect(screen.getByRole('img', { name: /^Antes: frente, .*enero de 2026/ })).toBeInTheDocument()
  expect(await db.outbox.count()).toBe(0)
  expect(Object.keys(await exportAll())).not.toContain('photos')

  await u.click(screen.getByRole('button', { name: /^Eliminar la foto del .*enero/ }))
  await expect.poll(() => db.photos.count()).toBe(1)
  await u.click(await screen.findByRole('button', { name: 'Deshacer' }))
  await expect.poll(() => db.photos.get('p1')).toBeDefined()
})
