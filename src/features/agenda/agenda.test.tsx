import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import App from '../../App'
import { db } from '../../data/db'
import { SEED_EXERCISES } from '../../data/exercises'
import { weekday } from '../../domain/schedule'
import { localDate, shiftDate } from '../../lib/dates'

beforeEach(async () => {
  localStorage.removeItem('sf-agenda-vista')
  await Promise.all(db.tables.map((t) => t.clear()))
  await db.exercises.bulkAdd(SEED_EXERCISES)
  await db.routines.add({ id: 'r1', name: 'Pierna', items: [{ exerciseId: 'ex-sentadilla', sets: 1, repMin: 5, repMax: 8, restSec: 60, targetRir: null }], updatedAt: '' })
  window.location.hash = '#/agenda'
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})

it('evento semanal de gym → conflicto → posponer/omitir/deshacer → iniciar y terminar lo marca hecho', async () => {
  const u = userEvent.setup()
  const today = localDate()
  render(<App />)

  // Gym que se repite el día de hoy de la semana
  await u.click(await screen.findByRole('link', { name: /Nuevo evento/ }))
  await u.type(screen.getByLabelText('Título'), 'Gym pierna')
  await u.selectOptions(screen.getByLabelText('Rutina (opcional)'), 'r1')
  const [start, end] = [screen.getByLabelText('Inicio'), screen.getByLabelText('Fin')]
  // jsdom no soporta escribir en <input type="time">; se asigna el valor (en Chrome se prueba con Playwright)
  fireEvent.change(start, { target: { value: '23:00' } })
  fireEvent.change(end, { target: { value: '23:59' } })
  await u.click(screen.getByRole('checkbox', { name: ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'][weekday(today)] }))
  await u.click(screen.getByRole('button', { name: 'Guardar' }))

  // Evento que se cruza
  await db.events.add({ id: 'w', title: 'Reunión', type: 'trabajo', startDate: today, start: '23:30', end: '23:45', weekdays: [], until: null, routineId: null, mealType: null, overrides: {}, createdAt: '' })
  const day = await screen.findByRole('region', { name: 'Eventos del día' })
  const gym = () => within(day).findByRole('button', { name: /^Gym pierna/ })
  await within(day).findByRole('button', { name: /^Reunión/ })
  await u.click(await gym())
  expect(await screen.findByText('Se cruza con otro evento.')).toBeInTheDocument()

  // Omitir y deshacer desde el aviso
  await u.click(screen.getByRole('button', { name: 'Omitir' }))
  await within(day).findByRole('button', { name: /^Gym pierna.*omitido/ })
  await u.click(await screen.findByRole('button', { name: 'Deshacer' }))
  await waitFor(() => expect(within(day).queryByRole('button', { name: /omitido/ })).toBeNull())
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Omitir' })).toBeNull())

  // La semana siguiente también aparece (recurrencia)
  expect((await db.events.toArray()).find((e) => e.title === 'Gym pierna')?.weekdays).toEqual([weekday(today)])

  // Iniciar desde la agenda y terminar → hecho automático
  await u.click(await gym())
  await u.click(await screen.findByRole('button', { name: 'Iniciar' }))
  await u.type(await screen.findByLabelText('Peso serie 1 (kg)'), '60')
  await u.type(screen.getByLabelText('Repeticiones serie 1'), '5')
  await u.click(screen.getByRole('button', { name: 'Marcar serie 1 como hecha' }))
  await screen.findByRole('button', { name: 'Desmarcar serie 1' })
  await u.click(screen.getByRole('button', { name: 'Terminar sesión' }))
  await u.click(await screen.findByRole('link', { name: 'Agenda' }))
  await u.click(await screen.findByRole('button', { name: /^Gym pierna.*hecho/ }))
  expect(await screen.findByText('Marcado por una sesión terminada.')).toBeInTheDocument()

  // Hueco libre mañana a partir de las 06:00 (no hay nada planificado): se elige y se pone en el formulario
  window.location.hash = `#/agenda?fecha=${shiftDate(today, 1)}`
  await screen.findByText(/^Nada planificado este día/)
  await u.click(screen.getByRole('link', { name: 'Nuevo evento' }))
  await u.click(await screen.findByText('Buscar hueco libre'))
  await u.click(screen.getByRole('button', { name: 'Buscar' }))
  await u.click(await screen.findByRole('button', { name: '06:00–07:00' }))
  expect([screen.getByLabelText('Inicio'), screen.getByLabelText('Fin')].map((e) => (e as HTMLInputElement).value)).toEqual(['06:00', '07:00'])
  // Al mover el inicio, la duración se conserva; sin título, se guarda con el nombre del tipo
  fireEvent.change(screen.getByLabelText('Inicio'), { target: { value: '20:15' } })
  expect(screen.getByLabelText('Fin')).toHaveValue('21:15')
  await u.click(screen.getByRole('button', { name: 'Trabajo' }))
  await u.click(screen.getByRole('button', { name: 'Guardar' }))
  await waitFor(async () => expect(await db.events.toArray()).toContainEqual(expect.objectContaining({ title: 'Trabajo', start: '20:15', end: '21:15' })))
})

it('un evento suelto pospuesto se edita con la hora que se ve, y la hora nueva manda', async () => {
  const u = userEvent.setup()
  const today = localDate()
  await db.events.add({ id: 'c', title: 'Cita', type: 'otro', startDate: today, start: '18:00', end: '19:00', weekdays: [], until: null, routineId: null, mealType: null, overrides: {}, createdAt: '' })
  render(<App />)
  await u.click(await screen.findByRole('button', { name: /^Cita/ }))
  await u.click(await screen.findByRole('button', { name: 'Posponer Cita 30 minutos' }))
  await u.click(await screen.findByRole('button', { name: /^Cita.*18:30 a 19:30/ }))
  await u.click(await screen.findByRole('link', { name: 'Editar Cita' }))
  expect(await screen.findByLabelText('Inicio')).toHaveValue('18:30')
  fireEvent.change(screen.getByLabelText('Inicio'), { target: { value: '20:00' } })
  await u.click(screen.getByRole('button', { name: 'Guardar' }))
  expect(await screen.findByRole('button', { name: /^Cita.*20:00 a 21:00/ })).toBeInTheDocument()
})

it('importa un .ics: avisa lo nuevo, lo guarda una sola vez y un día entero no cruza con nada', async () => {
  const u = userEvent.setup()
  const today = localDate()
  const d = today.replace(/-/g, '')
  const file = () => new File([`BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:f1\nSUMMARY:Feriado\nDTSTART;VALUE=DATE:${d}\nEND:VEVENT\nBEGIN:VEVENT\nUID:f2\nSUMMARY:Dentista\nDTSTART:${d}T100000\nDTEND:${d}T110000\nEND:VEVENT\nEND:VCALENDAR`], 'c.ics', { type: 'text/calendar' })
  render(<App />)
  await u.click(await screen.findByRole('button', { name: 'Google Calendar y otros calendarios' }))
  await u.upload(await screen.findByLabelText('Elegir archivo .ics'), file())
  await screen.findByText('2 eventos nuevos.')
  expect(await db.events.count()).toBe(0)
  await u.click(screen.getByRole('button', { name: 'Añadir a mi agenda' }))
  const day = await screen.findByRole('region', { name: 'Eventos del día' })
  expect(await within(day).findByRole('button', { name: /^Feriado.*Todo el día/ })).toBeInTheDocument()
  await u.upload(screen.getByLabelText('Elegir archivo .ics'), file())
  expect(await screen.findByText('No hay eventos nuevos.')).toBeInTheDocument()
  expect(await db.events.count()).toBe(2)
})

it('reimportar con un día movido omite el original en la serie que ya estaba', async () => {
  const u = userEvent.setup()
  const serie = 'BEGIN:VEVENT\nUID:s\nSUMMARY:Clase\nDTSTART:20300107T090000\nDTEND:20300107T100000\nRRULE:FREQ=WEEKLY\nEND:VEVENT\n'
  const moved = 'BEGIN:VEVENT\nUID:s\nRECURRENCE-ID:20300114T090000\nSUMMARY:Clase movida\nDTSTART:20300115T090000\nDTEND:20300115T100000\nEND:VEVENT\n'
  const up = async (body: string) => {
    await u.upload(screen.getByLabelText('Elegir archivo .ics'), new File([`BEGIN:VCALENDAR\n${body}END:VCALENDAR`], 'c.ics'))
    await u.click(await screen.findByRole('button', { name: 'Añadir a mi agenda' }))
    await vi.waitFor(() => expect(screen.queryByRole('button', { name: 'Añadir a mi agenda' })).toBeNull())
  }
  render(<App />)
  await u.click(await screen.findByRole('button', { name: 'Google Calendar y otros calendarios' }))
  await screen.findByLabelText('Elegir archivo .ics')
  await up(serie)
  await up(serie + moved)
  const all = await db.events.toArray()
  expect(all).toHaveLength(2)
  expect(all.find((e) => e.title === 'Clase')!.overrides).toEqual({ '2030-01-14': { status: 'omitido' } })
  await u.click(screen.getByRole('button', { name: 'Deshacer' }))
  await vi.waitFor(async () => expect((await db.events.toArray()).map((e) => e.overrides)).toEqual([{}]))
})

it('vista de mes: semanas completas, eventos por día y cambio de mes sin saltarse los cortos', async () => {
  const u = userEvent.setup()
  await db.events.add({ id: 'g', title: 'Gym', type: 'gym', startDate: '2026-01-05', start: '18:00', end: '19:00', weekdays: [0], until: null, routineId: null, mealType: null, overrides: {}, createdAt: '' })
  window.location.hash = '#/agenda?fecha=2026-01-31'
  render(<App />)
  await u.click(await screen.findByRole('button', { name: 'Mes' }))
  const days = () => within(screen.getByRole('navigation', { name: 'Días del mes' })).getAllByRole('button')
  expect(days()).toHaveLength(35) // del lunes 29 de diciembre al domingo 1 de febrero
  expect(await screen.findByRole('button', { name: /12 de enero, 1 evento$/ })).toBeInTheDocument()
  await u.click(screen.getByRole('button', { name: 'Mes siguiente' }))
  expect(await screen.findByRole('heading', { name: /^Agenda, ?febrero$/i })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /28 de febrero/ })).toHaveAttribute('aria-current', 'date')
  await u.click(screen.getByRole('button', { name: /lunes, 9 de febrero/ }))
  expect(await within(await screen.findByRole('region', { name: 'Eventos del día' })).findByRole('button', { name: /^Gym/ })).toBeInTheDocument()
  await u.click(screen.getByRole('button', { name: 'Semana' }))
  expect(within(screen.getByRole('navigation', { name: 'Días de la semana' })).getAllByRole('button')).toHaveLength(7)
})
