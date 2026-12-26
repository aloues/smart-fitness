import { expect, test, type Page } from '@playwright/test'

const noHorizontalScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

/** Las dos casillas, una por una: sin ambas no se puede seguir. */
async function accept(page: Page) {
  const go = page.getByRole('button', { name: 'Aceptar y continuar' })
  await expect(go).toBeDisabled()
  await page.getByLabel(/Acepto los términos/).check()
  await expect(go).toBeDisabled()
  await page.getByLabel(/Acepto la política de privacidad/).check()
  await go.click()
}

test('documentos: se leen sin aceptar nada, el enlace no borra lo marcado y la política de contenido no bloquea nada', async ({ page }, info) => {
  const blocked: string[] = []
  let shooting = false // en WebKit, la propia captura de Playwright inyecta un estilo
  const shot = async (o: Parameters<Page['screenshot']>[0]) => ((shooting = true), await page.screenshot(o), (shooting = false))
  page.on('console', (m) => /Content.Security.Policy|Refused to/i.test(m.text()) && !shooting && blocked.push(m.text()))
  await page.goto('./')
  await page.getByLabel(/Acepto los términos/).check()
  await shot({ path: `.playwright-mcp/e2e-shots/aceptar-${info.project.name}.png`, fullPage: true })
  await page.getByRole('link', { name: 'Leer política' }).click()
  await expect(page.getByRole('heading', { name: 'Política de privacidad' })).toBeVisible()
  await page.waitForTimeout(400) // que la hoja termine de subir, solo para la captura
  await shot({ path: `.playwright-mcp/e2e-shots/politica-${info.project.name}.png` })
  await page.getByRole('button', { name: 'Cerrar' }).click()
  await expect(page.getByLabel(/Acepto los términos/)).toBeChecked()
  for (const id of ['terminos', 'privacidad', 'cookies', 'reembolsos']) {
    await page.goto(`./#/legal/${id}`)
    await expect(page.locator('h1')).toBeVisible()
    await noHorizontalScroll(page)
  }
  expect(blocked).toEqual([])
})

test('primer uso: registro inicial completo hasta Hoy y navegación por pestañas', async ({ page }, info) => {
  await page.goto('./')
  await accept(page)
  await expect(page.getByRole('heading', { name: '¿Cuál es tu objetivo?' })).toBeVisible()
  await noHorizontalScroll(page)
  await page.getByRole('button', { name: 'Omitir' }).click()

  await expect(page.getByRole('heading', { name: 'Hoy' })).toBeVisible()
  await noHorizontalScroll(page)
  await page.screenshot({ path: `.playwright-mcp/e2e-shots/hoy-${info.project.name}.png`, fullPage: true })

  for (const tab of ['Nutrición', 'Entrenar', 'Agenda', 'Progreso']) {
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: tab }).click()
    await expect(page.locator('main h1').first()).toBeVisible()
    await noHorizontalScroll(page)
  }
})

