// Lo carga el service worker (vite.config.ts → importScripts). iOS retira el permiso si llega un aviso y no se muestra nada.
self.addEventListener('push', (e) => {
  let d = {}
  try {
    d = e.data.json()
  } catch {
    // sin datos: se muestra el texto por defecto
  }
  e.waitUntil(self.registration.showNotification(d.title || 'Smart Fitness', { body: d.body || '', tag: d.tag, renotify: !!d.tag, icon: 'icon-192.png', data: { url: /^#\//.test(d.url) ? d.url : '#/' } }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const { url } = e.notification.data
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((all) => {
      const open = all.find((c) => c.url.startsWith(self.registration.scope))
      if (!open) return self.clients.openWindow(self.registration.scope + url)
      open.postMessage({ go: url })
      return open.focus()
    }),
  )
})
