import { toast } from '../../components/Toast'
import { db, type Session } from '../../data/db'

/** Borra un entreno del historial, con opción de deshacer. */
export async function removeSession(s: Session) {
  await db.sessions.delete(s.id)
  toast(`Borrado: ${s.name}`, () => db.sessions.put(s))
}
