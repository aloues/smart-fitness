/** Acepta coma decimal. '' → null (desconocido); texto inválido o negativo → NaN. */
export function parseNum(s: string) {
  const t = s.trim().replace(',', '.')
  if (t === '') return null
  const n = Number(t)
  return n >= 0 ? n : NaN
}