test('entreno completo: la imagen para compartir se crea y se guarda, y el tema elegido se recuerda', async ({ page }, info) => {
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(String(e)))
  page.on('console', (m) => /Content.Security.Policy|Refused to/i.test(m.text()) && problems.push(m.text()))
  await page.goto('./')
  await accept(page)
  await page.getByRole('button', { name: 'Omitir' }).click()
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Entrenar' }).click()
  await page.getByRole('button', { name: /libre/i }).click()
  await page.getByRole('button', { name: 'Añadir ejercicio' }).click()
  await page.getByRole('searchbox').or(page.getByPlaceholder('Buscar ejercicio')).first().fill('sentadilla')
  await page.getByRole('button', { name: /^Sentadilla/ }).first().click()
  await page.getByLabel('Peso serie 1 (kg)').fill('80')
  await page.getByLabel('Repeticiones serie 1').fill('8')
  await page.getByRole('button', { name: 'Marcar serie 1 como hecha' }).click()
  await page.getByRole('button', { name: 'Terminar sesión' }).click()
  await page.getByRole('button', { name: 'Terminar sin ellas' }).click()
  await page.getByRole('button', { name: 'Compartir' }).click()
  const image = page.getByRole('img', { name: /1 serie, 640 kg movidos/ })
  await expect(image).toBeVisible()
  expect(await image.evaluate(async (i: HTMLImageElement) => (await i.decode(), [i.naturalWidth, i.naturalHeight]))).toEqual([1080, 1350])
  const file = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Guardar' }).click()
  await (await file).saveAs(`.playwright-mcp/e2e-shots/tarjeta-${info.project.name}.png`)
  await page.getByRole('button', { name: 'Cerrar' }).click()

  // Lista → ficha → atrás: con transiciones nativas, WebKit se cerraba aquí
  await page.getByRole('link', { name: 'Listo' }).click()
  await page.getByRole('link', { name: 'Ejercicios' }).click()
  await page.locator('main .galeria a').nth(3).click()
  await expect(page.getByRole('heading', { name: 'Qué trabaja' })).toBeVisible()
  await page.goBack()
  await expect(page.getByPlaceholder('Buscar ejercicio')).toBeVisible()

  // Las preferencias se quedan como se dejan
  await page.goto('./#/ajustes/entreno')
  await page.getByLabel('Sonido al terminar el descanso').click()
  await expect(page.getByLabel('Sonido al terminar el descanso')).not.toBeChecked()
  await page.getByLabel('Descanso entre series').selectOption('90')
  await expect(page.getByLabel('Descanso entre series')).toHaveValue('90')
  await page.goto('./#/ajustes')
  await page.getByRole('link', { name: /^Apariencia/ }).click()
  const bg = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)
  await page.getByRole('button', { name: 'Oscuro' }).click()
  await expect.poll(bg).toBe('rgb(0, 0, 0)')
  await page.reload()
  await expect.poll(bg).toBe('rgb(0, 0, 0)')
  await page.getByRole('button', { name: 'Claro', exact: true }).click()
  await expect.poll(bg).toBe('rgb(236, 238, 241)')
  expect(problems).toEqual([])
})

test('rutinas listas y favoritas: se añaden y se registran con un toque', async ({ page }) => {
  await page.goto('./')
  await accept(page)
  await page.getByRole('button', { name: 'Omitir' }).click()
  await page.goto('./#/entrenar/programa')
  await page.getByRole('button', { name: 'Añadir las 5 rutinas' }).click()
  await noHorizontalScroll(page)
  await page.getByRole('button', { name: 'Guardar mi semana' }).click()
  await expect(page.getByRole('region', { name: 'Tu semana de entreno' }).getByRole('listitem')).toHaveCount(7)
  await noHorizontalScroll(page)
  await page.getByText('Hacer otra rutina').click() // si hoy no es su día, está aquí
  await page.getByRole('button', { name: 'Iniciar Pechito' }).click()
  await expect(page.getByLabel('Peso serie 1 (kg)')).toHaveValue('45')

  await page.goto('./#/nutricion/agregar?modo=buscar')
  await page.getByRole('button', { name: /^Guardar Batido/ }).click()
  await page.goto('./#/nutricion')
  await page.getByRole('button', { name: 'Registrar', exact: true }).click()
  await page.getByRole('button', { name: /^Registrar Batido/ }).click()
  await expect(page.getByRole('button', { name: 'Editar Algarrobina' })).toBeVisible()
  await noHorizontalScroll(page)
})

test('abierta desde un aviso, cerrar no saca de la app aunque se haya cambiado de modo', async ({ page }) => {
  await page.goto('./')
  await accept(page)
  await page.getByRole('button', { name: 'Omitir' }).click()
  await page.goto('about:blank') // sin pantalla anterior de la app, como al tocar un aviso
  await page.goto('./#/nutricion/agregar?comida=cena')
  await page.getByRole('button', { name: 'Describir' }).click()
  await page.getByRole('button', { name: 'Cerrar' }).click()
  await expect(page.getByRole('heading', { name: 'Nutrición' })).toBeVisible()
})

