import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'
import type { CalendarEvent } from '../data/db'
import type { Entry } from '../domain/day'
import { DayLine } from './DayLine'

it('el entreno que ya está en la tarjeta no repite su botón, salvo que haya empezado: ahí se puede decir «ya lo hice»', () => {
  const ev = { id: 'g', title: 'Pechito', type: 'gym', routineId: null, mealType: null } as unknown as CalendarEvent
  const gym = { kind: 'evento', key: 'g', at: 1110, time: '18:30', end: '19:30', occ: { ev, date: '2027-01-04', start: '18:30', end: '19:30', status: 'planificado' } } as unknown as Entry
  const now = (at: number): Entry => ({ kind: 'ahora', key: 'ahora', at, time: '' })
  const show = (line: Entry[]) => <MemoryRouter><DayLine date="2027-01-04" line={line} canStart card="g" idea={null} /></MemoryRouter>
  const { rerender } = render(show([now(600), gym]))
  expect(screen.getByRole('link', { name: 'Pechito' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Empezar Pechito' })).toBeNull()
  rerender(show([gym, now(1120)]))
  expect(screen.getByRole('link', { name: 'Anotar Pechito, ya lo hice' })).toBeInTheDocument()
})
