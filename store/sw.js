// קודם מהרשת, ואם אין אינטרנט — מה ששמור
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); caches.open('store-1').then((k) => k.put(e.request, c)); } return r; }).catch(() => caches.match(e.request).then((m) => m || Response.error())));
});
