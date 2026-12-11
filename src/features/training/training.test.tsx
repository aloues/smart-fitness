import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import App from '../../App'
import { db, prefs } from '../../data/db'
import { defaultItem, shiftRest } from '../../data/training'
import { SEED_EXERCISES } from '../../data/exercises'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  await db.exercises.bulkAdd(SEED_EXERCISES)
  window.location.hash = '#/entrenar'
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})

async function logSet(u: ReturnType<typeof userEvent.setup>, n: number, kg: string, reps: string) {
  const w = screen.getByLabelText(`Peso serie ${n} (kg)`)
  await u.clear(w)
  await u.type(w, kg)
  const r = screen.getByLabelText(`Repeticiones serie ${n}`)
  await u.clear(r)
  await u.type(r, reps)
  await u.click(screen.getByRole('button', { name: `Marcar serie ${n} como hecha` }))
  await screen.findByRole('button', { name: `Desmarcar serie ${n}` })
}

it('rutina → sesión que sobrevive al cierre → historial → la siguiente sesión recuerda el peso', async () => {
  const u = userEvent.setup()
  const first = render(<App />)

  await u.click(await screen.findByRole('link', { name: /Nueva rutina/ }))
  await u.type(screen.getByLabelText('Nombre de la rutina'), 'Push')
  await u.click(screen.getByRole('button', { name: 'Añadir ejercicio' }))
  await u.click(await screen.findByRole('button', { name: /Press de banca/ }))
  await u.click(screen.getByRole('button', { name: 'Guardar rutina' }))

  await u.click(await screen.findByRole('button', { name: 'Iniciar Push' }))
  expect(await screen.findByText(/Primera vez con este ejercicio/)).toBeInTheDocument()

  await logSet(u, 1, '50', '10')
  const rest = await screen.findByRole('timer', { name: 'Descanso' })
  expect(rest).toHaveTextContent(/Descanso (3:00|2:59)/)
  // La reserva se pregunta sobre la serie recién hecha
  await u.click(within(rest).getByRole('button', { name: '2' }))
  expect(await screen.findByRole('button', { name: 'Cambiar reserva de serie 1: 2' })).toBeInTheDocument()

  // Pausar conserva lo que falta; −30 y +30 también valen en pausa; reanudar sigue desde ahí
  await u.click(screen.getByRole('button', { name: 'Pausar descanso' }))
  const frozen = (await db.sessions.toCollection().first())!
  expect(frozen.restEndAt).toBeNull()
  await u.click(await screen.findByRole('button', { name: 'Reanudar descanso' }))
  await screen.findByRole('button', { name: 'Pausar descanso' })
  await u.click(screen.getByRole('button', { name: 'Quitar 30 segundos' }))
  await waitFor(() => expect(screen.getByRole('timer', { name: 'Descanso' })).toHaveTextContent(/Descanso 2:(30|29|28|27)/))
  await u.click(screen.getByRole('button', { name: 'Saltar' }))

  // Cerrar y reabrir la app: la sesión y la serie siguen ahí
  first.unmount()
  window.location.hash = '#/entrenar'
  render(<App />)
  await u.click(await screen.findByRole('link', { name: 'Continuar' }))
  expect(await screen.findByRole('button', { name: 'Desmarcar serie 1' })).toBeInTheDocument()
  expect(screen.getByLabelText('Peso serie 1 (kg)')).toHaveValue('50')

  // Las series siguientes quedaron precargadas: marcar = 1 toque
  expect(screen.getByLabelText('Peso serie 2 (kg)')).toHaveValue('50')
  expect(screen.getByLabelText('Repeticiones serie 3')).toHaveValue('10')
  await u.click(screen.getByRole('button', { name: 'Marcar serie 2 como hecha' }))
  await logSet(u, 3, '50', '10')
  await u.click(screen.getByRole('button', { name: 'Terminar sesión' }))

  // G1: 3×10×50 = 1,500 kg en el resumen y en el historial
  expect(await screen.findByText('1,500')).toBeInTheDocument()
  await u.click(screen.getByRole('link', { name: 'Listo' }))
  expect(await screen.findByText(/3 series, 1,500 kg/)).toBeInTheDocument()

  // Siguiente sesión: peso precargado, sin sugerencia porque faltó RIR en dos series (G4)
  await u.click(screen.getByRole('button', { name: 'Iniciar Push' }))
  const card = await screen.findByRole('region', { name: 'Press de banca' })
  expect(await within(card).findByText(/Última vez: 50 kg × 10, 50 kg × 10, 50 kg × 10/)).toBeInTheDocument()
  expect(within(card).getByLabelText('Peso serie 1 (kg)')).toHaveValue('50')
  expect(within(card).queryByText(/Sugerencia/)).not.toBeInTheDocument()

  // Historial del ejercicio
  await u.click(within(card).getByRole('link', { name: 'Press de banca' }))
  expect(await screen.findByText('Mejor e1RM (estimado)')).toBeInTheDocument()
  expect(screen.getByRole('cell', { name: '1,500 kg' })).toBeInTheDocument()
})

it('el descanso elegido en Ajustes se usa en los ejercicios nuevos', async () => {
  expect((await defaultItem()).restSec).toBe(180)
  await prefs.put({ id: 'prefs', restSec: 120 })
  expect((await defaultItem()).restSec).toBe(120)
})

it('quitar más tiempo del que queda termina el descanso, en marcha o en pausa', async () => {
  const base = { id: 's1', routineId: null, name: 'x', localDate: '2026-12-01', startedAt: '2026-12-01', endedAt: null, status: 'activa' as const, items: [] }
  await db.sessions.add({ ...base, restEndAt: 20_000 })
  await shiftRest({ ...base, restEndAt: 20_000 }, -30_000, 0)
  expect((await db.sessions.get('s1'))!.restEndAt).toBeNull()
  await shiftRest({ ...base, restEndAt: null, restPausedMs: 20_000 }, 30_000)
  expect((await db.sessions.get('s1'))!.restPausedMs).toBe(50_000)
  await shiftRest({ ...base, restEndAt: null, restPausedMs: 20_000 }, -30_000)
  expect((await db.sessions.get('s1'))!.restPausedMs).toBeNull()
})