test('funciona sin conexión después de la primera visita', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'El service worker de WebKit en Playwright no es fiable; se prueba en iPhone real.')
  await page.goto('./')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Antes de seguir' })).toBeVisible()
  // Los dibujos de los ejercicios también: en el gimnasio suele fallar la señal.
  expect(await page.evaluate(async () => (await (await fetch('ejercicios/press-banca.webp')).blob()).size)).toBeGreaterThan(1000)
  await page.goto('./licencias/ejercicios.txt')
  await expect(page.getByText('Everkinetic').first()).toBeVisible()
})

/** PNG con el código EAN-13 dibujado, para leerlo con el lector real. */
const barcodePng = (page: Page, code: string) =>
  page.evaluate((c) => {
    const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
    const R = L.map((s) => s.replace(/./g, (b) => (b === '0' ? '1' : '0')))
    const G = R.map((s) => [...s].reverse().join(''))
    const P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'][+c[0]]
    const bits = `101${[...c.slice(1, 7)].map((d, i) => (P[i] === 'L' ? L : G)[+d]).join('')}01010${[...c.slice(7)].map((d) => R[+d]).join('')}101`
    const el = document.createElement('canvas')
    Object.assign(el, { width: 460, height: 240 })
    const x = el.getContext('2d')!
    x.fillStyle = '#fff'
    x.fillRect(0, 0, 460, 240)
    x.fillStyle = '#000'
    ;[...bits].forEach((b, i) => b === '1' && x.fillRect(40 + i * 4, 40, 4, 160))
    return el.toDataURL('image/png').split(',')[1]
  }, code)

test('código de barras: lee la foto con el lector real y llega a la revisión del producto', async ({ page }, info) => {
  const asked: string[] = []
  await page.route('https://world.openfoodfacts.org/**', (r) => {
    asked.push(r.request().url())
    return r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { product: { product_name: 'Crema de cacao', brands: 'Marca', nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9 } } } })
  })
  page.on('request', (r) => r.url().includes('jsdelivr') && asked.push(r.url()))
  await page.goto('./')
  await accept(page)
  await page.getByRole('button', { name: 'Omitir' }).click()
  await page.getByRole('button', { name: 'Registrar' }).click()
  await page.getByRole('link', { name: 'Código' }).click()
  await expect(page.getByLabel('O escribe los números')).toBeVisible()
  await noHorizontalScroll(page)
  await page.screenshot({ path: `.playwright-mcp/e2e-shots/codigo-${info.project.name}.png`, fullPage: true })
  await page.getByLabel('Usar una foto del código').setInputFiles({ name: 'c.png', mimeType: 'image/png', buffer: Buffer.from(await barcodePng(page, '3017620422003'), 'base64') })
  await expect(page.getByRole('heading', { name: 'Revisa el producto' })).toBeVisible()
  await expect(page.getByLabel('Energía (kcal)')).toHaveValue('539')
  await noHorizontalScroll(page)
  await page.screenshot({ path: `.playwright-mcp/e2e-shots/producto-${info.project.name}.png`, fullPage: true })
  expect(asked).toHaveLength(1) // solo el número, solo a Open Food Facts
})

