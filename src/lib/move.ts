/** Copia del arreglo con el elemento i movido d posiciones (sin efecto si se sale del borde). */
export function move<T>(arr: T[], i: number, d: number) {
  const j = i + d
  if (j < 0 || j >= arr.length) return arr
  const out = [...arr]
  ;[out[i], out[j]] = [out[j], out[i]]
  return out
}
