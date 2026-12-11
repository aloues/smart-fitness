import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { applyTheme } from './lib/theme'
import { deadLink, startSync } from './data/sync'

// GitHub Pages no deja prohibir marcos por cabecera: dentro de otra página, la app no se muestra (evita toques engañados).
if (window.top !== window.self) throw new Error('Smart Fitness no se abre dentro de otra página.')

applyTheme()
startSync()
if (deadLink) alert(deadLink)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
