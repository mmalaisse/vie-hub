// Connexion Google GRATUITE, par un petit script Apps Script qui t'appartient (dossier pont-google/).
// Il tourne sur ton compte : agenda et mails en lecture, derniers fichiers Drive,
// un agenda « Ma vie · rappels » et un fichier de synchronisation. Aucun ID client à créer.
// L'adresse du script et sa clé restent sur l'appareil (« vie:_g… » n'est jamais synchronisé).
(function () {
  const K = 'vie:_gpont';
  const URL_OK = /^https:\/\/script\.google\.com\/(?:a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/;
  const conf = () => { try { const c = JSON.parse(localStorage.getItem(K) || 'null'); return c && URL_OK.test(c.url) ? c : null; } catch { return null; } };
  async function appel(action, args, c, delai) {
    c = c || conf(); if (!c) throw new Error('noclient');
    let r, j;
    try {
      // un corps texte simple : pas de pré-requête CORS, qu'Apps Script ne sait pas traiter
      r = await fetch(c.url, { method: 'POST', body: JSON.stringify({ cle: c.cle, action, args: args || {} }), signal: AbortSignal.timeout(delai || 45000) });
    } catch (e) { throw new Error(!navigator.onLine ? 'Pas de connexion internet.' : e.name === 'TimeoutError' ? 'Google met trop de temps à répondre, réessaie.' : 'Le script Google ne répond pas. Vérifie que l\'accès est bien réglé sur « Tout le monde ».'); }
    try { j = await r.json(); } catch { throw new Error('Ce n\'est pas la bonne adresse, ou l\'accès n\'est pas réglé sur « Tout le monde ».'); }
    if (!j.ok) throw new Error(j.erreur === 'refusé' ? 'Le script est déjà lié à un autre appareil. Utilise le lien ou le QR code de cet appareil (Réglages → Google).' : 'Google : ' + j.erreur);
    return j.resultat;
  }

  // ---------- brancher cet appareil, puis les autres ----------
  const b64 = { e: s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), d: s => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))) };
  function lireLien(texte) {
    const m = /#pont=([\w-]+)/.exec(texte || ''); if (!m) return null;
    try { const x = JSON.parse(b64.d(m[1])); return URL_OK.test(x.u) && /^[0-9a-f]{64}$/.test(x.c) ? { url: x.u, cle: x.c, gem: typeof x.g === 'string' ? x.g : '' } : null; } catch { return null; }
  }
  // texte = l'adresse …/exec du script, ou le lien donné par un appareil déjà branché
  async function brancher(texte) {
    texte = String(texte || '').trim();
    const l = lireLien(texte); let c;
    if (l) c = { url: l.url, cle: l.cle };
    else {
      const u = (texte.match(/https:\/\/script\.google\.com\/\S+/) || [''])[0].replace(/[?#].*$/, '');
      if (!URL_OK.test(u)) throw new Error('Il me faut l\'adresse de l\'application Web : elle commence par https://script.google.com/macros/s/ et finit par /exec.');
      const deja = conf(); c = { url: u, cle: deja && deja.url === u ? deja.cle : [...crypto.getRandomValues(new Uint8Array(32))].map(x => x.toString(16).padStart(2, '0')).join('') };
    }
    await appel('jumeler', {}, c);
    const avant = conf(); localStorage.setItem(K, JSON.stringify(c));
    // autre compte : rappels et synchro repartent de zéro là-bas, rien de l'ancien ne reste affiché
    if (avant && avant.url !== c.url) for (const k of ['vie:_gcalsync', 'vie:_sync']) localStorage.removeItem(k);
    if (l && l.gem && !Reglages.get().geminiKey) Reglages.set({ geminiKey: l.gem });
    return true;
  }
  const lienAppareil = () => { const c = conf(); return c ? new URL('../hub/', location.href).href + '#pont=' + b64.e(JSON.stringify({ u: c.url, c: c.cle, g: Reglages.get().geminiKey || undefined })) : ''; };
  const debrancher = () => localStorage.removeItem(K);

  // ---------- lecture ----------
  const agenda = (du, au) => appel('agenda', { debut: new Date(du + 'T00:00:00').toISOString(), fin: new Date(au + 'T00:00:00').toISOString() });
  async function mails(recherche, max) {
    const deHtml = s => { const t = document.createElement('textarea'); t.innerHTML = s; return t.value; };
    return (await appel('mails', { recherche, max })).map(m => ({ de: ((m.de.match(/^"?([^"<]+?)"?\s*</) || [])[1] || m.de).trim(), sujet: m.sujet, extrait: deHtml(m.extrait).slice(0, 160), url: 'https://mail.google.com/mail/#inbox/' + m.fil, cat: m.cat }));
  }
  const drive = mots => appel('drive', { mots });

  // ---------- rappels : Google Agenda les fait sonner sur le téléphone, même app fermée ----------
  const BYDAY = { 'L-V': 'MO,TU,WE,TH,FR', 'L': 'MO', 'Ma': 'TU', 'Me': 'WE', 'J': 'TH', 'V': 'FR', 'Sa': 'SA', 'D': 'SU' };
  const NUM = { MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6, SU: 0 };
  async function rappels(items, baseUrl) {
    const evenements = items.map(r => {
      const by = BYDAY[r.j || ''], jours = by && by.split(',').map(x => NUM[x]);
      let ds = today(); while (jours && !jours.includes(new Date(ds + 'T12:00').getDay())) ds = addDays(ds, 1);
      const [h, m] = r.h.split(':').map(Number), f = h * 60 + m + 5;
      const fin = f >= 1440 ? '23:59' : String(Math.floor(f / 60)).padStart(2, '0') + ':' + String(f % 60).padStart(2, '0');
      return {
        summary: r.t, description: r.url ? new URL(r.url, baseUrl).href : '', transparency: 'transparent',
        start: { dateTime: ds + 'T' + r.h + ':00', timeZone: 'Europe/Brussels' }, end: { dateTime: ds + 'T' + fin + ':00', timeZone: 'Europe/Brussels' },
        recurrence: ['RRULE:FREQ=' + (by ? 'WEEKLY;BYDAY=' + by : 'DAILY')], reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 0 }] }
      };
    });
    const n = await appel('rappels', { evenements }, null, 120000);
    localStorage.setItem('vie:_gcalsync', String(Date.now())); return n;
  }

  // une chose à faire dans l'agenda « Ma vie · à faire » : { titre, date, h } ; t vide = retirer
  function poser(t, ancien) {
    let evenement = null;
    if (t) { const [h, m] = t.h.split(':').map(Number), f = Math.min(1439, h * 60 + m + 30), tz = Intl.DateTimeFormat().resolvedOptions().timeZone; evenement = { summary: t.titre, start: { dateTime: t.date + 'T' + t.h + ':00', timeZone: tz }, end: { dateTime: t.date + 'T' + String(Math.floor(f / 60)).padStart(2, '0') + ':' + String(f % 60).padStart(2, '0') + ':00', timeZone: tz }, reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 0 }] } }; }
    return appel('poser', { evenement, ancien });
  }

  // ---------- Synchronisation entre appareils (un fichier dans ton Drive) ----------
  function snapshot() {
    const o = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.startsWith('vie:') && !k.startsWith('vie:_g')) o[k] = localStorage.getItem(k);
    }
    // les clés secrètes ne quittent jamais l'appareil
    try { const r = JSON.parse(o['vie:reglages'] || '{}'); delete r.geminiKey; delete r.gClientId; o['vie:reglages'] = JSON.stringify(r); } catch { }
    return o;
  }
  function merge(remote) {
    // même règle que la copie GitHub : la version la plus récente gagne, l'autre reste retrouvable
    if (window.Sauvegarde) {
      const j = (k, d) => { try { return JSON.parse(remote[k]) ?? d; } catch { return d; } }, docs = {};
      for (const k of Object.keys(remote)) if (!k.startsWith('vie:_') && k !== 'vie:reglages') { const v = j(k, null); if (v !== null) docs[k] = v && typeof v === 'object' && !Array.isArray(v) ? v : { '': v }; }
      Sauvegarde.fusionner({ docs, dates: j('vie:_dates', {}), suppr: j('vie:_suppr', {}), reglages: j('vie:reglages', null) }); return;
    }
    const sup = Object.assign({}, JSON.parse(remote['vie:_suppr'] || '{}'), JSON.parse(localStorage.getItem('vie:_suppr') || '{}'));
    localStorage.setItem('vie:_suppr', JSON.stringify(sup));
    for (const [k, v] of Object.entries(remote)) {
      if (k === 'vie:_suppr' || k === 'vie:_maj') continue;
      let R, L; try { R = JSON.parse(v); } catch { continue; }
      const lraw = localStorage.getItem(k);
      if (k === 'vie:reglages') { const l = JSON.parse(lraw || '{}'); localStorage.setItem(k, JSON.stringify(Object.assign({}, R, l))); continue; }
      if (lraw == null) L = {}; else { try { L = JSON.parse(lraw); } catch { L = {}; } }
      if (R && typeof R === 'object' && !Array.isArray(R) && L && typeof L === 'object' && !Array.isArray(L)) {
        const m = Object.assign({}, R, L); // un document modifié des deux côtés : on garde celui de cet appareil
        for (const id of Object.keys(m)) if (sup[k + '/' + id]) delete m[id];
        localStorage.setItem(k, JSON.stringify(m));
      } else if (lraw == null) localStorage.setItem(k, v);
    }
  }
  async function sync() {
    const t = await appel('lireSynchro', {}, null, 90000);
    if (t) { let j; try { j = JSON.parse(t); } catch { throw new Error('Le fichier de synchronisation est illisible.'); } merge(j); }
    await appel('ecrireSynchro', { contenu: JSON.stringify(snapshot()) }, null, 90000);
    localStorage.setItem('vie:_sync', String(Date.now()));
    return true;
  }

  // ---------- Sauvegarde manuelle (fichier) ----------
  // photos et fichiers gardés dans le navigateur (IndexedDB) : ils vont aussi dans la sauvegarde téléchargée
  const photosDb = () => new Promise((res, rej) => { const r = indexedDB.open('vie-photos', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const lireUrl = b => new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(f.result); f.onerror = () => rej(f.error); f.readAsDataURL(b); });
  async function lirePhotos() {
    const d = await photosDb(); const l = await new Promise((res, rej) => { const o = []; const t = d.transaction('p'); t.objectStore('p').openCursor().onsuccess = e => { const c = e.target.result; if (c) { o.push([c.key, c.value]); c.continue(); } }; t.oncomplete = () => res(o); t.onerror = () => rej(t.error); });
    const out = {}; for (const [k, v] of l) out[k] = typeof v === 'string' ? v : { n: v.n, type: v.type, url: await lireUrl(v.blob) }; return out;
  }
  async function ecrirePhotos(o) {
    const l = []; for (const [k, v] of Object.entries(o)) l.push([k, typeof v === 'string' ? v : { n: v.n, type: v.type, blob: await (await fetch(v.url)).blob() }]);
    const d = await photosDb(); await new Promise((res, rej) => { const t = d.transaction('p', 'readwrite'); for (const [k, v] of l) t.objectStore('p').put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); });
  }
  async function exporter() {
    const tout = snapshot(); try { tout.__photos = await lirePhotos(); } catch (e) { console.warn(e); }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(tout)], { type: 'application/json' }));
    a.download = 'ma-vie-sauvegarde-' + today() + '.json'; a.click();
  }
  async function importer(file) {
    const j = JSON.parse(await file.text());
    if (j.__photos) { await ecrirePhotos(j.__photos); delete j.__photos; }
    // accepte aussi le format { "app": { "collection": { id: doc } } }
    const flat = {};
    for (const [k, v] of Object.entries(j)) {
      if (k.startsWith('vie:')) flat[k] = typeof v === 'string' ? v : JSON.stringify(v);
      else if (v && typeof v === 'object') for (const [c, docs] of Object.entries(v)) flat['vie:' + k + ':' + c] = JSON.stringify(docs);
    }
    merge(flat);
    return Object.keys(flat).length;
  }

  window.Google = {
    get ready() { return !!conf(); }, get connected() { return !!conf(); }, get compte() { return (conf() || {}).url || ''; },
    connect: async () => { if (!conf()) throw new Error('noclient'); return true; },
    brancher, debrancher, lireLien, lienAppareil, agenda, mails, drive, sync, exporter, importer, rappels, poser
  };
})();
