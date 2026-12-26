import { useEffect } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'

const kept = new Map<string, unknown>()
const MAX = 80
export const forgetKept = () => kept.clear()

/**
 * `useLiveQuery` que recuerda lo último que mostró: al volver a una pantalla aparece al instante y se corrige sola al leer la base.
 * `key` nombra la consulta; junto con `deps` identifica el resultado. Solo vive en memoria: al cerrar sesión la app se recarga y se pierde.
 */
export function useKept<T>(key: string, fn: () => Promise<T>, deps: unknown[] = []): T | undefined {
  const id = JSON.stringify([key, deps])
  // Al cambiar `deps`, dexie devuelve un momento lo anterior: se marca de quién es para no guardarlo con otro nombre.
  const r = useLiveQuery(async () => ({ id, v: await fn() }), [id])
  const mine = r?.id === id
  useEffect(() => {
    if (!mine) return
    kept.delete(id)
    kept.set(id, r.v)
    if (kept.size > MAX) kept.delete(kept.keys().next().value!)
  }, [id, mine, r])
  return mine ? r.v : kept.has(id) ? (kept.get(id) as T) : r?.v
}
