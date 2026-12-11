import { useLiveQuery } from 'dexie-react-hooks'
import { notes } from '../../data/db'

/** undefined = aún leyendo. */
export const useNote = (id: string) => useLiveQuery(() => notes.get(`nota:${id}`).then((n) => n?.text ?? ''), [id])

/** Se guarda al escribir: en el teléfono es fácil salir con el teclado abierto. Vale para todas las sesiones de ese ejercicio. */
export function NoteField({ id }: { id: string }) {
  const note = useNote(id)
  if (note === undefined) return null
  const save = (text: string) => void (text.trim() ? notes.put({ id: `nota:${id}`, text }) : notes.delete(`nota:${id}`))
  return (
    <label className="field">
      Tu nota
      <textarea key={id} rows={2} maxLength={200} defaultValue={note} placeholder="Ej.: asiento en 4, agarre ancho" onChange={(e) => save(e.target.value)} />
    </label>
  )
}
