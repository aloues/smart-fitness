// Fecha local YYYY-MM-DD en la zona horaria del dispositivo (agregación diaria).
export const localDate = (d = new Date()) => new Intl.DateTimeFormat('en-CA').format(d)

export function shiftDate(date: string, days: number) {
  const [y, m, d] = date.split('-').map(Number)
  return localDate(new Date(y, m - 1, d + days))
}

export function longDate(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  return new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(y, m - 1, d))
}
