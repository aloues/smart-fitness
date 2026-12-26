import Dexie from 'dexie'
import { beforeEach, expect, it, vi } from 'vitest'
import { createDb, db, pendingEntries } from './db'
import { applyRemote, cloud, pendingCount, upload } from './sync'

beforeEach(async () => {
  localStorage.clear()
  await db.delete()
  await db.open()
})

const outbox = async () => Object.fromEntries((await pendingEntries().toArray()).map(({ key, version }) => [key, version]))

const food = { id: 'f1', name: 'Pollo', kcal: 120, protein_g: 22, carbs_g: 0, fat_g: 3, source: 'personal' as const, createdAt: '' }

it('sin nube configurada en pruebas', () => expect(cloud).toBeNull())

it('cada cambio local queda pendiente de subir; la biblioteca base no', async () => {
  await db.foods.add(food)
  await db.foods.update('f1', { kcal: 121 })
  await db.goals.put({ validFrom: '2026-01-01', kcal: 2000, protein_g: null, carbs_g: null, fat_g: null, water_ml: null })
  await db.exercises.add({ id: 'base', name: 'X', muscle: 'Pecho', equipment: 'Barra', incrementKg: 2.5, custom: false })
  await db.exercises.update('base', { name: 'Base' })
  await db.exercises.delete('base')
  await db.mealItems.add({ id: 'm1', localDate: '2026-01-01', mealType: 'cena', foodId: 'f1', foodName: 'Pollo', grams: 100, kcal: 120, protein_g: 22, carbs_g: 0, fat_g: 3, createdAt: '' })
  await db.mealItems.delete('m1')
  const o = (await outbox())
  expect(Object.keys(o).sort()).toEqual(['foods|f1', 'goals|2026-01-01', 'mealItems|m1'])
  expect(o['foods|f1']).toMatch(/^u:/)
  expect(o['mealItems|m1']).toMatch(/^d:/) // el borrado queda marcado como tal
})

it('cada edición recibe una versión nueva (otra pestaña no la confunde con la que ya subió)', async () => {
  await db.foods.add(food)
  const v1 = (await outbox())['foods|f1']
  await db.foods.update('f1', { kcal: 121 })
  expect((await outbox())['foods|f1']).not.toBe(v1)
})

it('una fila descargada cuyo id no coincide se ignora sin bloquear las demás', async () => {
  await applyRemote([
    { tbl: 'foods', id: 'x', data: { ...food, id: 'otro' } },
    { tbl: 'foods', id: 'ok', data: { ...food, id: 'ok' } },
  ])
  expect(await db.foods.get('otro')).toBeUndefined()
  expect(await db.foods.get('ok')).toBeDefined()
})

it('una edición local hecha mientras se aplica una descarga sí queda pendiente', async () => {
  await Promise.all([applyRemote([{ tbl: 'foods', id: 'r1', data: { ...food, id: 'r1' } }]), db.foods.add({ ...food, id: 'local' })])
  expect((await outbox())).toHaveProperty(['foods|local'])
  expect((await outbox())).not.toHaveProperty(['foods|r1'])
})

it('lo descargado se aplica sin volver a subirse, y no pisa cambios locales pendientes', async () => {
  await applyRemote([
    { tbl: 'foods', id: 'r1', data: { ...food, id: 'r1', name: 'Arroz' } },
    { tbl: 'foods', id: 'r2', data: null },
  ])
  expect((await db.foods.get('r1'))?.name).toBe('Arroz')
  expect(await pendingCount()).toBe(0)

  await db.foods.add(food) // cambio local pendiente
  await applyRemote([{ tbl: 'foods', id: 'f1', data: { ...food, name: 'Versión vieja de otro equipo' } }])
  expect((await db.foods.get('f1'))?.name).toBe('Pollo')

  await db.foods.put({ ...food, id: 'r2' })
  await db.outbox.delete('foods|r2')
  await applyRemote([{ tbl: 'foods', id: 'r2', data: null }]) // borrado en otro equipo
  expect(await db.foods.get('r2')).toBeUndefined()
})

it('un aborto revierte la edición y su anotación incluso en una transacción anidada', async () => {
  await db.foods.add(food)
  const previous = await outbox()
  let aborted = false
  await expect(db.transaction('rw', db.foods, async () => {
    await db.transaction('rw', db.foods, () => db.foods.update('f1', { kcal: 121 }))
    await db.foods.add({ ...food, id: 'f2' })
    Dexie.currentTransaction.abort()
    aborted = true
  })).rejects.toThrow()
  expect(aborted).toBe(true)
  expect(await db.foods.toArray()).toEqual([food])
  expect(await outbox()).toEqual(previous)
})

