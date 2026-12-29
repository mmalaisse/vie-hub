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
    const info = await fetch('https://api.github.com/repos/' + repo, { headers: e, cache: 'no-store' }); if (!info.ok || (await info.json()).private !== true) throw new Error('Le jeton GitHub ne marche pas. Il est faux, expiré, ou n\'a pas accès au dépôt « second-cerveau ».');
    if ((await fetch(u + '?ref=notifs', { headers: e, cache: 'no-store' })).ok) return true;
    const r = await fetch(u, { method: 'PUT', headers: e, body: JSON.stringify({ message: 'Nouvel appareil', branch: 'notifs', content: btoa(JSON.stringify({ endpoint: sub.endpoint, keys: sub.keys, date: new Date().toISOString().slice(0, 10) })) }) });
    if (!r.ok) throw new Error(r.status === 403 || r.status === 404 ? 'Ce jeton ne peut pas écrire. Il lui faut la permission « Contents : Read and write ».' : 'GitHub a refusé (' + r.status + '). Réessaie dans un instant.');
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
  // sans passer par Claude : le jeton collé dans le bandeau est essayé, puis gardé sur l'appareil seulement s'il marche
  const DEPOT = 'mmalaisse/second-cerveau', CREER = 'https://github.com/settings/personal-access-tokens/new?name=Ma+vie&description=Sauvegarde+et+notifs&expires_in=366&contents=write';
  async function relier(texte) {
    const t = (String(texte || '').match(/github_pat_\w{20,}|gh[pousr]_\w{20,}/) || [''])[0]; if (!t) throw new Error('Ce n\'est pas un jeton GitHub : il commence par « github_pat_ ».');
    if (!navigator.onLine) throw new Error('Pas de connexion internet.');
    const av = jeton(); localStorage.setItem('vie:_ghrepo', av.repo || DEPOT); localStorage.setItem('vie:_ghtoken', t);
    try { if (!await activer()) throw new Error('Le téléphone n\'a pas pu être relié. Réessaie.'); }
    catch (e) { for (const [k, v] of [['vie:_ghrepo', av.repo], ['vie:_ghtoken', av.t]]) v ? localStorage.setItem(k, v) : localStorage.removeItem(k); throw e.name === 'TypeError' ? new Error('GitHub ne répond pas. Réessaie dans un instant.') : e; }
    if (window.Sauvegarde) Sauvegarde.maintenant().catch(e => console.warn('Copie en ligne :', e.message)); // l'envoi lit les rappels et le « déjà fait » dans cette copie
    return true;
  }
  const code = () => { const s = lire(); return s ? 'MAVIE-NOTIF:' + btoa(JSON.stringify({ endpoint: s.endpoint, keys: s.keys })) : ''; };

  const CSS = `.nt-b{background:#14532d;color:#fff;border-radius:20px;padding:18px;margin:14px 0;font:16px/1.45 Inter,system-ui,sans-serif}.nt-b b{display:block;font-size:19px;margin-bottom:4px}.nt-b p{margin:0 0 12px}.nt-b ol{margin:0;padding-left:22px}.nt-b textarea{width:100%;margin-top:12px;border:0;border-radius:12px;padding:10px;font:14px monospace}.nt-b .r{display:flex;gap:8px;flex-wrap:wrap}.nt-b button,.nt-b a{font:600 16px Inter,system-ui,sans-serif;border:0;border-radius:14px;min-height:48px;padding:12px 18px;background:#fff;color:#14532d;cursor:pointer;text-decoration:none}.nt-b .s{background:#ffffff26;color:#fff}.nt-b form{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}.nt-b input{flex:1 1 200px;min-width:0;min-height:48px;box-sizing:border-box;border:0;border-radius:14px;padding:10px 14px;font:16px Inter,system-ui,sans-serif;background:#fff;color:#111}.nt-b li a{display:inline;padding:0;min-height:0;background:none;color:#fff;text-decoration:underline}.nt-b [role=status]{margin:10px 0 0}.nt-b [role=status]:empty{display:none}.nt-b summary{font:600 15px Inter,system-ui,sans-serif;cursor:pointer;padding:12px 0;margin-top:6px}`;
  let fini = false;
  function bandeau(hote) {
    if (!hote || !mobile || fini) return; let b = document.getElementById('ntB');
    const s = lire(); if (s && s.ok && window.Notification && Notification.permission === 'granted') { if (b) b.remove(); return; }
    if (!b) { const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); b = document.createElement('section'); b.id = 'ntB'; b.className = 'nt-b'; b.setAttribute('aria-live', 'polite'); hote.prepend(b); }
    if (iphone && !installee()) b.innerHTML = '<b>📱 Configurer mon téléphone</b><p>Sur iPhone, les notifs ne marchent que depuis l\'icône Ma vie :</p><ol><li>Dans Safari, touche Partager, puis « Sur l\'écran d\'accueil ».</li><li>Ouvre Ma vie depuis cette icône.</li><li>Touche « Configurer » ici, en haut de la page.</li></ol>';
    else if (s && window.Notification && Notification.permission === 'granted') {
      if (b.querySelector('form')) return; // ne pas effacer un jeton en train d'être collé
      b.innerHTML = '<b>📱 Dernière étape</b><p>Relie ton téléphone avec un jeton GitHub, une seule fois. Il reste sur cet appareil et active aussi la copie de tes données dans ton dépôt privé.</p><ol><li><a href="' + CREER + '" target="_blank" rel="noopener">Crée le jeton sur GitHub</a> : « Only select repositories », puis <b style="display:inline;font-size:inherit">second-cerveau</b>. Vérifie « Contents : Read and write ».</li><li>Copie-le et colle-le ici.</li></ol><form autocomplete="off"><input type="password" name="jeton" placeholder="github_pat_…" aria-label="Jeton GitHub" autocomplete="off" required><button>Relier</button></form><p role="status"></p><details><summary>Relier sans jeton, avec Claude</summary><div class="r"><button type="button">Copier mon code</button><button class="s" type="button">J\'ai reçu le test</button></div><textarea readonly hidden aria-label="Ton code" rows="4"></textarea></details>';
      b.querySelector('form').onsubmit = async ev => {
        ev.preventDefault(); const f = ev.currentTarget, x = f.querySelector('button'), m = b.querySelector('[role=status]'); if (x.disabled) return; x.disabled = true; x.textContent = 'Un instant…'; m.textContent = '';
        fini = true; // le bandeau ne disparaît pas avant d'avoir dit que c'est bon
        try { await relier(f.elements.jeton.value); b.innerHTML = '<b>✓ Ton téléphone est relié</b><p style="margin:0">Les notifs arrivent maintenant même app fermée. La première fois, un test arrive dans une minute ou deux.</p>'; }
        catch (e) { fini = false; m.textContent = e.message; x.disabled = false; x.textContent = 'Relier'; }
      };
      const D = b.querySelector('details');
      D.querySelectorAll('button')[1].onclick = () => { localStorage.setItem(K, JSON.stringify({ ...lire(), ok: true })); dispatchEvent(new Event('vie-notifs')); };
      D.querySelector('button').onclick = async e => { const x = e.currentTarget, z = b.querySelector('textarea'); try { await navigator.clipboard.writeText(code()); x.textContent = '✓ Copié, colle-le à Claude'; } catch { z.hidden = false; z.value = code(); z.focus(); z.select(); x.textContent = 'Copie le texte ci-dessous'; } };
    } else {
      b.innerHTML = '<b>📱 Configurer mon téléphone</b><p>Deux sortes de notifs : Jarvis le matin avec ta journée, et les rappels de Ma vie. Même quand l\'app est fermée.</p><div class="r"><button type="button">Configurer</button></div>'; const x = b.querySelector('button');
      x.onclick = async () => { x.disabled = true; x.textContent = 'Un instant…'; try { await activer(); bandeau(hote); } catch (e) { if (lire() && Notification.permission === 'granted') return bandeau(hote); b.querySelector('p').textContent = e.message; x.disabled = false; x.textContent = 'Réessayer'; } };
    }
  }
  window.Notifs = { activer, relier, bandeau, lire, code, possible, mobile, get actif() { const s = lire(); return !!(s && s.ok); } };
  let minuteur, occupe = false; // une seule inscription à la fois : deux envois ensemble se gênent
  const go = () => { clearTimeout(minuteur); minuteur = setTimeout(() => { if (occupe) return; occupe = true; entretenir().catch(e => console.warn('notifs', e.message)).finally(() => { occupe = false; }); }, 2000); };
  addEventListener('vie-sauvegarde', () => { const x = lire(); if (x && !x.ok) go(); }); // le jeton vient d'être branché
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', go) : go();
})();
