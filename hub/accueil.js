// Haut de l'accueil : la phrase météo, les prochains événements, le grand agenda, ma semaine,
// et le branchement de Google (script Apps Script). Les données viennent de Google.agenda et des apps.
(() => {
  const $ = i => document.getElementById(i), ds = today(), pad = n => String(n).padStart(2, '0');
  const lisible = (d, o) => new Date(d + 'T12:00').toLocaleDateString('fr-FR', o);
  const heure = iso => { const t = new Date(iso); return t.getHours() + 'h' + pad(t.getMinutes()); };
  const jourDe = e => e.start.dateTime ? today(new Date(e.start.dateTime)) : e.start.date;
  let mois = ds.slice(0, 7), choisi = ds, erreur = '';

  // une tâche sans vraie date (ancien bug de « Pour quand ? ») revient à aujourd'hui au lieu de bloquer la page
  const estJour = d => /^\d{4}-\d\d-\d\d$/.test(d || '');
  function reparer() { for (const [id, t] of Object.entries(Store.peek('hub', 'taches') || {})) if (t && !estJour(t.date)) Store.poke('hub', 'taches', id, { ...t, date: ds }); }
  reparer(); addEventListener('vie-maj', reparer);

  // ---------- événements : Google (gardés par mois) + examens, voyages, tâches, étapes d'objectifs ----------
  const cache = () => Store.local('cache').mois || {};
  // toutes les semaines (lundi → dimanche) qui touchent le mois
  const grille = m => { const l = []; for (let d = Moteur.monday(m + '-01'); d.slice(0, 7) <= m; d = addDays(d, 7)) for (let i = 0; i < 7; i++) l.push(addDays(d, i)); return l; };
  const enCours = {};
  async function chargerMois(m, force) {
    const c = cache()[m]; if (!Google.ready || enCours[m] || (c && !force && Date.now() - c.t < 15 * 60e3)) return;
    enCours[m] = 1;
    try {
      const g = grille(m), evts = await Google.agenda(g[0], addDays(g[g.length - 1], 8));
      const tout = { ...cache(), [m]: { t: Date.now(), evts } };
      for (const k of Object.keys(tout).sort((a, b) => tout[a].t - tout[b].t).slice(0, -4)) delete tout[k]; // 4 mois au plus
      await Store.put('cache', 'mois', tout); erreur = '';
    } catch (e) { erreur = e.message; } finally { delete enCours[m]; }
    rendre();
  }
  function internes(jours) {
    const l = [], P = (a, c) => Object.entries(Store.peek(a, c) || {});
    for (const e of Moteur.stats().exams) l.push({ d: e.date, t: '🎓 ' + e.nom, k: 'exam', p: 0 });
    for (const [, v] of P('voyages', 'voyages')) if (v && v.depart) l.push({ d: v.depart, t: '✈️ ' + (v.titre || v.destination || 'Voyage'), k: 'voy', p: 1 });
    for (const [, e] of P('annee2027', 'evenements')) if (e && e.quoi) for (const j of jours) if (Moteur.evLe(e, j)) l.push({ d: j, t: (e.fait ? '✓ ' : '📌 ') + e.quoi, k: 'obj', p: 2 });
    for (const [, t] of P('hub', 'taches')) if (t && estJour(t.date) && t.titre) l.push({ d: t.date, t: (t.fait ? '✓ ' : '☐ ') + t.titre, k: 'tache', p: 4, ...(/^\d\d:\d\d$/.test(t.h || '') ? { h: t.h.replace(':', 'h'), iso: new Date(t.date + 'T' + t.h).toISOString() } : {}) });
    // une étape a un mois, pas un jour : elle est posée sur le dernier dimanche du mois
    for (const [, g] of Objectifs.liste()) if (!g.fait) for (const s of g.etapes) if (!s.fait) { const f = new Date(2027, (s.mois ?? 0) + 1, 0, 12); f.setDate(f.getDate() - f.getDay()); l.push({ d: today(f), t: (g.emoji || '🎯') + ' D\'ici fin du mois : ' + s.t, k: 'obj', p: 3 }); }
    return l;
  }
  function deGoogle(jours) {
    const vus = new Set(), l = [], de = jours[0], a = jours[jours.length - 1];
    for (const m of Object.values(cache())) for (const e of m.evts || []) {
      const d = jourDe(e), cle = d + (e.start.dateTime || '') + e.summary; if (vus.has(cle)) continue; vus.add(cle);
      const base = { t: e.summary, h: e.start.dateTime ? heure(e.start.dateTime) : '', iso: e.start.dateTime || '', lieu: e.location, k: e.libre ? 'libre' : 'g', p: e.libre ? 6 : 3 };
      // sur plusieurs jours : affiché chaque jour (la fin d'une « journée entière » n'est pas comprise)
      const fin = e.end && e.end.date && !e.start.dateTime ? addDays(e.end.date, -1) : d;
      for (let x = d, n = 0; x <= fin && n < 60; x = addDays(x, 1), n++) if (x >= de && x <= a) l.push({ ...base, d: x });
    }
    return l;
  }
  function parJour(jours) {
    const o = Object.fromEntries(jours.map(j => [j, []]));
    for (const x of [...internes(jours), ...deGoogle(jours)]) if (o[x.d]) o[x.d].push(x);
    for (const l of Object.values(o)) l.sort((a, b) => (a.p <= 1 ? 0 : 1) - (b.p <= 1 ? 0 : 1) || (a.iso || '9').localeCompare(b.iso || '9') || a.p - b.p);
    return o;
  }

  // ---------- la phrase et la météo ----------
  function phrase(m) {
    const v = (Moteur.villeActive() || '').split(',')[0];
    $('phrase').textContent = m && m.temp != null ? `Aujourd'hui, il fait ${Math.round(m.temp)} degré${Math.abs(Math.round(m.temp)) > 1 ? 's' : ''}${v ? ' à ' + v[0].toUpperCase() + v.slice(1) : ''}` : 'Aujourd\'hui';
  }

  function prochains() {
    const jours = [...Array(31)].map((_, i) => addDays(ds, i)), o = parJour(jours), l = [], now = new Date().toISOString();
    const vus = new Set(); // un événement sur plusieurs jours n'apparaît qu'une fois
    for (const j of jours) for (const x of o[j]) { const c = x.iso || x.t; if (['libre', 'tache', 'obj'].includes(x.k) || (x.iso && new Date(x.iso) < new Date()) || vus.has(c)) continue; vus.add(c); l.push(x); }
    const ex = l.find(x => x.k === 'exam'); if (ex && l.indexOf(ex) > 4) { l.length = 4; l.push(ex); } // le prochain examen reste toujours visible
    const quand = d => d === ds ? 'Auj.' : d === addDays(ds, 1) ? 'Demain' : lisible(d, { weekday: 'short', day: 'numeric', month: 'short' });
    $('prochains').innerHTML = (l.slice(0, 5).map(x => `<li class="k-${x.k}"><time>${quand(x.d)}${x.h ? '<br>' + x.h : ''}</time><span>${esc(x.t)}${x.lieu ? `<small>${esc(x.lieu)}</small>` : ''}</span></li>`).join('') || '<li class="vide">Rien de prévu dans les prochaines semaines.</li>')
      + (Google.ready ? '' : '<li class="vide"><button class="btn sm" data-google>Brancher mon agenda Google</button></li>');
  }

  // ---------- grand agenda ----------
  const puce = x => `<span class="ev k-${x.k}">${x.h ? `<b>${x.h}</b> ` : ''}${esc(x.t)}</span>`;
  function agenda() {
    const jours = grille(mois), o = parJour(jours);
    $('agT').textContent = lisible(mois + '-01', { month: 'long', year: 'numeric' });
    $('agG2').innerHTML = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'].map(x => `<div class="jn">${x}</div>`).join('') + jours.map(j => {
      const l = o[j], vis = l.filter(x => x.k !== 'libre'), aff = vis.slice(0, 3), reste = l.length - aff.length;
      return `<button class="jr${j.slice(0, 7) !== mois ? ' hors' : ''}${j === ds ? ' auj' : ''}" data-j="${j}" aria-pressed="${j === choisi}" aria-label="${esc(lisible(j, { weekday: 'long', day: 'numeric', month: 'long' }))}, ${l.length} élément${l.length > 1 ? 's' : ''}"><i>${+j.slice(8)}</i>${aff.map(puce).join('')}${reste > 0 ? `<small>+ ${reste}</small>` : ''}</button>`;
    }).join('');
    const l = o[choisi] || parJour([choisi])[choisi];
    $('agJ').innerHTML = `<h3>${esc(lisible(choisi, { weekday: 'long', day: 'numeric', month: 'long' }))}</h3>` + (l.map(x => `<div class="lg k-${x.k}"><time>${x.h || 'Journée'}</time><span>${esc(x.t)}${x.lieu ? `<small>${esc(x.lieu)}</small>` : ''}</span></div>`).join('') || '<p class="status">Rien ce jour-là.</p>');
    $('agE').textContent = Google.ready ? (erreur ? 'Google : ' + erreur : '') : 'Pour l\'instant tu vois tes examens, tâches, voyages et objectifs. Branche Google pour ajouter tes rendez-vous.';
    $('agB').hidden = Google.ready;
  }
  function semaine() {
    const l0 = Moteur.monday(ds), jours = [...Array(7)].map((_, i) => addDays(l0, i)), o = parJour(jours);
    $('semJ').innerHTML = jours.map(j => { const l = o[j].filter(x => x.k !== 'libre'); return `<div class="sj${j === ds ? ' auj' : ''}${j < ds ? ' passe' : ''}"><b>${esc(lisible(j, { weekday: 'short', day: 'numeric' }))}</b>${l.map(puce).join('') || '<span class="status">Libre</span>'}</div>`; }).join('');
  }
  function jourMeme() { // « mon agenda normal » du jour
    if (!Google.ready) { $('agenda').innerHTML = '<p class="status">Branche Google pour voir tes rendez-vous du jour ici.</p><button class="btn ghost sm" data-google>Connecter Google</button>'; return; }
    const l = parJour([ds])[ds].filter(x => x.k !== 'tache' && x.k !== 'obj');
    $('agenda').innerHTML = l.map(x => `<div class="it"><time>${x.h || 'Journée'}</time><span>${esc(x.t)}${x.lieu ? `<br><small class="status">${esc(x.lieu)}</small>` : ''}</span></div>`).join('') || '<p class="status">Aucun rendez-vous aujourd\'hui.</p>';
  }
  function rendre() { for (const f of [prochains, agenda, semaine, jourMeme]) try { f(); } catch (e) { console.error(e); } }
  const change = n => { const d = new Date(mois + '-01T12:00'); d.setMonth(d.getMonth() + n); mois = today(d).slice(0, 7); choisi = mois === ds.slice(0, 7) ? ds : mois + '-01'; agenda(); chargerMois(mois); };
  $('agP').onclick = () => change(-1); $('agN').onclick = () => change(1);
  $('agA').onclick = () => { mois = ds.slice(0, 7); choisi = ds; agenda(); chargerMois(mois); };
  $('agG2').onclick = e => { const b = e.target.closest('[data-j]'); if (!b) return; choisi = b.dataset.j; agenda(); $('agG2').querySelector(`[data-j="${choisi}"]`)?.focus({ preventScroll: true }); if (innerWidth < 721) $('agJ').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
  $('agF').onsubmit = async e => { e.preventDefault(); const t = $('agI').value.trim(); if (!t) return; $('agI').value = ''; await Store.put('taches', Store.id(), { titre: t, date: choisi, fait: false }); dispatchEvent(new Event('taches')); rendre(); };

  // ---------- « Qu'est-ce que tu veux faire aujourd'hui ? » : posé à une heure libre au hasard ----------
  const enMin = h => +h.slice(0, 2) * 60 + +h.slice(3), enH = m => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
  function occupe(j, sauf) {
    const l = [], z = new Date(j + 'T00:00').getTime();
    for (const m of Object.values(cache())) for (const e of m.evts || []) if (e.start.dateTime && !e.libre) l.push([(new Date(e.start.dateTime) - z) / 6e4, (new Date(e.end.dateTime) - z) / 6e4]);
    for (const [id, t] of Object.entries(Store.peek('hub', 'taches') || {})) if (t && t.h && t.date === j && id !== sauf && !t.fait) l.push([enMin(t.h), enMin(t.h) + 30]);
    return l;
  }
  function heureLibre(j, sauf, pas) {
    const n = new Date(), des = j === today() ? n.getHours() * 60 + n.getMinutes() + 10 : 9 * 60, oc = occupe(j, sauf);
    const cherche = (a, b) => { const l = []; for (let m = Math.ceil(Math.max(a, des) / 15) * 15; m <= b; m += 15) if (!oc.some(([x, y]) => m < y && m + 30 > x) && enH(m) !== pas) l.push(m); return l; };
    const l = cherche(9 * 60, 21 * 60); const k = l.length ? l : cherche(8 * 60, 23 * 60 + 15);
    return k.length ? enH(k[Math.floor(Math.random() * k.length)]) : '';
  }
  // « demain », « à 16h30 » sont compris ; le reste est le titre
  function comprendre(t) {
    let date = today(), h = '';
    t = t.replace(/(^|\s)(après[- ]demain|demain|aujourd['’]hui)(?=\s|$|,)/i, (_, a, q) => { date = addDays(date, /^apr/i.test(q) ? 2 : /^dem/i.test(q) ? 1 : 0); return a; });
    t = t.replace(/(?:^|\s)(?:à|a|vers)\s*(\d{1,2})\s*(?:h|:|heures?)\s*(\d{2})?(?=\s|$|,)|(?:^|\s)(\d{1,2})(?:h(\d{2})?|:(\d{2}))(?=\s|$|,)/i, (x, a, b, c, d, f) => { const H = +(a ?? c), M = +(b ?? d ?? f ?? 0); if (H > 23 || M > 59) return x; h = pad(H) + ':' + pad(M); return ' '; });
    t = t.replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,]+$/g, ''); return { titre: t ? t[0].toUpperCase() + t.slice(1) : '', date, h };
  }
  const tache = id => (Store.peek('hub', 'taches') || {})[id];
  async function garder(id, x) { await Store.put('taches', id, x); dispatchEvent(new Event('taches')); rendre(); }
  let vite = null, info = '';
  function direVite() {
    const t = vite && tache(vite); if (!t) { $('vR').innerHTML = info ? `<p class="status" style="margin:10px 0 0">${esc(info)}</p>` : ''; return; }
    const j = t.date === today() ? 'aujourd\'hui' : t.date === addDays(today(), 1) ? 'demain' : lisible(t.date, { weekday: 'long', day: 'numeric', month: 'long' });
    $('vR').innerHTML = `<p style="margin:12px 0 8px">✓ Enregistré : <b>${esc(t.titre)}</b>, <b>${j}${t.h ? ' à ' + esc(t.h.replace(':', ' h ')) : ''}</b>.${info ? ` <span class="status">${esc(info)}</span>` : ''}</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:end"><label style="font-size:14px">Quel jour<input type="date" data-vd value="${esc(t.date)}" min="${today()}" style="display:block;min-height:44px;font-size:16px"></label><label style="font-size:14px">À quelle heure<input type="time" data-vh value="${esc(t.h || '')}" style="display:block;min-height:44px;font-size:16px"></label><button class="btn ghost sm" data-v="x" style="min-height:44px">Supprimer</button></div>`;
  }
  // recopie dans l'agenda Google « Ma vie · à faire », une demande à la fois
  let suite = Promise.resolve();
  const versGoogle = (id, retire) => { if (!Google.ready) return; suite = suite.then(async () => { const t = tache(id); try { const gid = await Google.poser(retire || !t || !t.h ? null : t, retire || (t && t.gid)); if (!retire && tache(id)) await Store.put('taches', id, { ...tache(id), gid }); if (id === vite) { info = 'Aussi dans ton Google Agenda.'; direVite(); } } catch (e) { if (id === vite && !retire) { info = e.message.includes('refus') || e.message.includes('déjà lié') ? 'Pas dans Google : ton script est une ancienne version.' : 'Pas encore dans Google.'; direVite(); } } }); };
  async function placer(id, date, h) { const t = tache(id); if (!t) return; await garder(id, { ...t, date, h }); versGoogle(id); }
  async function deplacer(id, date) { const t = tache(id); if (t && estJour(date)) await placer(id, date, t.h || ''); }
  async function retirer(id) { const t = tache(id); await Store.del('taches', id); dispatchEvent(new Event('taches')); rendre(); if (t && t.gid) versGoogle(id, t.gid); if (id === vite) { vite = null; info = ''; direVite(); } }
  $('vF').onsubmit = async e => {
    e.preventDefault(); const x = comprendre($('vT').value); if (!x.titre) return; $('vT').value = ''; info = '';
    if (!x.h) { x.h = heureLibre(x.date); if (!x.h) { x.date = addDays(x.date, 1); x.h = heureLibre(x.date) || '18:00'; info = 'Ta journée est finie, je l\'ai mis demain.'; } }
    vite = Store.id(); await garder(vite, { ...x, fait: false }); direVite(); versGoogle(vite);
  };
  $('vR').onclick = async e => {
    const b = e.target.closest('button[data-v]'), t = b && tache(vite); if (!t) return; info = '';
    if (b.dataset.v === 'x') retirer(vite);
  };
  // le jour et l'heure se changent directement, et s'enregistrent tout de suite
  $('vR').onchange = async e => {
    const t = tache(vite), i = e.target; if (!t || (!('vd' in i.dataset) && !('vh' in i.dataset))) return; if ('vd' in i.dataset && !estJour(i.value)) return;
    info = ''; await placer(vite, 'vd' in i.dataset ? i.value : t.date, 'vh' in i.dataset ? i.value : t.h || ''); direVite();
  };

  // ---------- Drive ----------
  const icone = t => /spreadsheet|excel|csv/.test(t) ? '📊' : /presentation|powerpoint/.test(t) ? '📽️' : /pdf/.test(t) ? '📕' : /image/.test(t) ? '🖼️' : /video/.test(t) ? '🎬' : '📄';
  async function drive(mots) {
    if (!Google.ready) { $('driveL').innerHTML = '<p class="status">Branche Google pour retrouver tes derniers fichiers.</p>'; return; }
    try { const l = await Google.drive(mots); $('driveL').innerHTML = l.map(f => `<a class="mail" href="${/^https:\/\//.test(f.lien) ? esc(f.lien) : 'https://drive.google.com/'}" target="_blank" rel="noopener"><b>${icone(f.type)} ${esc(f.nom)}</b></a>`).join('') || '<p class="status">Aucun fichier trouvé.</p>'; }
    catch (e) { $('driveL').innerHTML = `<p class="status">${esc(e.message)}</p>`; }
  }
  $('driveF').onsubmit = e => { e.preventDefault(); drive($('driveQ').value.trim()); };

  // ---------- brancher Google ----------
  const D = $('gDlg'); let code = '', manif = '';
  async function ouvrir() {
    $('gEtat').textContent = ''; D.showModal(); qr();
    if (!code) try { [code, manif] = await Promise.all(['Code.gs', 'appsscript.json'].map(async f => { const r = await fetch('../pont-google/' + f); if (!r.ok) throw 0; return r.text(); })); } catch { $('gEtat').textContent = 'Impossible de charger le code : vérifie ta connexion internet.'; }
  }
  const copier = async (b, t) => { try { if (!t) throw 0; await navigator.clipboard.writeText(t); b.textContent = '✓ Copié'; } catch { $('gEtat').textContent = 'La copie n\'a pas marché, réessaie.'; } };
  $('gC1').onclick = e => copier(e.target, code); $('gC2').onclick = e => copier(e.target, manif);
  $('gX').onclick = () => D.close();
  async function connecter(texte) {
    $('gEtat').textContent = 'Je teste la connexion…'; $('gOk').disabled = true;
    try {
      const avant = Google.compte; await Google.brancher(texte);
      if (avant && avant !== Google.compte) { $('gEtat').textContent = '✓ Nouveau compte branché, je recharge…'; await nouveauCompte(); await suite; location.reload(); return; }
      await Google.agenda(ds, addDays(ds, 1)); $('gUrl').value = ''; $('gEtat').textContent = '✓ Google est branché.'; qr(); dispatchEvent(new Event('google')); chargerMois(mois, true); drive(); }
    catch (e) { $('gEtat').textContent = e.message; } $('gOk').disabled = false;
  }
  $('gF').onsubmit = e => { e.preventDefault(); connecter($('gUrl').value); };
  // les autres appareils : un QR code à scanner, ou le lien à copier
  async function qr() {
    const ok = Google.ready; $('gDeja').hidden = !ok; $('gGuide').hidden = ok; $('gQr').innerHTML = ''; if (!ok) return;
    if (!window.qrcode) await new Promise(r => { const s = document.createElement('script'); s.src = '../commun/qr.js'; s.onload = s.onerror = r; document.head.appendChild(s); });
    if (window.qrcode) { const q = qrcode(0, 'L'); q.addData(Google.lienAppareil()); q.make(); $('gQr').innerHTML = q.createSvgTag({ scalable: true, margin: 8 }); }
  }
  $('gLien').onclick = e => copier(e.target, Google.lienAppareil());
  $('gChange').onclick = () => { $('gGuide').hidden = false; $('gDeja').hidden = true; $('gEtat').textContent = 'L\'ancien compte reste branché tant que le nouveau ne marche pas.'; $('gGuide').scrollIntoView(); };
  // autre compte : on oublie les rendez-vous et mails lus dans l'ancien, et on repose là-bas les choses à venir
  async function nouveauCompte() {
    await Store.put('cache', 'mois', {}); await Store.put('cache', 'google', {}); await Store.del('recaps', ds);
    for (const [id, t] of Object.entries(Store.peek('hub', 'taches') || {})) if (t && t.gid) { const { gid, ...x } = t; await Store.put('taches', id, x); if (t.h && !t.fait && t.date >= today()) versGoogle(id); }
  }
  $('gStop').onclick = () => { if (!confirm('Débrancher Google sur cet appareil ?')) return; Google.debrancher(); location.reload(); };
  document.addEventListener('click', e => { if (e.target.closest('[data-google]')) { e.preventDefault(); ouvrir(); } });
  if (location.hash.startsWith('#pont=')) {
    const lien = location.href; history.replaceState(null, '', location.pathname);
    if (Google.lireLien(lien) && confirm('Brancher cet appareil à ton Google ?\n\nAccepte seulement si ce lien ou ce QR code vient de TON autre appareil.')) setTimeout(() => { ouvrir(); connecter(lien); }, 300);
  }

  window.Accueil = { deplacer, retirer, ouvrir, phrase, rendre, drive, charger: f => { chargerMois(ds.slice(0, 7), f); if (mois !== ds.slice(0, 7)) chargerMois(mois, f); } };
  phrase(null); rendre();
})();
