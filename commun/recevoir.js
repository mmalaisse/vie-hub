// Ce que le second cerveau (dépôt privé) prépare pour l'app : dossier vers-ma-vie/, un fichier JSON par envoi.
// Chaque envoi est appliqué une seule fois. Rien de personnel n'est écrit dans ce dépôt public.
// Et les dates d'examen de Ma vie, recopiées dans Blocus Hub (même adresse, même navigateur).
(() => {
  const jget = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const plein = v => v != null && v !== '' && !(Array.isArray(v) && !v.some(x => x));
  function appliquer(envoi) {
    for (const o of envoi.ecrire || []) {
      if (o.reglage) { const r = Reglages.get(), p = {}; for (const [k, v] of Object.entries(o.reglage)) if (!plein(r[k])) p[k] = v; Reglages.set(p); continue; }
      if (o.app === 'repas' && o.col === 'profil') { localStorage.setItem('vie:repas:profil', JSON.stringify({ ...jget('vie:repas:profil', {}), ...o.doc })); continue; }
      const col = Store.peek(o.app, o.col); let id = o.id;
      if (o.cherche) id = (Object.entries(col).find(([, d]) => d && new RegExp(o.cherche, 'i').test(d.titre || d.nom || '')) || [id])[0];
      const a = col[id] || {}, d = { ...a };
      for (const [k, v] of Object.entries(o.doc)) if (o.remplace === true || (o.remplace || []).includes(k) || !plein(a[k])) d[k] = v;
      Store.poke(o.app, o.col, id, d);
    }
    // une fiche d'objectif créée par erreur et restée vide ne sert à rien
    const obj = Store.peek('annee2027', 'objectifs'); let change = false;
    for (const [k, g] of Object.entries(obj)) if (g && g.titre === 'Nouvel objectif' && !(g.etapes || []).length && !g.notes && !g.photo) { delete obj[k]; change = true; }
    if (change) localStorage.setItem('vie:annee2027:objectifs', JSON.stringify(obj));
  }
  async function recevoir() {
    const repo = localStorage.getItem('vie:_ghrepo'), jeton = localStorage.getItem('vie:_ghtoken');
    if (!repo || !jeton) return 0;
    const lire = (p, a) => fetch('https://api.github.com/repos/' + repo + '/contents/' + p, { cache: 'no-store', headers: { Authorization: 'Bearer ' + jeton, Accept: a } });
    const r = await lire('vers-ma-vie', 'application/vnd.github+json'); if (!r.ok) return 0;
    const vus = jget('vie:_recu', {}); let n = 0;
    for (const f of (await r.json()).filter(x => /\.json$/.test(x.name) && !vus[x.name]).sort((a, b) => a.name.localeCompare(b.name))) {
      const c = await lire('vers-ma-vie/' + encodeURIComponent(f.name), 'application/vnd.github.raw+json'); if (!c.ok) continue;
      // avant : une saisie dictée à Jarvis ne revient pas des mois plus tard sur un nouvel appareil
      const envoi = await c.json(), perime = envoi.avant && envoi.avant < new Date().toLocaleDateString('sv-SE');
      if (!perime) appliquer(envoi); vus[f.name] = Date.now(); localStorage.setItem('vie:_recu', JSON.stringify(vus)); n++;
    }
    if (n) examens();
    return n;
  }
  const liste = () => (Store.peek('etudes', 'examens').liste || {});
  // recopie dans Blocus Hub, une fois par version des dates : ce que tu y changes ensuite est gardé
  function examens() {
    const e = liste(), b = jget('blocus-hub-v1', null); if (!e.dates || !b || !Array.isArray(b.courses) || localStorage.getItem('vie:_gexamens') === e.version) return;
    let n = 0;
    for (const x of e.dates) { const c = b.courses.find(c => c.id === x.id) || b.courses.find(c => new RegExp(x.cherche, 'i').test(c.name || '')); if (c) { c.examDate = x.date; n++; } }
    if (n === e.dates.length) b.examsConfirmed = true;
    localStorage.setItem('blocus-hub-v1', JSON.stringify(b)); localStorage.setItem('vie:_gexamens', e.version);
  }
  window.Recevoir = { recevoir, appliquer, examens, liste };
})();
