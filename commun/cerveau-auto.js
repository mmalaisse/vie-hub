// Second cerveau automatique : ce que tu écris dans les apps devient des notes, sans rien faire.
// Notes « auto-… » réécrites à chaque passage ; si tu modifies ou supprimes une note auto, on n'y touche plus.
(() => {
  const P = (a, c) => Store.peek(a, c) || {};
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const court = (s, n = 160) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const moisDe = d => String(d || '').slice(0, 7);
  const nomMois = k => { const [y, m] = k.split('-'); return MOIS[+m - 1] + ' ' + y; };

  function notes() {
    const out = {}, ajoute = (id, n) => { if (n.texte && n.texte.trim()) out['auto-' + id] = { ...n, source: 'auto', auto: true }; };
    const auj = new Date().toLocaleDateString('sv-SE');

    // objectifs 2027 : une note par objectif, avec mes idées
    for (const [id, g] of Object.entries(P('annee2027', 'objectifs'))) {
      if (!g || !g.titre) continue;
      const et = Array.isArray(g.etapes) ? g.etapes : Object.entries(g.etapes || {}).map(([m, t]) => ({ t, mois: +m }));
      const faites = et.filter(x => x.fait), suite = et.find(x => !x.fait);
      ajoute('obj-' + id, { titre: (g.emoji ? g.emoji + ' ' : '') + g.titre, categorie: 'objectifs', date: auj, tags: ['2027', 'objectif', g.court || ''].filter(Boolean),
        texte: [`D'ici ${MOIS[g.mois ?? 11]} 2027${g.fait ? ' · atteint 🏆' : ''}. ${faites.length}/${et.length} étapes faites.`, suite ? 'Prochaine étape : ' + suite.t + '.' : '', g.semaine ? 'Chaque semaine : ' + g.semaine + '.' : '', g.notes ? 'Mes idées : ' + g.notes : ''].filter(Boolean).join('\n') });
    }
    // dossiers en cours
    for (const [id, d] of Object.entries(P('dossiers', 'dossiers'))) {
      if (!d || !d.titre) continue;
      const t = (d.taches || []).filter(x => !x.fait).map(x => '• ' + x.t + (x.date ? ' (' + x.date + ')' : ''));
      ajoute('dos-' + id, { titre: '🗂️ ' + d.titre, categorie: 'projets', date: auj, tags: ['dossier', d.statut || ''].filter(Boolean),
        texte: [d.resume, d.statut === 'termine' ? 'Dossier terminé.' : t.length ? 'À faire :\n' + t.slice(0, 8).join('\n') : '', d.attente ? 'À récupérer : ' + d.attente + ' €' : '', d.notes ? 'Notes : ' + court(d.notes, 400) : ''].filter(Boolean).join('\n') });
    }
    // journal : un résumé par mois (moments forts, gratitude, idées)
    const J = P('journal', 'pages'), parMois = {};
    for (const [d, p] of Object.entries(J)) { if (!p) continue; (parMois[moisDe(d)] = parMois[moisDe(d)] || []).push([d, p]); }
    for (const [m, l] of Object.entries(parMois)) {
      l.sort((a, b) => a[0].localeCompare(b[0]));
      const top = l.filter(([, p]) => p.top).map(([d, p]) => '• ' + d.slice(8) + ' : ' + court(p.top, 120));
      const gra = l.filter(([, p]) => p.g).map(([, p]) => court(Array.isArray(p.g) ? p.g.join(', ') : p.g, 100));
      const idees = l.filter(([, p]) => p.idee).map(([d, p]) => '• ' + court(p.idee, 160));
      ajoute('journal-' + m, { titre: '📓 Mon journal · ' + nomMois(m), categorie: 'moi', date: l[l.length - 1][0], tags: ['journal'],
        texte: [top.length ? 'Moments forts :\n' + top.slice(-12).join('\n') : '', gra.length ? 'Gratitude : ' + gra.slice(-8).join(' · ') : '', l.length + ' page(s) écrite(s).'].filter(Boolean).join('\n') });
      if (idees.length) ajoute('idees-' + m, { titre: '💡 Mes idées · ' + nomMois(m), categorie: 'idees', date: l[l.length - 1][0], tags: ['journal', 'idée'], texte: idees.join('\n') });
    }
    for (const [wk, w] of Object.entries(P('journal', 'semaines'))) if (w && w.texte) ajoute('jsem-' + wk, { titre: '📓 Ma semaine du ' + wk, categorie: 'moi', date: w.date || wk, tags: ['journal', 'semaine'], texte: court(w.texte, 900) });
    // bilans de la semaine
    for (const [k, w] of Object.entries(P('bilan', 'semaines'))) if (w && (w.texte || w.points)) ajoute('bilan-' + k, { titre: '🌙 Bilan de la semaine du ' + k, categorie: 'moi', date: k, tags: ['bilan'], texte: [w.texte, (w.points || []).map(x => '• ' + x).join('\n')].filter(Boolean).join('\n') });
    // bibliothèque : ce que j'en retiens
    for (const [id, x] of Object.entries(P('bibliotheque', 'elements'))) if (x && x.titre && (x.notes || x.statut === 'fini')) ajoute('bib-' + id, { titre: '📚 ' + x.titre, categorie: 'idees', date: x.date || auj, tags: ['lecture', x.type || ''].filter(Boolean), texte: [x.auteur ? 'De ' + x.auteur + '.' : '', x.statut === 'fini' ? 'Fini.' : '', x.notes || ''].filter(Boolean).join(' ') });
    // histoires d'entretien (méthode STAR)
    for (const [id, h] of Object.entries(P('entretiens', 'histoires'))) if (h && h.titre) ajoute('his-' + id, { titre: '💼 ' + h.titre, categorie: 'projets', date: h.date || auj, tags: ['entretien', ...(h.competences || [])], texte: [h.s && 'Situation : ' + h.s, h.t && 'Tâche : ' + h.t, h.a && 'Action : ' + h.a, h.r && 'Résultat : ' + h.r].filter(Boolean).join('\n') });
    // décisions, avec ce qui s'est vraiment passé
    for (const [id, d] of Object.entries(P('decisions', 'decisions'))) if (d && d.titre && d.statut === 'prise') ajoute('dec-' + id, { titre: '⚖️ ' + d.titre, categorie: 'moi', date: d.date || auj, tags: ['décision', ...String(d.tags || '').split(',').map(x => x.trim()).filter(Boolean)], texte: [d.options && 'Options : ' + d.options, d.attendu && 'Attendu : ' + d.attendu, d.confiance && 'Confiance : ' + d.confiance + ' %', d.bilan && 'Bilan : ' + d.bilan].filter(Boolean).join('\n') });
    // sport : un résumé par mois
    const sm = {};
    for (const s of Object.values(P('sport', 'seances'))) { if (!s || !s.date) continue; const m = moisDe(s.date); const o = sm[m] = sm[m] || { n: 0, km: 0, min: 0, types: {} }; o.n++; o.km += +s.distance || 0; o.min += +s.duree || 0; o.types[s.type || 'séance'] = (o.types[s.type || 'séance'] || 0) + 1; }
    for (const [m, o] of Object.entries(sm)) ajoute('sport-' + m, { titre: '🥊 Mon sport · ' + nomMois(m), categorie: 'sante', date: m + '-28', tags: ['sport'], texte: `${o.n} séance(s), ${Math.round(o.min / 60 * 10) / 10} h${o.km ? ', ' + Math.round(o.km) + ' km' : ''}. ` + Object.entries(o.types).map(([t, n]) => t + ' × ' + n).join(', ') + '.' });
    // envies et voyages
    const env = Object.values(P('style', 'envies')).filter(x => x && x.nom && !x.fait);
    if (env.length) ajoute('envies', { titre: '🧥 Ma liste d\'envies', categorie: 'idees', date: auj, tags: ['style', 'envie'], texte: env.slice(0, 20).map(x => '• ' + x.nom + (x.prix ? ' (' + x.prix + ' €)' : '')).join('\n') });
    const voy = Object.values(P('voyages', 'voyages')).filter(x => x && x.destination);
    if (voy.length) ajoute('voyages', { titre: '✈️ Mes voyages', categorie: 'projets', date: auj, tags: ['voyage'], texte: voy.sort((a, b) => String(a.depart).localeCompare(String(b.depart))).map(x => '• ' + x.destination + (x.depart ? ' (' + x.depart + ')' : '') + (x.avec ? ' avec ' + x.avec : '')).join('\n') });
    // routine de 30 min et calcul
    const cs = Object.values(P('calcul', 'sessions')).filter(Boolean);
    if (cs.length) ajoute('calcul', { titre: '🧮 Calcul & mémoire', categorie: 'etudes', date: auj, tags: ['routine', 'mémoire'], texte: `${cs.length} jour(s) d'entraînement, ${Math.round(cs.reduce((a, x) => a + (x.sec || 0), 0) / 60)} min au total.` });
    return out;
  }

  // écrit les notes auto qui ont changé ; ne touche pas à une note que tu as modifiée ou supprimée
  function alimente() {
    try {
      const k = 'vie:cerveau:notes', cur = JSON.parse(localStorage.getItem(k) || '{}'), tomb = JSON.parse(localStorage.getItem('vie:_suppr') || '{}');
      let n = 0;
      // l'ancien « Tout ce que j'ai fait » listait chaque action : remplacé par l'analyse de la semaine (dossier semaines/ du second cerveau)
      const vieux = Object.keys(cur).filter(i => i.startsWith('auto-fil-') && cur[i].auto);
      if (vieux.length) { for (const i of vieux) { delete cur[i]; tomb['vie:cerveau:notes/' + i] = Date.now(); } localStorage.setItem('vie:_suppr', JSON.stringify(tomb)); localStorage.setItem(k, JSON.stringify(cur)); }
      for (const [id, note] of Object.entries(notes())) {
        if (tomb['vie:cerveau:notes/' + id]) continue;
        const old = cur[id];
        if (old && !old.auto) continue; // modifiée à la main : on la garde
        if (old && old.titre === note.titre && old.texte === note.texte) continue;
        Store.poke('cerveau', 'notes', id, note); n++;
      }
      return n;
    } catch (e) { return 0; }
  }
  window.CerveauAuto = { notes, alimente };
})();
