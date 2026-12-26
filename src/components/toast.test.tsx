import { fireEvent, render, screen, waitFor } from '@testing-library/react'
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

it('el aviso se quita al tocarlo o deslizarlo hacia arriba, y un arrastre corto lo deja', async () => {
  render(<Toast />)
  const undo = vi.fn()
  const box = async (text: string) => (await screen.findByText(text)).parentElement!
  const drag = (el: Element, dy: number) => {
    const at = (clientY: number) => ({ pointerId: 1, isPrimary: true, clientY, bubbles: true })
    fireEvent.pointerDown(el, at(100))
    fireEvent.pointerMove(el, at(100 + dy))
    fireEvent.pointerUp(el, at(100 + dy))
    fireEvent.click(el) // el navegador lo lanza al soltar
  }
  toast('Tocar', undo)
  await userEvent.click(await box('Tocar'))
  await waitFor(() => expect(screen.queryByText('Tocar')).toBeNull())
  toast('Deslizar', undo)
  const el = await box('Deslizar')
  Object.defineProperty(el, 'offsetHeight', { value: 52 })
  drag(el, 30) // hacia abajo no se cierra
  expect(el).not.toHaveClass('fuera')
  drag(el, -40)
  await waitFor(() => expect(screen.queryByText('Deslizar')).toBeNull())
  expect(undo).not.toHaveBeenCalled()
})
