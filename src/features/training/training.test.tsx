import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import App from '../../App'
import { db, notes, prefs } from '../../data/db'
import { defaultItem, endRest, finishSet, setPrefs, shiftRest, toggleRest } from '../../data/training'
import { SEED_EXERCISES } from '../../data/exercises'

beforeEach(async () => {
  cleanup() // sin globals de Vitest, la pantalla de la prueba anterior seguiría montada
  await Promise.all(db.tables.map((t) => t.clear()))
  await db.exercises.bulkAdd(SEED_EXERCISES)
  window.location.hash = '#/entrenar'
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  // jsdom no trae el <dialog> modal
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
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
  await u.click(await screen.findByRole('button', { name: /^Press de banca ?Barra/ }))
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
  await u.click(within(card).getByRole('link', { name: 'Ver ficha de Press de banca' }))
  expect(await screen.findByText('Máximo estimado')).toBeInTheDocument()
  expect(screen.getByText('1,500 kg movidos')).toBeInTheDocument()
})

it('el descanso elegido en Ajustes se usa en los ejercicios nuevos', async () => {
  expect((await defaultItem()).restSec).toBe(180)
  await prefs.put({ id: 'prefs', restSec: 120 })
  expect((await defaultItem()).restSec).toBe(120)
})

it('quitar más tiempo del que queda termina el descanso, en marcha o en pausa', async () => {
  const base = { id: 's1', routineId: null, name: 'x', localDate: '2026-12-01', startedAt: '2026-12-01', endedAt: null, status: 'activa' as const, items: [] }
  await db.sessions.add({ ...base, restEndAt: 20_000 })
  await shiftRest('s1', -30_000, 0)
  expect((await db.sessions.get('s1'))!.restEndAt).toBeNull()
  await db.sessions.update('s1', { restPausedMs: 20_000 })
  await shiftRest('s1', 30_000)
  expect((await db.sessions.get('s1'))!.restPausedMs).toBe(50_000)
  await shiftRest('s1', -60_000)
  expect((await db.sessions.get('s1'))!.restPausedMs).toBeNull()
})

it('el descanso nunca pisa las series ni pierde toques seguidos', async () => {
  const item = { exerciseId: 'e', name: 'x', sets: 1, repMin: 1, repMax: 1, restSec: 60, targetRir: null, incrementKg: 1, workSets: [{ type: 'efectiva' as const, weightKg: 45, reps: 5, rir: null, completedAt: null }] }
  await db.sessions.add({ id: 's1', routineId: null, name: 'x', localDate: '2026-12-01', startedAt: '2026-12-01', endedAt: null, status: 'activa', items: [item], restEndAt: 100_000 })
  await Promise.all([shiftRest('s1', 30_000, 0), shiftRest('s1', 30_000, 0)])
  expect((await db.sessions.get('s1'))!.restEndAt).toBe(160_000)
  // Vence (o se salta) el descanso anterior cuando ya empezó otro: el nuevo sigue
  await endRest('s1', 100_000)
  expect((await db.sessions.get('s1'))!.restEndAt).toBe(160_000)
  await toggleRest('s1', 60_000)
  expect((await db.sessions.get('s1'))!).toMatchObject({ restEndAt: null, restPausedMs: 100_000 })
  await endRest('s1')
  expect((await db.sessions.get('s1'))!).toMatchObject({ restEndAt: null, restPausedMs: null, items: [{ workSets: [{ weightKg: 45 }] }] })
})

it('el botón grande usa lo que se está escribiendo y no acepta repeticiones con decimales', async () => {
  const u = userEvent.setup()
  const item = { exerciseId: 'ex-press-banca', name: 'Press de banca', sets: 1, repMin: 5, repMax: 8, restSec: 60, targetRir: null, incrementKg: 2.5, workSets: [{ type: 'efectiva' as const, weightKg: 40, reps: 8, rir: null, completedAt: null }] }
  await db.sessions.add({ id: 's1', routineId: null, name: 'x', localDate: '2026-12-01', startedAt: new Date().toISOString(), endedAt: null, status: 'activa', items: [item], restEndAt: null })
  window.location.hash = '#/entrenar/sesion'
  render(<App />)
  const reps = await screen.findByLabelText('Repeticiones serie 1')
  await u.clear(reps)
  await u.type(reps, '8,5')
  await u.click(screen.getByRole('button', { name: /^Serie 1 hecha/ }))
  expect((await db.sessions.get('s1'))!.items[0].workSets[0].completedAt).toBeNull()
  expect(reps).toHaveFocus()
  await u.clear(reps)
  await u.type(reps, '7')
  await u.click(screen.getByRole('button', { name: /^Serie 1 hecha/ }))
  await waitFor(async () => expect((await db.sessions.get('s1'))!.items[0].workSets[0]).toMatchObject({ reps: 7, completedAt: expect.any(String) }))
})

