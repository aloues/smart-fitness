// Genera public/ejercicios/<id>.webp a partir de los dibujos de Workout Guide (CC BY-SA 4.0, ver public/licencias/ejercicios.txt).
// Cada archivo lleva dos cuadros, inicio y final, como silueta transparente: la app los pinta con el color del tema.
// Uso: descargar https://github.com/bryllim/workout-guide en el commit aac599224bb9780305239607ef98540b7e0ce389 y
//      node scripts/ejercicios.mjs <carpeta>/packages/workout-guide/assets
import { chromium } from '@playwright/test'
import fs from 'node:fs'

// id del ejercicio: [carpeta del dibujo, cuadro inicial, cuadro final, huecos]. Sin cuadros = 1 y 3.
// Un hueco es [0 o 1 (cuadro), x, y] en proporción: fondo encerrado, por ejemplo entre los brazos y la barra, que no se rellena.
const MAP = {
  'press-banca': ['bench-press', 1, 3, [[0, 0.48, 0.24]]],
  'press-banca-manc': ['dumbbell-bench-press'],
  'press-inclinado': ['incline-bench-press', 1, 3, [[0, 0.44, 0.2]]],
  'press-inclinado-manc': ['incline-dumbbell-press'],
  'press-pecho-maquina': ['machine-chest-press', 1, 3, [[0, 0.34, 0.33]]],
  'aperturas-maquina': ['pec-deck'],
  'cruce-poleas': ['cable-fly'],
  'flexiones': ['push-up'],
  'fondos': ['dip'],
  'fondos-asistidos': ['dip'],
  'press-militar': ['overhead-press', 1, 3, [[0, 0.49, 0.13]]],
  'press-hombro-manc': ['seated-dumbbell-press'],
  'press-hombro-maquina': ['machine-shoulder-press'],
  'elev-laterales': ['lateral-raise'],
  'elev-laterales-polea': ['cable-lateral-raise', 1, 3, [[0, 0.4, 0.44], [0, 0.78, 0.44], [1, 0.44, 0.58], [1, 0.75, 0.58]]],
  'pajaros': ['bent-over-rear-delt-raise'],
  'face-pull': ['face-pull'],
  'encogimientos': ['dumbbell-shrug'],
  'dominadas': ['pull-up', 1, 3, [[1, 0.43, 0.21]]],
  'dominadas-asistidas': ['assisted-pull-up', 1, 3, [[1, 0.52, 0.14]]],
  'jalon-pecho': ['lat-pulldown', 1, 3, [[1, 0.485, 0.25], [1, 0.41, 0.37]]],
  'jalon-neutro': ['close-grip-lat-pulldown'],
  'remo-barra': ['barbell-row'],
  'remo-mancuerna': ['one-arm-dumbbell-row', 1, 3, [[0, 0.63, 0.43], [1, 0.65, 0.43]]],
  'remo-sentado': ['seated-row'],
  'remo-maquina': ['machine-row'],
  'pullover-polea': ['straight-arm-pulldown'],
  'peso-muerto': ['deadlift'],
  'hiperextension': ['back-extension'],
  'sentadilla': ['squat'],
  'sentadilla-frontal': ['front-squat'],
  'sentadilla-hack': ['hack-squat'],
  'sentadilla-copa': ['goblet-squat'],
  'sentadilla-bulgara': ['bulgarian-split-squat'],
  'zancadas': ['walking-lunge'],
  'prensa': ['leg-press'],
  'extension-cuad': ['leg-extension'],
  'peso-muerto-rumano': ['romanian-deadlift'],
  'curl-femoral': ['lying-leg-curl', 1, 2],
  'curl-femoral-sentado': ['seated-leg-curl'],
  'hip-thrust': ['hip-thrust'],
  'patada-gluteo': ['cable-kickback'],
  'abduccion': ['hip-abduction-machine'],
  'aduccion': ['hip-adduction-machine'],
  'pantorrilla': ['standing-calf-raise'],
  'pantorrilla-sentado': ['seated-calf-raise'],
  'curl-barra': ['ez-bar-curl'],
  'curl-mancuernas': ['bicep-curl'],
  'curl-martillo': ['hammer-curl'],
  'curl-polea': ['cable-curl'],
  'curl-predicador': ['preacher-curl'],
  'triceps-polea': ['tricep-pushdown'],
  'triceps-sobre-cabeza': ['overhead-tricep-extension'],
  'press-frances': ['skull-crusher'],
  'press-cerrado': ['close-grip-bench-press'],
  'curl-muneca': ['wrist-curl'],
  'plancha': ['plank'],
  'crunch-polea': ['cable-crunch'],
  'elev-piernas': ['hanging-leg-raise', 1, 3, [[0, 0.5, 0.17], [0, 0.69, 0.37], [1, 0.485, 0.17]]],
  'press-pallof': ['pallof-press'],
  'press-declinado': ['decline-bench-press'],
  'press-banca-smith': ['smith-machine-bench-press'],
  'aperturas-inclinadas': ['dumbbell-fly'],
  'cruce-poleas-inclinado': ['incline-cable-fly'],
  'press-arnold': ['arnold-press'],
  'elev-frontal': ['front-raise'],
  'elev-laterales-maquina': ['machine-lateral-raise'],
  'aperturas-inversas': ['reverse-pec-deck'],
  'pajaros-polea': ['cable-rear-delt-fly'],
  'remo-menton': ['upright-row'],
  'encogimientos-barra': ['shrug'],
  'dominadas-supinas': ['chin-up'],
  'jalon-ancho': ['wide-grip-lat-pulldown'],
  'remo-t': ['t-bar-row', 1, 3, [[0, 0.64, 0.626], [0, 0.44, 0.83], [1, 0.64, 0.626], [1, 0.456, 0.85]]],
  'remo-apoyado': ['chest-supported-row', 1, 3, [[0, 0.57, 0.65], [0, 0.63, 0.41], [1, 0.55, 0.65], [1, 0.6, 0.43]]],
  'remo-polea-brazo': ['single-arm-cable-row', 1, 3, [[0, 0.61, 0.415]]],
  'remo-invertido': ['inverted-row', 1, 3, [[1, 0.52, 0.17]]],
  'buenos-dias': ['good-morning'],
  'curl-inclinado': ['incline-dumbbell-curl'],
  'curl-zottman': ['bicep-curl'],
  'curl-concentrado': ['concentration-curl'],
  'curl-arana': ['spider-curl'],
  'curl-martillo-polea': ['rope-hammer-curl'],
  'triceps-cuerda': ['rope-tricep-pushdown'],
  'press-frances-manc': ['dumbbell-skull-crusher'],
  'triceps-mancuerna': ['dumbbell-overhead-tricep-extension'],
  'patada-triceps': ['tricep-kickback', 1, 3, [[0, 0.52, 0.39], [1, 0.59, 0.39]]],
  'fondos-banco': ['bench-dip'],
  'sentadilla-smith': ['smith-machine-squat'],
  'zancada-atras': ['reverse-lunge'],
  'subida-cajon': ['step-up', 1, 2],
  'rumano-manc': ['dumbbell-romanian-deadlift'],
  'rumano-una-pierna': ['single-leg-romanian-deadlift'],
  'curl-nordico': ['nordic-hamstring-curl'],
  'puente-gluteo': ['glute-bridge'],
  'hip-thrust-smith': ['smith-machine-hip-thrust'],
  'patada-gluteo-maquina': ['machine-glute-kickback', 1, 3, [[0, 0.46, 0.66], [0, 0.7, 0.68], [1, 0.44, 0.66]]],
  'peso-muerto-sumo': ['sumo-deadlift'],
  'swing': ['kettlebell-swing'],
  'pull-through': ['cable-pull-through'],
  'pantorrilla-prensa': ['leg-press-calf-raise'],
  'pantorrilla-una-pierna': ['single-leg-calf-raise', 1, 3, [[0, 0.6, 0.66], [1, 0.585, 0.66]]],
  'crunch': ['crunch'],
  'crunch-bicicleta': ['bicycle-crunch', 2, 3],
  'rueda-abdominal': ['ab-wheel', 3, 2],
  'plancha-lateral': ['side-plank'],
  'dead-bug': ['dead-bug'],
  'giro-ruso': ['russian-twist'],
  'elev-rodillas': ['captains-chair-knee-raise', 1, 3, [[0, 0.44, 0.61], [0, 0.44, 0.8], [1, 0.36, 0.6], [1, 0.38, 0.79]]],
  'elev-piernas-suelo': ['lying-leg-raise'],
  'lenador': ['cable-woodchop'],
  'curl-invertido': ['reverse-curl'],
  'extension-muneca': ['wrist-extension'],
  'paseo-granjero': ['farmer-carry'],
}
const SIZE = 320
const dir = process.argv[2]
if (!dir || !fs.existsSync(dir)) throw new Error('Falta la carpeta de los dibujos')
fs.mkdirSync('public/ejercicios', { recursive: true })

