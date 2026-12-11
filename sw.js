// service worker: permite instalar o site como app e usar Meus erros, Painel e Revisão offline (network-first)
const CACHE = 'viracard-v2';
const ARQUIVOS = [
  './',
  'index.html',
  'style.css',
  'manifest.webmanifest',
  'icone.svg',
  'regras_ia.md',
  'js/util.js',
  'js/ia.js',
  'js/anki.js',
  'js/planilha.js',
  'js/painel.js',
  'js/erros.js',
  'js/app.js',
  'vendor/jszip.min.js',
  'vendor/sql-wasm.js',
  'vendor/sql-wasm.wasm',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copia = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copia)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((r) => r || (req.mode === 'navigate' ? caches.match('index.html') : undefined)))
  );
});
