const CACHE_VERSION = 'finflow-v2';
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;
const API_CACHE = `${CACHE_VERSION}-api`;

const OFFLINE_DB_NAME = 'finflow_offline_db';
const OFFLINE_DB_VERSION = 1;
const OFFLINE_STORE_NAME = 'pending_transactions';
const OFFLINE_SYNC_TAG = 'finflow-offline-queue';

const APP_SHELL_URLS = [
  '/',
  '/offline',
  '/manifest.webmanifest',
  '/icon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-192x192.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
];

/**
 * Safe user-read API prefixes eligible for stale-while-revalidate caching.
 * Auth, OAuth, export downloads, and document binary streams are intentionally excluded.
 */
const SWR_API_PREFIXES = [
  '/api/accounts',
  '/api/categories',
  '/api/tags',
  '/api/expenses',
  '/api/income',
  '/api/transactions',
  '/api/budgets',
  '/api/groups',
  '/api/loans',
  '/api/investments',
  '/api/documents',
  '/api/settings',
  '/api/ai/insights',
  '/api/goals',
];

function isCacheableSwrApi(pathname) {
  if (
    pathname.startsWith('/api/auth/') ||
    pathname.startsWith('/api/google/') ||
    pathname.startsWith('/api/export') ||
    pathname.startsWith('/api/import') ||
    pathname.startsWith('/api/cron/') ||
    pathname.startsWith('/api/notifications/stream') ||
    pathname.includes('/download')
  ) {
    return false;
  }
  return SWR_API_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) =>
      Promise.allSettled(APP_SHELL_URLS.map((url) => cache.add(url))),
    ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !key.startsWith(CACHE_VERSION))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (!event.data || typeof event.data !== 'object') return;

  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (event.data.type === 'CLEAR_API_CACHE') {
    event.waitUntil(
      Promise.all([caches.delete(API_CACHE), caches.delete(RUNTIME_CACHE)]),
    );
    return;
  }

  if (event.data.type === 'SYNC_OFFLINE_QUEUE') {
    event.waitUntil(flushOfflineQueueInWorker());
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Cache-first for Google Fonts stylesheets and font binaries
  if (
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com'
  ) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Network-first for dashboard aggregation API so live KPIs stay fresh with offline fallback
  if (url.pathname === '/api/dashboard' || url.pathname.startsWith('/api/dashboard/')) {
    event.respondWith(networkFirstApi(request, API_CACHE));
    return;
  }

  // Stale-while-revalidate for safe GET API data endpoints
  if (url.pathname.startsWith('/api/')) {
    if (isCacheableSwrApi(url.pathname)) {
      event.respondWith(staleWhileRevalidate(request, API_CACHE));
    }
    return;
  }

  // Network-first for document navigations with cached page / offline shell fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && response.type === 'basic') {
            const clone = response.clone();
            caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          return caches.match('/offline');
        }),
    );
    return;
  }

  // Cache-first for immutable Next.js static bundles, images, icons, and fonts
  if (
    url.pathname.startsWith('/_next/static/') ||
    /\.(?:js|css|svg|png|jpg|jpeg|webp|ico|woff2?|ttf)$/i.test(url.pathname)
  ) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
  }
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response.ok || response.type === 'opaque') {
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    return new Response('', { status: 504, statusText: 'Offline' });
  }
}