const browser = await chromium.launch()
const page = await browser.newPage()
let total = 0
for (const [id, [slug, a = 1, b = 3, holes = []]] of Object.entries(MAP)) {
  const frames = [a, b].map((n) => `data:image/svg+xml;base64,${fs.readFileSync(`${dir}/${slug}/frame-${n}.svg`).toString('base64')}`)
  const data = await page.evaluate(
    async ([srcs, size, STROKE, FILL, holes]) => {
      const imgs = await Promise.all(srcs.map((src) => new Promise((ok, ko) => Object.assign(new Image(), { onload: (e) => ok(e.target), onerror: ko, src }))))
      // Encuadre común a los dos cuadros: el cuerpo no salta de sitio ni cambia de tamaño entre inicio y final.
      const probe = new OffscreenCanvas(512, 512)
      const pc = probe.getContext('2d', { willReadFrequently: true })
      for (const i of imgs) pc.drawImage(i, 0, 0, 512, 512)
      const px = pc.getImageData(0, 0, 512, 512).data
      let x0 = 512, y0 = 512, x1 = 0, y1 = 0
      for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) if (px[(y * 512 + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
      const side = Math.max(x1 - x0, y1 - y0) + 16
      const ox = (x0 + x1 - side) / 2, oy = (y0 + y1 - side) / 2
      const out = new OffscreenCanvas(size * 2, size)
      const c = out.getContext('2d')
      const k = size / side
      imgs.forEach((img, n) => {
        const cv = new OffscreenCanvas(size, size)
        const t = cv.getContext('2d', { willReadFrequently: true })
        // radio: engorda el trazo dibujándolo en círculo alrededor de su sitio.
        const draw = (r) => {
          t.clearRect(0, 0, size, size)
          for (let i = 0; i < (r > 0 ? 16 : 1); i++) t.drawImage(img, -ox * k + r * Math.cos((i * Math.PI) / 8), -oy * k + r * Math.sin((i * Math.PI) / 8), 512 * k, 512 * k)
          const d = t.getImageData(0, 0, size, size)
          return { d, ink: (x, y) => d.data[(y * size + x) * 4 + 3] }
        }
        // Los originales mezclan grosores: se mide el trazo (2 × área / contorno) y se lleva al mismo.
        const { ink } = draw(0)
        let area = 0, edge = 0
        for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) if (ink(x, y) > 110) { area++; if (Math.min(ink(x - 1, y), ink(x + 1, y), ink(x, y - 1), ink(x, y + 1)) <= 110) edge++ }
        const grow = Math.min(0.9, Math.max(0, (STROKE - (2 * area) / Math.max(edge, 1)) / 2))
        // Relleno: lo que el fondo no alcanza desde el borde, con el trazo engordado para cerrar huecos.
        const wall = draw(grow + 1.5).ink
        const seen = new Uint8Array(size * size)
        const todo = []
        const push = (x, y) => { if (x >= 0 && y >= 0 && x < size && y < size && !seen[y * size + x] && wall(x, y) < 90) { seen[y * size + x] = 1; todo.push(x, y) } }
        for (let i = 0; i < size; i++) { push(i, 0); push(i, size - 1); push(0, i); push(size - 1, i) }
        for (const [f, hx, hy] of holes) if (f === n) push(Math.round(hx * size), Math.round(hy * size))
        while (todo.length) { const y = todo.pop(), x = todo.pop(); push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1) }
        const { d } = draw(grow)
        for (let i = 0; i < seen.length; i++) {
          const fill = !seen[i] && wall(i % size, Math.floor(i / size)) < 90 ? FILL : 0
          d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = 255
          d.data[i * 4 + 3] = Math.round(Math.max(d.data[i * 4 + 3], fill) / 17) * 17 // 16 niveles: pesa la mitad y no se nota
        }
        c.putImageData(d, n * size, 0)
      })
      const blob = await out.convertToBlob({ type: 'image/webp', quality: 0.6 })
      const bytes = new Uint8Array(await blob.arrayBuffer())
      return btoa(Array.from(bytes, (x) => String.fromCharCode(x)).join(''))
    },
    [frames, SIZE, 3.6, 70, holes],
  )
  const file = Buffer.from(data, 'base64')
  total += file.length
  fs.writeFileSync(`public/ejercicios/${id}.webp`, file)
}
await browser.close()
console.log(`${Object.keys(MAP).length} dibujos, ${Math.round(total / 1024)} KB`)
