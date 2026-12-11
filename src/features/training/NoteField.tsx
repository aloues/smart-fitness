import { useEffect, useRef } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { notes } from '../../data/db'

/** undefined = aún leyendo. */
export const useNote = (id: string) => useLiveQuery(() => notes.get(`nota:${id}`).then((n) => n?.text ?? ''), [id])

/** Se guarda al escribir: en el teléfono es fácil salir con el teclado abierto. Vale para todas las sesiones de ese ejercicio. */
export function NoteField({ id }: { id: string }) {
  const note = useNote(id)
  const field = useRef<HTMLTextAreaElement>(null)
  // Lo que llega de otro teléfono se muestra, salvo mientras se escribe.
  useEffect(() => {
    if (field.current && note !== undefined && document.activeElement !== field.current) field.current.value = note
  }, [note])
  if (note === undefined) return null
  const save = (text: string) => void (text.trim() ? notes.put({ id: `nota:${id}`, text }) : notes.delete(`nota:${id}`))
  return (
    <label className="field">
      Tu nota
      <textarea ref={field} key={id} rows={2} maxLength={200} defaultValue={note} placeholder="Ej.: asiento en 4, agarre ancho" onChange={(e) => save(e.target.value)} />
    </label>
  )
}
