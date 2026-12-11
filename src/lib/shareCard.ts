import { BACK, BODY, FRONT } from '../components/body'
import { muscleLevel, type MuscleSets } from '../domain/progress'

export interface Card {
  title: string
  date: string
  stats: { value: string; label: string }[]
  record?: string
  muscles: MuscleSets[]
}

const W = 1080
const H = 1350
// Colores fijos, los del tema oscuro: la imagen se ve igual la mande quien la mande.
const C = { bg: '#0c0e12', fg: '#fff', muted: '#a3a8b1', body: '#33373e', on: '#19a35b', red: '#e5372c' }

/** Reduce la letra hasta que el texto quepa en el ancho. */
function fit(c: CanvasRenderingContext2D, text: string, size: number, max: number, font = 'expanded 800') {
  do c.font = `${font} ${size}px Archivo, sans-serif`
  while (c.measureText(text).width > max && (size -= 4) > 28)
}

/** Dibuja el resumen de un entreno. Todo es propio: figuras, letra libre y los números de la persona. */
export async function shareCard(card: Card): Promise<Blob> {
  await document.fonts?.load('expanded 800 80px Archivo')
  const cv = Object.assign(document.createElement('canvas'), { width: W, height: H })
  const c = cv.getContext('2d')!
  c.fillStyle = C.bg
  c.fillRect(0, 0, W, H)

  c.fillStyle = C.fg
  fit(c, card.title, 112, W - 144)
  c.fillText(card.title, 68, 172)
  c.fillStyle = C.muted
  fit(c, card.date, 40, W - 144, '500')
  c.fillText(card.date, 72, 236)

  const level = new Map(card.muscles.map((m) => [m.muscle, muscleLevel(m)]))
  const figure = (parts: [string, string][], x: number) => {
    for (const flip of [false, true]) {
      c.save()
      c.translate(x, 290)
      c.scale(3.35, 3.35)
      if (flip) c.transform(-1, 0, 0, 1, 100, 0)
      c.lineWidth = 1
      c.strokeStyle = C.bg
      for (const [m, d] of [['', BODY] as [string, string], ...parts]) {
        const p = new Path2D(d)
        const n = level.get(m) ?? 0
        c.fillStyle = C.body
        c.fill(p)
        if (n) {
          c.globalAlpha = [0, 0.45, 0.65, 0.85, 1][n]
          c.fillStyle = C.on
          c.fill(p)
          c.globalAlpha = 1
        }
        c.stroke(p)
      }
      c.restore()
    }
  }
  figure(FRONT, 136)
  figure(BACK, 610)

  if (card.record) {
    c.fillStyle = C.red
    c.beginPath()
    c.roundRect(72, 976, W - 144, 84, 26)
    c.fill()
    c.fillStyle = C.fg
    fit(c, card.record, 40, W - 208, '700')
    c.fillText(card.record, 104, 1032)
  }

  const step = (W - 144) / card.stats.length
  card.stats.forEach((s, i) => {
    c.fillStyle = C.fg
    fit(c, s.value, 76, step - 20)
    c.fillText(s.value, 72 + step * i, 1168)
    c.fillStyle = C.muted
    fit(c, s.label, 32, step - 20, '500')
    c.fillText(s.label, 72 + step * i, 1214)
  })
  c.fillStyle = C.muted
  c.font = '700 30px Archivo, sans-serif'
  c.fillText('Smart Fitness', 72, 1294)

  return new Promise((ok, ko) => cv.toBlob((b) => (b ? ok(b) : ko(new Error('sin imagen'))), 'image/png'))
}
