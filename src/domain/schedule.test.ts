import { describe, expect, it } from 'vitest'
import { conflicts, freeSlots, lanes, occursOn, toHHMM, toMin, weekday } from './schedule'

describe('agenda', () => {
  it('A1: gym 18:30–19:30 choca con reunión 18:00–19:00; alternativa respeta el buffer', () => {
    const reunion = { start: toMin('18:00'), end: toMin('19:00') }
    const gym = { start: toMin('18:30'), end: toMin('19:30') }
    expect([...conflicts([reunion, gym])]).toEqual([0, 1])
    const slots = freeSlots([reunion], { from: toMin('17:00'), to: toMin('22:00'), duration: 60, buffer: 15 })
    // 17:00–17:45 no alcanza 60 min; después del buffer: 19:15 y 20:15 (21:15 ya pasa de 22:00)
    expect(slots.map((s) => toHHMM(s.start))).toEqual(['19:15', '20:15'])
  })

  it('lo que se cruza va lado a lado y lo que no, a todo el ancho', () => {
    const at = (start: number, end: number) => ({ start, end })
    expect(lanes([at(0, 60), at(30, 90), at(60, 120), at(200, 260)])).toEqual([{ lane: 0, of: 2 }, { lane: 1, of: 2 }, { lane: 0, of: 2 }, { lane: 0, of: 1 }])
    expect(lanes([])).toEqual([])
  })

  it('sin hueco posible → lista vacía, nunca inventa', () => {
    expect(freeSlots([{ start: 0, end: 1440 }], { from: 360, to: 1320, duration: 60, buffer: 0 })).toEqual([])
  })

  it('no propone antes de notBefore', () => {
    const s = freeSlots([], { from: 360, to: 1320, duration: 30, buffer: 0, notBefore: toMin('10:07') })
    expect(toHHMM(s[0].start)).toBe('10:15')
  })

  it('recurrencia semanal con fecha de inicio y fin', () => {
    expect(weekday('2026-12-07')).toBe(0) // lunes
    const ev = { startDate: '2026-12-07', weekdays: [0, 2], until: '2026-12-20' }
    expect(occursOn(ev, '2026-12-09')).toBe(true) // miércoles
    expect(occursOn(ev, '2026-12-10')).toBe(false)
    expect(occursOn(ev, '2026-12-21')).toBe(false) // después de until
    expect(occursOn({ startDate: '2026-12-09', weekdays: [], until: null }, '2026-12-09')).toBe(true)
  })
})
