// Objectifs 2027 : une fiche par objectif (photo, étapes proposées, mes idées), les 3 actions du jour
// et l'agenda des étapes. Les données restent dans « annee2027 » (objectifs, photos, actions).
(() => {
  const APP = 'annee2027';
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const COUL = ['#1d4ed8', '#c2410c', '#7c3aed', '#0f766e', '#15803d', '#1e3a5f', '#b45309', '#334155', '#9a3412', '#0369a1', '#be185d', '#57534e', '#4d5b23'];
  const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const jour = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  // mois de référence : avant 2027, on prépare janvier
  const moisCourant = () => { const d = new Date(); return d.getFullYear() < 2027 ? 0 : d.getFullYear() > 2027 ? 11 : d.getMonth(); };

  const peek = c => Store.peek(APP, c) || {};
  const poke = (c, id, doc) => Store.poke(APP, c, id, doc);
  function suppr(c, id) {
    const all = peek(c); delete all[id]; localStorage.setItem('vie:' + APP + ':' + c, JSON.stringify(all));
    const t = JSON.parse(localStorage.getItem('vie:_suppr') || '{}'); t['vie:' + APP + ':' + c + '/' + id] = Date.now(); localStorage.setItem('vie:_suppr', JSON.stringify(t));
  }

  // étapes : ancien format {mois: texte} -> liste [{t, mois, fait}]
  function norm(g) {
    if (!g) return g;
    let et = g.etapes;
    if (et && !Array.isArray(et)) et = Object.entries(et).sort((a, b) => a[0] - b[0]).map(([m, t]) => ({ t, mois: +m, fait: false }));
    return { ...g, etapes: et || [] };
  }
  function liste() {
    return Object.entries(peek('objectifs')).filter(([, g]) => g && g.titre).map(([id, g]) => [id, norm(g)])
      .sort((a, b) => (a[1].fait - b[1].fait) || ((a[1].ordre ?? 99) - (b[1].ordre ?? 99)) || ((a[1].mois ?? 11) - (b[1].mois ?? 11)));
  }
  const get = id => norm(peek('objectifs')[id]);
  const save = (id, g) => { poke('objectifs', id, g); window.dispatchEvent(new CustomEvent('objectifs')); };
  const photoDe = g => { const p = g && g.photo && peek('photos')[g.photo]; return p && p.url ? p.url : ''; };
  const couleur = (id, i) => COUL[(i ?? [...id].reduce((a, c) => a + c.charCodeAt(0), 0)) % COUL.length];
  const avance = g => g.fait ? 1 : g.etapes.length ? g.etapes.filter(x => x.fait).length / g.etapes.length : 0;

  // ---------- les 3 actions du jour (proposées, pas à écrire) ----------
  function candidats() {
    const m = moisCourant(), out = [];
    for (const [id, g] of liste()) {
      if (g.fait) continue;
      const st = g.etapes.find(x => !x.fait && (x.mois ?? 0) <= m) || g.etapes.find(x => !x.fait);
      const urg = (g.mois ?? 11) - m;
      if (st) out.push({ gid: id, t: st.t, urg: urg + ((st.mois ?? m) > m ? 3 : 0) });
      else if (g.semaine) out.push({ gid: id, t: g.semaine, urg: urg + 1 });
    }
    return out.sort((a, b) => a.urg - b.urg);
  }
  function actions(ds = jour()) {
    const A = peek('actions');
    if (A[ds] && A[ds].items && A[ds].items.length) return A[ds].items;
    const c = candidats(); if (!c.length) return [];
    // les 2 plus urgents + 1 qui tourne chaque jour, pour avancer sur tout
    const doy = Math.floor((new Date(ds + 'T12:00') - new Date(new Date(ds).getFullYear(), 0, 0)) / 864e5);
    const pick = c.slice(0, 2), reste = c.slice(2);
    if (reste.length) pick.push(reste[doy % reste.length]); else if (c[2]) pick.push(c[2]);
    const items = pick.map(x => ({ gid: x.gid, t: x.t, fait: false }));
    poke('actions', ds, { date: ds, items });
    return items;
  }
  function cocherAction(i, fait, ds = jour()) {
    const A = peek('actions'), d = A[ds] || { date: ds, items: actions(ds) };
    d.items[i] = { ...d.items[i], fait };
    // si l'action est une étape de l'objectif, on la coche aussi dans la fiche
    const it = d.items[i], g = get(it.gid);
    if (g) { const st = g.etapes.find(x => x.t === it.t); if (st) { st.fait = fait; save(it.gid, g); } }
    poke('actions', ds, d);
  }
  async function actionsIA(ds = jour()) {
    if (!window.iaDispo || !iaDispo()) throw new Error('Ajoute ta clé Gemini gratuite dans Ma vie → Réglages.');
    const L = liste().filter(([, g]) => !g.fait);
    const txt = L.map(([id, g]) => `- [${id}] ${g.titre} (d'ici ${MOIS[g.mois ?? 11]} 2027). Étapes : ${g.etapes.map(x => (x.fait ? '✓ ' : '') + x.t).join(' ; ')}. Mes idées : ${g.notes || '—'}`).join('\n');
    const r = await askIA(`Voici les objectifs 2027 d'un étudiant (Erasmus à Milan puis Bruxelles). Aujourd'hui : ${new Date(ds).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}.\n${txt}\n\nPropose exactement 3 actions concrètes, faisables aujourd'hui en 15 à 60 minutes, sur 3 objectifs différents, pour avancer. Commence par un verbe. JSON : [{"gid":"id entre crochets","t":"l'action"}]`, { json: true, maxTokens: 600 });
    const j = jsonDe(r); if (!Array.isArray(j) || !j.length) throw new Error(window.iaErreur || 'Pas de réponse, réessaie.');
    const items = j.slice(0, 3).map(x => ({ gid: String(x.gid || ''), t: String(x.t || ''), fait: false }));
    poke('actions', ds, { date: ds, items, ia: true }); return items;
  }

  // ---------- agenda des étapes et des échéances ----------
  function agenda(nbMois = 12) {
    const m0 = moisCourant(), par = {};
    liste().forEach(([id, g], i) => {
      if (g.fait) return;
      for (const st of g.etapes) if (!st.fait) (par[st.mois ?? 0] = par[st.mois ?? 0] || []).push({ id, g, t: st.t, i });
      (par[g.mois ?? 11] = par[g.mois ?? 11] || []).push({ id, g, t: '🏁 ' + g.titre, fin: true, i });
    });
    const out = [];
    for (let m = Math.min(m0, 11); m < Math.min(12, m0 + nbMois); m++) if (par[m] && par[m].length) out.push([m, par[m]]);
    // étapes en retard (mois passé, pas cochées) : on les met dans le mois courant
    for (let m = 0; m < m0; m++) if (par[m]) { const cur = out.find(x => x[0] === m0) || (out.unshift([m0, []]), out[0]); cur[1].unshift(...par[m].map(x => ({ ...x, retard: true }))); }
    return out;
  }
  function agendaHTML(nbMois, onClickAttr = 'data-obj') {
    const A = agenda(nbMois);
    if (!A.length) return '<p class="sub">Ajoute un objectif avec une date : ses étapes apparaîtront ici, mois par mois.</p>';
    return '<div class="ob-ag">' + A.map(([m, l]) => `<div class="ob-m${m === moisCourant() ? ' now' : ''}"><div class="ob-mt">${MOIS[m]}${m === moisCourant() ? ' · ce mois-ci' : ''}</div>` +
      l.map(x => `<button class="ob-it${x.fin ? ' fin' : ''}" ${onClickAttr}="${e(x.id)}" style="--oc:${couleur(x.id)}"><span>${e(x.g.emoji || '🎯')}</span>${e(x.t)}${x.retard ? ' <small>en retard</small>' : ''}</button>`).join('') + '</div>').join('') + '</div>';
  }

  // ---------- la fiche d'un objectif ----------
  const CSS = `
.ob-d{border:0;border-radius:22px;padding:0;width:min(620px,96vw);max-height:92vh;overflow:auto;background:var(--card,#fffdf9);color:var(--ink,#1c1a17);font:15px/1.5 Inter,system-ui,sans-serif}
.ob-d::backdrop{background:#0007}
.ob-h{position:relative;min-height:170px;background:#334155 center/cover;display:flex;align-items:flex-end;padding:16px;color:#fff}
.ob-h::before{content:"";position:absolute;inset:0;background:linear-gradient(180deg,#0000 30%,#000b)}
.ob-h>*{position:relative}.ob-h h2{margin:0;font:400 clamp(26px,5vw,34px)/1.05 "Instrument Serif",Georgia,serif}
.ob-x{position:absolute!important;top:10px;right:10px;width:38px;height:38px;border-radius:50%;border:0;background:#000a;color:#fff;font-size:20px;cursor:pointer;z-index:2}
.ob-b{padding:16px 18px 20px;display:flex;flex-direction:column;gap:14px}
.ob-b h3{margin:0 0 6px;font:600 13px Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--mute,#6f685e)}
.ob-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.ob-b input[type=text],.ob-b select,.ob-b textarea{font:15px Inter,sans-serif;color:inherit;background:#fff;border:1px solid var(--line,#e4ddd1);border-radius:12px;padding:10px 12px;width:100%}
.ob-b textarea{min-height:110px;resize:vertical}
.ob-bar{height:8px;border-radius:4px;background:var(--line,#e4ddd1);overflow:hidden}.ob-bar i{display:block;height:100%;background:var(--oc,#15803d)}
.ob-st{display:grid;grid-template-columns:24px minmax(0,1fr) auto auto;gap:8px;align-items:center;padding:8px 0;border-top:1px solid var(--line,#e4ddd1)}
.ob-st input{width:20px;height:20px;accent-color:var(--oc,#15803d)}.ob-st.ok span{text-decoration:line-through;color:var(--mute,#6f685e)}
.ob-st small{color:var(--mute,#6f685e);white-space:nowrap}.ob-st button{border:0;background:none;color:var(--mute,#6f685e);cursor:pointer;font-size:16px}
.ob-btn{border:1px solid var(--line,#e4ddd1);background:#fff;color:inherit;border-radius:12px;padding:9px 13px;font:600 14px Inter,sans-serif;cursor:pointer;min-height:42px}
.ob-btn.p{background:var(--oc,#15803d);color:#fff;border-color:var(--oc,#15803d)}.ob-btn.r{color:#b91c1c}
.ob-ok{font-size:13px;color:#15803d;min-height:18px}
.ob-ag{display:flex;flex-direction:column;gap:12px}.ob-mt{font:600 12px Inter,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:var(--mute,#6f685e);margin-bottom:6px}
.ob-m.now .ob-mt{color:var(--ink,#1c1a17)}
.ob-it{display:flex;gap:8px;align-items:flex-start;width:100%;text-align:left;border:0;border-left:4px solid var(--oc);background:color-mix(in srgb,var(--oc) 7%,var(--card,#fff));color:inherit;border-radius:10px;padding:9px 11px;margin:0 0 6px;font:14.5px/1.4 Inter,sans-serif;cursor:pointer}
.ob-it.fin{font-weight:600;background:color-mix(in srgb,var(--oc) 15%,var(--card,#fff))}.ob-it small{color:#b91c1c;font-weight:600}
.ob-act{display:grid;grid-template-columns:26px minmax(0,1fr);gap:10px;align-items:start;padding:11px 12px;border-radius:14px;border-left:5px solid var(--oc);background:color-mix(in srgb,var(--oc) 7%,var(--card,#fff));margin-bottom:8px}
.ob-act input{width:22px;height:22px;margin-top:1px;accent-color:var(--oc)}.ob-act b{display:block;font-size:15.5px;line-height:1.35}.ob-act small{color:var(--mute,#6f685e);cursor:pointer}
.ob-act.ok b{text-decoration:line-through;color:var(--mute,#6f685e)}`;
  function injecteCSS() { if (document.getElementById('ob-css')) return; const s = document.createElement('style'); s.id = 'ob-css'; s.textContent = CSS; document.head.appendChild(s); }

  let D = null, cur = null, tmr = null;
  function ouvrir(id) {
    injecteCSS();
    if (!D) {
      D = document.createElement('dialog'); D.className = 'ob-d'; D.setAttribute('aria-label', 'Mon objectif'); document.body.appendChild(D);
      D.addEventListener('click', clic); D.addEventListener('change', change); D.addEventListener('input', saisie);
      D.addEventListener('close', () => { flush(); window.dispatchEvent(new CustomEvent('objectifs')); });
    }
    if (!id) { id = 'o_' + Store.id(); save(id, { titre: 'Nouvel objectif', mois: 11, fait: false, etapes: [], emoji: '🎯', ordre: liste().length }); }
    cur = id; dessine(); if (!D.open) D.showModal();
  }
  function dessine() {
    const g = get(cur); if (!g) { D.close(); return; }
    const oc = couleur(cur), ph = photoDe(g), p = Math.round(avance(g) * 100);
    D.style.setProperty('--oc', oc);
    D.innerHTML = `<div class="ob-h" style="${ph ? `background-image:url('${ph.replace(/'/g, '%27')}')` : `background:linear-gradient(135deg,${oc},#111)`}"><button class="ob-x" data-ob="x" aria-label="Fermer">×</button><div><div style="font-size:30px">${e(g.emoji || '🎯')}</div><h2>${e(g.titre)}</h2><div style="opacity:.9">d'ici ${MOIS[g.mois ?? 11]} 2027 · ${p} %</div></div></div>
<div class="ob-b">
  <div class="ob-bar"><i style="width:${p}%"></i></div>
  <div><h3>Mon objectif, précis</h3><div class="ob-row"><input type="text" data-f="emoji" value="${e(g.emoji || '')}" aria-label="Emoji" style="width:64px;text-align:center"><input type="text" data-f="titre" value="${e(g.titre)}" aria-label="Objectif" style="flex:1 1 220px"></div>
    <label style="display:block;margin-top:8px">Titre court (sur la photo)<input type="text" data-f="court" value="${e(g.court || '')}" placeholder="ex. Triathlon olympique"></label>
    <div class="ob-row" style="margin-top:8px"><label style="flex:1 1 160px">Pour quand<select data-f="mois">${MOIS.map((m, i) => `<option value="${i}"${(g.mois ?? 11) === i ? ' selected' : ''}>${m} 2027</option>`).join('')}</select></label>
    <label style="flex:2 1 220px">Chaque semaine<input type="text" data-f="semaine" value="${e(g.semaine || '')}" placeholder="ex. 3 séances de 30 min"></label></div></div>
  <div><h3>Les étapes que je te propose (${g.etapes.filter(x => x.fait).length}/${g.etapes.length})</h3>
    ${g.etapes.map((x, i) => `<div class="ob-st${x.fait ? ' ok' : ''}"><input type="checkbox" data-st="${i}" ${x.fait ? 'checked' : ''} aria-label="Étape faite"><span>${e(x.t)}</span><small>${MOIS[x.mois ?? 0].slice(0, 4)}.</small><button data-ob="dst" data-i="${i}" aria-label="Retirer l'étape">×</button></div>`).join('') || '<p class="sub" style="margin:0">Pas encore d\'étapes.</p>'}
    <form class="ob-row" data-ob="addst" style="margin-top:8px"><input type="text" name="t" placeholder="Ajouter une étape" style="flex:1 1 200px"><select name="m" style="width:auto">${MOIS.map((m, i) => `<option value="${i}"${i === moisCourant() ? ' selected' : ''}>${m.slice(0, 4)}.</option>`).join('')}</select><button class="ob-btn">＋</button></form>
    <div class="ob-row" style="margin-top:8px"><button class="ob-btn" data-ob="ia">✨ ${g.etapes.length ? 'Refaire' : 'Proposer'} les étapes avec Gemini</button></div><div class="ob-ok" data-ob="iaO"></div></div>
  <div><h3>Mes idées à moi</h3><textarea data-f="notes" placeholder="Ce que je pourrais faire en plus, ce que j'ai déjà fait, des contacts, des liens…">${e(g.notes || '')}</textarea><div class="ob-ok" data-ob="okN"></div></div>
  <div class="ob-row"><label class="ob-btn" style="display:inline-flex;align-items:center">📷 ${ph ? 'Changer la photo' : 'Ajouter une photo'}<input type="file" accept="image/*" data-ob="ph" hidden></label>
    <button class="ob-btn${g.fait ? '' : ' p'}" data-ob="fait">${g.fait ? '↺ Pas encore atteint' : '🏆 Objectif atteint'}</button>
    <button class="ob-btn r" data-ob="del" style="margin-left:auto">Supprimer</button></div>
</div>`;
  }
  function flush() { if (!tmr) return; clearTimeout(tmr); tmr = null; const g = get(cur); if (!g) return; D.querySelectorAll('[data-f]').forEach(el => { g[el.dataset.f] = el.dataset.f === 'mois' ? +el.value : el.value; }); save(cur, g); const o = D.querySelector('[data-ob=okN]'); if (o) o.textContent = 'Enregistré ✓'; }
  function saisie(ev) { if (!ev.target.dataset.f) return; const o = D.querySelector('[data-ob=okN]'); if (o) o.textContent = 'Enregistrement…'; clearTimeout(tmr); tmr = setTimeout(flush, 400); }
  async function change(ev) {
    const t = ev.target, g = get(cur);
    if (t.dataset.st != null) { g.etapes[+t.dataset.st].fait = t.checked; save(cur, g); dessine(); return; }
    if (t.dataset.f === 'mois') { flush(); g.mois = +t.value; save(cur, g); dessine(); return; }
    if (t.dataset.ob === 'ph' && t.files[0]) {
      try { const url = await Photos.reduire(t.files[0], 900, .76); const pid = 'p_' + cur; poke('photos', pid, { url, t: Date.now(), obj: g.titre, emoji: g.emoji }); g.photo = pid; save(cur, g); dessine(); } catch { alert('Photo illisible.'); }
    }
  }
  async function clic(ev) {
    if (ev.target === D) { D.close(); return; }
    const b = ev.target.closest('[data-ob]'); if (!b) return; const k = b.dataset.ob, g = get(cur);
    if (k === 'x') D.close();
    if (k === 'dst') { g.etapes.splice(+b.dataset.i, 1); save(cur, g); dessine(); }
    if (k === 'fait') { g.fait = !g.fait; save(cur, g); dessine(); }
    if (k === 'del') { if (b.dataset.c !== '1') { b.dataset.c = '1'; b.textContent = 'Sûr ? Toucher encore'; return; } suppr('objectifs', cur); D.close(); }
    if (k === 'ia') {
      const o = D.querySelector('[data-ob=iaO]');
      if (!window.iaDispo || !iaDispo()) { o.textContent = 'Ajoute ta clé Gemini gratuite dans Ma vie → Réglages.'; return; }
      flush(); b.disabled = true; o.textContent = 'Gemini prépare les étapes…';
      const r = await askIA(`Objectif 2027 d'un étudiant de 21 ans (ICHEC Bruxelles, Erasmus à Milan jusqu'en janvier, sportif, peu d'argent) : « ${g.titre} », à atteindre d'ici ${MOIS[g.mois ?? 11]} 2027. Ses idées : ${g.notes || '—'}. Nous sommes en ${MOIS[moisCourant()]}.\nDécoupe-le en 6 à 10 étapes concrètes et mesurables, dans l'ordre, chacune avec le mois où la faire (0 = janvier … 11 = décembre), de ${MOIS[moisCourant()]} à ${MOIS[g.mois ?? 11]}. Ajoute une petite action à faire chaque semaine. N'invente pas de lieux ni de prix précis. JSON : {"etapes":[{"t":"…","mois":0}],"semaine":"…"}`, { json: true, maxTokens: 1200 });
      const j = jsonDe(r); b.disabled = false;
      if (!j || !Array.isArray(j.etapes)) { o.textContent = window.iaErreur || 'Pas de réponse, réessaie.'; return; }
      const faites = g.etapes.filter(x => x.fait);
      g.etapes = [...faites, ...j.etapes.map(x => ({ t: String(x.t || ''), mois: Math.max(0, Math.min(11, +x.mois || 0)), fait: false }))];
      if (j.semaine && !g.semaine) g.semaine = String(j.semaine);
      save(cur, g); dessine(); D.querySelector('[data-ob=iaO]').textContent = 'Étapes proposées ✓ (tes étapes déjà faites sont gardées)';
    }
  }
  document.addEventListener('submit', ev => {
    const f = ev.target; if (f.dataset.ob !== 'addst') return; ev.preventDefault();
    const t = f.t.value.trim(); if (!t) return; const g = get(cur); g.etapes.push({ t, mois: +f.m.value, fait: false }); g.etapes.sort((a, b) => (a.mois ?? 0) - (b.mois ?? 0)); save(cur, g); dessine();
  });

  // ---------- bloc « 3 actions du jour » ----------
  function actionsHTML(ds = jour()) {
    injecteCSS();
    const it = actions(ds); const O = peek('objectifs');
    if (!it.length) return '<p class="sub">Ajoute un objectif et ses étapes : je te proposerai chaque jour 3 actions pour avancer.</p>';
    return it.map((x, i) => { const g = norm(O[x.gid]); const oc = couleur(x.gid); return `<label class="ob-act${x.fait ? ' ok' : ''}" style="--oc:${oc}"><input type="checkbox" data-act="${i}" ${x.fait ? 'checked' : ''} aria-label="Fait"><span><b>${e(x.t)}</b><small data-obj="${e(x.gid)}">${e(g ? (g.emoji || '🎯') + ' ' + g.titre : '')} ›</small></span></label>`; }).join('');
  }
  // un seul écouteur pour toute page qui affiche ces blocs
  document.addEventListener('click', ev => { const o = ev.target.closest('[data-obj]'); if (o && !(D && D.contains(o))) { ev.preventDefault(); ouvrir(o.dataset.obj); } });
  document.addEventListener('change', ev => { const t = ev.target; if (t.dataset.act == null) return; cocherAction(+t.dataset.act, t.checked); t.closest('.ob-act').classList.toggle('ok', t.checked); });

  window.Objectifs = { MOIS, liste, get, save, ouvrir, actions, actionsIA, actionsHTML, agenda, agendaHTML, couleur, photoDe, avance, moisCourant, injecteCSS };
})();
