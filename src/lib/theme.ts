const KEY = 'sf-tema'
export type Theme = 'auto' | 'claro' | 'oscuro'
const BAR = { claro: '#eceef1', oscuro: '#000000' } // --bg de cada tema: colorea la barra de estado

/** Se guarda en cada dispositivo: el teléfono puede ir oscuro y la computadora clara. */
export const getTheme = (): Theme => {
  const t = localStorage.getItem(KEY)
  return t === 'claro' || t === 'oscuro' ? t : 'auto'
}

export function applyTheme(t = getTheme()) {
  if (t === 'auto') delete document.documentElement.dataset.tema
  else document.documentElement.dataset.tema = t
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m, i) => (m.content = t === 'auto' ? [BAR.claro, BAR.oscuro][i] : BAR[t]))
}

export function setTheme(t: Theme) {
  if (t === 'auto') localStorage.removeItem(KEY)
  else localStorage.setItem(KEY, t)
  applyTheme(t)
}
