import { defineConfig, devices } from '@playwright/test'

// Pruebas de punta a punta sobre la app compilada, sin nube (nunca tocan Supabase real).
const iphone = devices['iPhone 13']
export default defineConfig({
  testDir: 'e2e',
  outputDir: '.playwright-mcp/e2e-results',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: 'http://localhost:4174/', locale: 'es-PE', timezoneId: 'America/Lima', screenshot: 'only-on-failure' },
  projects: [
    { name: 'chromium-320', use: { ...devices['Pixel 7'], viewport: { width: 320, height: 640 } } },
    { name: 'chromium-430', use: { ...devices['Pixel 7'], viewport: { width: 430, height: 900 } } },
    { name: 'chromium-1440', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'webkit-390', use: { ...iphone, viewport: { width: 390, height: 844 } } },
    { name: 'webkit-768', use: { ...devices['iPad Mini'], viewport: { width: 768, height: 1024 } } },
  ],
  webServer: {
    command: 'npm run build && npx vite preview --port 4174 --strictPort',
    url: 'http://localhost:4174/',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '' },
  },
})
