// Reemplazo de 'virtual:pwa-register/react' en pruebas (sin service worker en jsdom).
export const useRegisterSW = () => ({ needRefresh: [false, () => {}], offlineReady: [false, () => {}], updateServiceWorker: async () => {} })
