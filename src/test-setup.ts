import 'fake-indexeddb/auto'
import '@testing-library/jest-dom/vitest'

// Las pruebas de flujo empiezan con el registro inicial omitido; onboarding.test.tsx lo limpia.
localStorage.setItem('sf-onboarding', 'omitido')
