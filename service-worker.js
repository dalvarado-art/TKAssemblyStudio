const CACHE_NAME = 'tk-assembly-studio-shell-v94';
const APP_SHELL = [
  './',
  './index.html',
  './tutorial.html',
  './manifest.webmanifest?v=5',
  './img/IsotipoTK-app.png',
  './img/IsotipoTK-app-192.png',
  './img/IsotipoTK-color.png',
  './img/logo-modo-claro.svg',
  './img/logo-modo-oscuro.svg',
  './styles/tailwind.css',
  './styles/tailwind.input.css',
  './styles/app.css?v=65',
  './styles/tutorial.css',
  './styles/fonts.css',
  './styles/fonts/tDbv2o-flEEny0FZhsfKu5WU4zr3E_BX0PnT8RD8yKwBNntkaToggR7BYRbKPxDcwg.woff2',
  './styles/fonts/pxiByp8kv8JHgFVrLCz7Z1xlFQ.woff2',
  './styles/fonts/pxiByp8kv8JHgFVrLDz8Z1xlFQ.woff2',
  './styles/fonts/pxiByp8kv8JHgFVrLEj6Z1xlFQ.woff2',
  './styles/fonts/pxiByp8kv8JHgFVrLGT9Z1xlFQ.woff2',
  './styles/fonts/pxiEyp8kv8JHgFVrJJfecg.woff2',
  './js/main.js?v=137',
  './js/laser-import.js',
  './js/app-init.js',
  './js/cloud-sync.js',
  './js/firebase-config.js',
  './js/model-management.js',
  './js/catalog.js',
  './js/persistence.js',
  './js/tools-3d.js',
  './js/interface.js',
  './js/export.js',
  './js/qr-share.js?v=7',
  './js/manual-builder.js',
  './js/knex-snap.js',
  './js/mobile-pwa.js?v=68',
  './js/ar-viewer.js?v=14',
  './js/i18n.js?v=35',
  './js/state.js',
  './js/catalog-data.js?v=31',
  './js/geometry-factories.js',
  './js/storage/catalog-db.js',
  './vendor/three/build/three.module.js',
  './vendor/three/examples/jsm/controls/OrbitControls.js',
  './vendor/three/examples/jsm/controls/TransformControls.js',
  './vendor/three/examples/jsm/loaders/STLLoader.js',
  './modelos/tornilleria/tornillos/screw-m35.stl',
  './modelos/tornilleria/tornillos/screw-m36.stl',
  './modelos/tornilleria/tornillos/screw-m310.stl',
  './modelos/tornilleria/tornillos/screw-m330.stl',
  './modelos/tornilleria/tuercas/nut-m3.stl',
  './modelos/actuadores/servo.stl',
  './modelos/actuadores/motortt.stl',
  './modelos/actuadores/led5mm.stl',
  './modelos/Baterias/battery-18650.stl',
  './modelos/Baterias/batteryholder-18650.stl',
  './modelos/Otros/protoboard-400.stl',
  './vendor/three/examples/jsm/exporters/GLTFExporter.js',
  './vendor/three/examples/jsm/utils/TextureUtils.js',
  './vendor/qr/qrcode.min.js',
  './vendor/qr/jsQR.js',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key.startsWith('tk-assembly-studio-shell-') && key !== CACHE_NAME)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const isManifestRequest = url.pathname.endsWith('/manifest.webmanifest');
  const isNetworkFirst = request.mode === 'navigate' ||
    isManifestRequest ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('.html');
  if (isNetworkFirst) {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        const cachedResponse = await caches.match(request);
        if (cachedResponse) return cachedResponse;
        if (isManifestRequest) {
          const manifestFallback = await caches.match(
            new URL('./manifest.webmanifest', self.registration.scope).href
          );
          if (manifestFallback) return manifestFallback;
        } else if (request.mode === 'navigate') {
          const indexFallback = await caches.match(
            new URL('./index.html', self.registration.scope).href
          );
          if (indexFallback) return indexFallback;
        }
        return Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;

    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
    }
    return response;
  })());
});
