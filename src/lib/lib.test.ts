import { afterEach, expect, it } from 'vitest'
import { bellDue } from './bell'
import { clock } from './clock'
import { applyTheme, getTheme, setTheme } from './theme'

afterEach(() => setTheme('auto'))

it('el aviso del descanso suena una vez y no llega tarde', () => {
  expect(bellDue(null, 1000, 0)).toBe(false)
  expect(bellDue(1000, 999, 0)).toBe(false)
  expect(bellDue(1000, 1000, 0)).toBe(true)
  expect(bellDue(1000, 1200, 1000)).toBe(false) // ya sonó
  expect(bellDue(1000, 60_000, 0)).toBe(false) // la app estaba dormida
})

it('el tema elegido se recuerda y «automático» vuelve a seguir al teléfono', () => {
  setTheme('oscuro')
  delete document.documentElement.dataset.tema
  applyTheme()
  expect(document.documentElement.dataset.tema).toBe('oscuro')
  setTheme('auto')
  expect(document.documentElement.dataset.tema).toBeUndefined()
  localStorage.setItem('sf-tema', 'rosa')
  expect(getTheme()).toBe('auto')
})

it('el reloj pasa a horas y no llega a «74:59»', () => {
  expect([clock(5), clock(125), clock(3599), clock(4499)]).toEqual(['0:05', '2:05', '59:59', '1:14:59'])
})
