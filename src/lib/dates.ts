// Fecha local YYYY-MM-DD en la zona horaria del dispositivo (agregación diaria).
export const localDate = (d = new Date()) => new Intl.DateTimeFormat('en-CA').format(d)

export function shiftDate(date: string, days: number) {
  const [y, m, d] = date.split('-').map(Number)
  return localDate(new Date(y, m - 1, d + days))
}

/** El mismo día `n` meses después; si ese mes es más corto, su último día. */
export function shiftMonth(date: string, n: number) {
  const [y, m, d] = date.split('-').map(Number)
  return localDate(new Date(y, m - 1 + n, Math.min(d, new Date(y, m + n, 0).getDate())))
}

export function longDate(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  return new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(y, m - 1, d))
}
