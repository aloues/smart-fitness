import { expect, test, type Page } from '@playwright/test'

const noHorizontalScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

test('primer uso: registro inicial completo hasta Hoy y navegación por pestañas', async ({ page }, info) => {
  await page.goto('./')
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

test('funciona sin conexión después de la primera visita', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'El service worker de WebKit en Playwright no es fiable; se prueba en iPhone real.')
  await page.goto('./')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: '¿Cuál es tu objetivo?' })).toBeVisible()
})
