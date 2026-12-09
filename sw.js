// service worker mínimo: permite "instalar" o site como app; sempre busca a versão mais nova na internet
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
