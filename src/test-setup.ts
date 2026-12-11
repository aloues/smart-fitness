import 'fake-indexeddb/auto'
import '@testing-library/jest-dom/vitest'
import { recordConsent } from './data/consent'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(cleanup)

// Las pruebas de flujo empiezan con el registro inicial omitido; onboarding.test.tsx lo limpia.
localStorage.setItem('sf-onboarding', 'omitido')
recordConsent(['terminos', 'privacidad'], 'prueba')
