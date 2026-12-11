import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { Toast, toast } from './Toast'

it('dos acciones seguidas del mismo tipo se deshacen juntas; otra distinta la reemplaza', async () => {
  const [a, b, c] = [vi.fn(), vi.fn(), vi.fn()]
  render(<Toast />)
  toast('Eliminado: Arroz', a, 'alimentos eliminados')
  toast('Eliminado: Pollo', b, 'alimentos eliminados')
  expect(await screen.findByText('2 alimentos eliminados')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
  expect([a, b].map((f) => f.mock.calls.length)).toEqual([1, 1])
  toast('Guardado', c)
  expect(await screen.findByText('Guardado')).toBeInTheDocument()
})