it('superserie: alterna sin descanso, descansa al cerrar la ronda y cada barra recuerda su peso', async () => {
  const u = userEvent.setup()
  const set = { type: 'efectiva' as const, weightKg: 40, reps: 8, rir: null, completedAt: null }
  const item = (exerciseId: string, name: string) => ({ exerciseId, name, sets: 2, repMin: 5, repMax: 8, restSec: 60, targetRir: null, incrementKg: 2.5, workSets: [set, set] })
  await prefs.put({ id: 'prefs', restSec: 120 })
  await db.sessions.add({ id: 's1', routineId: null, name: 'x', localDate: '2026-12-01', startedAt: new Date().toISOString(), endedAt: null, status: 'activa', items: [item('ex-press-banca', 'Press de banca'), item('ex-remo-barra', 'Remo con barra')], restEndAt: null })
  window.location.hash = '#/entrenar/sesion'
  render(<App />)
  await u.click(await screen.findByRole('button', { name: 'Remo con barra' }))
  await u.click(screen.getByRole('button', { name: 'Opciones de Remo con barra' }))
  await u.selectOptions(await screen.findByLabelText('Peso de la barra'), '10')
  expect(await screen.findByText(/15 kg por lado, barra de 10 kg/)).toBeInTheDocument()
  expect(await prefs.get('prefs')).toMatchObject({ restSec: 120, barKg: { 'ex-remo-barra': 10 } })
  await u.click(screen.getByRole('button', { name: 'Superserie con Press de banca' }))
  expect(await screen.findByText('Superserie con Press de banca.')).toBeInTheDocument()

  await u.click(screen.getByRole('button', { name: 'Press de banca' }))
  await u.click(await screen.findByRole('button', { name: 'Marcar serie 1 como hecha' }))
  expect(await screen.findByRole('region', { name: 'Remo con barra' })).toBeInTheDocument()
  expect((await db.sessions.get('s1'))!.restEndAt).toBeNull()
  await u.click(screen.getByRole('button', { name: 'Marcar serie 1 como hecha' }))
  expect(await screen.findByRole('region', { name: 'Press de banca' })).toBeInTheDocument()
  expect((await db.sessions.get('s1'))!.restEndAt).toBeGreaterThan(Date.now())
})

it('un doble toque no repite la serie y dos pestañas no se pisan el peso de la barra', async () => {
  const set = { type: 'efectiva' as const, weightKg: 40, reps: 8, rir: null, completedAt: null }
  const item = { exerciseId: 'e', name: 'x', sets: 2, repMin: 1, repMax: 1, restSec: 60, targetRir: null, incrementKg: 1, workSets: [set, set] }
  await db.sessions.add({ id: 's1', routineId: null, name: 'x', localDate: '2026-12-01', startedAt: '2026-12-01', endedAt: null, status: 'activa', items: [item], restEndAt: null })
  await Promise.all([finishSet('s1', () => 0, 0, {}, 1000), finishSet('s1', () => 0, 0, {}, 5000)])
  expect((await db.sessions.get('s1'))!.restEndAt).toBe(61_000)
  await db.sessions.update('s1', { status: 'terminada', restEndAt: null })
  await finishSet('s1', () => 0, 1, {}, 9000) // otra pestaña ya la cerró
  expect((await db.sessions.get('s1'))!).toMatchObject({ restEndAt: null, items: [{ workSets: [{}, { completedAt: null }] }] })
  await Promise.all([setPrefs((p) => ({ barKg: { ...p.barKg, a: 10 } })), setPrefs((p) => ({ barKg: { ...p.barKg, b: 15 } }))])
  expect((await prefs.get('prefs'))!.barKg).toEqual({ a: 10, b: 15 })
})

it('la ficha muestra el avance y la nota, y la nota aparece al entrenar', async () => {
  const u = userEvent.setup()
  const item = (kg: number, done: string | null) => ({ exerciseId: 'ex-press-banca', name: 'Press de banca', sets: 1, repMin: 5, repMax: 8, restSec: 60, targetRir: null, incrementKg: 2.5, workSets: [{ type: 'efectiva' as const, weightKg: kg, reps: 5, rir: null, completedAt: done }] })
  const base = { routineId: null, name: 'x', restEndAt: null }
  await db.sessions.bulkAdd([
    { ...base, id: 'a', localDate: '2026-12-01', startedAt: '2026-12-01T10:00:00Z', endedAt: '2026-12-01T11:00:00Z', status: 'terminada', items: [item(60, 'x')] },
    { ...base, id: 'b', localDate: '2026-12-04', startedAt: '2026-12-04T10:00:00Z', endedAt: '2026-12-04T11:00:00Z', status: 'terminada', items: [item(65, 'x')] },
    { ...base, id: 'c', localDate: '2026-12-08', startedAt: new Date().toISOString(), endedAt: null, status: 'activa', items: [item(65, null)] },
  ])
  window.location.hash = '#/entrenar/ejercicio/ex-press-banca'
  const first = render(<App />)
  expect(await screen.findByRole('img', { name: 'Peso: 2 registros, último 65 kg' })).toBeInTheDocument()
  await u.click(screen.getByRole('button', { name: 'Kilos movidos' }))
  expect(screen.getByRole('img', { name: 'Kilos movidos: 2 registros, último 325 kg' })).toBeInTheDocument()
  await u.type(screen.getByLabelText('Tu nota'), 'asiento en 4')
  // Sin salir del campo: se guarda al escribir
  await waitFor(async () => expect(await notes.get('nota:ex-press-banca')).toMatchObject({ text: 'asiento en 4' }))
  first.unmount()
  window.location.hash = '#/entrenar/sesion'
  render(<App />)
  expect(await screen.findByText('asiento en 4', { selector: '.nota' })).toBeInTheDocument()
})
