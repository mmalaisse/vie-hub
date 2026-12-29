// Active les notifications sur cet appareil. L'envoi part du dépôt privé (branche « notifs », envoyer.js).
(() => {
  // Clé publique par nature, la même que commun/notifs.js.
  const CLE = 'BAzGukExmIwEFprPAHNLrO55YFYbNHjPShFv9oLc1KwkSnHSloCiRBWQvfExwGlZ6KGGZOUzHDekw4uyxjF_sf8';
  const RANGE = 'immo:range', DONNEES = 'immo-donnees', PAGE = new URL('./', location.href).href;
  const $ = id => document.getElementById(id), nf = new Intl.NumberFormat('fr-BE', { maximumFractionDigits: 0 });
  const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const mobile = iphone || /Android/.test(navigator.userAgent);
  const installee = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const possible = 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
  const octets = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const lire = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
  const ecrire = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { } };
  const donnee = async n => (await caches.open(DONNEES)).match(PAGE + n);
  let reg;

  // `serviceWorker.ready` peut rendre celui de Ma vie (dossier parent) : on attend le nôtre.
  async function pret() {
    reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
    const w = reg.active || reg.waiting || reg.installing;
    if (!reg.active) await new Promise((ok, ko) => w.addEventListener('statechange', () => (w.state === 'activated' ? ok() : w.state === 'redundant' && ko(new Error('Installation interrompue. Recharge la page.')))));
    return reg;
  }
  const abonnement = s => { const j = s.toJSON(); return { endpoint: j.endpoint, keys: j.keys, sujet: 'immo', appareil: iphone ? 'iPhone' : mobile ? 'Android' : 'PC', date: new Date().toISOString().slice(0, 10) }; };

  // Si le jeton GitHub de Ma vie est sur cet appareil, il se relie tout seul. Sinon : code à coller à Claude.
  async function ranger(sub) {
    const repo = lire('vie:_ghrepo'), t = lire('vie:_ghtoken'); if (!repo || !t) return false;
    const a = abonnement(sub), h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(a.endpoint)))].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('');
    const base = 'https://api.github.com/repos/' + repo, e = { Authorization: 'Bearer ' + t, Accept: 'application/vnd.github+json' };
    const info = await fetch(base, { headers: e, cache: 'no-store' });
    if (!info.ok || (await info.json()).private !== true) return false; // jamais dans un dépôt public
    const u = base + '/contents/abonnements/' + h + '.json';
    if (!(await fetch(u + '?ref=notifs', { headers: e, cache: 'no-store' })).ok) {
      const r = await fetch(u, { method: 'PUT', headers: e, body: JSON.stringify({ message: 'Nouvel appareil (immo)', branch: 'notifs', content: btoa(JSON.stringify(a)) }) });
      if (!r.ok) return false;
    }
    ecrire(RANGE, a.endpoint); return true;
  }

  async function activer() {
    if (await Notification.requestPermission() !== 'granted') return;
    const r = reg && reg.active ? reg : await pret();
    const s = (await r.pushManager.getSubscription()) || await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: octets(CLE) });
    await ranger(s).catch(() => false);
  }
  async function desactiver() {
    const s = await reg.pushManager.getSubscription(); if (s) await s.unsubscribe();
    ecrire(RANGE, ''); await (await caches.open(DONNEES)).delete(PAGE + 'relie');
  }
  const essai = () => reg.showNotification('🏠 Test : ça marche', { body: 'Les alertes immo s\'afficheront comme ça.', icon: './icon-192.png', tag: 'immo-test', data: { url: PAGE } });
  async function copier() {
    const s = await reg.pushManager.getSubscription(), t = 'IMMO-NOTIF:' + btoa(JSON.stringify(abonnement(s)));
    try { await navigator.clipboard.writeText(t); $('retour').textContent = 'Copié. Colle-le à Claude.'; }
    catch { $('code').hidden = false; $('code').value = t; $('code').select(); $('retour').textContent = 'Copie le texte ci-dessus, puis colle-le à Claude.'; }
  }

  function bouton(texte, action, second) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = texte; if (second) b.className = 'second';
    b.onclick = async () => {
      b.disabled = true; $('retour').textContent = '';
      try { await action(); } catch (e) { $('retour').textContent = e.name === 'AbortError' ? 'Le navigateur n\'a pas pu joindre son service de notifications. Dans Brave ou Opera, essaie avec Chrome ou Edge.' : 'Échec : ' + e.message; }
      b.disabled = false; if (action !== copier && action !== essai) await etat();
    };
    return b;
  }
  function montrer(titre, texte, boutons = [], etapes = [], actif = false) {
    $('titre').textContent = titre; $('texte').textContent = texte; $('carte').className = actif ? 'actif' : ''; $('code').hidden = true; if (actif) $('retour').textContent = '';
    $('etapes').hidden = !etapes.length; $('etapes').replaceChildren(...etapes.map(t => { const l = document.createElement('li'); l.textContent = t; return l; }));
    $('boutons').replaceChildren(...boutons);
  }
  async function etat() {
    if (iphone && !installee) return montrer('Installe d\'abord l\'app', 'Sur iPhone, les notifications ne marchent que depuis l\'écran d\'accueil.', [], ['Dans Safari, touche Partager, puis « Sur l\'écran d\'accueil ».', 'Ouvre « Alertes immo » depuis la nouvelle icône.', 'Touche « Activer les notifications ».']);
    if (!possible) return montrer('Navigateur non compatible', 'Ouvre cette page dans Chrome, Edge, Firefox ou Safari, en version récente et hors navigation privée.');
    if (Notification.permission === 'denied') return montrer('Notifications bloquées', mobile ? 'Autorise-les dans les réglages du téléphone, rubrique Notifications, puis reviens ici.' : 'Clique sur l\'icône à gauche de l\'adresse de la page, autorise les notifications, puis recharge.');
    const s = reg && await reg.pushManager.getSubscription();
    if (Notification.permission !== 'granted' || !s) return montrer('Notifications désactivées', mobile ? 'Elles arriveront sur ce téléphone, même app fermée.' : 'Elles arriveront sur ce PC, même page fermée.', [bouton('Activer les notifications', activer)]);
    const fin = [bouton('Voir un exemple', essai, true), bouton('Désactiver', desactiver, true)];
    if (await donnee('relie')) return montrer('Notifications activées', 'Cet appareil reçoit les alertes immo.', fin, [], true);
    if (lire(RANGE) === s.endpoint) return montrer('Presque prêt', 'Appareil relié. Une notification de confirmation arrive dans une minute ou deux.', fin);
    montrer('Dernière étape', 'Copie le code de cet appareil et colle-le à Claude. Il le relie et tu reçois une confirmation.', [bouton('Copier mon code', copier), ...fin]);
  }

  async function alertes() {
    if (!('caches' in window)) return;
    const r = await donnee('alertes.json'), l = r ? await r.json().catch(() => []) : [];
    $('vide').hidden = l.length > 0;
    $('liste').replaceChildren(...l.map(b => {
      const li = document.createElement('li'), a = document.createElement('a');
      a.href = 'https://www.immoweb.be/fr/annonce/' + encodeURIComponent(b.id); a.target = '_blank'; a.rel = 'noopener noreferrer';
      const met = (tag, t) => { const x = document.createElement(tag); x.textContent = t; a.append(x); };
      met('b', b.commune || 'Bruxelles'); met('strong', nf.format(b.prix) + ' €');
      met('span', [b.rapport && 'maison de rapport', b.rendement && String(b.rendement).replace('.', ',') + ' % brut', b.surface && nf.format(b.surface) + ' m²', b.surface && nf.format(b.prix / b.surface) + ' €/m²', b.special, b.avant && 'avant ' + nf.format(b.avant) + ' €'].filter(Boolean).join(', '));
      met('span', new Date(b.date).toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' }));
      li.append(a); return li;
    }));
  }

  const tout = () => Promise.all([etat(), alertes()]).catch(e => { $('retour').textContent = e.message; });
  (async () => {
    if (possible) try {
      await pret();
      navigator.serviceWorker.addEventListener('message', tout);
      const s = await reg.pushManager.getSubscription();
      if (s && lire(RANGE) !== s.endpoint) await ranger(s).catch(() => false); // l'adresse a changé, ou le jeton est arrivé après
    } catch (e) { $('retour').textContent = e.message; }
    await tout();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) tout(); });
  })();
})();
