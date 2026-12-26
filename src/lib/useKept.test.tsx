import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { useKept } from './useKept'

it('al volver muestra al instante lo último de esa consulta, nunca lo de otra, y luego se corrige', async () => {
  const seen: Record<string, (string | undefined)[]> = { a: [], b: [] }
  let v = 1
  function Show({ d }: { d: string }) {
    const r = useKept('prueba', async () => `${d}${v}`, [d])
    seen[d].push(r)
    return <p>{r ?? 'vacío'}</p>
  }
  const first = render(<Show d="a" />)
  await screen.findByText('a1')
  first.unmount()
  v = 2
  const back = render(<Show d="a" />)
  expect(screen.getByText('a1')).toBeInTheDocument() // sin pasar por vacío
  await screen.findByText('a2')
  back.unmount()
  render(<Show d="b" />)
  expect(screen.getByText('vacío')).toBeInTheDocument()
  await screen.findByText('b2')
})
