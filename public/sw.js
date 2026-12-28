/* Lets Marge open without a connection: newest version when online, the saved copy when not. */
const NAME = 'marge-app-pdf-v2';
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(['/', '/boot.js', '/peek.js', '/grain.png', '/host.js', '/app.js', '/verbs.js', '/verbs.json', '/ink.js', '/zip.js', '/pdf.min.js', '/pdf.worker.min.js', '/pdf-lib.min.js', '/icon-192.png'])).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok && !u.search) { const copy = r.clone(); e.waitUntil(caches.open(NAME).then(c => c.put(e.request, copy))); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
});
