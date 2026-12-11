import { useEffect } from 'react'

let audio: AudioContext | undefined
let rung = 0

/** iOS solo deja sonar lo que se preparó durante un toque: se llama al marcar una serie. */
export function readyBell() {
  if (typeof AudioContext === 'undefined') return
  // «ambient» suena junto a la música sin cortarla y respeta el interruptor de silencio.
  const session = (navigator as { audioSession?: { type: string } }).audioSession
  if (session) session.type = 'ambient'
  audio ??= new AudioContext()
  if (audio.state !== 'running') void audio.resume().catch(() => undefined)
}

function ring() {
  if (audio?.state !== 'running') return
  const t = audio.currentTime
  for (const [at, hz] of [[0, 660], [0.16, 880], [0.32, 1175]]) {
    const osc = new OscillatorNode(audio, { frequency: hz, type: 'triangle' })
    const gain = new GainNode(audio, { gain: 0 })
    gain.gain.setValueAtTime(0, t + at)
    gain.gain.linearRampToValueAtTime(0.35, t + at + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.001, t + at + 0.4)
    osc.connect(gain).connect(audio.destination)
    osc.start(t + at)
    osc.stop(t + at + 0.45)
  }
}

/** ¿Toca avisar? Una vez por descanso, y no si la app estaba dormida cuando terminó. */
export const bellDue = (endAt: number | null, now: number, last: number) => !!endAt && endAt !== last && now >= endAt && now - endAt < 5000

/** Avisa al acabar el descanso, en la sesión o en cualquier pestaña. */
export function useRestBell(endAt: number | null, now: number, sound = true) {
  const resting = !!endAt
  // Tras recargar o volver de otra app el audio está apagado: cualquier toque durante el descanso lo enciende.
  useEffect(() => {
    if (!resting || !sound) return
    document.addEventListener('click', readyBell)
    return () => document.removeEventListener('click', readyBell)
  }, [resting, sound])
  const due = bellDue(endAt, now, rung)
  useEffect(() => {
    if (!due || rung === endAt) return
    rung = endAt!
    navigator.vibrate?.(300)
    if (sound) ring()
  }, [due, endAt, sound])
}
