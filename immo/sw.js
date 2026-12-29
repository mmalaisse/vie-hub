// Alertes immo : abonnement séparé de Ma vie. Les alertes reçues restent sur l'appareil, jamais dans ce dépôt public.
const C = 'immo-v1', DONNEES = 'immo-donnees', PAGE = self.registration.scope;
const FICHIERS = ['./', './style.css', './app.js', './manifest.webmanifest', './icon-192.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => Promise.all(FICHIERS.map(u => c.add(u).catch(() => {}))))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(PAGE)) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, k))); } return r; })
    .catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
const annonce = id => 'https://www.immoweb.be/fr/annonce/' + id;
const idOk = id => /^\d{6,10}$/.test(String(id));

async function garder(biens) {
  const c = await caches.open(DONNEES), r = await c.match(PAGE + 'alertes.json');
  const avant = r ? await r.json().catch(() => []) : [], date = new Date().toISOString();
  const neufs = biens.map(b => ({ ...b, date })), ids = new Set(neufs.map(b => String(b.id)));
  await c.put(PAGE + 'alertes.json', new Response(JSON.stringify([...neufs, ...avant.filter(b => !ids.has(String(b.id)))].slice(0, 50))));
}
self.addEventListener('push', e => {
  let m = {}; try { m = e.data.json(); } catch { }
  const biens = (Array.isArray(m.biens) ? m.biens : []).filter(b => b && idOk(b.id));
  e.waitUntil((async () => {
    // La notification d'abord : iPhone coupe l'abonnement si un envoi n'en affiche pas.
    await self.registration.showNotification(m.titre || 'Alertes immo', { body: m.corps || '', icon: './icon-192.png', badge: './icon-192.png', tag: m.tag || 'immo', renotify: true, data: { url: biens.length === 1 && m.total === 1 ? annonce(biens[0].id) : PAGE } });
    if (biens.length) await garder(biens);
    await (await caches.open(DONNEES)).put(PAGE + 'relie', new Response('1')); // un envoi est arrivé : l'appareil est bien relié
    for (const w of await self.clients.matchAll({ type: 'window' })) w.postMessage('maj');
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || PAGE;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(ws => {
    const w = url === PAGE && ws.find(x => x.url.startsWith(PAGE));
    return w ? w.focus() : self.clients.openWindow(url);
  }));
});
