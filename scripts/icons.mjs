// Genera los iconos de la app (la barra con sus discos). Uso: node scripts/icons.mjs
import { chromium } from '@playwright/test'

// Todo dentro del 80 % central: el icono «maskable» se recorta en círculo en Android.
const disc = (x, w, h, c) => `<rect x="${x}" y="${256 - h / 2}" width="${w}" height="${h}" rx="20" fill="${c}"/>`
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%"><rect width="512" height="512" fill="#000"/>
<rect x="62" y="240" width="388" height="32" rx="12" fill="#c5cad1"/><rect x="104" y="206" width="24" height="100" rx="8" fill="#c5cad1"/>
${disc(140, 82, 232, '#e5372c')}${disc(232, 82, 232, '#2f6fed')}${disc(324, 62, 170, '#f2b807')}</svg>`
const browser = await chromium.launch({ channel: 'chromium' })
for (const [name, size] of [['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<style>body{margin:0}svg{display:block}</style>${svg}`)
  await page.screenshot({ path: `public/${name}.png` })
  await page.close()
}
await browser.close()
