import { setPrefs } from '../../data/training'

/** Se guarda al salir del campo. Vale para todas las sesiones de ese ejercicio. */
export function NoteField({ id, note = '' }: { id: string; note?: string }) {
  const save = (text: string) => void (text.trim() !== note && setPrefs((p) => ({ notes: { ...p.notes, [id]: text.trim() } })))
  return (
    <label className="field">
      Tu nota
      <textarea rows={2} maxLength={200} defaultValue={note} placeholder="Ej.: asiento en 4, agarre ancho" onBlur={(e) => save(e.target.value)} />
    </label>
  )
}