it('importa una sola vez desde localStorage y conserva versiones nuevas', async () => {
  await db.foods.add(food)
  const before = await outbox()
  const legacy = JSON.stringify({ 'foods|f1': 'u:anterior', 'mealItems|m1': 123, 'waterLogs|w1': 'd:anterior' })
  localStorage.setItem('sf-outbox', legacy)
  db.close()
  await db.open()
  expect(await outbox()).toEqual({ ...before, 'mealItems|m1': 123, 'waterLogs|w1': 'd:anterior' })
  expect(await pendingCount()).toBe(3)
  expect(localStorage.getItem('sf-outbox')).toBeNull()

  await db.outbox.delete('mealItems|m1')
  localStorage.setItem('sf-outbox', legacy)
  db.close()
  await db.open()
  expect(await outbox()).toEqual({ ...before, 'waterLogs|w1': 'd:anterior' })
  expect(localStorage.getItem('sf-outbox')).toBeNull()
})

it('si la importación aborta conserva localStorage para reintentar', async () => {
  const legacy = JSON.stringify({ 'foods|f1': 'u:anterior' })
  const fail = () => { throw new Error('fallo de escritura') }
  db.outbox.hook('creating', fail)
  db.close()
  localStorage.setItem('sf-outbox', legacy)
  try {
    await expect(db.open()).rejects.toThrow('fallo de escritura')
    expect(localStorage.getItem('sf-outbox')).toBe(legacy)
  } finally {
    db.outbox.hook('creating').unsubscribe(fail)
    await db.open()
  }
  expect(await outbox()).toEqual({ 'foods|f1': 'u:anterior' })
  expect(localStorage.getItem('sf-outbox')).toBeNull()
})

it('abre una base v5 en la versión actual: conserva ids, macros, series, metas y descanso, y amplía la biblioteca', async () => {
  const old = new Dexie('smart-fitness')
  await db.delete()
  old.version(5).stores({
    foods: 'id, name',
    mealItems: 'id, localDate',
    waterLogs: 'id, localDate',
    goals: 'validFrom',
    exercises: 'id, name',
    routines: 'id, name',
    sessions: 'id, status, startedAt',
    events: 'id, startDate',
    bodyMetrics: 'id, localDate',
    profile: 'id',
  })
  const date = '2026-01-01'
  const meal = { ...food, id: 'm1', localDate: date, foodId: food.id, foodName: food.name, mealType: 'cena', grams: 100, fat_g: null }
  const session = { id: 's1', routineId: null, name: 'Pierna', localDate: date, startedAt: date, endedAt: null,
    status: 'activa', restEndAt: 1_767_225_670_000,
    items: [{ exerciseId: 'e1', sets: 3, repMin: 8, repMax: 12, restSec: 90, targetRir: null, name: 'Sentadilla', incrementKg: 2.5,
      workSets: [{ type: 'efectiva', weightKg: 60, reps: 8, rir: 1, completedAt: date }] }] }
  const mine = { id: 'mio', name: 'Press de banca en mi gym', muscle: 'Pecho', equipment: 'X', incrementKg: 7, custom: true }
  const goals = [
    { validFrom: date, kcal: 2000, protein_g: 100, carbs_g: null, fat_g: 50, water_ml: 2000 },
    { validFrom: '2026-02-01', kcal: 2100, protein_g: 120, carbs_g: 200, fat_g: null, water_ml: 2000 },
  ]
  try {
    await old.transaction('rw', old.tables, async () => {
      await old.table('foods').add(food)
      await old.table('mealItems').add(meal)
      await old.table('sessions').add(session)
      await old.table('goals').bulkAdd(goals)
      await old.table('exercises').bulkAdd([{ id: 'ex-press-banca', name: 'Press de banca', muscle: 'Pecho', equipment: 'Barra', incrementKg: 2.5, custom: false }, mine])
    })
  } finally {
    old.close()
  }
  localStorage.setItem('sf-outbox', JSON.stringify({ 'sessions|s1': 'u:anterior' }))
  await db.open()
  expect(db.verno).toBe(10)
  expect(await db.exercises.get('mio')).toEqual(mine)
  expect((await db.exercises.get('ex-press-banca'))!.secondary).toContain('Tríceps')
  expect(await db.exercises.get('ex-remo-mancuerna')).toBeDefined()
  expect(await db.foods.toArray()).toEqual([food])
  expect(await db.mealItems.toArray()).toEqual([meal])
  expect(await db.sessions.toArray()).toEqual([session])
  expect(await db.goals.toArray()).toEqual(goals)
  expect(await outbox()).toEqual({ 'sessions|s1': 'u:anterior' })
})

