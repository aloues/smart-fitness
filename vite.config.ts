/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath } from 'node:url'

// Base relativa + HashRouter: funciona en GitHub Pages bajo /<repo>/ sin 404 al recargar.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['apple-touch-icon.png'],
      // La tipografía también se guarda: sin ella la app cambiaría de cara sin conexión.
      workbox: {
        // El .wasm es el lector de códigos (1 MB): va con cada versión para que también lea sin conexión lo ya guardado.
        globPatterns: ['**/*.{js,css,html,woff2,wasm}'],
      },
      manifest: {
        name: 'Smart Fitness',
        short_name: 'Smart Fitness',
        lang: 'es-PE',
        start_url: '.',
        scope: '.',
        display: 'standalone',
        background_color: '#000000',
        theme_color: '#000000',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    // Las pruebas nunca hablan con la nube real.
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '' },
    alias: { 'virtual:pwa-register/react': fileURLToPath(new URL('./src/test-pwa-stub.ts', import.meta.url)) },
  },
})
