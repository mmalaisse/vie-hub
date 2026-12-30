// Jarvis : ses propres notifications, séparées de celles de Ma vie. Le dernier debrief reste sur le téléphone.
const C = 'jarvis-v1', DERNIER = './dernier.json';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(['./', './manifest.webmanifest', './icone-192.png']))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.endsWith('/dernier.json')) return e.respondWith(caches.open(C).then(c => c.match(DERNIER)).then(r => r || new Response('null')));
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.open(C).then(c => c.match(e.request))));
});
self.addEventListener('push', e => {
  let m = {}; try { m = e.data.json(); } catch { }
  const titre = String(m.titre || 'Jarvis'), corps = String(m.corps || '');
  e.waitUntil(Promise.all([
    self.registration.showNotification(titre, { body: corps, icon: './icone-192.png', badge: './icone-192.png', tag: m.tag || 'jarvis', renotify: true }),
    m.tag === 'jarvis-bienvenue' ? null : caches.open(C).then(c => c.put(DERNIER, new Response(JSON.stringify({ titre, corps, date: Date.now() }))))
      .then(() => self.clients.matchAll({ type: 'window' })).then(ws => ws.forEach(w => w.postMessage('debrief'))),
  ]));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(ws => { for (const w of ws) if (w.url.includes('/jarvis/')) return w.focus(); return self.clients.openWindow('./'); }));
});