test('escáner en vivo: lee el código de la cámara, y al volver a la app la cámara se abre otra vez', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'WebKit de Playwright no trae captureStream en canvas.')
  await page.route('https://world.openfoodfacts.org/**', (r) => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { product: { product_name: 'Crema de cacao', nutriments: { 'energy-kcal_100g': 539 } } } }))
  await page.goto('./')
  await accept(page)
  await page.getByRole('button', { name: 'Omitir' }).click()
  const png = await barcodePng(page, '3017620422003')
  // Una cámara de mentira: primero vacía y, desde la segunda apertura, con el código delante.
  await page.evaluate(async (b64) => {
    const img = new Image()
    img.src = `data:image/png;base64,${b64}`
    await img.decode()
    const w = window as unknown as { opened: number; tracks: MediaStreamTrack[] }
    Object.assign(w, { opened: 0, tracks: [] })
    navigator.mediaDevices.getUserMedia = async () => {
      const n = ++w.opened
      const c = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 })
      const x = c.getContext('2d')!
      const paint = () => {
        x.fillStyle = '#999'
        x.fillRect(0, 0, 1280, 720)
        if (n > 1) x.drawImage(img, 410, 240)
      }
      paint()
      setInterval(paint, 50)
      const s = c.captureStream(20)
      w.tracks.push(...s.getTracks())
      return s
    }
  }, png)
  await page.getByRole('button', { name: 'Registrar' }).click()
  await page.getByRole('link', { name: 'Código' }).click()
  await expect(page.getByText('Centra las barras en el marco')).toBeVisible()
  const visibility = (v: string) => page.evaluate((s) => (Object.defineProperty(document, 'visibilityState', { value: s, configurable: true }), void document.dispatchEvent(new Event('visibilitychange'))), v)
  await visibility('hidden')
  expect(await page.evaluate(() => (window as unknown as { tracks: MediaStreamTrack[] }).tracks[0].readyState)).toBe('ended')
  await visibility('visible')
  await expect(page.getByRole('heading', { name: 'Revisa el producto' })).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { tracks: MediaStreamTrack[] }).tracks.every((t) => t.readyState === 'ended'))).toBe(true)
})

test('fotos de progreso, rutinas a medida y vista de mes en un navegador real', async ({ page }, info) => {
  const blocked: string[] = []
  page.on('console', (m) => /Content.Security.Policy|Refused to/i.test(m.text()) && blocked.push(m.text()))
  await page.goto('./')
  await accept(page)
  await page.getByRole('button', { name: 'Omitir' }).click()
  await expect(page.getByRole('heading', { name: 'Hoy' })).toBeVisible()

  await page.goto('./#/progreso/fotos')
  await page.getByLabel('Elegir o tomar foto').setInputFiles('public/icon-512.png')
  const photo = page.getByRole('img', { name: /^Foto: frente/ })
  const width = async () => {
    await expect(photo).toHaveAttribute('src', /^blob:/) // la dirección llega un instante después que la imagen
    return photo.evaluate(async (i: HTMLImageElement) => (await i.decode(), i.naturalWidth))
  }
  await expect(photo).toBeVisible()
  expect(await width()).toBe(512)
  // Deshacer devuelve la misma imagen, y sigue ahí al recargar
  await page.getByRole('button', { name: /^Eliminar la foto/ }).click()
  await expect(photo).toBeHidden()
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(photo).toBeVisible()
  await page.reload()
  await expect(photo).toBeVisible()
  expect(await width()).toBe(512)
  await noHorizontalScroll(page)

  await page.goto('./#/entrenar/importar')
  await expect(page.getByRole('heading', { name: 'Traer entrenos' })).toBeVisible()
  await noHorizontalScroll(page)

  await page.goto('./#/entrenar/medida')
  await page.getByLabel('Días por semana').selectOption('5')
  await page.getByLabel('Ponerlas también en mi agenda').check()
  await noHorizontalScroll(page)
  await page.getByRole('button', { name: 'Añadir las 5 rutinas' }).click()
  await expect(page.getByRole('region', { name: 'Tu semana de entreno' }).getByRole('listitem')).toHaveCount(7)

  await page.goto('./#/agenda')
  await page.getByRole('button', { name: 'Mes', exact: true }).click()
  await expect(page.getByRole('navigation', { name: 'Días del mes' }).getByRole('button', { name: /, 1 evento$/ }).first()).toBeVisible()
  await noHorizontalScroll(page)
  expect(blocked).toEqual([]) // antes de la captura: en WebKit, Playwright inyecta un estilo al hacerla
  await page.screenshot({ path: `.playwright-mcp/e2e-shots/mes-${info.project.name}.png`, fullPage: true })
})
