// Restaurar la copia que genera exportAll(). Añade y reemplaza por id; nunca borra lo que no está en la copia.
import { db, SYNCED } from './db'

export interface Backup {
  rows: Record<string, Record<string, unknown>[]>
  total: number
}

/** Lee y comprueba el archivo completo antes de tocar la base. Lanza un mensaje para el usuario si no sirve. */
// shortcut: se comprueba la forma y los ids, no cada campo; validar por campo cuando se importen archivos de otras apps.
export function parseBackup(text: string): Backup {
  let data: Record<string, unknown>
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('El archivo no es una copia válida (no es JSON).')
  }
  if (typeof data?.schema_version !== 'number') throw new Error('El archivo no es una copia de Smart Fitness.')
  if (data.schema_version > 5) throw new Error('La copia es de una versión más nueva. Actualiza la app y vuelve a intentarlo.')
  const rows: Backup['rows'] = {}
  let total = 0
  for (const t of SYNCED) {
    const list = data[t] ?? [] // las copias antiguas no tienen todas las tablas
    const pk = db.table(t).schema.primKey.keyPath as string
    if (!Array.isArray(list) || list.some((r) => typeof r?.[pk] !== 'string' || !r[pk])) throw new Error(`La copia está dañada en «${t}». No se cambió nada.`)
    rows[t] = list
    total += list.length
  }
  return { rows, total }
}

/** Todo o nada: si falla una fila, no se guarda ninguna. Lo restaurado se sube en la próxima sincronización. */
export const restoreBackup = ({ rows }: Backup) =>
  db.transaction('rw', [...SYNCED], async () => {
    const active = await db.sessions.where('status').equals('activa').first()
    for (const t of SYNCED)
      // Solo puede haber una sesión en curso: gana la de este dispositivo.
      await db.table(t).bulkPut(t === 'sessions' && active ? rows[t].filter((s) => s.status !== 'activa') : rows[t])
  })
