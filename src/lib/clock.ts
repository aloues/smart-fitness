import { useEffect, useState } from 'react'

const two = (n: number) => String(n).padStart(2, '0')
export const clock = (sec: number) => (sec < 3600 ? `${Math.floor(sec / 60)}:${two(sec % 60)}` : `${Math.floor(sec / 3600)}:${two(Math.floor(sec / 60) % 60)}:${two(sec % 60)}`)

/** Reloj solo para mostrar (los cálculos usan marcas de tiempo). 250 ms para no verse desfasado. */
export function useNow(active: boolean, every = 250) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => setNow(Date.now()), every)
    return () => clearInterval(t)
  }, [active, every])
  return now
}
