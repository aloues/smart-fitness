import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import App from '../App'
import { db } from '../data/db'

it('volver: desde una pantalla abierta directamente va a su pestaña, y con cambios sin guardar pregunta', async () => {
  const u = userEvent.setup()
  localStorage.setItem('sf-onboarding', 'omitido')
  await db.goals.put({ validFrom: '2026-01-01', kcal: 2000, protein_g: 150, carbs_g: null, fat_g: null, water_ml: null })
  location.hash = '#/entrenar/rutina/nueva'
  render(<App />)
  await u.type(await screen.findByLabelText('Nombre de la rutina'), 'Mía')
  const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
  await u.click(screen.getByRole('button', { name: 'Volver' }))
  expect(ask).toHaveBeenCalledOnce()
  expect(screen.getByLabelText('Nombre de la rutina')).toHaveValue('Mía')
  ask.mockReturnValue(true)
  await u.click(screen.getByRole('button', { name: 'Volver' }))
  expect(await screen.findByRole('heading', { name: 'Entrenar' })).toBeInTheDocument()
})
