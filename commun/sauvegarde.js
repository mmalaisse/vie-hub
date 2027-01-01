// Sauvegarde commune à Ma vie, Blocus Hub et Studio 2027 (même adresse, même navigateur).
// 1. repère chaque changement et le date, document par document ;
// 2. garde les anciennes versions et les textes tapés, pour pouvoir les retrouver ;
// 3. garde un double complet sur l'appareil (coffre IndexedDB) et, si l'utilisateur en choisit un, dans un vrai dossier ;
// 4. copie tout dans le dépôt GitHub PRIVÉ de l'utilisateur (branche « sauvegardes ») et fusionne entre appareils.
// Ne dépend d'aucun autre fichier. Clés et jetons (« vie:_g… ») ne partent jamais.
(() => {
  if (window.Sauvegarde || (window.claude && window.claude.use)) return;
  const DATES = 'vie:_dates', SUPPR = 'vie:_suppr', BLOCUS = 'blocus-hub-v1', BRANCHE = 'sauvegardes', FICHIER = 'ma-vie.json';
  const GROS = 60000, PAUSE = 5 * 60000, JOURS_GARDES = 60;
  const obj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const lire = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
  let plein = false;
  const ecrire = (k, v) => { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); return true; } catch { alerte(); return false; } };
  const suivi = k => k.startsWith('vie:') && !k.startsWith('vie:_') && k !== 'vie:reglages';
  const cles = () => { const l = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (suivi(k)) l.push(k); } return l; };
  function hash(s) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); }
  // même contenu, clés dans un autre ordre = même empreinte
  const stable = v => Array.isArray(v) ? v.map(stable) : obj(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, stable(v[k])])) : v;
  const empreinte = d => hash(JSON.stringify(stable(d)));
  const textes = v => typeof v === 'string' ? (v.startsWith('data:') ? '' : v) : Array.isArray(v) ? v.map(textes).filter(Boolean).join('\n') : obj(v) ? Object.values(v).map(textes).filter(Boolean).join('\n') : '';
  const perte = (avant, apres) => { const a = textes(avant); if (a.length < 12) return false; const b = textes(apres); return a.split('\n').some(l => l.length >= 12 && !b.includes(l)) && (b.length < a.length + 1 || !apres); };

  // ---------- coffre local (IndexedDB) : anciennes versions, textes tapés ----------
  let dbp;
  const base = () => dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open('vie-secours', 1); r.onupgradeneeded = () => { r.result.createObjectStore('versions'); r.result.createObjectStore('textes'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const tx = async (s, mode, fn) => { const d = await base(); return new Promise((res, rej) => { const t = d.transaction(s, mode), r = fn(t.objectStore(s)); t.oncomplete = () => res(r && r.result); t.onerror = t.onabort = () => rej(t.error); }); };
  const garder = (cle, id, doc, raison) => tx('versions', 'readwrite', s => s.put({ cle, id, doc, raison, t: Date.now() }, cle + '/' + id + '@' + empreinte(doc))).catch(e => console.warn('version', e));
  async function menage() {
    const vieux = Date.now() - JOURS_GARDES * 864e5;
    for (const n of ['versions', 'textes']) await tx(n, 'readwrite', s => { s.openCursor().onsuccess = e => { const c = e.target.result; if (c) { if (c.value.t < vieux) c.delete(); c.continue(); } }; });
  }

  // ---------- repérer et dater les changements ----------
  const vu = {}; let aEnvoyer = false, blocusVu0, reglVu;
  // Maths éco garde ses données sous sa propre clé : on en recopie l'activité par jour, pour l'analyse et la sauvegarde
  let mathsVu;
  function maths() {
    const raw = localStorage.getItem('maths-eco'); if (!raw || raw === mathsVu) return; mathsVu = raw;
    const j = (lire('maths-eco', {}) || {}).jours; if (!obj(j)) return;
    const v = { ...lire('vie:maths:jours', {}) }; for (const [d, n] of Object.entries(j)) v[d] = { n: Math.max(+n || 0, (v[d] && v[d].n) || 0) };
    const t = JSON.stringify(v); if (t !== localStorage.getItem('vie:maths:jours')) ecrire('vie:maths:jours', t);
  }
  function verifier() {
    maths();
    const bl = localStorage.getItem(BLOCUS); if (bl !== blocusVu0) { if (blocusVu0 !== undefined) local(); blocusVu0 = bl; }
    const rg = localStorage.getItem('vie:reglages'); if (rg !== reglVu) { if (reglVu !== undefined) local(); reglVu = rg; } // la clé Gemini va aussi dans le coffre de l'appareil
    const D = lire(DATES, {}), premier = !Object.keys(D).length, now = Date.now(); let n = 0;
    for (const k of cles()) {
      const raw = localStorage.getItem(k); if (vu[k] && vu[k].raw === raw) continue;
      let v; try { v = JSON.parse(raw); } catch { continue; }
      const col = obj(v) ? v : { '': v }, avant = vu[k] ? vu[k].col : {};
      for (const [id, doc] of Object.entries(col)) {
        const ki = k + '/' + id, h = empreinte(doc), e = D[ki];
        if (e && e[1] === h) continue;
        D[ki] = [premier ? (+(doc && doc.maj) || 1) : now, h]; n++;
        if (avant[id] !== undefined && perte(avant[id], doc)) garder(k, id, avant[id], 'modifié');
      }
      for (const id of Object.keys(avant)) if (!(id in col) && textes(avant[id]).length >= 12) garder(k, id, avant[id], 'effacé');
      vu[k] = { raw, col };
    }
    if (n) { ecrire(DATES, D); aEnvoyer = true; local(); if (!premier) planifier(); }
    return n;
  }

  // ---------- fusion de deux appareils : la version la plus récente gagne, l'autre est gardée de côté ----------
  const vide = v => v == null || v === '' || (Array.isArray(v) && !v.length);
  const COMPLETER = /^vie:(journal:pages|bilan:jours)$/; // une page remplie à moitié sur chaque appareil : on réunit
  function completer(k, g, p) { if (!COMPLETER.test(k) || !obj(g) || !obj(p)) return g; const r = { ...g }; for (const [c, v] of Object.entries(p)) if (vide(r[c]) && !vide(v)) r[c] = v; return r; }
  function fusionner(recu) {
    verifier();
    const D = lire(DATES, {}), S = lire(SUPPR, {}), RS = recu.suppr || {}, RD = recu.dates || {}, now = Date.now(); let n = 0;
    for (const [k, t] of Object.entries(RS)) S[k] = Math.max(S[k] || 0, Math.min(+t || 0, now));
    const parCle = recu.docs || {};
    for (const k of new Set([...Object.keys(parCle), ...Object.keys(S).map(x => x.slice(0, x.indexOf('/')))])) {
      if (!suivi(k)) continue;
      const R = parCle[k] || {}, brut = lire(k, null), simple = brut !== null && !obj(brut), L = brut === null ? {} : simple ? { '': brut } : brut;
      let change = false;
      for (const id of new Set([...Object.keys(L), ...Object.keys(R)])) {
        const ki = k + '/' + id, sup = S[ki] || 0, ld = (D[ki] || [1])[0], rd = Math.min(+((RD[ki] || [1])[0]) || 1, now), aL = id in L, aR = id in R;
        if (sup && sup >= (aL ? ld : 0) && sup >= (aR ? rd : 0)) { if (aL) { garder(k, id, L[id], 'effacé'); delete L[id]; delete D[ki]; change = true; } continue; }
        if (!aR) continue;
        if (!aL) { L[id] = R[id]; D[ki] = [rd, empreinte(R[id])]; change = true; continue; }
        const hl = empreinte(L[id]), hr = empreinte(R[id]);
        if (hl === hr) { D[ki] = [Math.max(ld, rd), hl]; continue; }
        const distant = rd !== ld ? rd > ld : textes(R[id]).length > textes(L[id]).length;
        const g = distant ? R[id] : L[id], p = distant ? L[id] : R[id], f = completer(k, g, p);
        if (perte(p, f)) garder(k, id, p, 'autre appareil');
        const hf = empreinte(f); if (hf !== hl) { L[id] = f; change = true; }
        D[ki] = [hf === empreinte(g) ? Math.max(ld, rd) : now, hf];
      }
      if (change) { const v = '' in L && Object.keys(L).length === 1 ? L[''] : L; if (!ecrire(k, v)) return n; n++; vu[k] = { raw: localStorage.getItem(k), col: L }; }
    }
    ecrire(SUPPR, S); ecrire(DATES, D);
    if (recu.reglages) { const l = lire('vie:reglages', {}), r = { ...recu.reglages }; delete r.geminiKey; delete r.gClientId; const m = { ...r, ...l }; if (JSON.stringify(m) !== JSON.stringify(l)) ecrire('vie:reglages', m); }
    if (recu.blocus && fusionBlocus(recu.blocus)) n++;
    if (n) { dispatchEvent(new Event('vie-maj')); local(); }
    return n;
  }

  // Blocus Hub garde tout dans un seul objet : la plus récente sert de base, les notes se fusionnent une par une.
  const LISTES = ['notes', 'decks', 'events', 'courses', 'qcms', 'quizResults', 'pomodoroLog'];
  const sansCles = s => ({ ...s, settings: { ...(s.settings || {}), apiKey: '', geminiKey: '' } });
  function lireBlocus() { if (window.BlocusEtat) return window.BlocusEtat.lire(); const s = lire(BLOCUS, null); if (+localStorage.getItem(BLOCUS + '-ptr') > ((s && s.savedAt) || 0)) return null; return s; }
  const idsBlocus = s => Object.fromEntries(LISTES.map(l => [l, (Array.isArray(s[l]) ? s[l] : []).map(x => x && x.id).filter(Boolean)]));
  function reunirBlocus(l, r, connus) {
    const [b, a] = (r.savedAt || 0) > (l.savedAt || 0) ? [r, l] : [l, r], m = { ...a, ...b };
    for (const n of LISTES) {
      const B = Array.isArray(b[n]) ? b[n] : [], A = Array.isArray(a[n]) ? a[n] : [], vus = new Set(((connus || {})[n]) || []);
      const parId = new Map(A.filter(x => x && x.id).map(x => [x.id, x])), idsB = new Set(B.map(x => x && x.id));
      m[n] = B.map(x => { const y = x && parId.get(x.id); return n === 'notes' && y && (y.updatedAt || 0) > (x.updatedAt || 0) ? y : x; })
        .concat(A.filter(x => x && x.id && !idsB.has(x.id) && !vus.has(x.id))); // connu au dernier envoi et absent : effacé exprès
    }
    m.settings = { ...(r.settings || {}), ...(l.settings || {}) }; m.savedAt = Math.max(l.savedAt || 0, r.savedAt || 0);
    return m;
  }
  function fusionBlocus(r) {
    const l = lireBlocus(); if (!obj(r) || (l === null && localStorage.getItem(BLOCUS))) return false;
    if (!l) { if (window.BlocusEtat) return false; return ecrire(BLOCUS, r); }
    const m = reunirBlocus(l, r, lire('vie:_gblocusvu', null));
    if (empreinte(sansCles(m)) === empreinte(sansCles(l))) return false;
    for (const n of l.notes || []) { const x = (m.notes || []).find(y => y.id === n.id); if (perte(n, x)) garder('blocus:notes', n.id, n, x ? 'autre appareil' : 'effacé'); }
    if (window.BlocusEtat) window.BlocusEtat.ecrire(m); else return ecrire(BLOCUS, m);
    return true;
  }

  // ---------- copie complète ----------
  function photo() {
    verifier();
    const docs = {}; for (const k of cles().sort()) { const v = lire(k, null); if (v !== null) docs[k] = obj(v) ? v : { '': v }; }
    const reglages = { ...lire('vie:reglages', {}) }; delete reglages.geminiKey; delete reglages.gClientId;
    const b = lireBlocus(); return { v: 1, docs, dates: lire(DATES, {}), suppr: lire(SUPPR, {}), reglages, blocus: b ? sansCles(b) : undefined };
  }

  // ---------- GitHub (dépôt privé seulement) ----------
  const conf = () => ({ repo: localStorage.getItem('vie:_ghrepo') || '', jeton: localStorage.getItem('vie:_ghtoken') || '' });
  const pret = () => { const c = conf(); return !!(c.repo && c.jeton); };
  async function gh(chemin, methode, corps, accept) {
    const c = conf();
    const r = await fetch('https://api.github.com/repos/' + c.repo + chemin, { method: methode || 'GET', cache: 'no-store', headers: { Authorization: 'Bearer ' + c.jeton, Accept: accept || 'application/vnd.github+json' }, body: corps && JSON.stringify(corps), signal: AbortSignal.timeout(45000) });
    if (!r.ok) { const e = new Error(r.status === 401 ? 'Jeton GitHub refusé ou expiré.' : r.status === 403 ? 'Le jeton n\'a pas le droit d\'écrire (Contents : Read and write).' : r.status === 404 ? 'Dépôt introuvable, ou le jeton n\'y a pas accès.' : 'GitHub a répondu ' + r.status + '.'); e.status = r.status; throw e; }
    return r.json();
  }
  const RAW = 'application/vnd.github.raw+json';
  async function aller() {
    if ((await gh('')).private !== true) throw new Error('Ce dépôt est public : je n\'envoie rien. Mets-le en privé.');
    for (let essai = 0; essai < 4; essai++) {
      let tete = null, arbre = null; const presents = new Set();
      try { tete = (await gh('/git/ref/heads/' + BRANCHE)).object.sha; } catch (e) { if (e.status !== 404) throw e; }
      let distant = null;
      if (tete) {
        arbre = (await gh('/git/commits/' + tete)).tree.sha;
        for (const x of (await gh('/git/trees/' + arbre + '?recursive=1')).tree) presents.add(x.path);
        if (presents.has(FICHIER)) {
          distant = await gh('/contents/' + FICHIER + '?ref=' + tete, 'GET', null, RAW);
          const D = lire(DATES, {});
          for (const [k, col] of Object.entries(distant.docs || {})) for (const [id, d] of Object.entries(col)) if (d && d.__gros) {
            const ici = (lire(k, {}) || {})[id];
            if (ici !== undefined && (D[k + '/' + id] || [])[1] === d.__gros) { col[id] = ici; continue; }
            try { col[id] = await gh('/contents/gros/' + d.__gros + '.json?ref=' + tete, 'GET', null, RAW); } catch { delete col[id]; }
          }
          fusionner(distant);
        }
      }
      const p = photo(), blocusVu = p.blocus ? idsBlocus(p.blocus) : null, fichiers = [];
      for (const col of Object.values(p.docs)) for (const [id, d] of Object.entries(col)) {
        const s = JSON.stringify(d); if (s.length < GROS) continue;
        const h = empreinte(d); col[id] = { __gros: h }; const f = 'gros/' + h + '.json';
        if (!presents.has(f)) { presents.add(f); fichiers.push([f, s]); }
      }
      const texte = JSON.stringify(p), h = hash(texte);
      if (tete && localStorage.getItem('vie:_genvoi') === tete + ':' + h) return fini(false);
      const tree = [];
      for (const [path, contenu] of [...fichiers, [FICHIER, texte]]) tree.push({ path, mode: '100644', type: 'blob', sha: (await gh('/git/blobs', 'POST', { content: contenu, encoding: 'utf-8' })).sha });
      const t = await gh('/git/trees', 'POST', arbre ? { base_tree: arbre, tree } : { tree });
      if (t.sha === arbre) { ecrire('vie:_genvoi', tete + ':' + h); return fini(false); }
      const c = await gh('/git/commits', 'POST', { message: 'Sauvegarde du ' + new Date().toLocaleString('fr-BE'), tree: t.sha, parents: tete ? [tete] : [] });
      try { tete ? await gh('/git/refs/heads/' + BRANCHE, 'PATCH', { sha: c.sha, force: false }) : await gh('/git/refs', 'POST', { ref: 'refs/heads/' + BRANCHE, sha: c.sha }); }
      catch (e) { if (e.status === 422 || e.status === 409) continue; throw e; } // un autre appareil a écrit entre-temps : on relit et on refusionne
      ecrire('vie:_genvoi', c.sha + ':' + h); if (blocusVu) ecrire('vie:_gblocusvu', blocusVu);
      return fini(true);
    }
    throw new Error('Un autre appareil écrit en même temps, je réessaie plus tard.');
  }
  function fini(envoye) { localStorage.setItem('vie:_genligne', String(Date.now())); localStorage.removeItem('vie:_gerreur'); aEnvoyer = false; dispatchEvent(new Event('vie-sauvegarde')); return envoye; }

  let enCours = null, dernier = 0, minuteur = null;
  async function maintenant() {
    if (!pret()) throw new Error('Branche d\'abord ton dépôt GitHub privé.');
    if (enCours) return enCours;
    dernier = Date.now(); clearTimeout(minuteur); minuteur = null;
    const f = () => aller();
    enCours = (navigator.locks ? navigator.locks.request('vie-sauvegarde', f) : f()).catch(e => { const m = navigator.onLine ? (e.name === 'TimeoutError' ? 'GitHub met trop de temps à répondre.' : e.message) : 'Pas de connexion internet.'; localStorage.setItem('vie:_gerreur', m); dispatchEvent(new Event('vie-sauvegarde')); throw new Error(m); }).finally(() => { enCours = null; });
    return enCours;
  }
  const doux = () => maintenant().catch(e => console.warn('Copie en ligne :', e.message));
  function planifier() { if (!pret() || minuteur) return; minuteur = setTimeout(() => { minuteur = null; doux(); }, Math.max(20000, dernier + PAUSE - Date.now())); }

  // ---------- filet : chaque texte tapé est noté à part, même si la page n'enregistre rien ----------
  const SECRET = /cl[eé]|key|jeton|token|pin|code|passe|gem|pont|^gh/i, VALSECRET = /AIza[\w-]{20}|gh[pousr]_\w{20}|github_pat_|sk-[\w-]{16}|#pont=|script\.google\.com/;
  const champ = e => e && (e.tagName === 'TEXTAREA' || (e.tagName === 'INPUT' && /^(text|)$/.test(e.getAttribute('type') || '')));
  const nom = e => e.id || e.name || e.dataset.f || e.dataset.draft || '';
  const permis = e => champ(e) && !SECRET.test([e.id, e.name, e.getAttribute('aria-label'), e.placeholder].join(' ').replace(/\bcode\b.*italien/i, '')) && !VALSECRET.test(e.value) && !e.closest('[data-prive]');
  const page = () => location.pathname.replace(/index\.html$/, '') + (location.hash.length < 60 && !location.hash.includes('=') ? location.hash : '');
  const libelle = e => (e.getAttribute('aria-label') || e.placeholder || (e.labels && e.labels[0] && e.labels[0].textContent) || nom(e) || 'Texte').trim().slice(0, 80);
  const tampon = new Map(), long = new WeakMap(); let tt;
  function noter(e) {
    const v = e.value.trim(), av = long.get(e) || { v: '', n: 0 };
    // texte nettement raccourci ou remplacé : on commence une nouvelle fiche et l'ancienne reste
    if (av.v.length >= 12 && v.length < av.v.length * .6) av.n = Date.now();
    if (v.length >= 12) { const d = new Date().toLocaleDateString('sv-SE'); tampon.set([page(), nom(e) || libelle(e), d, av.n || hash(v.slice(0, 10))].join('|'), { page: page(), champ: libelle(e), texte: v.slice(0, 20000), t: Date.now() }); if (!av.n) av.n = hash(v.slice(0, 10)); }
    av.v = v; long.set(e, av); clearTimeout(tt); tt = setTimeout(vider, 400);
  }
  function vider() { clearTimeout(tt); if (!tampon.size) return; const l = [...tampon]; tampon.clear(); tx('textes', 'readwrite', s => { for (const [k, v] of l) s.put(v, k); }).catch(e => console.warn('textes', e)); }

  // formulaires à valider : le brouillon revient si la page est fermée avant « Enregistrer »
  const BR = 'vie:_gbrouillons', kbr = e => location.pathname + '|' + e.id;
  const brouillon = e => e.id && e.form && !e.closest('dialog') && !e.closest('[data-auto]');
  function rendreBrouillons() {
    const B = lire(BR, {}); let n = 0;
    for (const [k, b] of Object.entries(B)) { if (Date.now() - b.t > 14 * 864e5) { delete B[k]; n++; continue; } const [p, id] = k.split('|'); if (p !== location.pathname) continue; const e = document.getElementById(id); if (e && permis(e) && brouillon(e) && !e.value) e.value = b.v; }
    if (n) ecrire(BR, B);
  }
  document.addEventListener('input', ev => {
    const e = ev.target; if (!ev.isTrusted || !permis(e)) return; noter(e);
    if (brouillon(e)) { const B = lire(BR, {}); if (e.value.trim().length >= 3) B[kbr(e)] = { v: e.value, t: Date.now() }; else delete B[kbr(e)]; ecrire(BR, B); }
  }, true);
  document.addEventListener('submit', ev => { const B = lire(BR, {}); let n = 0; for (const e of ev.target.elements || []) if (e.id && B[kbr(e)]) { delete B[kbr(e)]; n++; } if (n) ecrire(BR, B); }, true);

  // ---------- retrouver ----------
  const lister = async s => { const d = await base(); return new Promise((res, rej) => { const o = [], t = d.transaction(s); t.objectStore(s).openCursor().onsuccess = e => { const c = e.target.result; if (c) { o.push({ ref: c.key, ...c.value }); c.continue(); } }; t.oncomplete = () => res(o); t.onerror = () => rej(t.error); }); };
  function remettre(cle, id, doc) {
    if (cle === 'blocus:notes') { const s = lireBlocus(); if (!s) throw new Error('Ouvre d\'abord Blocus Hub.'); const n = { ...doc, updatedAt: Date.now() }, notes = (s.notes || []).filter(x => x.id !== id).concat(n), m = { ...s, notes, savedAt: Date.now() }; if (window.BlocusEtat) window.BlocusEtat.ecrire(m); else if (!ecrire(BLOCUS, m)) throw new Error('Stockage plein.'); return; }
    if (!suivi(cle)) throw new Error('Texte introuvable.');
    verifier(); const col = lire(cle, {}), av = col[id];
    if (av !== undefined) garder(cle, id, av, 'avant retour en arrière');
    col[id] = obj(av) && obj(doc) ? { ...av, ...Object.fromEntries(Object.entries(doc).filter(([, v]) => !vide(v))) } : doc;
    if (!ecrire(cle, col)) throw new Error('Stockage plein.');
    const S = lire(SUPPR, {}); delete S[cle + '/' + id]; ecrire(SUPPR, S); verifier(); dispatchEvent(new Event('vie-maj'));
  }

  // ---------- coffre : un double complet dans une autre mémoire de l'appareil, remis tout seul si la première est vidée ----------
  const MARQUE = 'vie:_gcoffre', duCoffre = k => (k.startsWith('vie:') && k !== MARQUE) || k === BLOCUS;
  const perdu = !localStorage.getItem(MARQUE);
  let cdb, coffreOk = false, tc = null;
  const coffreBase = () => cdb || (cdb = new Promise((res, rej) => { const r = indexedDB.open('vie-coffre', 1); r.onupgradeneeded = () => r.result.createObjectStore('c'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const coffre = async (mode, fn) => { const d = await coffreBase(); return new Promise((res, rej) => { const t = d.transaction('c', mode), r = fn(t.objectStore('c')); t.oncomplete = () => res(r && r.result); t.onerror = t.onabort = () => rej(t.error); }); };
  async function remplirCoffre() {
    clearTimeout(tc); tc = null; if (!coffreOk) return;
    const c = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (duCoffre(k)) c[k] = localStorage.getItem(k); }
    if (!Object.keys(c).some(suivi) && !c[BLOCUS]) return; // rien à garder : on ne remplace jamais un coffre plein par du vide
    await coffre('readwrite', s => s.put({ t: Date.now(), c }, 'tout')); ecrire(MARQUE, String(Date.now()));
  }
  async function rendreCoffre() {
    const x = perdu ? await coffre('readonly', s => s.get('tout')) : null; if (!x || !x.c) return false;
    const j = (k, d) => { try { return JSON.parse(x.c[k]) ?? d; } catch { return d; } }, docs = {};
    for (const [k, v] of Object.entries(x.c)) {
      if (suivi(k)) { const d = j(k, null); if (d !== null) docs[k] = obj(d) ? d : { '': d }; }
      else if (k !== DATES && k !== SUPPR && k !== 'vie:reglages' && localStorage.getItem(k) === null) ecrire(k, v);
    }
    ecrire('vie:reglages', { ...j('vie:reglages', {}), ...lire('vie:reglages', {}) });
    fusionner({ docs, dates: j(DATES, {}), suppr: j(SUPPR, {}) }); return true;
  }

  // ---------- dossier : un vrai fichier sur l'ordinateur (ou le téléphone, si son navigateur le permet) ----------
  const dossierPossible = 'showDirectoryPicker' in window;
  let doss = null, dossEtat = { possible: dossierPossible, nom: '', ok: false, t: 0, erreur: '' }, dossEnCours = null, td = null;
  const lisible = () => { // les textes en clair, pour les relire sans l'app
    const p = photo(), l = ['# Mes textes, copiés le ' + new Date().toLocaleString('fr-BE'), ''];
    for (const k of Object.keys(p.docs)) if (/^vie:(journal|decisions|bilan|dossiers|voyages|bibliotheque|entretiens|style|cerveau|marque|annee2027:(livret|objectifs)|hub:notes)/.test(k)) for (const [id, d] of Object.entries(p.docs[k]).sort((a, b) => b[0].localeCompare(a[0]))) { if (d && d.auto) continue; const t = textes(d).trim(); if (t.length >= 12) l.push('## ' + k.slice(4).replace(':', ' · ') + ' · ' + id, '', t, ''); }
    for (const n of (p.blocus && p.blocus.notes) || []) { const t = textes({ a: n.title, b: n.content ?? n.body ?? n.text }).replace(/<[^>]+>/g, ' ').trim(); if (t.length >= 12) l.push('## Blocus Hub · ' + (n.title || 'Note'), '', t, ''); }
    return l.join('\r\n');
  };
  async function poser(h, nom, texte) { const w = await (await h.getFileHandle(nom, { create: true })).createWritable(); await w.write(texte); await w.close(); }
  async function versDossier() {
    if (!doss) return false; if (dossEnCours) return dossEnCours;
    const f = async () => {
      if (await doss.queryPermission({ mode: 'readwrite' }) !== 'granted') { dossEtat.ok = false; dossEtat.erreur = 'autorisation'; return false; }
      let deja = null; try { deja = await (await (await doss.getFileHandle(FICHIER)).getFile()).text(); } catch (e) { if (e.name !== 'NotFoundError') throw e; }
      if (deja) { let j = null; try { j = JSON.parse(deja); } catch { await poser(doss, 'ma-vie-illisible-' + Date.now() + '.json', deja); } if (j && j.docs) fusionner(j); }
      const s = JSON.stringify(photo());
      if (s !== deja) { await poser(doss, FICHIER, s); await poser(doss, 'mes-textes.md', lisible()); }
      const c = await doss.getDirectoryHandle('copies', { create: true }), nom = 'ma-vie-' + new Date().toLocaleDateString('sv-SE') + '.json'; await poser(c, nom, s);
      const l = []; for await (const [n] of c.entries()) if (/^ma-vie-\d{4}-\d\d-\d\d\.json$/.test(n)) l.push(n); for (const n of l.sort().slice(0, -30)) await c.removeEntry(n);
      dossEtat = { ...dossEtat, ok: true, t: Date.now(), erreur: '' }; return true;
    };
    dossEnCours = (navigator.locks ? navigator.locks.request('vie-dossier', f) : f()).catch(e => { dossEtat.ok = false; dossEtat.erreur = e.name === 'NotFoundError' ? 'Le dossier n\'existe plus.' : e.message; console.warn('Dossier :', e.message); return false; }).finally(() => { dossEnCours = null; dispatchEvent(new Event('vie-sauvegarde')); });
    return dossEnCours;
  }
  async function choisirDossier() {
    if (!dossierPossible) throw new Error('Ce navigateur ne sait pas écrire dans un dossier. Sur PC : Chrome ou Edge.');
    const h = await showDirectoryPicker({ id: 'ma-vie', mode: 'readwrite', startIn: 'documents' });
    await coffre('readwrite', s => s.put(h, 'dossier')); doss = h; dossEtat = { possible: true, nom: h.name, ok: false, t: 0, erreur: '' };
    if (!await versDossier()) throw new Error(dossEtat.erreur || 'Écriture impossible.'); return h.name;
  }
  // après un redémarrage, le navigateur peut redemander l'accord : seulement sur un clic
  async function autoriserDossier() { if (doss && await doss.requestPermission({ mode: 'readwrite' }) === 'granted') return versDossier(); return false; }
  async function oublierDossier() { await coffre('readwrite', s => s.delete('dossier')); doss = null; dossEtat = { possible: dossierPossible, nom: '', ok: false, t: 0, erreur: '' }; dispatchEvent(new Event('vie-sauvegarde')); }
  // regroupe les écritures : coffre après 1,5 s, fichier après 8 s
  function local() { if (!tc) tc = setTimeout(() => remplirCoffre().catch(e => console.warn('coffre', e)), 1500); if (doss && !td) td = setTimeout(() => { td = null; versDossier(); }, 8000); }
  const pretLocal = rendreCoffre().catch(e => { console.warn('coffre', e); return false; }).then(async rendu => {
    coffreOk = true; await remplirCoffre().catch(e => console.warn('coffre', e));
    if (rendu) { dispatchEvent(new Event('vie-maj')); location.reload(); return; }
    try { doss = await coffre('readonly', s => s.get('dossier')) || null; } catch { }
    if (doss) { dossEtat.nom = doss.name; await versDossier(); }
    dispatchEvent(new Event('vie-sauvegarde'));
  });

  // ---------- messages ----------
  function alerte() {
    if (plein) return; plein = true;
    const go = () => { const d = document.createElement('div'); d.setAttribute('role', 'alert'); d.style.cssText = 'position:fixed;left:12px;right:12px;top:12px;z-index:9998;background:#991b1b;color:#fff;border-radius:12px;padding:14px 16px;font:600 15px/1.4 system-ui,sans-serif'; d.textContent = '⚠️ La mémoire du navigateur est pleine : ce que tu écris n\'est plus enregistré. Télécharge une sauvegarde dans Ma vie → Réglages, puis retire quelques photos.'; document.body.appendChild(d); };
    document.body ? go() : addEventListener('DOMContentLoaded', go);
  }
  addEventListener('vie-plein', alerte);

  const etat = () => ({ branche: pret(), repo: conf().repo, enLigne: +localStorage.getItem('vie:_genligne') || 0, erreur: localStorage.getItem('vie:_gerreur') || '', attente: aEnvoyer, plein });
  window.Sauvegarde = { dossier: { choisir: choisirDossier, autoriser: autoriserDossier, oublier: oublierDossier, ecrire: versDossier, get etat() { return { ...dossEtat }; } }, get coffre() { return +localStorage.getItem(MARQUE) || 0; }, pretLocal, verifier, fusionner, reunirBlocus, photo, maintenant, etat, versions: () => lister('versions'), textes: async () => { vider(); return lister('textes'); }, remettre, texteDe: textes, perte, vider };

  const quitter = () => { vider(); verifier(); if (tc) remplirCoffre().catch(() => { }); if (td) { clearTimeout(td); td = null; versDossier(); } if (aEnvoyer && pret() && navigator.onLine) doux(); };
  verifier(); setInterval(() => { if (!document.hidden) verifier(); }, 3000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) quitter(); else if (pret() && Date.now() - dernier > PAUSE) doux(); });
  addEventListener('pagehide', () => { vider(); verifier(); if (tc) remplirCoffre().catch(() => { }); });
  addEventListener('storage', e => { if (e.key === BLOCUS) local(); });
  addEventListener('online', () => { if (pret()) planifier(); });
  const demarre = () => { rendreBrouillons(); menage().catch(() => { }); if (pret() && navigator.onLine) setTimeout(doux, 1500); };
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', () => setTimeout(demarre, 0)) : demarre();
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch { }
})();