async function networkFirstApi(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    return new Response(
      JSON.stringify({
        success: false,
        data: null,
        error: { code: 'OFFLINE', message: 'You are offline and no cached dashboard snapshot is available.' },
        meta: { timestamp: new Date().toISOString(), requestId: 'sw-offline' },
      }),
      { status: 503, headers: { 'Content-Type': 'application/json' } },
    );
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);

  const networkPromise = fetch(request)
    .then((response) => {
      if (response.ok) {
        cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => null);

  if (cached) {
    return cached;
  }

  const networkResponse = await networkPromise;
  if (networkResponse) return networkResponse;

  return new Response(
    JSON.stringify({
      success: false,
      data: null,
      error: { code: 'OFFLINE', message: 'Offline — waiting for network connection.' },
      meta: { timestamp: new Date().toISOString(), requestId: 'sw-offline' },
    }),
    { status: 503, headers: { 'Content-Type': 'application/json' } },
  );
}

// ============================================================================
// Background Sync for Offline Income & Expense Queue (IndexedDB)
// ============================================================================

function openOfflineDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(OFFLINE_DB_NAME, OFFLINE_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(OFFLINE_STORE_NAME)) {
        db.createObjectStore(OFFLINE_STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function readAllPending(db) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(OFFLINE_STORE_NAME, 'readonly');
    const req = tx.objectStore(OFFLINE_STORE_NAME).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

function deletePending(db, id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(OFFLINE_STORE_NAME, 'readwrite');
    const req = tx.objectStore(OFFLINE_STORE_NAME).delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function putPending(db, record) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(OFFLINE_STORE_NAME, 'readwrite');
    const req = tx.objectStore(OFFLINE_STORE_NAME).put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function flushOfflineQueueInWorker() {
  let db;
  try {
    db = await openOfflineDb();
  } catch {
    return;
  }

  const items = await readAllPending(db);
  const queue = items.filter((item) => item.status === 'pending');
  let synced = 0;
  let failed = 0;

  for (const item of queue) {
    const endpoint = item.kind === 'income' ? '/api/income' : '/api/expenses';
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Requested-With': 'FinFlow',
        },
        body: JSON.stringify(item.payload),
      });

      if (res.ok) {
        await deletePending(db, item.id);
        synced += 1;
      } else if (res.status >= 400 && res.status < 500 && res.status !== 401 && res.status !== 429) {
        const errBody = await res.json().catch(() => null);
        await putPending(db, {
          ...item,
          status: 'failed',
          attempts: (item.attempts || 0) + 1,
          lastError: errBody?.error?.message || `Validation failed (${res.status})`,
        });
        failed += 1;
      } else {
        // Transient server/auth/rate-limit failure: leave pending for retry
        await putPending(db, {
          ...item,
          attempts: (item.attempts || 0) + 1,
          lastError: `Retry pending (${res.status})`,
        });
      }
    } catch {
      // Still offline; abort remaining replay until connectivity returns
      break;
    }
  }

  const remaining = (await readAllPending(db)).length;
  db.close();

  const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of clientsList) {
    client.postMessage({
      type: 'OFFLINE_QUEUE_SYNCED',
      synced,
      failed,
      remaining,
    });
  }
}

self.addEventListener('sync', (event) => {
  if (event.tag === OFFLINE_SYNC_TAG) {
    event.waitUntil(flushOfflineQueueInWorker());
  }
});

// ============================================================================
// Web Push Notifications
// ============================================================================

self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload = {
    title: 'FinFlow Alert',
    body: 'You have a new financial update.',
    url: '/notifications',
    tag: undefined,
    severity: 'info',
    notificationId: undefined,
  };
  try {
    const parsed = event.data.json();
    payload = {
      title: typeof parsed.title === 'string' ? parsed.title : payload.title,
      body: typeof parsed.body === 'string' ? parsed.body : payload.body,
      url:
        typeof parsed.url === 'string' && parsed.url.startsWith('/') && !parsed.url.startsWith('//')
          ? parsed.url
          : '/notifications',
      tag: typeof parsed.tag === 'string' ? parsed.tag : undefined,
      severity: typeof parsed.severity === 'string' ? parsed.severity : 'info',
      notificationId:
        typeof parsed.notificationId === 'string' ? parsed.notificationId : undefined,
    };
  } catch {
    payload.body = event.data.text() || payload.body;
  }

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(payload.title, {
        body: payload.body,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag: payload.tag,
        requireInteraction: payload.severity === 'critical',
        data: { url: payload.url, notificationId: payload.notificationId },
      }),
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
        for (const client of clientsList) {
          client.postMessage({
            type: 'PUSH_RECEIVED',
            notificationId: payload.notificationId,
            title: payload.title,
          });
        }
      }),
    ]),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl =
    event.notification.data && typeof event.notification.data.url === 'string'
      ? event.notification.data.url
      : '/notifications';
  const targetUrl = rawUrl.startsWith('/') && !rawUrl.startsWith('//') ? rawUrl : '/notifications';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
      for (const client of clientsList) {
        if ('focus' in client) {
          if ('navigate' in client && typeof client.navigate === 'function') {
            client.navigate(targetUrl);
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
