// Ma vie — fonctionne hors ligne : réseau d'abord, copie en cache si pas d'internet.
const C = 'ma-vie-v16';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => Promise.all(['./annee-2027/','./bibliotheque/','./bilan/','./bras-droit/','./bras-droit/analyse.js','./budget/','./budget/import.js','./calcul/','./cerveau/','./decisions/','./dossiers/','./entretiens/','./focus/','./guide/','./hub/','./journal/','./parole-en/','./parole-fr/','./repas/','./sport/','./semi-ironman/','./commun/prepa.js','./style/','./voyages/','./commun/activite.js','./commun/cerveau-auto.js','./commun/carte-cerveau.js','./commun/carte-cerveau.css','./commun/polices/gabarito.woff2','./commun/google.js','./commun/objectifs.js','./commun/parole.css','./commun/parole.js','./commun/pont.js','./commun/recevoir.js','./commun/qr.js','./hub/accueil.js','./pont-google/Code.gs','./pont-google/appsscript.json','./commun/routine.js','./commun/sauvegarde.js','./commun/notifs.js','./livret-2027/','./sauvegarde/','./commun/store.js','./hub/moteur.js','./manifest.webmanifest','./icons/icon-192.png'].map(u => c.add(u).catch(() => {}))))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // no-cache : redemande au serveur à chaque ouverture, sinon GitHub Pages laisse l'ancienne version 10 minutes
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); return r; }).catch(() => caches.match(e.request)));
});
// notification reçue de l'extérieur, même app fermée
self.addEventListener('push', e => {
  let m = {}; try { m = e.data.json(); } catch { }
  const url = String(m.url || '').startsWith('https://mmalaisse.github.io/') ? m.url : './hub/';
  e.waitUntil(self.registration.showNotification(m.titre || 'Ma vie', { body: m.corps || '', icon: './icons/icon-192.png', badge: './icons/icon-192.png', tag: m.tag || 'vie', renotify: true, data: { url } }));
});
// clic sur une notification : ouvre l'app concernée
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './hub/';
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(ws => { for (const w of ws) if ('focus' in w) { w.navigate(url); return w.focus(); } return self.clients.openWindow(url); }));
});