it('dos conexiones concurrentes conservan las anotaciones de ambas', async () => {
  const other = createDb()
  try {
    await other.open()
    await Promise.all([
      db.transaction('rw', db.foods, () => db.foods.add(food)),
      other.transaction('rw', other.waterLogs, () => other.waterLogs.add({ id: 'w1', localDate: '2026-01-01', ml: 250, recordedAt: '' })),
    ])
    expect(await outbox()).toEqual({ 'foods|f1': expect.stringMatching(/^u:/), 'waterLogs|w1': expect.stringMatching(/^u:/) })
    expect(await other.outbox.get('foods|f1')).toBeDefined()
  } finally {
    other.close()
  }
})

type UploadClient = NonNullable<typeof cloud>
function mockUpload(upsert: ReturnType<typeof vi.fn>) {
  return {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'uid' } } } }) },
    from: () => ({ upsert }),
  } as unknown as UploadClient
}

it('limita cada lote por filas y bytes UTF-8 y envía sola una fila sobredimensionada', async () => {
  const rows = Array.from({ length: 201 }, (_, i) => ({ ...food, id: 'a' + String(i).padStart(3, '0') }))
  const large = [
    { ...food, id: 'b1', name: '🥗'.repeat(70_000) },
    { ...food, id: 'b2', name: '🥗'.repeat(70_000) },
    { ...food, id: 'b3', name: '🥗'.repeat(130_000) },
    { ...food, id: 'b4' },
  ]
  await db.foods.bulkAdd([...rows, ...large])
  const upsert = vi.fn(async (_batch: { id: string }[]) => ({ error: null }))
  await upload('uid', mockUpload(upsert))
  const batches = upsert.mock.calls.map(([batch]) => batch)
  expect(batches.map((batch) => batch.length)).toEqual([200, 2, 1, 1, 1])
  expect(batches.flat().map(({ id }) => id)).toEqual([...rows, ...large].map(({ id }) => id))
  for (const batch of batches) {
    const bytes = new TextEncoder().encode(JSON.stringify(batch)).length
    if (batch[0].id === 'b3') expect(bytes).toBeGreaterThan(500_000)
    else expect(bytes).toBeLessThanOrEqual(500_000)
  }
  expect(await pendingCount()).toBe(0)
})

it('confirma solo la versión enviada de cada lote exitoso', async () => {
  await db.foods.bulkAdd(['a', 'b', 'c'].map((id) => ({ ...food, id, name: 'ñ'.repeat(140_000) })))
  const before = await outbox()
  const failure = new Error('sin conexión')
  const upsert = vi.fn()
    .mockImplementationOnce(async () => {
      await db.foods.update('a', { kcal: 121 })
      return { error: null }
    })
    .mockResolvedValueOnce({ error: null })
    .mockResolvedValueOnce({ error: failure })
  await expect(upload('uid', mockUpload(upsert))).rejects.toBe(failure)
  expect(await outbox()).toEqual({ 'foods|a': expect.stringMatching(/^u:/), 'foods|c': before['foods|c'] })
  expect((await outbox())['foods|a']).not.toBe(before['foods|a'])
})

it('si cambió la cuenta no sube ni confirma el lote', async () => {
  await db.foods.add(food)
  const before = await outbox()
  const upsert = vi.fn()
  await expect(upload('otra-cuenta', mockUpload(upsert))).rejects.toThrow()
  expect(upsert).not.toHaveBeenCalled()
  expect(await outbox()).toEqual(before)
})

it('un borrado por rango seguido de una escritura concurrente guarda la última operación', async () => {
  await db.foods.add(food)
  await db.transaction('rw', db.foods, () => Promise.all([
    db.foods.clear(),
    db.foods.put({ ...food, kcal: 121 }),
  ]))
  expect(await db.foods.get('f1')).toEqual({ ...food, kcal: 121 })
  expect(await outbox()).toEqual({ 'foods|f1': expect.stringMatching(/^u:/) })
})

it('un lote con una clave inválida no confirma filas sin anotación aunque se capture el error', async () => {
  const invalid = { ...food, id: null as unknown as string }
  await expect(db.transaction('rw', db.foods, async () => {
    await db.foods.bulkAdd([food, invalid]).catch(() => undefined)
  })).rejects.toThrow()
  expect(await db.foods.toArray()).toEqual([])
  expect(await pendingCount()).toBe(0)
})
