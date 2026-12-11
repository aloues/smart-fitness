import { useSyncExternalStore } from 'react'

type Msg = { text: string; undo?: () => unknown }
let msg: Msg | null = null
const subs = new Set<() => void>()
let timer: ReturnType<typeof setTimeout>
const set = (m: Msg | null) => {
  // El tiempo corre aquí y no en el componente: sigue contando aunque la base no esté en pantalla.
  clearTimeout(timer)
  if (m) timer = setTimeout(() => set(null), m.undo ? 8000 : 4000)
  msg = m
  subs.forEach((f) => f())
}

/** Aviso breve de algo ya hecho, con «Deshacer» cuando se puede revertir. */
export const toast = (text: string, undo?: () => unknown) => set({ text, undo })

export function Toast() {
  const m = useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => msg)
  return (
    // La región existe siempre: así el lector de pantalla anuncia lo que aparece dentro.
    <div role="status">
      {m && (
        <p className="aviso" key={m.text}>
          {m.text}
          {m.undo && <button onClick={() => (m.undo!(), set(null))}>Deshacer</button>}
        </p>
      )}
    </div>
  )
}
