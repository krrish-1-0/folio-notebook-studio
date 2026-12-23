const CACHE_NAME = 'folio-studio-pwa-v7';
const ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/css/themes.css',
  '/css/file-manager.css',
  '/css/notebook.css',
  '/js/store.js',
  '/js/cloudSync.js',
  '/js/tabs.js',
  '/js/audio.js',
  '/js/fileManager.js',
  '/js/notebook.js',
  '/js/app.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  // Always hit network for Cloudflare Worker API requests
  if (url.hostname.includes('workers.dev') || url.pathname.startsWith('/api/')) {
    return;
  }
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200 && event.request.method === 'GET' && url.origin === self.location.origin) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
