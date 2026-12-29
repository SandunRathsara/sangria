/* Sangria service worker (PWA-1, PWA-2, PWA-3, NTF-2).
 * Hand-written, zero dependencies. `scripts/build-pwa.mjs` replaces BUILD_ID
 * and PRECACHE_URLS in `dist/sw.js` after the Vite build; the values below are
 * valid placeholders for Vite dev and unit tests. */

const BUILD_ID = '__SANGRIA_BUILD_ID__';
/* __SANGRIA_PRECACHE__ */
const PRECACHE_URLS = ['/', '/index.html', '/theme.js', '/icon.svg', '/manifest.webmanifest'];

const CACHE_PREFIX = 'sangria-shell-';
const CACHE_NAME = CACHE_PREFIX + BUILD_ID;
const DEV_BUILD = BUILD_ID.startsWith('__');
const SHELL_PATHS = ['/', '/index.html', '/theme.js', '/icon.svg', '/manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await self.caches.open(CACHE_NAME);
      if (DEV_BUILD) {
        await Promise.all(
          PRECACHE_URLS.map((url) =>
            cache.add(url).catch(() => {
              /* Missing files are expected in dev before the build runs. */
            }),
          ),
        );
      } else {
        await cache.addAll(PRECACHE_URLS);
      }
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await self.caches.keys();
      const stale = keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME);
      await Promise.all(stale.map((key) => self.caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

function isShellPath(pathname) {
  return SHELL_PATHS.includes(pathname) || pathname.startsWith('/icons/');
}

async function cacheFirst(request, url) {
  const cache = await self.caches.open(CACHE_NAME);
  const key = url.pathname + url.search;
  const cached = await cache.match(key);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok && response.status === 200) {
    await cache.put(key, response.clone());
  }
  return response;
}

async function staleWhileRevalidate(event, request, url) {
  const cache = await self.caches.open(CACHE_NAME);
  const cacheKey = request.mode === 'navigate' ? '/index.html' : url.pathname;
  const cached = await cache.match(cacheKey);
  const network = fetch(request).then(async (response) => {
    if (response && response.ok && response.status === 200) {
      await cache.put(cacheKey, response.clone());
    }
    return response;
  });
  if (cached) {
    const settled = network.catch(() => {});
    if (typeof event.waitUntil === 'function') {
      event.waitUntil(settled);
    }
    return cached;
  }
  return network;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (!request || request.method !== 'GET') return;
  let url;
  try {
    url = new URL(request.url, self.location.origin);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return;
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(request, url));
    return;
  }
  if (request.mode === 'navigate' || isShellPath(url.pathname)) {
    event.respondWith(staleWhileRevalidate(event, request, url));
  }
});

function sanitizeRelativeUrl(value) {
  if (typeof value !== 'string') return '/';
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/';
  return value;
}

async function showPushNotification(event) {
  let payload = null;
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = null;
    }
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    payload = {};
  }
  const title =
    typeof payload.title === 'string' && payload.title.length > 0 ? payload.title : 'Sangria';
  const body = typeof payload.body === 'string' ? payload.body : '';
  const downloadId = payload.download_id;
  const tag =
    downloadId !== null && downloadId !== undefined
      ? 'download-' + String(downloadId)
      : 'sangria-notice';
  await self.registration.showNotification(title, {
    body,
    tag,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: { url: sanitizeRelativeUrl(payload.url) },
  });
}

self.addEventListener('push', (event) => {
  event.waitUntil(showPushNotification(event));
});

function isSameOrigin(value) {
  try {
    return new URL(value, self.location.origin).origin === self.location.origin;
  } catch {
    return false;
  }
}

async function handleNotificationClick(targetUrl) {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of windows) {
    if (!isSameOrigin(client.url)) continue;
    if (typeof client.focus === 'function') {
      try {
        await client.focus();
      } catch {
        /* Focusing is best effort; still navigate the window. */
      }
    }
    if (typeof client.navigate === 'function') {
      try {
        await client.navigate(targetUrl);
        return;
      } catch {
        /* Fall back to a message for clients that cannot navigate. */
      }
    }
    if (typeof client.postMessage === 'function') {
      client.postMessage({ type: 'NAVIGATE', url: targetUrl });
    }
    return;
  }
  await self.clients.openWindow(targetUrl);
}

self.addEventListener('notificationclick', (event) => {
  const notification = event.notification;
  notification.close();
  const data = notification.data || {};
  const targetUrl = sanitizeRelativeUrl(data.url);
  event.waitUntil(handleNotificationClick(targetUrl));
});
