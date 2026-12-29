// Vraies notifications, même app fermée : le téléphone s'abonne, GitHub Actions (dépôt privé, branche « notifs ») envoie.
// La clé ci-dessous est publique par nature ; la clé privée est un secret du dépôt privé.
(() => {
  const CLE = 'BAzGukExmIwEFprPAHNLrO55YFYbNHjPShFv9oLc1KwkSnHSloCiRBWQvfExwGlZ6KGGZOUzHDekw4uyxjF_sf8', K = 'vie:_gpush';
  const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const mobile = iphone || /Android/.test(navigator.userAgent);
  const installee = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const lire = () => { try { return JSON.parse(localStorage.getItem(K) || 'null'); } catch { return null; } };
  const octets = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const possible = () => 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
  const jeton = () => ({ repo: localStorage.getItem('vie:_ghrepo') || '', t: localStorage.getItem('vie:_ghtoken') || '' });
  async function ranger(sub) {
    const { repo, t } = jeton(); if (!repo || !t) return false;
    const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sub.endpoint)))].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('');
    const u = 'https://api.github.com/repos/' + repo + '/contents/abonnements/' + h + '.json', e = { Authorization: 'Bearer ' + t, Accept: 'application/vnd.github+json' };
    const info = await fetch('https://api.github.com/repos/' + repo, { headers: e, cache: 'no-store' }); if (!info.ok || (await info.json()).private !== true) throw new Error('Le jeton GitHub ne marche pas. Vérifie-le dans « Mes sauvegardes ».');
    if ((await fetch(u + '?ref=notifs', { headers: e, cache: 'no-store' })).ok) return true;
    const r = await fetch(u, { method: 'PUT', headers: e, body: JSON.stringify({ message: 'Nouvel appareil', branch: 'notifs', content: btoa(JSON.stringify({ endpoint: sub.endpoint, keys: sub.keys, date: new Date().toISOString().slice(0, 10) })) }) });
    if (!r.ok) throw new Error('GitHub a refusé (' + r.status + '). Vérifie le jeton dans « Mes sauvegardes ».');
    return true;
  }
  // à appeler depuis un clic : iPhone et Android l'exigent
  async function activer() {
    if (!possible()) throw new Error(iphone && !installee() ? 'Ouvre Ma vie depuis son icône sur l\'écran d\'accueil, puis réessaie.' : 'Ce navigateur ne sait pas recevoir de notifications.');
    const p = await Notification.requestPermission();
    if (p !== 'granted') throw new Error(iphone ? 'Refusé. Réglages iPhone → Notifications → Ma vie → Autoriser.' : 'Refusé. Appui long sur l\'icône Ma vie → Infos → Notifications → Autoriser.');
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: octets(CLE) });
    const s = sub.toJSON(), etat = { endpoint: s.endpoint, keys: s.keys, ok: false }; localStorage.setItem(K, JSON.stringify(etat));
    etat.ok = await ranger(s); localStorage.setItem(K, JSON.stringify(etat)); dispatchEvent(new Event('vie-notifs')); return etat.ok;
  }
  // l'adresse d'envoi peut changer, ou le jeton arriver après : on remet à jour sans rien demander
  async function entretenir() {
    if (!possible() || Notification.permission !== 'granted' || !lire()) return;
    const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription(), av = lire(); if (!sub) return localStorage.removeItem(K);
    const s = sub.toJSON(); if (av.ok && av.endpoint === s.endpoint) return;
    const ok = await ranger(s); localStorage.setItem(K, JSON.stringify({ endpoint: s.endpoint, keys: s.keys, ok })); dispatchEvent(new Event('vie-notifs'));
  }
  const code = () => { const s = lire(); return s ? 'MAVIE-NOTIF:' + btoa(JSON.stringify({ endpoint: s.endpoint, keys: s.keys })) : ''; };

  const CSS = `.nt-b{background:#14532d;color:#fff;border-radius:20px;padding:18px;margin:14px 0;font:16px/1.45 Inter,system-ui,sans-serif}.nt-b b{display:block;font-size:19px;margin-bottom:4px}.nt-b p{margin:0 0 12px}.nt-b ol{margin:0;padding-left:22px}.nt-b textarea{width:100%;margin-top:12px;border:0;border-radius:12px;padding:10px;font:14px monospace}.nt-b .r{display:flex;gap:8px;flex-wrap:wrap}.nt-b button,.nt-b a{font:600 16px Inter,system-ui,sans-serif;border:0;border-radius:14px;min-height:48px;padding:12px 18px;background:#fff;color:#14532d;cursor:pointer;text-decoration:none}.nt-b .s{background:#ffffff26;color:#fff}`;
  function bandeau(hote) {
    if (!hote || !mobile) return; let b = document.getElementById('ntB');
    const s = lire(); if (s && s.ok && window.Notification && Notification.permission === 'granted') { if (b) b.remove(); return; }
    if (!b) { const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); b = document.createElement('section'); b.id = 'ntB'; b.className = 'nt-b'; b.setAttribute('aria-live', 'polite'); hote.prepend(b); }
    if (iphone && !installee()) b.innerHTML = '<b>📱 Configurer mon téléphone</b><p>Sur iPhone, les notifs ne marchent que depuis l\'icône Ma vie :</p><ol><li>Dans Safari, touche Partager, puis « Sur l\'écran d\'accueil ».</li><li>Ouvre Ma vie depuis cette icône.</li><li>Touche « Configurer » ici, en haut de la page.</li></ol>';
    else if (s && window.Notification && Notification.permission === 'granted') {
      b.innerHTML = '<b>📱 Dernière étape</b><p>Ton téléphone est prêt. Copie ton code, puis colle-le à Claude dans ta conversation : il relie le téléphone et tu reçois un test.</p><div class="r"><button type="button">Copier mon code</button><a class="s" href="https://claude.ai/code">Ouvrir Claude</a><button class="s" type="button">J\'ai reçu le test</button></div><textarea readonly hidden aria-label="Ton code" rows="4"></textarea>';
      b.querySelectorAll('button')[1].onclick = () => { localStorage.setItem(K, JSON.stringify({ ...lire(), ok: true })); dispatchEvent(new Event('vie-notifs')); };
      b.querySelector('button').onclick = async e => { const x = e.currentTarget, z = b.querySelector('textarea'); try { await navigator.clipboard.writeText(code()); x.textContent = '✓ Copié, colle-le à Claude'; } catch { z.hidden = false; z.value = code(); z.focus(); z.select(); x.textContent = 'Copie le texte ci-dessous'; } };
    } else {
      b.innerHTML = '<b>📱 Configurer mon téléphone</b><p>Deux sortes de notifs : Jarvis le matin avec ta journée, et les rappels de Ma vie. Même quand l\'app est fermée.</p><div class="r"><button type="button">Configurer</button></div>'; const x = b.querySelector('button');
      x.onclick = async () => { x.disabled = true; x.textContent = 'Un instant…'; try { await activer(); bandeau(hote); } catch (e) { if (lire() && Notification.permission === 'granted') return bandeau(hote); b.querySelector('p').textContent = e.message; x.disabled = false; x.textContent = 'Réessayer'; } };
    }
  }
  window.Notifs = { activer, bandeau, lire, code, possible, mobile, get actif() { const s = lire(); return !!(s && s.ok); } };
  let minuteur, occupe = false; // une seule inscription à la fois : deux envois ensemble se gênent
  const go = () => { clearTimeout(minuteur); minuteur = setTimeout(() => { if (occupe) return; occupe = true; entretenir().catch(e => console.warn('notifs', e.message)).finally(() => { occupe = false; }); }, 2000); };
  addEventListener('vie-sauvegarde', () => { const x = lire(); if (x && !x.ok) go(); }); // le jeton vient d'être branché
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', go) : go();
})();
