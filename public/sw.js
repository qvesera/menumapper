// DishLog service worker: read-only offline shell.
//
// Navigations, pages, stylesheets and scripts are network-first with a cached
// fallback, so a deploy (or a dev edit) can never be masked by the cache.
// Only the icon set is cache-first. API and auth traffic is never cached.
//
// CACHE_NAME is bumped whenever the caching rules change: activation drops the
// old cache, which evicts anything a previous worker kept around.
const CACHE_NAME = 'dishlog-v3';
const SHELL_URLS = ['/', '/venues', '/manifest.json', '/icons/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isCacheable(request) {
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return false;
  // Never cache the worker itself or authenticated/API traffic.
  if (url.pathname === '/sw.js') return false;
  if (url.pathname.startsWith('/auth') || url.pathname.startsWith('/api')) return false;
  return request.method === 'GET';
}

function isImmutable(url) {
  return url.pathname.startsWith('/icons/');
}

function cacheFirst(request) {
  return caches.match(request).then((cached) => {
    if (cached) return cached;
    return fetch(request).then((response) => {
      if (response.ok && response.type === 'basic') {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      }
      return response;
    });
  });
}

function networkFirst(request, fallbackPath) {
  return fetch(request)
    .then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      }
      return response;
    })
    .catch(async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      if (fallbackPath) {
        const shell = await caches.match(fallbackPath);
        if (shell) return shell;
      }
      return Response.error();
    });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (!isCacheable(request)) return;
  const url = new URL(request.url);

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, '/venues'));
    return;
  }

  if (isImmutable(url)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  event.respondWith(networkFirst(request));
});
