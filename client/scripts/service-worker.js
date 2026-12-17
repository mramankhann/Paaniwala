const VERSION = "__BUILD_VERSION__";
const PRECACHE = __PRECACHE_URLS__;
const PREFIX = 'paani-wala-web-';
const CACHE = PREFIX + VERSION;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(PREFIX) && name !== CACHE)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  // Never cache API responses, socket traffic, mutations or cross-origin requests.
  if (request.method !== 'GET' || url.origin !== self.location.origin ||
      /^\/(api|socket\.io)(\/|$)/.test(url.pathname)) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        return await fetch(request);
      } catch {
        const cache = await caches.open(CACHE);
        const pathname = url.pathname.replace(/\/$/, '') || '/';
        const candidates = pathname === '/' ? ['/index.html'] : [pathname, pathname + '.html', pathname + '/index.html'];
        for (const candidate of candidates) {
          const cached = await cache.match(candidate);
          if (cached) return cached;
        }
        return (await cache.match('/offline.html')) || Response.error();
      }
    })());
    return;
  }

  // Only serve files listed in the build manifest. No runtime response caching.
  if (PRECACHE.includes(url.pathname) && !url.search) {
    event.respondWith(caches.open(CACHE).then(async (cache) =>
      (await cache.match(request)) || fetch(request)));
  }
});
