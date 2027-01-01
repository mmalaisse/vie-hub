// Ce que j'ai fait, jour après jour : journal des modifications, calendrier mois / année dans chaque app,
// envoi au second cerveau et sauvegarde quotidienne sur l'appareil.
(() => {
  if (window.Activite || !window.Store) return;
  const P = (a, c) => Store.peek(a, c) || {};
  const jour = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const estDate = s => /^\d{4}-\d{2}-\d{2}/.test(s || '');
  const txt = (...l) => l.filter(x => x !== undefined && x !== null && x !== '' && x !== false).map(x => String(x).replace(/\s+/g, ' ').trim()).filter(Boolean).join(' · ');
  const APPS = { hub: ['🏠', 'Accueil'], annee2027: ['🎯', 'Mon année'], bilan: ['🌙', 'Bilan'], journal: ['📓', 'Journal'], decisions: ['⚖️', 'Décisions'], repas: ['🥗', 'Repas'], sport: ['🥊', 'Sport'], budget: ['💶', 'Budget'], italien: ['🇮🇹', 'Italiano'], parolefr: ['🎙️', 'Parole'], paroleen: ['🇬🇧', 'Speak English'], calcul: ['🧮', 'Calcul'], focus: ['⏱️', 'Focus'], bibliotheque: ['📚', 'Bibliothèque'], entretiens: ['💼', 'Histoires'], dossiers: ['🗂️', 'Dossiers'], style: ['🧥', 'Style'], voyages: ['✈️', 'Voyages'], cerveau: ['🧠', 'Cerveau'] };

  // Pour chaque collection : [date du contenu (ou rien), phrase qui décrit ce qui a été fait (ou rien)]
  const plus = (o) => o && typeof o === 'object' ? o : {};
  const coches = o => Object.entries(plus(o)).filter(([, v]) => v === true).map(([k]) => k);
  const SRC = {
    'bilan:jours': (v, id) => [id, txt(v.plus && 'Bien : ' + v.plus, v.moins && 'À revoir : ' + v.moins, v.heures && v.heures + ' h de travail', v.energie && 'énergie ' + v.energie, v.demain && 'Demain : ' + v.demain) || 'Bilan du jour rempli'],
    'bilan:semaines': (v, id) => [v.date || (estDate(id) ? id : ''), v.texte && 'Bilan de la semaine : ' + v.texte],
    'journal:pages': (v, id) => [id, txt(v.top && 'Moment fort : ' + v.top, v.g && 'Gratitude : ' + v.g, v.idee && 'Idée : ' + v.idee, v.libre, v.legende, v.photo && '📷 photo') || (v.humeur ? 'Humeur ' + v.humeur + '/5' : '')],
    'journal:semaines': v => [v.date, v.texte && 'Récap de la semaine : ' + v.texte],
    'repas:jours': (v, id) => [id, (v.repas || []).length && txt((v.repas || []).map(m => m.n + (m.score ? ' (' + m.score + '/10)' : '')).join(', '), v.kcal && Math.round(v.kcal) + ' kcal', v.proteines && Math.round(v.proteines) + ' g de protéines')],
    'repas:bilans': v => [v.date, v.texte && 'Bilan alimentaire : ' + v.texte],
    'repas:recettes': v => ['', v.n && 'Recette : ' + v.n],
    'repas:menu': () => ['', 'Menu de la semaine mis à jour'],
    'repas:courses': () => ['', 'Liste de courses mise à jour'],
    'sport:seances': v => [v.date, txt(v.type || 'Séance', v.duree && v.duree + ' min', v.distance && v.distance + ' km', v.note)],
    'sport:jours': (v, id) => [id, txt(v.poids && v.poids + ' kg', v.pas && v.pas + ' pas', v.sommeil && v.sommeil + ' h de sommeil', v.note) || 'Suivi santé mis à jour'],
    'sport:plan': () => ['', 'Plan d\'entraînement mis à jour'],
    'budget:depenses': v => [v.date, v.montant ? txt(v.montant + ' €', v.categorie, v.note) : ''],
    'budget:fixes': v => ['', txt('Frais fixe', v.nom || v.note, v.montant && v.montant + ' €')],
    'italien:sessions': (v, id) => [id, v.n && v.n + ' exercices d\'italien' + (v.bons ? ', ' + v.bons + ' réussis' : '')],
    'italien:cartes': v => ['', v.it && txt('Carte', v.it, v.fr)],
    'parolefr:sessions': v => [v.date, txt('Oral en français', v.sujet, v.conseil)],
    'paroleen:sessions': v => [v.date, txt('Oral en anglais', v.sujet, v.conseil)],
    'calcul:sessions': (v, id) => [id, v.sec && txt('Entraînement ' + Math.max(1, Math.round(v.sec / 60)) + ' min', v.calc && v.calc + ' calculs justes', v.span && v.span + ' chiffres retenus', v.grid && v.grid + ' cases retenues')],
    'focus:sessions': v => [v.date, txt('Concentration ' + v.minutes + ' min', v.label)],
    'focus:ecran': (v, id) => [id, 'Temps d\'écran : ' + v.minutes + ' min'],
    'bibliotheque:elements': v => [v.date, txt(v.statut === 'fini' ? 'Fini : ' + v.titre : v.titre, v.notes)],
    'entretiens:histoires': v => ['', v.titre && txt('Histoire : ' + v.titre, v.s, v.t, v.a, v.r)],
    'entretiens:preparations': v => ['', txt('Préparation d\'entretien', v.titre || v.entreprise || v.poste)],
    'decisions:decisions': v => [v.relue || v.date, v.statut === 'prise' && txt(v.verdict ? 'Décision relue : ' + v.titre : 'Décision : ' + v.titre, v.attendu, v.bilan)],
    'dossiers:dossiers': v => ['', v.titre && txt('Dossier ' + v.titre, v.resume, (v.taches || []).filter(x => x.fait).length + '/' + (v.taches || []).length + ' tâches faites', v.notes)],
    'style:envies': v => ['', v.nom && txt(v.fait ? 'Acheté : ' + v.nom : 'Envie : ' + v.nom, v.prix && v.prix + ' €')],
    'style:garde': v => ['', txt('Garde-robe', v.legende || v.nom)],
    'style:parfums': v => ['', txt('Parfum', v.nom, v.note)],
    'style:tableau': v => ['', txt('Tableau de style', v.legende)],
    'voyages:voyages': v => ['', v.destination && txt('Voyage ' + v.destination, v.depart && 'départ ' + v.depart, v.avec && 'avec ' + v.avec)],
    'annee2027:objectifs': v => ['', v.titre && txt('Objectif : ' + v.titre, v.fait && 'atteint 🏆', (v.etapes || []).length && (v.etapes || []).filter(x => x.fait).length + ' étapes faites', v.notes && 'Mes idées : ' + v.notes)],
    'annee2027:livret': v => ['', txt(v.t, v.win, v.rate, v.twist) && 'Livret 2027 : ' + txt(v.t, v.win, v.rate, v.twist)],
    'annee2027:evenements': v => [v.du && v.du <= jour() ? v.du : '', txt(v.quoi, v.ou, v.fait && 'fait')],
    'annee2027:jours': (v, id) => [id, txt((v.taches || v.trois || []).map(x => x && (x.t || x)).filter(x => typeof x === 'string').join(', '), v.note) || 'Journée mise à jour'],
    'annee2027:routine': (v, id) => [id, coches(v).length && 'Routine faite : ' + coches(v).map(k => ({ clarte: 'clarté', trad: 'traduction', calcul: 'calcul' }[k] || k)).join(', ')],
    'hub:habitudes': (v, id) => [id, coches(v).length && coches(v).length + ' habitude(s) cochée(s) : ' + coches(v).join(', ')],
    'hub:taches': v => ['', txt(v.fait || v.done ? 'Tâche faite' : 'Tâche', v.t || v.titre || v.texte)],
    'cerveau:notes': v => [estDate(v.date) ? v.date : '', !v.auto && v.titre && txt('Note : ' + v.titre, v.texte)]
  };

  function decrit(app, c, v, id) { const f = SRC[app + ':' + c]; if (!f || !v) return null; try { const [d, t] = f(v, id); return { d: estDate(d) ? d.slice(0, 10) : '', t: t ? String(t) : '' }; } catch { return null; } }

  // ce qui change entre l'ancienne et la nouvelle version (étapes d'objectif et tâches cochées)
  function nouveaux(app, old, v) {
    const l = app === 'annee2027' ? v.etapes : app === 'dossiers' ? v.taches : null; if (!Array.isArray(l)) return '';
    const avant = new Set(((old && (app === 'annee2027' ? old.etapes : old.taches)) || []).filter(x => x.fait).map(x => x.t));
    const f = l.filter(x => x.fait && !avant.has(x.t)).map(x => x.t);
    return f.length ? (app === 'annee2027' ? 'Étape faite : ' : 'Tâche faite : ') + f.join(', ') : '';
  }

  // note la modification du jour (pour ce qui n'a pas sa propre date, et pour les changements)
  function noter(app, c, id, v, old) {
    if (!SRC[app + ':' + c] || JSON.stringify(old) === JSON.stringify(v)) return;
    const x = decrit(app, c, v, id); if (!x || !x.t) return;
    const ds = jour(), coche = nouveaux(app, old, v);
    if (x.d === ds && !coche) return;           // déjà visible à sa date
    if (x.d && x.d !== ds && !coche) return;    // saisie d'un autre jour : elle apparaît à ce jour-là
    const k = ds + '|' + app + '|' + c + '|' + id, avant = P('activite', 'log')[k];
    const t = coche ? [avant && avant.coche, coche].filter(Boolean).join(' · ') : (avant && avant.coche) || '';
    orig.poke('activite', 'log', k, { date: ds, app, c, id, t: (t || x.t).slice(0, 600), coche: t });
  }

  const orig = { put: Store.put.bind(Store), poke: Store.poke.bind(Store), del: Store.del.bind(Store) };
  let tm;
  const apres = () => { clearTimeout(tm); tm = setTimeout(() => { try { window.CerveauAuto && !Store.live && CerveauAuto.alimente(); } catch { } rendre(); sauver(); }, 700); };
  Store.put = async (c, id, v) => { try { noter(Store.app, c, id, v, P(Store.app, c)[id]); } catch (e) { console.warn(e); } const r = await orig.put(c, id, v); apres(); return r; };
  Store.poke = (app, c, id, v) => { const auto = app === 'cerveau' && v && v.auto; if (!auto) { try { noter(app, c, id, v, P(app, c)[id]); } catch (e) { console.warn(e); } } orig.poke(app, c, id, v); if (!auto && app !== 'activite') apres(); };
  Store.del = async (c, id) => { const r = await orig.del(c, id); apres(); return r; };

  // tout ce qui a été fait : { date, app, t }
  function items() {
    const out = [], vus = new Set(), auj = jour();
    for (const key of Object.keys(SRC)) {
      const [app, c] = key.split(':');
      for (const [id, v] of Object.entries(P(app, c))) { const x = decrit(app, c, v, id); if (x && x.d && x.t && x.d <= auj) { out.push({ date: x.d, app, t: x.t }); vus.add(x.d + '|' + app + '|' + c + '|' + id); } }
    }
    for (const [k, v] of Object.entries(P('activite', 'log'))) if (v && v.t && (v.coche || !vus.has(k))) out.push({ date: v.date, app: v.app, t: v.t });
    return out.sort((a, b) => a.date.localeCompare(b.date));
  }

  // ---------- calendrier ----------
  const MO = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const esc = s => String(s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  let vue = 'mois', mois = jour().slice(0, 7), sel = null, boite = null;
  const GLOBAL = ['hub', 'cerveau'];
  const CSS = `.act{background:var(--card,#fffdf9);color:var(--ink,#1c1a17);border:1px solid var(--line,#e4ddd1);border-radius:18px;padding:16px;margin:18px 0;font:15px/1.45 Inter,system-ui,sans-serif}
.act h2{font:600 19px Inter,system-ui,sans-serif;margin:0;color:var(--ink,#1c1a17)}.act-h{display:flex;gap:8px;justify-content:space-between;align-items:center;flex-wrap:wrap}
.act button{font:600 14px Inter,system-ui,sans-serif;border:1px solid var(--line,#e4ddd1);background:var(--card,#fffdf9);color:var(--ink,#1c1a17);border-radius:10px;min-height:36px;min-width:36px;padding:4px 10px;cursor:pointer}.act button[aria-pressed=true]{background:#15803d;border-color:#15803d;color:#fff}
.act-n{display:flex;gap:6px;align-items:center}.act-n b{min-width:125px;text-align:center;text-transform:capitalize}.act-r{color:var(--mute,#6f685e);margin:8px 0}
.act-c{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;max-width:520px}.act-c span{font-size:11px;color:var(--mute,#6f685e);text-align:center}
.act .act-c button{aspect-ratio:1;min-width:0;min-height:0;padding:0;background:#f2eee6;border-color:transparent;position:relative;font-size:13px}
.act .act-c button.f{background:#bbf7d0;border-color:#16a34a}.act .act-c button.f2{background:#4ade80;border-color:#15803d}.act .act-c button.f::after{content:'✓';position:absolute;right:3px;bottom:0;font-size:11px;color:#14532d}
.act .act-c button.s{outline:2px solid #1c1a17}.act .act-c button:disabled{opacity:.35;cursor:default}
.act-y{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px}.act .act-y button{text-align:left;padding:8px;text-transform:capitalize}
.act-y div{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;margin-top:5px}.act-y i{aspect-ratio:1;border-radius:2px;background:#ece7dd}.act-y i.f{background:#16a34a}.act-y i.x{visibility:hidden}
.act-d{border-top:1px solid var(--line,#e4ddd1);margin-top:12px;padding-top:8px}.act-d p{margin:6px 0;overflow-wrap:anywhere}.act-d p b{margin-right:6px}`;
  const jours = m => { const [y, mm] = m.split('-').map(Number); return [...Array(new Date(y, mm, 0).getDate())].map((_, i) => m + '-' + String(i + 1).padStart(2, '0')); };
  const dec = m => (new Date(m + '-01T12:00').getDay() + 6) % 7;
  const serie = set => { let n = 0; const d = new Date(); if (!set.has(jour(d))) d.setDate(d.getDate() - 1); while (set.has(jour(d))) { n++; d.setDate(d.getDate() - 1); } return n; };

  function rendre() {
    if (!boite) return;
    const app = Store.app, tout = items(), l = GLOBAL.includes(app) ? tout : tout.filter(x => x.app === app);
    const par = {}; for (const x of l) (par[x.date] = par[x.date] || []).push(x);
    const set = new Set(Object.keys(par)), auj = jour(), an = mois.slice(0, 4);
    const periode = vue === 'mois' ? mois : an, nb = [...set].filter(d => d.startsWith(periode)).length, s = serie(set);
    let h = `<div class="act-h"><h2>📅 ${GLOBAL.includes(app) ? 'Tout ce que j\'ai fait' : 'Mon suivi'}</h2><div class="act-n"><button data-av="mois" aria-pressed="${vue === 'mois'}">Mois</button><button data-av="annee" aria-pressed="${vue === 'annee'}">Année</button></div></div>
    <div class="act-h" style="margin-top:8px"><div class="act-n"><button data-an="-1" aria-label="Précédent">←</button><b>${vue === 'mois' ? MO[+mois.slice(5) - 1] + ' ' + an : an}</b><button data-an="1" aria-label="Suivant">→</button></div></div>
    <p class="act-r">${nb} jour${nb > 1 ? 's' : ''} fait${nb > 1 ? 's' : ''} ${vue === 'mois' ? 'ce mois' : 'cette année'}${s ? ' · série en cours : ' + s + ' jour' + (s > 1 ? 's' : '') + ' 🔥' : ''}</p>`;
    if (vue === 'mois') h += '<div class="act-c">' + ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(x => `<span>${x}</span>`).join('') + '<span></span>'.repeat(dec(mois)) + jours(mois).map(d => `<button data-ad="${d}" class="${par[d] ? (par[d].length > 3 ? 'f f2' : 'f') : ''}${d === sel ? ' s' : ''}" ${d > auj ? 'disabled' : ''} aria-label="${+d.slice(8)} ${MO[+d.slice(5, 7) - 1]}${par[d] ? ', fait' : ''}">${+d.slice(8)}</button>`).join('') + '</div>';
    else h += '<div class="act-y">' + MO.map((n, i) => { const m = an + '-' + String(i + 1).padStart(2, '0'); const c = jours(m).filter(d => par[d]).length; return `<button data-am="${m}"><b>${n}</b> <small>${c ? c + ' j' : ''}</small><div>${'<i class="x"></i>'.repeat(dec(m))}${jours(m).map(d => `<i class="${par[d] ? 'f' : ''}"></i>`).join('')}</div></button>`; }).join('') + '</div>';
    if (sel && vue === 'mois' && sel.startsWith(mois)) h += `<div class="act-d"><b>${new Date(sel + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</b>${(par[sel] || []).map(x => `<p><b>${(APPS[x.app] || ['•'])[0]}${GLOBAL.includes(app) ? ' ' + esc((APPS[x.app] || ['', x.app])[1]) : ''}</b>${esc(x.t)}</p>`).join('') || '<p>Rien de noté ce jour-là.</p>'}</div>`;
    boite.innerHTML = h;
  }

  function monter() {
    if (boite || Store.app === 'cerveau' || !(Store.app in APPS)) return;
    const hote = document.querySelector('.wrap') || document.querySelector('main'); if (!hote) return;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    boite = document.createElement('section'); boite.className = 'act'; boite.id = 'activite'; hote.appendChild(boite);
    boite.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.av) { vue = d.av; sel = null; }
      else if (d.an) { const x = new Date(mois + '-01T12:00'); vue === 'mois' ? x.setMonth(x.getMonth() + +d.an) : x.setFullYear(x.getFullYear() + +d.an); mois = jour(x).slice(0, 7); sel = null; }
      else if (d.am) { vue = 'mois'; mois = d.am; sel = null; }
      else if (d.ad) sel = d.ad;
      rendre();
    });
    rendre();
  }

  // ---------- sauvegarde automatique sur l'appareil (une par jour, 14 gardées) ----------
  const base = () => new Promise((res, rej) => { const r = indexedDB.open('vie-backup', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const tx = async (mode, fn) => { const d = await base(); return new Promise((res, rej) => { const t = d.transaction('s', mode); const r = fn(t.objectStore('s')); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); }); };
  async function sauver() {
    try {
      const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('vie:') && !k.startsWith('vie:_g')) o[k] = localStorage.getItem(k); }
      try { const r = JSON.parse(o['vie:reglages'] || '{}'); delete r.geminiKey; delete r.gClientId; o['vie:reglages'] = JSON.stringify(r); } catch { }
      if (!Object.keys(o).some(k => k !== 'vie:reglages')) return; // rien à garder : ne pas écraser une bonne copie par du vide
      await tx('readwrite', s => s.put(o, jour()));
      const keys = await tx('readonly', s => s.getAllKeys()); for (const k of keys.sort().slice(0, -14)) await tx('readwrite', s => s.delete(k));
    } catch (e) { console.warn(e); }
  }
  const copies = async () => (await tx('readonly', s => s.getAllKeys())).sort().reverse();
  // remet les données comme elles étaient ce jour-là (la clé Gemini et l'ID Google restent)
  async function restaurer(ds) {
    const o = await tx('readonly', s => s.get(ds)); if (!o) throw new Error('Copie introuvable');
    const reg = JSON.parse(localStorage.getItem('vie:reglages') || '{}');
    for (const k of Object.keys(localStorage)) if (k.startsWith('vie:') && !k.startsWith('vie:_g')) localStorage.removeItem(k);
    for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v);
    localStorage.setItem('vie:reglages', JSON.stringify({ ...JSON.parse(o['vie:reglages'] || '{}'), geminiKey: reg.geminiKey, gClientId: reg.gClientId }));
  }

  window.Activite = { items, rendre, sauver, copies, restaurer, APPS };
  const demarre = () => setTimeout(() => { monter(); try { window.CerveauAuto && !Store.live && CerveauAuto.alimente(); } catch { } sauver(); }, 300);
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', demarre) : demarre();
  addEventListener('objectifs', apres);
  document.addEventListener('visibilitychange', () => { if (document.hidden) sauver(); });
})();
