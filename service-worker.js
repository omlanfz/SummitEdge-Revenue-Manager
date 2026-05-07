/**
 * SummitEdge Revenue Manager — Service Worker
 *
 * Strategy: Cache-first for app shell, network-first for currency API.
 * Enables full offline support after first load.
 */

const CACHE_NAME   = 'se-revenue-v1';
const RUNTIME_CACHE = 'se-runtime-v1';

// Files that make up the app shell (critical for offline)
const APP_SHELL = [
  '/',
  '/index.html',
  '/css/style.css',
  '/js/calculations.js',
  '/js/storage.js',
  '/js/currency.js',
  '/js/app.js',
  '/manifest.json',
  '/icons/icon.svg',
  '/icons/icon-maskable.svg',
];

// ── Install: pre-cache the app shell ──────────────────────────────────
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      // addAll fails entirely if any request fails — use individual puts for resilience
      return Promise.allSettled(
        APP_SHELL.map(url =>
          fetch(url)
            .then(resp => resp.ok ? cache.put(url, resp) : null)
            .catch(() => null)
        )
      );
    }).then(() => self.skipWaiting())
  );
});

// ── Activate: remove old caches ───────────────────────────────────────
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => k !== CACHE_NAME && k !== RUNTIME_CACHE)
          .map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

// ── Fetch: serve from cache with network fallback ─────────────────────
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET and browser-extension requests
  if (request.method !== 'GET' || url.protocol === 'chrome-extension:') return;

  // Currency API: network-first, fall through to cache on failure
  if (url.hostname.includes('currency-api') || url.hostname.includes('jsdelivr.net')) {
    event.respondWith(networkFirstWithCache(request));
    return;
  }

  // App shell: cache-first
  event.respondWith(cacheFirstWithNetwork(request));
});

// Cache-first strategy: serve from cache, fall back to network & update cache
async function cacheFirstWithNetwork(request) {
  const cached = await caches.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response && response.status === 200 && response.type !== 'opaque') {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    // Complete offline fallback: serve index.html for navigation requests
    if (request.mode === 'navigate') {
      const fallback = await caches.match('/index.html');
      if (fallback) return fallback;
    }
    return new Response('Offline — no cached version available.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain' },
    });
  }
}

// Network-first strategy: try network, fall back to cache
async function networkFirstWithCache(request) {
  try {
    const response = await fetch(request);
    if (response && response.status === 200) {
      const cache = await caches.open(RUNTIME_CACHE);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request, { cacheName: RUNTIME_CACHE });
    return cached || new Response(JSON.stringify({ error: 'offline' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
