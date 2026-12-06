const VERSION = 'v1';
const CACHE = 'offline-' + VERSION;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(['/offline.html', '/img/icono-192.png']))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.mode !== 'navigate' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(fetch(req).catch(() => caches.match('/offline.html')));
});

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data?.json() ?? {}; } catch (e) { data = {}; }
  event.waitUntil(
    self.registration.showNotification(data.titulo || 'Iglesia Jesús Fuente de Vida', {
      body: data.cuerpo || '',
      icon: '/img/icono-192.png',
      badge: '/img/badge-96.png',
      tag: data.tag || undefined,
      renotify: !!data.tag,
      data: { url: data.url || '/panel.html' },
      lang: 'es',
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/panel.html', self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const c = list.find((w) => new URL(w.url).origin === self.location.origin);
      if (c) {
        return c.focus().then((f) => ('navigate' in (f || c) ? (f || c).navigate(url) : undefined));
      }
      return self.clients.openWindow(url);
    })
  );
});
