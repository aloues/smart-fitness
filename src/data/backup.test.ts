import { beforeEach, expect, it } from 'vitest'
import { parseBackup, restoreBackup } from './backup'
import { db, exportAll } from './db'

beforeEach(() => Promise.all(db.tables.map((t) => t.clear())))

const food = { id: 'f1', name: 'Quinua', kcal: 120, protein_g: 4.4, carbs_g: 21.3, fat_g: null, source: 'personal' as const, createdAt: '' }
const session = { id: 's1', routineId: null, name: 'Empuje', localDate: '2026-12-01', startedAt: '2026-12-01', endedAt: null, status: 'activa' as const, items: [], restEndAt: null }

it('exportar → borrar → restaurar deja lo mismo, queda pendiente de subir y no borra lo nuevo', async () => {
  await db.foods.add(food)
  await db.sessions.add(session)
  const copy = JSON.stringify(await exportAll())
  await Promise.all(db.tables.map((t) => t.clear()))
  await db.foods.add({ ...food, id: 'nuevo' })

  const b = parseBackup(copy)
  expect(b.total).toBe(2)
  await restoreBackup(b)
  expect(await db.foods.get('f1')).toEqual(food) // el dato desconocido sigue siendo null
  expect(await db.foods.get('nuevo')).toBeDefined()
  expect(await db.sessions.get('s1')).toEqual(session)
  expect(await db.outbox.get('foods|f1')).toBeDefined()
})

it('no crea una segunda sesión en curso', async () => {
  const b = parseBackup(JSON.stringify({ schema_version: 5, sessions: [session] }))
  await db.sessions.add({ ...session, id: 'actual' })
  await restoreBackup(b)
  expect(await db.sessions.where('status').equals('activa').primaryKeys()).toEqual(['actual'])
})

it('rechaza archivos ajenos, dañados o de una versión futura', () => {
  expect(() => parseBackup('hola')).toThrow('no es JSON')
  expect(() => parseBackup('null')).toThrow('no es una copia')
  expect(() => parseBackup('{"foods":[]}')).toThrow('no es una copia')
  expect(() => parseBackup('{"schema_version":99}')).toThrow('más nueva')
  expect(() => parseBackup('{"schema_version":5,"foods":[{"name":"sin id"}]}')).toThrow('dañada en «foods»')
})
