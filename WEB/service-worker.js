const CACHE_PWA = 'samuray-pwa-v4';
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
          .filter(nombre => nombre.startsWith('samuray-pwa-') && nombre !== CACHE_PWA)
          .map(nombre => caches.delete(nombre))
      ))
  );
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  if (event.request.method !== 'GET') return;
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/api/')) return;
  if (event.request.headers.has('Range')) return;

  const recursoActualizable =
    event.request.mode === 'navigate' || /\.(html|js|css)$/i.test(url.pathname);

  event.respondWith((async () => {
    let cache = null;
    let respuestaCacheada = null;
    try {
      cache = await caches.open(CACHE_PWA);
      respuestaCacheada = await cache.match(event.request);
    } catch (error) {
      console.warn('No se pudo consultar la caché de la aplicación:', error);
    }

    if (!recursoActualizable && respuestaCacheada) return respuestaCacheada;

    let respuesta;
    try {
      respuesta = await fetch(event.request);
    } catch (error) {
      if (respuestaCacheada) return respuestaCacheada;
      if (event.request.mode === 'navigate') {
        console.warn('No se pudo cargar la página y no hay copia en caché:', error);
        return new Response('No se pudo cargar esta página. Comprueba tu conexión e inténtalo de nuevo.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
      throw error;
    }

    if (respuesta.status === 200 && cache) {
      try {
        await cache.put(event.request, respuesta.clone());
      } catch (error) {
        console.warn('No se pudo guardar el recurso en caché:', error);
      }
    }
    return respuesta;
  })());
});
