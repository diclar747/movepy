// Service worker de MovePy (scope "/"): PWA instalable y offline para pasajero, conductor y admin,
// más notificaciones push (Web Push / VAPID).
const VERSION = 'movepy-v13';
const SHELL = `${VERSION}-shell`;
const RUNTIME = `${VERSION}-runtime`;

// Lo mínimo para abrir cada app sin conexión.
const PRECACHE = [
  '/', '/offline.html',
  '/pasajero/', '/pasajero/app.js', '/pasajero/app.css', '/pasajero/manifest.webmanifest',
  '/conductor/', '/conductor/app.js', '/conductor/app.css', '/conductor/manifest.webmanifest',
  '/admin/', '/admin/app.js', '/admin/app.css', '/admin/manifest.webmanifest',
  '/shared/movepy.css', '/shared/movepy.js', '/shared/pwa.js', '/shared/pwa.css', '/shared/theme.js', '/shared/welcome.js', '/shared/welcome.css', '/shared/theme-dark.css',
  '/shared/icons/pasajero-192.png', '/shared/icons/conductor-192.png', '/shared/icons/admin-192.png', '/shared/icons/badge-96.png',
];
// Terceros que vale la pena guardar (librerías y fuentes versionadas).
const CACHEABLE_HOSTS = ['unpkg.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    // allSettled: un recurso faltante no impide instalar.
    await Promise.allSettled(PRECACHE.map((url) => cache.add(new Request(url, { cache: 'reload' }))));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('movepy-') && !k.startsWith(VERSION)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Nunca cachear la API, el tiempo real, pagos ni archivos privados.
  if (url.origin === self.location.origin && (url.pathname.startsWith('/v1/') || url.pathname.startsWith('/socket.io/'))) return;

  if (req.mode === 'navigate') {
    // Pantallas: red primero (siempre lo último), caché si no hay conexión.
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req, { cache: 'no-cache' });
        const cache = await caches.open(SHELL);
        cache.put(appShellKey(url), fresh.clone());
        return fresh;
      } catch {
        return (await caches.match(appShellKey(url))) || (await caches.match('/offline.html'));
      }
    })());
    return;
  }

  const sameOrigin = url.origin === self.location.origin;
  if (sameOrigin) {
    // Código propio: red primero (cada deploy se ve al instante) y caché solo como respaldo sin conexión.
    event.respondWith((async () => {
      const cache = await caches.open(SHELL);
      try {
        // no-cache: siempre se revalida con el servidor (Cloudflare indica a los navegadores guardar 4 h).
        const res = await fetch(req, { cache: 'no-cache' });
        if (res.ok) cache.put(req, res.clone());
        return res;
      } catch {
        return (await cache.match(req)) || Response.error();
      }
    })());
  } else if (CACHEABLE_HOSTS.includes(url.hostname)) {
    // Librerías y fuentes versionadas de terceros: caché inmediata y actualización en segundo plano.
    event.respondWith((async () => {
      const cache = await caches.open(RUNTIME);
      const cached = await cache.match(req);
      const network = fetch(req).then((res) => {
        if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
        return res;
      }).catch(() => cached);
      return cached || network;
    })());
  }
});

/** Cada app se cachea bajo su raíz (/pasajero/?source=pwa → /pasajero/). */
function appShellKey(url) {
  const app = url.pathname.match(/^\/(pasajero|conductor|admin)\//);
  return app ? `/${app[1]}/` : url.pathname === '/' || url.pathname === '/index.html' ? '/' : url.pathname;
}

// ---------- notificaciones push ----------
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: 'MovePy', body: event.data?.text() ?? '' }; }
  const app = (data.url || '').match(/^\/(conductor|admin)\//)?.[1] ?? 'pasajero';
  event.waitUntil(self.registration.showNotification(data.title || 'MovePy', {
    body: data.body || '',
    tag: data.tag || undefined,
    renotify: !!data.tag,
    requireInteraction: !!data.requireInteraction,
    icon: `/shared/icons/${app}-192.png`,
    badge: '/shared/icons/badge-96.png',
    data: { url: data.url || '/' },
    vibrate: data.requireInteraction ? [200, 100, 200, 100, 300] : [120],
  }));
});

// Al tocar la notificación: enfoca la pestaña de esa app o abre una nueva.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin);
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const sameApp = tabs.find((c) => new URL(c.url).pathname.startsWith(target.pathname.split('#')[0]) && 'focus' in c);
    if (sameApp) { await sameApp.focus(); if (target.hash) sameApp.navigate?.(target.href); return; }
    await self.clients.openWindow(target.href);
  })());
});
