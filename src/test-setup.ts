import 'fake-indexeddb/auto'
import '@testing-library/jest-dom/vitest'
import { recordConsent } from './data/consent'
import { forgetKept } from './lib/useKept'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// jsdom no trae el <dialog> modal
HTMLDialogElement.prototype.showModal = function () { this.open = true }
HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event('close')) }

afterEach(() => (cleanup(), forgetKept()))

// Las pruebas de flujo empiezan con el registro inicial omitido; onboarding.test.tsx lo limpia.
localStorage.setItem('sf-onboarding', 'omitido')
recordConsent(['terminos', 'privacidad'], 'prueba')
