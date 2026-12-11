import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import type { Goal } from '../data/db'
import { sum } from '../domain/nutrition'
import { DayPlate } from './DayPlate'

const meal = (kcal: number | null) => ({ kcal, protein_g: 25, carbs_g: 0, fat_g: 0 })
const show = (kcals: (number | null)[], goal?: number) => render(<DayPlate totals={sum(kcals.map(meal))} count={kcals.length} goal={goal ? ({ kcal: goal } as Goal) : undefined} />)

it.each([
  ['todo conocido', [500], 2000, /1,500.*kcal te quedan/],
  ['falta alguna: lo que queda es un máximo', [500, null], 2000, /1,500.*kcal como mucho/],
  ['pasarse con datos incompletos', [500, null], 400, /100.*kcal de más, al menos/],
  ['sin meta y con datos incompletos', [500, null], undefined, /500.*kcal, al menos/],
  ['nada conocido no es cero', [null], 2000, /\?.*kcal sin dato/],
  ['un cero anotado sí es un cero', [0, null], undefined, /0.*kcal, al menos/],
])('el plato del día dice lo que sabe: %s', (_, kcals, goal, text) => {
  const { container } = show(kcals, goal)
  expect(container.querySelector('.aro')).toHaveTextContent(text)
})

it('sin energía conocida el aro queda vacío, aunque haya proteína', () => {
  const { container } = show([null])
  expect(container.querySelectorAll('.aro circle')).toHaveLength(1)
  expect(screen.getByText('25')).toBeInTheDocument()
})
