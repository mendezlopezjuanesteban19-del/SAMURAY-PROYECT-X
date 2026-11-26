const CACHE_PWA = 'samuray-pwa-v1';
const ARCHIVOS_APP = [
  './',
  './index.html',
  './registro_inicio.html',
  './instalacion.html',
  './manifest.json'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_PWA).then(cache =>
      cache.addAll(ARCHIVOS_APP).catch(() => undefined)
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(nombres => Promise.all(
        nombres
          .filter(nombre => nombre !== CACHE_PWA)
          .map(nombre => caches.delete(nombre))
      ))
  );
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  if (event.request.method !== 'GET') return;
  if (url.pathname.includes('/api/')) return;

  event.respondWith(
    caches.match(event.request).then(respuestaCacheada =>
      respuestaCacheada ||
      fetch(event.request).then(respuesta => {
        if (respuesta.ok && url.origin === self.location.origin) {
          const copia = respuesta.clone();
          caches.open(CACHE_PWA).then(cache => cache.put(event.request, copia));
        }
        return respuesta;
      })
    )
  );
});
