// Ponts entre les apps et vers l'extérieur : noter vite, tout retrouver, mes applis,
// calendrier (.ics), second cerveau en fichiers Markdown et vers un dépôt GitHub privé.
(() => {
  if (window.Pont || !window.Store) return;
  const app = Store.app; if (app !== 'hub' && app !== 'cerveau') return;
  const P = (a, c) => Store.peek(a, c) || {};
  const jour = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const id = () => Store.id();
  const telecharger = (nom, texte, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([texte], { type })); a.download = nom; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };

  // ---------- noter vite : une phrase, rangée dans la bonne app ----------
  const TYPES = { auto: 'Automatique', idee: '💡 Idée', tache: '✅ Tâche', depense: '💶 Dépense', sport: '🥊 Sport', journal: '📓 Journal' };
  function devine(t) {
    if (/(\d+([.,]\d+)?)\s*(€|euros?\b)/i.test(t)) return 'depense';
    if (/\b(kick|boxe|course|couru|courir|footing|nata|nag[ée]|piscine|v[ée]lo|muscu|salle|s[ée]ance|\d+\s*km)\b/i.test(t)) return 'sport';
    if (/^(à faire|a faire|todo|penser à|ne pas oublier|appeler|envoyer|acheter|réserver|payer)\b/i.test(t)) return 'tache';
    if (/^(aujourd'hui|ce matin|ce soir|journée|je me sens)/i.test(t)) return 'journal';
    return 'idee';
  }
  function noter(texte, type) {
    const t = String(texte || '').trim(); if (!t) return '';
    const k = !type || type === 'auto' ? devine(t) : type, ds = jour();
    if (k === 'depense') {
      const m = t.match(/(\d+([.,]\d+)?)\s*(€|euros?\b)?/i); if (!m) return 'Ajoute le montant, par exemple « 12 € pizza ».';
      const note = t.replace(m[0], '').trim().slice(0, 60); Store.poke('budget', 'depenses', id(), { montant: +m[1].replace(',', '.'), categorie: 'autre', note, date: ds, t: Date.now() });
      return 'Dépense de ' + m[1] + ' € ajoutée au Budget ✓';
    }
    if (k === 'sport') {
      const km = t.match(/(\d+([.,]\d+)?)\s*km/i), min = t.match(/(\d+)\s*(min|')/i), h = t.match(/(\d+)\s*h(\d{2})?\b/i);
      Store.poke('sport', 'seances', id(), { date: ds, type: /kick|box/i.test(t) ? 'Kick boxing' : /v[ée]lo/i.test(t) ? 'Vélo' : /nag|nata|piscine/i.test(t) ? 'Natation' : /cour|footing|km/i.test(t) ? 'Course' : 'Musculation', duree: min ? +min[1] : h ? +h[1] * 60 + +(h[2] || 0) : 0, distance: km ? +km[1].replace(',', '.') : 0, effort: 0, fc: 0, note: t });
      return 'Séance ajoutée à Athlete OS ✓';
    }
    if (k === 'tache') { const x = { titre: t, date: ds, fait: false }; Store.poke('hub', 'taches', id(), x); return 'Tâche ajoutée à aujourd\'hui ✓'; }
    if (k === 'journal') { const p = P('journal', 'pages')[ds] || {}; Store.poke('journal', 'pages', ds, { ...p, date: ds, maj: Date.now(), libre: [p.libre, t].filter(Boolean).join('\n') }); return 'Ajouté à ton journal du jour ✓'; }
    Store.poke('cerveau', 'notes', id(), { titre: t.slice(0, 60), texte: t, categorie: 'idees', tags: ['note rapide'], date: ds, source: 'note rapide' });
    return 'Idée rangée dans le second cerveau ✓';
  }

  // ---------- retrouver : cherche dans tout ce que tu as écrit ----------
  const DOSSIER = { annee2027: 'annee-2027', bibliotheque: 'bibliotheque', parolefr: 'parole-fr', paroleen: 'parole-en', italien: '../italienapp' };
  const IGNORE = /^vie:(reglages|_|hub:cache|hub:recaps|activite:|annee2027:(photos|actions))/;
  const textes = v => typeof v === 'string' ? (v.startsWith('data:') || v.length < 2 ? [] : [v]) : v && typeof v === 'object' ? Object.values(v).flatMap(textes) : [];
  const plat = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  function chercher(q) {
    const mots = plat(q).split(/\s+/).filter(Boolean), out = []; if (!mots.length) return out;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i); if (!k.startsWith('vie:') || IGNORE.test(k)) continue;
      const [, a, c] = k.split(':'); if (!c) continue;
      let docs; try { docs = JSON.parse(localStorage.getItem(k)); } catch { continue; }
      for (const [d, v] of Object.entries(docs || {})) {
        if (v && v.auto) continue;
        const t = textes(v).join(' · '), bas = plat(t);
        if (mots.every(m => bas.includes(m))) { const at = Math.max(0, bas.indexOf(mots[0]) - 40); out.push({ app: a, date: (v && (v.date || (/^\d{4}-\d\d-\d\d/.test(d) ? d : ''))) || '', extrait: (at ? '…' : '') + t.slice(at, at + 160) }); }
      }
    }
    return out.sort((x, y) => String(y.date).localeCompare(String(x.date))).slice(0, 40);
  }

  // ---------- calendrier : un fichier .ics que Google Agenda, Apple ou Outlook savent ouvrir ----------
  function ics() {
    const e = s => String(s).replace(/\\/g, '\\\\').replace(/[,;]/g, '\\$&').replace(/\n/g, '\\n');
    const d = x => jour(x).replace(/-/g, ''), l = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ma vie//FR', 'CALSCALE:GREGORIAN'];
    const ev = (uid, debut, titre, extra = []) => l.push('BEGIN:VEVENT', 'UID:' + uid + '@ma-vie', 'DTSTAMP:' + d(new Date()) + 'T000000Z', debut, 'SUMMARY:' + e(titre), ...extra, 'END:VEVENT');
    for (const [g, o] of Object.entries(P('annee2027', 'objectifs'))) {
      if (!o || !o.titre || o.fait) continue;
      (Array.isArray(o.etapes) ? o.etapes : []).forEach((s, i) => { if (!s.fait) ev(g + '-' + i, 'DTSTART;VALUE=DATE:' + d(new Date(2027, s.mois || 0, 1)), (o.emoji || '🎯') + ' ' + s.t); });
      ev(g + '-fin', 'DTSTART;VALUE=DATE:' + d(new Date(2027, (o.mois ?? 11) + 1, 0)), '🏁 ' + o.titre);
    }
    for (const [u, h, t] of [['clarte', '0815', '🎙️ 10 min de clarté à l\'oral'], ['trad', '1245', '🔁 10 min de traduction'], ['calcul', '1815', '🧮 10 min de calcul rapide']])
      ev('routine-' + u, 'DTSTART:' + d(new Date()) + 'T' + h + '00', t, ['DURATION:PT10M', 'RRULE:FREQ=DAILY', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + e(t), 'TRIGGER:PT0M', 'END:VALARM']);
    l.push('END:VCALENDAR'); return l.join('\r\n');
  }

  // ---------- second cerveau en Markdown ----------
  const nomFichier = s => plat(String(s || 'note')).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'note';
  function fichiers() {
    try { window.CerveauAuto && CerveauAuto.alimente(); } catch { }
    const out = {}, index = {};
    for (const [k, n] of Object.entries(P('cerveau', 'notes'))) {
      if (!n || !n.titre) continue; const cat = nomFichier(n.categorie || 'divers');
      const f = 'notes/' + cat + '/' + nomFichier(n.titre) + '-' + nomFichier(k).slice(-10) + '.md';
      out[f] = `---\ntitre: ${JSON.stringify(String(n.titre))}\ndate: ${n.date || ''}\ncategorie: ${n.categorie || ''}\ntags: ${JSON.stringify(n.tags || [])}\n---\n\n# ${n.titre}\n\n${n.texte || ''}\n`;
      (index[cat] = index[cat] || []).push(`- [${n.titre}](${encodeURI(f.slice(6))})`);
    }
    out['notes/README.md'] = '# Notes venues de Ma vie\n\nRéécrites par l\'app : ne pas les modifier ici.\n\n' + Object.keys(index).sort().map(c => '## ' + c + '\n' + index[c].sort().join('\n')).join('\n\n') + '\n';
    return out;
  }

  // ---------- vers GitHub (dépôt privé uniquement ; le jeton reste sur cet appareil) ----------
  const G = () => ({ repo: localStorage.getItem('vie:_ghrepo') || '', token: localStorage.getItem('vie:_ghtoken') || '' });
  async function gh(path, method, body) {
    const r = await fetch('https://api.github.com/repos/' + G().repo + path, { method: method || 'GET', cache: 'no-store', headers: { Authorization: 'Bearer ' + G().token, Accept: 'application/vnd.github+json' }, body: body && JSON.stringify(body) });
    if (!r.ok) { const e = new Error(r.status === 401 ? 'Jeton GitHub refusé.' : r.status === 404 ? 'Dépôt introuvable, ou le jeton n\'y a pas accès.' : r.status === 403 ? 'Le jeton n\'a pas le droit d\'écrire (Contents : Read and write).' : 'GitHub a répondu ' + r.status + '.'); e.status = r.status; throw e; }
    return r.json();
  }
  async function envoyer() {
    if (!G().repo || !G().token) throw new Error('Indique le dépôt et le jeton.');
    const info = await gh('');
    if (info.private !== true) throw new Error('Ce dépôt est public : je n\'envoie rien. Mets-le en privé.');
    const br = info.default_branch || 'main'; let ref;
    try { ref = await gh('/git/ref/heads/' + br); }
    catch (e) { if (e.status !== 409 && e.status !== 404) throw e; await gh('/contents/.gitkeep', 'PUT', { message: 'Démarrage', content: '' }); ref = await gh('/git/ref/heads/' + br); }
    const f = fichiers(), avant = JSON.parse(localStorage.getItem('vie:_ghpaths') || '{}')[G().repo] || [];
    const base = (await gh('/git/commits/' + ref.object.sha)).tree.sha;
    const presents = new Set((await gh('/git/trees/' + base + '?recursive=1')).tree.map(x => x.path));
    const tree = Object.entries(f).map(([path, content]) => ({ path, mode: '100644', type: 'blob', content }))
      .concat(avant.filter(p => p.startsWith('notes/') && !f[p] && presents.has(p)).map(path => ({ path, mode: '100644', type: 'blob', sha: null })));
    const t = await gh('/git/trees', 'POST', { base_tree: base, tree });
    if (t.sha !== base) { const c = await gh('/git/commits', 'POST', { message: 'Mise à jour du ' + jour(), tree: t.sha, parents: [ref.object.sha] }); await gh('/git/refs/heads/' + br, 'PATCH', { sha: c.sha }); }
    localStorage.setItem('vie:_ghpaths', JSON.stringify({ [G().repo]: Object.keys(f) })); localStorage.setItem('vie:_ghdate', jour());
    return Object.keys(f).length - 1;
  }

  // ---------- affichage ----------
  const APPLIS = [['🇮🇹', 'Italiano Mio', '../../italienapp/'], ['🎓', 'Blocus Hub', 'https://mmalaisse.github.io/App--tude-/'], ['📅', 'Agenda', 'https://calendar.google.com/'], ['✉️', 'Gmail', 'https://mail.google.com/'], ['📁', 'Drive', 'https://drive.google.com/'], ['🤖', 'Claude', 'https://claude.ai/'], ['💬', 'WhatsApp', 'https://web.whatsapp.com/'], ['🗒️', 'Notion', 'https://www.notion.so/'], ['📨', 'Outlook', 'https://outlook.live.com/mail/'], ['👥', 'Teams', 'https://teams.microsoft.com/'], ['💼', 'LinkedIn', 'https://www.linkedin.com/'], ['📸', 'Instagram', 'https://www.instagram.com/'], ['🎵', 'Spotify', 'https://open.spotify.com/'], ['⌚', 'Garmin', 'https://connect.garmin.com/'], ['🚆', 'Trains BE', 'https://www.belgiantrain.be/fr'], ['🚄', 'Trenitalia', 'https://www.trenitalia.com/']];
  const CSS = `.pont{background:var(--card,#fffdf9);color:var(--ink,#1c1a17);border:1px solid var(--line,#e4ddd1);border-radius:18px;padding:16px;margin:16px 0;font:15px/1.45 Inter,system-ui,sans-serif}
.pont h2{font:600 19px Inter,system-ui,sans-serif;margin:0 0 8px;color:var(--ink,#1c1a17)}.pont .r{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.pont input,.pont select{font:16px Inter,system-ui,sans-serif;border:1px solid var(--line,#e4ddd1);border-radius:10px;padding:10px;background:var(--card,#fffdf9);color:var(--ink,#1c1a17);min-width:0}
.pont input.g{flex:1 1 200px}.pont button,.pont a.p{font:600 14px Inter,system-ui,sans-serif;border:1px solid var(--line,#e4ddd1);background:var(--card,#fffdf9);color:var(--ink,#1c1a17);border-radius:10px;min-height:42px;padding:8px 13px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:6px}
.pont button.v{background:#15803d;border-color:#15803d;color:#fff}.pont small{color:var(--mute,#6f685e)}.pont .res p{margin:8px 0;border-top:1px solid var(--line,#e4ddd1);padding-top:8px;overflow-wrap:anywhere}.pont details summary{cursor:pointer;font-weight:600;min-height:32px}`;
  const boite = (idb, html) => { const s = document.createElement('section'); s.className = 'pont'; s.id = idb; s.innerHTML = html; return s; };
  const msg = (e, t) => { e.textContent = t; };

  function monterHub(hote) {
    const n = boite('noter', `<h2>✍️ Noter vite</h2><form class="r" id="nvF"><input class="g" id="nvT" placeholder="12 € pizza · course 5 km 30 min · appeler papa · une idée…" aria-label="Noter vite"><select id="nvK" aria-label="Où ranger">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select><button class="v">Noter</button></form><small id="nvS" role="status"></small>
      <div class="r" style="margin-top:10px"><input class="g" id="rtQ" type="search" placeholder="🔍 Retrouver dans toutes mes apps…" aria-label="Retrouver"></div><div class="res" id="rtR"></div>`);
    const pose = (e, ou) => { const s = document.getElementById(ou); s ? s.replaceWith(e) : hote.prepend(e); };
    pose(n, 'placeNote');
    // ---- ma semaine : ce qui a été fait, comparé à la semaine passée ----
    const w = boite('semaine', ''); pose(w, 'placeSem');
    const semaine = () => {
      if (!window.Activite) return; const lundi = new Date(); lundi.setHours(12); lundi.setDate(lundi.getDate() - (lundi.getDay() + 6) % 7);
      const avantL = new Date(lundi); avantL.setDate(avantL.getDate() - 7); const d1 = jour(lundi), d0 = jour(avantL), tout = Activite.items();
      const cur = tout.filter(x => x.date >= d1), old = tout.filter(x => x.date >= d0 && x.date < d1), par = {};
      for (const x of cur) (par[x.app] = par[x.app] || new Set()).add(x.date);
      const jours = l => new Set(l.map(x => x.date)).size;
      w.innerHTML = `<h2>📊 Ce que j'ai fait cette semaine</h2><small>${jours(cur)} jour(s) actif(s) sur 7 · semaine passée : ${jours(old)}</small><div class="r" style="margin-top:8px">${Object.entries(par).sort((a, b) => b[1].size - a[1].size).map(([k, v]) => `<a class="p" href="../${DOSSIER[k] || (k === 'annee2027' ? 'annee-2027' : k)}/">${(Activite.APPS[k] || ['•', k]).join(' ')} · ${v.size} j</a>`).join('') || '<small>Rien encore cette semaine. Commence par « Noter vite ».</small>'}</div>`;
    };
    semaine(); w.rafraichir = semaine;
    const liens = () => Object.entries(P('hub', 'liens')).filter(([, v]) => v && /^https?:\/\//.test(v.u));
    const a = boite('applis', `<h2>🔗 Mes applis</h2><div class="r" id="apL"></div><details style="margin-top:8px"><summary>Ajouter une appli ou un site</summary><form class="r" id="apF" style="margin-top:8px"><input id="apN" placeholder="Nom (ex. Strava)" aria-label="Nom" required><input class="g" id="apU" type="url" placeholder="https://…" aria-label="Adresse" required><button>Ajouter</button></form></details>
      <div class="r" style="margin-top:10px"><button id="icsB">📅 Mettre objectifs et routine dans mon calendrier</button></div><small>Télécharge un fichier à ouvrir avec ton agenda. Sur Android, tu peux aussi « Partager » un texte ou un lien depuis n'importe quelle appli vers Ma vie (app installée).</small>`);
    const apres = document.getElementById('activite'); apres ? hote.insertBefore(a, apres) : hote.appendChild(a);
    const rendre = () => { document.getElementById('apL').innerHTML = APPLIS.map(([e, t, u]) => `<a class="p" href="${u}" ${u.startsWith('http') ? 'target="_blank" rel="noopener"' : ''}>${e} ${t}</a>`).join('') + liens().map(([k, v]) => `<span class="r" style="gap:2px"><a class="p" href="${esc(v.u)}" target="_blank" rel="noopener">🔗 ${esc(v.n)}</a><button data-x="${esc(k)}" aria-label="Retirer ${esc(v.n)}">×</button></span>`).join(''); };
    rendre();
    a.addEventListener('click', ev => { const x = ev.target.closest('[data-x]'); if (x) { const k = x.dataset.x; Store.del('liens', k).then(rendre); } });
    document.getElementById('apF').onsubmit = ev => { ev.preventDefault(); const u = document.getElementById('apU').value.trim(); if (!/^https?:\/\//.test(u)) return; Store.put('liens', id(), { n: document.getElementById('apN').value.trim(), u }).then(rendre); ev.target.reset(); };
    document.getElementById('icsB').onclick = () => telecharger('ma-vie.ics', ics(), 'text/calendar');
    const S = document.getElementById('nvS'), T = document.getElementById('nvT');
    document.getElementById('nvF').onsubmit = ev => { ev.preventDefault(); const r = noter(T.value, document.getElementById('nvK').value); if (!r) return; msg(S, r); if (r.endsWith('✓')) { T.value = ''; dispatchEvent(new CustomEvent('objectifs')); semaine(); } };
    document.getElementById('rtQ').oninput = ev => { const q = ev.target.value.trim(), A = (window.Activite && Activite.APPS) || {}; const l = q.length > 1 ? chercher(q) : []; document.getElementById('rtR').innerHTML = l.map(x => `<p><a href="../${DOSSIER[x.app] || x.app}/"><b>${(A[x.app] || ['•', x.app]).join(' ')}</b></a> <small>${esc(x.date)}</small><br>${esc(x.extrait)}</p>`).join('') || (q.length > 1 ? '<p><small>Rien trouvé.</small></p>' : ''); };
    // arrivée par « Partager vers Ma vie », par le raccourci « Noter », ou par Jarvis (#noter=texte, jamais envoyé au serveur)
    const u = new URL(location.href), recu = [u.searchParams.get('titre'), u.searchParams.get('texte'), u.searchParams.get('lien'), new URLSearchParams(u.hash.slice(1)).get('noter')].filter(Boolean).join(' ').trim();
    if (recu) { T.value = recu.slice(0, 1000); msg(S, 'Reçu d\'une autre appli : choisis où le ranger puis touche « Noter ».'); history.replaceState(null, '', u.pathname); }
    if (recu || location.hash === '#noter') setTimeout(() => { n.scrollIntoView(); T.focus(); }, 500);
  }

  function monterCerveau(hote) {
    const s = boite('exporte', `<h2>📤 Sortir mon cerveau</h2><div class="r"><button id="mdB">Télécharger tout en un fichier texte</button></div><small>Pour le donner à Claude ou à une autre IA.</small>
      <details style="margin-top:12px" ${G().repo ? '' : 'open'}><summary>Envoyer vers mon dépôt GitHub privé</summary>
      <ol style="padding-left:18px;margin:8px 0"><li>Crée un <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">jeton « fine-grained »</a> : « Only select repositories » → ce dépôt seulement ; permission <b>Contents → Read and write</b>.</li><li>Colle-le ici. Il reste sur cet appareil.</li></ol>
      <form class="r" id="ghF"><input class="g" id="ghR" placeholder="tonpseudo/second-cerveau" aria-label="Dépôt" value="${esc(G().repo || 'mmalaisse/second-cerveau')}"><input class="g" id="ghT" type="password" placeholder="${G().token ? 'Jeton enregistré' : 'github_pat_…'}" aria-label="Jeton" autocomplete="off"><button class="v">Envoyer</button><button type="button" id="ghX">Oublier le jeton</button></form></details><small id="ghS" role="status">${localStorage.getItem('vie:_ghdate') ? 'Dernier envoi : ' + esc(localStorage.getItem('vie:_ghdate')) : ''}</small>`);
    const apres = document.getElementById('activite'); apres ? hote.insertBefore(s, apres) : hote.appendChild(s);
    const S = document.getElementById('ghS');
    const lance = async () => { msg(S, 'Envoi…'); try { msg(S, (await envoyer()) + ' notes envoyées ✓ (ensuite : tous les 2 jours, à l\'ouverture)'); } catch (e) { msg(S, e.message); } };
    document.getElementById('mdB').onclick = () => { const f = fichiers(); telecharger('second-cerveau-' + jour() + '.md', Object.entries(f).filter(([p]) => p.startsWith('notes/')).map(([, t]) => t.replace(/^---[\s\S]*?---\n/, '')).join('\n---\n'), 'text/markdown'); };
    document.getElementById('ghF').onsubmit = ev => { ev.preventDefault(); const r = document.getElementById('ghR').value.trim().replace(/^https:\/\/github\.com\//, '').replace(/(\.git)?\/?$/, ''), t = document.getElementById('ghT').value.trim(); if (!/^[\w.-]+\/[\w.-]+$/.test(r)) return msg(S, 'Écris le dépôt sous la forme pseudo/nom.'); localStorage.setItem('vie:_ghrepo', r); if (t) localStorage.setItem('vie:_ghtoken', t); document.getElementById('ghT').value = ''; lance(); };
    document.getElementById('ghX').onclick = () => { localStorage.removeItem('vie:_ghtoken'); msg(S, 'Jeton effacé de cet appareil.'); };
  }

  window.Pont = { noter, chercher, ics, fichiers, envoyer };
  const demarre = () => setTimeout(() => {
    const hote = document.querySelector('.wrap'); if (!hote) return;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    app === 'hub' ? monterHub(hote) : monterCerveau(hote);
    if (G().token && G().repo && (!localStorage.getItem('vie:_ghdate') || Date.now() - new Date(localStorage.getItem('vie:_ghdate') + 'T00:00') >= 2 * 864e5) && navigator.onLine) envoyer().then(() => dispatchEvent(new Event('envoye'))).catch(e => console.warn(e));
  }, 600);
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', demarre) : demarre();
})();
