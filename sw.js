// Service worker: guarda la app para que abra sin internet.
// Sube VERSION cada vez que publiques cambios para que los iPhone descarguen la nueva versión.
const VERSION = 'v1.2.0';
const CACHE = `control-gastos-${VERSION}`;
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './js/app.js',
  './js/state.js',
  './js/db.js',
  './js/ui.js',
  './js/currency.js',
  './js/dates.js',
  './js/calc.js',
  './js/icons.js',
  './js/charts.js',
  './js/files.js',
  './js/cloud.js',
  './js/firebase-config.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

// SDK de Firebase (CDN de Google): se guarda para que la app abra sin internet.
const SDK = '12.18.0';
const SDK_FILES = ['firebase-app.js', 'firebase-auth.js', 'firebase-database.js'].map(f => `https://www.gstatic.com/firebasejs/${SDK}/${f}`);
const isSDK = url => url.startsWith('https://www.gstatic.com/firebasejs/');

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(ASSETS);
    // Si no hay conexión al instalar, el SDK se guardará la primera vez que se use.
    await Promise.all(SDK_FILES.map(u => c.add(new Request(u, { mode: 'cors' })).catch(() => null)));
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('control-gastos-') && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  // SDK de Firebase: caché primero (los archivos de una versión nunca cambian).
  if (isSDK(req.url)) {
    event.respondWith((async () => {
      const hit = await caches.match(req.url);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) (await caches.open(CACHE)).put(req.url, res.clone());
      return res;
    })());
    return;
  }

  if (new URL(req.url).origin !== self.location.origin) return;

  // Navegación: red primero (para recibir actualizaciones), caché si no hay conexión.
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        const c = await caches.open(CACHE);
        c.put('./index.html', res.clone());
        return res;
      } catch (e) {
        return (await caches.match('./index.html')) || (await caches.match('./'));
      }
    })());
    return;
  }

  // Archivos de la app: caché primero.
  event.respondWith((async () => {
    const hit = await caches.match(req);
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
      return res;
    } catch (e) {
      return new Response('', { status: 504 });
    }
  })());
});
