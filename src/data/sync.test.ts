import { beforeEach, expect, it } from 'vitest'
import { db } from './db'
import { applyRemote, cloud, pendingCount } from './sync'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.removeItem('sf-outbox')
})

const food = { id: 'f1', name: 'Pollo', kcal: 120, protein_g: 22, carbs_g: 0, fat_g: 3, source: 'personal' as const, createdAt: '' }

it('sin nube configurada en pruebas', () => expect(cloud).toBeNull())

it('cada cambio local queda pendiente de subir; la biblioteca base no', async () => {
  await db.foods.add(food)
  await db.foods.update('f1', { kcal: 121 })
  await db.goals.put({ validFrom: '2026-01-01', kcal: 2000, protein_g: null, carbs_g: null, fat_g: null, water_ml: null })
  await db.exercises.add({ id: 'base', name: 'X', muscle: 'Pecho', equipment: 'Barra', incrementKg: 2.5, custom: false })
  await db.mealItems.add({ id: 'm1', localDate: '2026-01-01', mealType: 'cena', foodId: 'f1', foodName: 'Pollo', grams: 100, kcal: 120, protein_g: 22, carbs_g: 0, fat_g: 3, createdAt: '' })
  await db.mealItems.delete('m1')
  const o = JSON.parse(localStorage.getItem('sf-outbox')!)
  expect(Object.keys(o).sort()).toEqual(['foods|f1', 'goals|2026-01-01', 'mealItems|m1'])
  expect(o['foods|f1']).toMatch(/^u:/)
  expect(o['mealItems|m1']).toMatch(/^d:/) // el borrado queda marcado como tal
})

it('cada edición recibe una versión nueva (otra pestaña no la confunde con la que ya subió)', async () => {
  await db.foods.add(food)
  const v1 = JSON.parse(localStorage.getItem('sf-outbox')!)['foods|f1']
  await db.foods.update('f1', { kcal: 121 })
  expect(JSON.parse(localStorage.getItem('sf-outbox')!)['foods|f1']).not.toBe(v1)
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
  expect(JSON.parse(localStorage.getItem('sf-outbox')!)).toHaveProperty(['foods|local'])
  expect(JSON.parse(localStorage.getItem('sf-outbox')!)).not.toHaveProperty(['foods|r1'])
})

it('lo descargado se aplica sin volver a subirse, y no pisa cambios locales pendientes', async () => {
  await applyRemote([
    { tbl: 'foods', id: 'r1', data: { ...food, id: 'r1', name: 'Arroz' } },
    { tbl: 'foods', id: 'r2', data: null },
  ])
  expect((await db.foods.get('r1'))?.name).toBe('Arroz')
  expect(pendingCount()).toBe(0)

  await db.foods.add(food) // cambio local pendiente
  await applyRemote([{ tbl: 'foods', id: 'f1', data: { ...food, name: 'Versión vieja de otro equipo' } }])
  expect((await db.foods.get('f1'))?.name).toBe('Pollo')

  await db.foods.put({ ...food, id: 'r2' })
  localStorage.removeItem('sf-outbox')
  await applyRemote([{ tbl: 'foods', id: 'r2', data: null }]) // borrado en otro equipo
  expect(await db.foods.get('r2')).toBeUndefined()
})
