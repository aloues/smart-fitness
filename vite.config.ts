/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath } from 'node:url'

// Base relativa + HashRouter: funciona en GitHub Pages bajo /<repo>/ sin 404 al recargar.
let cloudUrl = ''
export default defineConfig({
  base: './',
  // Las licencias MIT y Apache piden repartir su aviso junto con el código: Vite lo arma con lo que de verdad entra en el paquete.
  build: { license: { fileName: 'licencias/programas.txt' } },
  plugins: [
    react(),
    {
      // GitHub Pages no permite cabeceras propias, así que la política de contenido va en la página. Solo al compilar: en desarrollo Vite usa código en línea.
      name: 'csp',
      apply: 'build',
      configResolved: (c) => void (cloudUrl = c.env.VITE_SUPABASE_URL ?? ''),
      transformIndexHtml: () => [
        {
          tag: 'meta',
          injectTo: 'head-prepend',
          attrs: {
            'http-equiv': 'Content-Security-Policy',
            content: [
              "default-src 'none'",
              "script-src 'self' 'wasm-unsafe-eval'", // el lector de códigos es WebAssembly
              "style-src 'self'",
              "font-src 'self'",
              "img-src 'self' blob: data:",
              "media-src 'self' blob:",
              "manifest-src 'self'",
              "worker-src 'self'",
              `connect-src 'self' ${cloudUrl} https://world.openfoodfacts.org${cloudUrl && ' https://www.googleapis.com'}`.replace(/  +/g, ' '),
              "base-uri 'none'",
              "form-action 'none'",
              "object-src 'none'",
            ].join('; '),
          },
        },
        { tag: 'meta', injectTo: 'head-prepend', attrs: { name: 'referrer', content: 'no-referrer' } },
      ],
    },
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['apple-touch-icon.png'],
      // La tipografía también se guarda: sin ella la app cambiaría de cara sin conexión.
      workbox: {
        importScripts: ['push-sw.js'], // mostrar los avisos y abrir la app al tocarlos
        // Los .webp son los dibujos de los ejercicios (0,7 MB): en el gimnasio suele fallar la señal. Los .txt son las licencias que se enlazan.
        // El .wasm es el lector de códigos (1 MB): va con cada versión para que también lea sin conexión lo ya guardado.
        globPatterns: ['**/*.{js,css,html,woff2,wasm,webp,txt}'],
        navigateFallbackDenylist: [/\/licencias\//],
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
    testTimeout: 15_000, // recorridos completos: con la máquina ocupada pasan de 5 s
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    // Las pruebas nunca hablan con la nube real.
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '' },
    alias: { 'virtual:pwa-register/react': fileURLToPath(new URL('./src/test-pwa-stub.ts', import.meta.url)) },
  },
})
