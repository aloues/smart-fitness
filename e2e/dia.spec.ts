import { expect, test, type Page } from '@playwright/test'

// Un día entero de uso, de levantarse a la mañana siguiente, como lo haría una persona con el teléfono en la mano.
// El reloj es simulado: cada salto de hora vuelve a abrir la app, que es lo que pasa en la vida real.
test('un día completo: desayuno, plan, entreno con descansos, olvidos y la mañana siguiente', async ({ page }, info) => {
  test.skip(info.project.name === 'chromium-1440', 'Es un recorrido de teléfono.')
  test.setTimeout(120_000)
  page.setDefaultTimeout(8000)
  const problems: string[] = []
  let shooting = false // en WebKit, la propia captura de Playwright inyecta un estilo
  page.on('pageerror', (e) => problems.push(String(e)))
  page.on('console', (m) => /Content.Security.Policy|Refused to/i.test(m.text()) && !shooting && problems.push(m.text()))
  page.on('dialog', (d) => (problems.push(`diálogo inesperado: ${d.message()}`), d.dismiss()))

  /** En cada parada: nada se sale por el lado, y ningún hueco se muestra como NaN o undefined. */
  let n = 0
  const look = async (name: string) => {
    // Con espera: al entrar en un detalle, la pantalla llega deslizándose.
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth), { message: name }).toBeLessThanOrEqual(0)
    expect(await page.locator('main').innerText(), name).not.toMatch(/NaN|undefined|Infinity|Invalid Date|\bnull\b/)
    shooting = true
    await page.screenshot({ path: `.playwright-mcp/e2e-shots/dia-${info.project.name}-${String(++n).padStart(2, '0')}-${name}.png`, fullPage: true, animations: 'disabled' })
    shooting = false
  }
  const at = async (when: string, hash = '') => {
    await page.clock.setSystemTime(new Date(`${when}:00-05:00`))
    if (hash) await page.goto(`./#${hash}`)
    await page.reload()
    await expect(page.locator('main h1').first()).toBeVisible()
  }
  const tab = (name: string) => page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name }).click()
  const button = (name: string | RegExp) => page.getByRole('button', { name })
  const kcal = async () => page.evaluate(() => new Promise<number>((ok) => {
    const r = indexedDB.open('smart-fitness')
    r.onsuccess = () => {
      const q = r.result.transaction('mealItems').objectStore('mealItems').getAll()
      q.onsuccess = () => (r.result.close(), ok(q.result.reduce((a, i) => a + (i.kcal * i.grams) / 100, 0)))
    }
  }))

  // ---- Lunes 7:00: primera vez, el cuestionario entero
  await page.clock.install({ time: new Date('2027-01-04T07:00:00-05:00') })
  await page.goto('./')
  await page.getByLabel(/Acepto los términos/).check()
  await page.getByLabel(/Acepto la política de privacidad/).check()
  await button('Aceptar y continuar').click()
  await page.locator('.choice').first().click()
  await page.locator('.choice').first().click()
  for (const v of ['28', '175', '78']) {
    await page.locator('#ob-input').fill(v)
    await button('Continuar').click()
  }
  await page.locator('.choice').nth(1).click()
  await expect(page.getByRole('heading', { name: 'Tu plan inicial' })).toBeVisible()
  await button('Empezar').click()
  await expect(page.getByRole('heading', { name: 'Hoy' })).toBeVisible()
  await look('hoy-vacio')

  // Rutinas de la semana, también en la agenda
  await page.goto('./#/entrenar/programa')
  await button('Añadir las 5 rutinas').click()
  await look('elegir-dias')
  await button('Guardar mi semana').click()
  await expect(page.getByText('Semana guardada')).toBeVisible()

  // ---- 7:30: desayuno y agua
  await at('2027-01-04T07:30', '/plan')
  await button('Registrar desayuno').click()
  await expect(button('Quitar desayuno del diario')).toBeVisible()
  await look('plan')
  const breakfast = await kcal()
  expect(breakfast).toBeGreaterThan(100)
  // Se arrepiente y elige otra opción: reemplaza, no suma
  await button('Otra opción de Desayuno').click()
  await button('Cambiar desayuno').click()
  await expect.poll(kcal).not.toBe(breakfast)
  expect(await kcal()).toBeLessThan(breakfast * 1.8)
  await tab('Hoy')
  await button('Añadir 250 ml de agua').click()
  await expect(page.getByText(/^250 de/)).toBeVisible()
  await look('hoy-desayuno')

  // ---- 13:10: almuerzo buscando un alimento propio, con una corrección
  await at('2027-01-04T13:10', '/nutricion/agregar?modo=buscar&comida=almuerzo')
  await page.getByPlaceholder('Buscar en mis alimentos').fill('a')
  await button(/^Poner .* en el plato$/).first().click()
  await page.locator('.panel-cab').click()
  await page.getByLabel(/^Gramos de /).fill('200')
  await look('plato')
  await page.locator('.panel .btn.primary').click()
  await expect(page.getByRole('heading', { name: 'Nutrición' })).toBeVisible()
  // Al volver se ve un instante lo recordado: se edita cuando el almuerzo ya está en la lista.
  await expect(page.getByText(/^200 g/)).toBeVisible()
  const before = await kcal()
  await button(/^Editar /).last().click()
  await button('Más 10 gramos').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
  await expect.poll(kcal).not.toBe(before)
  await expect(page.getByText(/^210 g/)).toBeVisible()
  await look('nutricion')

  // ---- 18:30: la app dice qué toca; el entreno sobrevive a cerrar la app a mitad del descanso
  await at('2027-01-04T18:30', '/entrenar')
  await look('entrenar')
  await button('Iniciar Pechito').click()
  await expect(page.getByLabel('Peso serie 1 (kg)')).toHaveValue('45')
  await button('Marcar serie 1 como hecha').click()
  await expect(page.getByRole('timer', { name: 'Descanso' })).toBeVisible()
  await look('descanso')
  await page.clock.fastForward(20_000)
  await page.reload()
  await expect(page.getByRole('timer', { name: 'Descanso' })).toBeVisible()
  await expect(button(/^Desmarcar serie 1/)).toBeVisible()
  await page.clock.fastForward(10 * 60_000)
  await expect(page.getByRole('timer', { name: 'Descanso' })).toBeHidden()
  // Mira otra pestaña y vuelve por la barra
  await page.getByRole('link', { name: 'Minimizar sesión' }).click()
  await expect(page.getByRole('heading', { name: 'Hoy' })).toBeVisible()
  await look('hoy-entrenando')
  await page.getByRole('link', { name: /^Volver a la sesión/ }).click()
  await button('Marcar serie 2 como hecha').click()
  await expect(button(/^Desmarcar serie 2/)).toBeVisible()

  // ---- 19:45: termina y se le pasó marcar el resto
  await at('2027-01-04T19:45', '/entrenar/sesion')
  await button('Terminar sesión').click()
  await look('terminar')
  await button(/^Sí, marcar las/).click()
  await expect(button('Compartir')).toBeVisible()
  await look('resumen')
  await tab('Agenda')
  await expect(page.getByRole('button', { name: /, hecho$/ }).first()).toBeVisible()
  await look('agenda')

  // ---- 21:00: no anota la cena y cierra. Progreso
  await at('2027-01-04T21:00', '/progreso')
  await look('progreso')
  for (const part of ['Comida', 'Entreno']) (await button(part).click(), await look(`progreso-${part.toLowerCase()}`))

  // ---- Martes 8:00: día nuevo, con los olvidos de ayer
  await at('2027-01-05T08:00', '/')
  await page.getByText('¿Se te pasó anotar algo ayer?').click()
  await expect(page.getByText(/Sin registrar: .*cena/i)).toBeVisible()
  await look('olvidos')
  await page.getByRole('link', { name: 'Añadir cena de ayer' }).click()
  await button(/^Poner .* en el plato$/).first().click()
  await page.locator('.panel .btn.primary').click()
  await expect(page.getByRole('heading', { name: 'Hoy' })).toBeVisible()
  await expect(page.getByText(/Sin registrar: .*cena/i)).toBeHidden()

  // ---- Martes: hoy toca la siguiente rutina, no repetir la de ayer; entreno abierto toda la noche
  await at('2027-01-05T18:00', '/entrenar')
  await expect(page.locator('.rutina.toca')).toContainText('Espalda')
  await button(/^Iniciar Espalda/).click()
  await button('Marcar serie 1 como hecha').click()
  await expect(page.getByRole('timer', { name: 'Descanso' })).toBeVisible()
  await at('2027-01-06T07:00', '/entrenar')
  await look('quedo-abierto')
  await page.locator('.sigue').getByRole('button').first().click()
  await expect(button('Compartir')).toBeVisible()
  await expect(page.locator('main')).not.toContainText(/1[0-9] h|7[0-9]{2} min/) // no cuenta la noche como entreno
  await look('resumen-olvidado')

  expect(problems).toEqual([])
})
