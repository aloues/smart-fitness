import { useRef, useSyncExternalStore } from 'react'
import { useFling } from '../lib/useFling'

type Msg = { text: string; undo?: () => unknown; plural?: string; n: number; out?: boolean }
let msg: Msg | null = null
const subs = new Set<() => void>()
let timer: ReturnType<typeof setTimeout>
let ends = 0
let left = 0
const put = (m: Msg | null) => ((msg = m), subs.forEach((f) => f()))
const wait = (ms: number) => {
  clearTimeout(timer)
  ends = Date.now() + ms
  timer = setTimeout(hide, ms)
}
const set = (m: Msg) => {
  // El tiempo corre aquí y no en el componente: sigue contando aunque la base no esté en pantalla.
  wait(m.undo ? 8000 : 4000)
  put(m)
}
/** Sale hacia arriba y luego se quita. */
function hide() {
  clearTimeout(timer)
  if (!msg) return
  timer = setTimeout(() => put(null), 200)
  put({ ...msg, out: true })
}

/**
 * Aviso breve de algo ya hecho, con «Deshacer» cuando se puede revertir. Se quita tocándolo o deslizándolo hacia arriba.
 * Con `plural`, las acciones seguidas del mismo tipo se juntan y se deshacen todas.
 */
export function toast(text: string, undo?: () => unknown, plural?: string) {
  const prev = plural && !msg?.out && msg?.plural === plural ? msg : null
  if (!prev) return set({ text, undo, plural, n: 1 })
  set({ text: `${prev.n + 1} ${plural}`, undo: () => (undo?.(), prev.undo?.()), plural, n: prev.n + 1 })
}

export function Toast() {
  const m = useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => msg)
  const box = useRef<HTMLDivElement>(null)
  // Con el dedo encima no se va solo; al soltar le queda el tiempo que tenía.
  const fling = useFling(box, -1, hide, (held) => {
    if (!held) return wait(Math.max(left, 3000))
    left = ends - Date.now()
    clearTimeout(timer)
  })
  return (
    // La región existe siempre: así el lector de pantalla anuncia lo que aparece dentro.
    <div role="status" className="avisos">
      {m && (
        <div ref={box} className={m.out ? 'aviso fuera' : 'aviso'} key={m.text} onClick={hide} {...fling}>
          <span>{m.text}</span>
          {m.undo && !m.out && (
            <button
              onClick={(e) => {
                e.stopPropagation()
                m.undo!()
                hide()
              }}
            >
              Deshacer
            </button>
          )}
        </div>
      )}
    </div>
  )
}
