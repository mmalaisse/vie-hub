// Bras droit : juge une semaine à partir de toutes les apps. Ne liste pas ce qui a été fait, dit si c'est bien, et quoi changer.
// Sans IA et sans réseau. Même fichier dans le navigateur (window.Analyse) et dans GitHub Actions (require).
// Entrée : la copie complète des apps { docs: { 'vie:app:collection': { id: doc } }, blocus }.
(function (racine) {
  const num = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(x) ? x : 0; };
  const moy = l => l.length ? l.reduce((a, x) => a + x, 0) / l.length : 0, som = l => l.reduce((a, x) => a + x, 0);
  const plus = (d, n) => { const x = new Date(d + 'T12:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const lundi = d => plus(d, -((new Date(d + 'T12:00Z').getUTCDay() + 6) % 7));
  const ecart = (a, b) => Math.round((new Date(b + 'T12:00Z') - new Date(a + 'T12:00Z')) / 864e5);
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const lisible = d => (+d.slice(8) === 1 ? '1er' : +d.slice(8)) + ' ' + MOIS[+d.slice(5, 7) - 1];
  const s = (n, mot) => n + ' ' + mot + (n > 1 ? 's' : ''), fr = (x, d = 0) => x.toFixed(d).replace('.', ',').replace(/,0$/, '');
  const phrase = t => String(t || '').replace(/\s+/g, ' ').replace(/^[\s\-•]+/, '').trim();
  const court = (t, n) => { t = phrase(t); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };

  // auj : dernier jour connu (une semaine en cours n'est jugée que sur les jours passés)
  function semaine(copie, jour, auj) {
    const L = lundi(jour), D = plus(L, 6), docs = copie.docs || {}, fin = auj && auj < D ? auj : D, nj = Math.max(1, ecart(L, fin) + 1);
    const col = (a, c) => docs['vie:' + a + ':' + c] || {}, dans = d => String(d || '').slice(0, 10) >= L && String(d || '').slice(0, 10) <= fin;
    const jours = c => Object.entries(c).filter(([k, v]) => v && dans(k)).map(([k, v]) => ({ ...v, jour: k })), dates = c => Object.values(c).filter(v => v && dans(v.date));
    const pl = [...Array(nj)].map((_, i) => plus(L, i)), part = nj / 7, out = [];
    // note : 'bien' | 'moyen' | 'mal' | 'vide' ; poids : importance pour le conseil du jour
    const dit = (id, nom, note, constat, conseil, poids, app) => out.push({ id, nom, note, constat, conseil, poids, app });

    // ---- examens, puis études ----
    const ex = ((col('etudes', 'examens').liste || {}).dates || []).filter(x => x && x.date >= fin).sort((a, b) => a.date < b.date ? -1 : 1)[0], jx = ex ? ecart(fin, ex.date) : 999;
    const pomo = ((copie.blocus || {}).pomodoroLog || []).filter(x => dans(x.date)), hp = som(pomo.map(x => num(x.minutes))) / 60;
    const bil = jours(col('bilan', 'jours')), hb = som(bil.map(b => num(b.heures))), h = Math.max(hp, hb), cible = (jx <= 30 ? 30 : jx <= 60 ? 18 : 10) * part;
    if (!h) dit('etudes', 'Études', jx <= 30 ? 'mal' : 'vide', 'Aucune heure notée' + (ex ? `, et ${ex.nom} est dans ${s(jx, 'jour')}` : '') + '.', ex && jx <= 30 ? `${ex.nom} dans ${s(jx, 'jour')} : bloque 2 heures aujourd'hui, avec le minuteur de Blocus Hub.` : 'Lance le minuteur de Blocus Hub quand tu étudies : je pourrai te dire si le rythme suffit.', jx <= 30 ? 10 : 3, 'blocus');
    else dit('etudes', 'Études', h >= cible ? 'bien' : h >= cible * .6 ? 'moyen' : 'mal', `${fr(h, 1)} h d'étude notées, pour un repère de ${fr(cible)} h${ex ? ` avec ${ex.nom} dans ${s(jx, 'jour')}` : ''}.`, h >= cible ? 'Garde ce rythme, et finis chaque bloc en te testant sans tes notes.' : `Révisions : ${fr(h, 1)} h notées sur ${nj === 7 ? '7 jours' : s(nj, 'jour')}, vise ${fr(cible)} h. Ajoute un bloc de 90 minutes le matin, avant le téléphone.`, h >= cible ? 2 : jx <= 30 ? 9 : 5, 'blocus');

    const ma = jours(col('maths', 'jours')), mn = som(ma.map(x => num(x.n)));
    if (mn) dit('maths', 'Maths éco', mn >= 40 * part ? 'bien' : 'moyen', `${mn} exercices ou cartes sur ${s(ma.length, 'jour')}.`, 'Refais d\'abord les exercices ratés, sans regarder la solution.', 3, 'maths');

    // ---- repas ----
    const pr = col('repas', 'profil'), plan = (col('sport', 'plan').principal || {}).corps || {}, kg = num(pr.kg) || num(plan.poids), cK = num(pr.kcal), cP = Math.round(kg * (num(pr.gkg) || 1.8));
    const rj = jours(col('repas', 'jours')).filter(r => (r.repas || []).some(m => num(m.kcal))), complets = rj.filter(r => r.repas.length >= 2);
    if (!rj.length) dit('repas', 'Alimentation', 'vide', 'Aucun repas noté : impossible de dire si tu manges assez.', `Prends ton prochain repas en photo dans Repas.${cP ? ` Ton repère : ${cP} g de protéines par jour.` : ''}`, 4, 'repas');
    else {
      const l = complets.length ? complets : rj, P = moy(l.map(r => num(r.proteines))), K = moy(l.map(r => num(r.kcal))), V = moy(l.map(r => num(r.legumes))), F = moy(l.map(r => num(r.fibres)));
      const okP = !cP || P >= cP * .9, okK = !cK || (K >= cK * .88 && K <= cK * 1.12), okV = V >= 2.5, peu = l.length < Math.min(3, nj);
      const freq = {}; for (const r of rj) for (const m of r.repas) { const n = phrase(m.n).toLowerCase(); if (n && n !== 'repas') freq[n] = (freq[n] || 0) + 1; } const top = Object.entries(freq).filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n]) => n);
      const note = peu ? 'moyen' : okP && okK && okV ? 'bien' : !okP && !okK ? 'mal' : 'moyen';
      const c = `En moyenne ${Math.round(P)} g de protéines${cP ? ` sur ${cP} visés : ${okP ? 'assez' : 'pas assez'}` : ''}, et ${Math.round(K)} kcal${cK ? ` sur ${cK}${okK ? '' : K < cK ? ' : trop peu pour prendre du muscle' : ' : un peu trop'}` : ''}. ${okV ? 'Assez de légumes.' : 'Trop peu de légumes.'}${top.length ? ` Tu manges souvent : ${top.join(', ')}.` : ''}${peu ? ` Seulement ${s(l.length, 'jour')} noté${l.length > 1 ? 's' : ''}, à prendre avec prudence.` : ''}`;
      const q = !okP ? `Il te manque ${Math.round(cP - P)} g de protéines par jour. Ajoute un skyr de 250 g et deux œufs.` : !okK && K < cK ? `Il te manque ${Math.round(cK - K)} kcal par jour. Ajoute une collation : avoine, lait, banane, beurre de cacahuète.` : !okV ? 'Ajoute une portion de légumes au déjeuner et une au dîner.' : F < 20 && F > 0 ? 'Remplace un féculent blanc par des lentilles ou du complet, pour les fibres.' : 'Tes repas tiennent la route : garde les mêmes bases.';
      dit('repas', 'Alimentation', note, c, q, note === 'bien' ? 1 : 7, 'repas');
    }

    // ---- sport ----
    const sp = dates(col('sport', 'seances')), min = som(sp.map(x => num(x.duree))), but = jx <= 30 ? 3 : 4, types = [...new Set(sp.map(x => x.type).filter(Boolean))], cb = Math.max(1, Math.round(but * part));
    dit('sport', 'Sport', sp.length >= cb ? 'bien' : sp.length ? 'moyen' : nj < 3 ? 'vide' : 'mal', sp.length ? `${s(sp.length, 'séance')} (${types.join(', ') || 'non précisé'}), ${Math.round(min)} min, pour ${but} par semaine visées.` : `Aucune séance notée, pour ${but} par semaine visées.`, sp.length >= cb ? (types.length < 2 && sp.length > 2 ? 'Varie : une séance d\'endurance aide aussi ton objectif Ironman.' : 'Bon rythme. Garde un vrai jour de repos.') : jx <= 30 ? 'Fais une séance courte de 30 minutes : en période d\'examens, ça aide aussi à te concentrer.' : 'Pose ta prochaine séance dans l\'agenda maintenant, avec une heure.', sp.length >= cb ? 1 : 6, 'sport');

    // ---- sommeil, énergie, bilans ----
    const so = jours(col('sport', 'jours')).map(x => num(x.sommeil)).filter(Boolean);
    if (so.length) { const m = moy(so); dit('sommeil', 'Sommeil', m >= 7.5 ? 'bien' : m >= 6.8 ? 'moyen' : 'mal', `${fr(m, 1)} h par nuit en moyenne.`, m >= 7.5 ? 'Garde la même heure de lever, week-end compris.' : 'Couche-toi 30 minutes plus tôt ce soir, téléphone hors de la chambre.', m >= 7.5 ? 1 : 8, 'sport'); }
    const en = bil.map(b => num(b.energie)).filter(Boolean), fo = bil.map(b => num(b.focus)).filter(Boolean);
    if (!bil.length) dit('bilan', 'Énergie et moral', 'vide', 'Aucun bilan du soir.', 'Fais ton bilan ce soir : deux minutes, et je saurai ce qui a marché.', 5, 'bilan');
    else { const m = moy(en.length ? en : fo); dit('bilan', 'Énergie et moral', bil.length < nj * .5 ? 'moyen' : m >= 3.5 ? 'bien' : m >= 2.5 ? 'moyen' : 'mal', `${s(bil.length, 'bilan')} sur ${s(nj, 'jour')}${en.length ? `, énergie ${fr(moy(en), 1)} sur 5` : ''}${fo.length ? `, concentration ${fr(moy(fo), 1)} sur 5` : ''}.`, m < 3 ? 'Ton énergie est basse. Allège une journée et dors plus avant de rajouter du travail.' : bil.length < nj * .7 ? 'Essaie de faire le bilan chaque soir, même en une phrase.' : 'Relis ce qui t\'a donné de l\'énergie et remets-le dans ta semaine.', m < 3 ? 7 : 3, 'bilan'); }

    // ---- les 30 minutes par jour : oral, italien, calcul ----
    const jo = new Set([...dates(col('parolefr', 'sessions')), ...dates(col('paroleen', 'sessions'))].map(x => x.date)).size, ses = dates(col('parolefr', 'sessions')), tics = ses.map(x => num(x.ticsMin)).filter(Boolean);
    const ji = jours(col('italien', 'sessions')), ok = som(ji.map(x => num(x.bons))), nb = som(ji.map(x => num(x.n))), jc = jours(col('calcul', 'sessions')).filter(x => num(x.sec) >= 60).length;
    const r = (n, obj) => n >= obj * part ? 'bien' : n ? 'moyen' : nj < 3 ? 'vide' : 'mal';
    dit('oral', 'Expression orale', r(jo, 4), jo ? `${s(jo, 'jour')} de pratique${tics.length ? `, ${fr(moy(tics), 1)} tic(s) par minute` : ''}.` : 'Pas de pratique.', jo ? (moy(tics) > 3 ? 'Remplace chaque « euh » par un silence d\'une seconde.' : 'Raconte une histoire d\'entretien en 90 secondes, sans notes.') : 'Dix minutes dans Parole aujourd\'hui : explique un chapitre de cours à voix haute. Ça compte aussi comme révision.', jo >= 4 * part ? 1 : 4, 'parole-fr');
    dit('italien', 'Italien', r(ji.length, 4), ji.length ? `${s(ji.length, 'jour')} de pratique${nb ? `, ${Math.round(ok / nb * 100)} % de bonnes réponses` : ''}.` : 'Pas de pratique.', ji.length ? (nb && ok / nb < .7 ? 'Trop d\'erreurs : revois les anciennes cartes avant d\'en ajouter.' : 'Ajoute une vraie conversation de 5 minutes cette semaine.') : 'Dix minutes dans Italiano suffisent pour ne pas perdre les mots déjà appris.', ji.length >= 4 * part ? 1 : 3, 'italien');
    dit('calcul', 'Calcul et mémoire', r(jc, 4), jc ? `${s(jc, 'jour')} d'entraînement.` : 'Pas d\'entraînement.', jc ? 'Continue au même moment chaque jour.' : 'Cinq minutes de calcul rapide, juste après le déjeuner.', jc >= 4 * part ? 1 : 2, 'calcul');

    // ---- argent ----
    const dep = dates(col('budget', 'depenses')), tot = som(dep.map(x => num(x.montant))), R = col('budget', 'reglages').budget || {}, recu = som(Object.values(R.rentrees || {}).filter(x => x && dans(x.date)).map(x => num(x.montant))), cat = {};
    for (const x of dep) cat[x.categorie || 'autre'] = (cat[x.categorie || 'autre'] || 0) + num(x.montant); const gros = Object.entries(cat).sort((a, b) => b[1] - a[1])[0];
    if (!dep.length) dit('argent', 'Argent', 'vide', 'Aucune dépense notée.', 'Note tes dépenses du jour : « 12 € pizza » dans Noter vite suffit.', 2, 'budget');
    else { const sv = R.variables ? recu : num(R.revenus) / 4.3; dit('argent', 'Argent', !sv ? 'moyen' : tot <= sv ? 'bien' : 'mal', `${fr(tot)} € dépensés${sv ? `, ${fr(sv)} € ${R.variables ? 'reçus' : 'de revenus'} sur la semaine` : ''}. Plus gros poste : ${gros[0]} (${fr(gros[1])} €).`, sv && tot > sv ? `Tu dépenses plus que tu ne reçois. Coupe d'abord dans « ${gros[0]} ».` : sv ? 'Mets de côté une partie de ce qui reste dès maintenant.' : 'Note aussi ce que tu reçois en babysitting, pour voir si ça couvre.', sv && tot > sv ? 7 : 2, 'budget'); }

    // ---- objectifs et création ----
    const it = jours(col('annee2027', 'actions')).flatMap(a => a.items || []), fa = it.filter(x => x.fait).length, ob = Object.values(col('annee2027', 'objectifs')).filter(g => g && g.titre && !g.fait && g.titre !== 'Nouvel objectif').sort((a, b) => (a.ordre ?? 99) - (b.ordre ?? 99));
    const m = +fin.slice(0, 4) < 2027 ? 0 : +fin.slice(5, 7) - 1, suite = ob.flatMap(g => (Array.isArray(g.etapes) ? g.etapes : []).filter(x => !x.fait && (x.mois ?? 0) <= m).slice(0, 1).map(x => [g, x]))[0];
    if (ob.length) dit('objectifs', 'Objectifs 2027', it.length ? (fa >= it.length * .6 ? 'bien' : fa ? 'moyen' : 'mal') : 'vide', it.length ? `${fa} action${fa > 1 ? 's' : ''} faite${fa > 1 ? 's' : ''} sur ${it.length} proposées.` : 'Aucune action choisie.', suite ? `Prochaine étape pour « ${suite[0].court || suite[0].titre} » : ${suite[1].t}.` : 'Choisis une seule action pour demain, celle qui compte le plus.', fa ? 3 : 5, 'annee-2027');
    const st = Object.values(col('marque', 'projets')).filter(x => x && (x.maj || x.cree) && dans(new Date(x.maj || x.cree).toISOString()) && (x.titre || x.texte || x.statut === 'publié')), pub = st.filter(x => /publi/.test(x.statut || '')).length;
    if (st.length) dit('studio', 'Création de contenu', pub ? 'bien' : 'moyen', `${s(st.length, 'projet')} avancé${st.length > 1 ? 's' : ''}, ${pub} publié${pub > 1 ? 's' : ''}.`, pub ? 'Note ce qui a bien marché dans la vidéo publiée.' : jx <= 30 ? 'Mets la création en pause jusqu\'à la fin des examens, sans culpabiliser.' : 'Publie-en un, même imparfait.', 2, 'studio');

    const mots = k => bil.map(b => phrase(b[k])).filter(Boolean).map(t => court(t, 140));
    return { lundi: L, dimanche: D, fin, jours: nj, encours: fin < D, examen: ex ? { nom: ex.nom, j: jx } : null, domaines: out, bienEcrit: mots('plus'), revoirEcrit: mots('moins') };
  }
  const ORDRE = { mal: 0, moyen: 1, vide: 2, bien: 3 };
  const conseils = a => [...a.domaines].filter(d => d.note !== 'bien').sort((x, y) => y.poids - x.poids || ORDRE[x.note] - ORDRE[y.note]);
  // un conseil par jour : le plus important lundi, puis les suivants ; examens proches : les études reviennent un jour sur deux
  function conseilDuJour(copie, ds) {
    const a = semaine(copie, plus(ds, -6), ds), l7 = semaineGlissante(copie, ds), l = conseils(l7).concat(l7.domaines.filter(d => d.note === 'bien')); if (!l.length) return null;
    const n = Math.floor(Date.parse(ds + 'T12:00Z') / 864e5), et = l.find(d => d.id === 'etudes'), proche = l7.examen && l7.examen.j <= 21;
    if (proche && et && n % 2 === 0) return et; const r = proche ? l.filter(d => d !== et) : l, top = r.slice(0, 5); return top[Math.floor(n / (proche ? 2 : 1)) % top.length] || a.domaines[0];
  }
  // les 7 derniers jours, quel que soit le jour de la semaine
  function semaineGlissante(copie, ds) { const dec = ecart(lundi(ds), ds); const d = (6 - dec) % 7; return d ? semaine(decale(copie, d), plus(ds, d), plus(ds, d)) : semaine(copie, ds, ds); }
  // avance toutes les dates de n jours, pour que les 7 derniers jours tombent du lundi au dimanche
  function decale(copie, n) {
    const re = /^\d{4}-\d\d-\d\d$/, v = x => typeof x === 'string' && re.test(x) ? plus(x, n) : Array.isArray(x) ? x.map(v) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, y]) => [re.test(k) ? plus(k, n) : k, v(y)])) : x, docs = {};
    for (const k of ['sport:seances', 'sport:jours', 'sport:plan', 'repas:jours', 'repas:profil', 'bilan:jours', 'parolefr:sessions', 'paroleen:sessions', 'italien:sessions', 'calcul:sessions', 'maths:jours', 'budget:depenses', 'budget:reglages', 'annee2027:actions', 'etudes:examens']) if ((copie.docs || {})['vie:' + k]) docs['vie:' + k] = v(copie.docs['vie:' + k]);
    docs['vie:annee2027:objectifs'] = (copie.docs || {})['vie:annee2027:objectifs']; return { docs, blocus: { pomodoroLog: v(((copie.blocus || {}).pomodoroLog || []).map(x => ({ date: x.date, minutes: x.minutes }))) } };
  }
  function resume(a) {
    const n = k => a.domaines.filter(d => d.note === k).map(d => d.nom.toLowerCase()), b = n('bien'), r = [...n('mal'), ...n('moyen')], c = conseils(a)[0];
    return [b.length ? '✅ ' + b.join(', ') : '', r.length ? '⚠️ ' + r.slice(0, 4).join(', ') : '', c ? '👉 ' + c.conseil : ''].filter(Boolean).join('\n');
  }
  function md(a) {
    const g = (t, l) => l.length ? `## ${t}\n\n${l.map(d => `- **${d.nom}** : ${d.constat}`).join('\n')}\n\n` : '', k = (...n) => a.domaines.filter(d => n.includes(d.note));
    return `# Semaine du ${lisible(a.lundi)} au ${lisible(a.dimanche)} ${a.dimanche.slice(0, 4)}\n\nDate : ${a.dimanche}\n\nSource : analyse automatique de toutes les apps\n\n` + g('Ce qui a marché', k('bien')) + g('Ce qui n\'a pas marché', k('mal')) + g('À améliorer', k('moyen')) + g('Pas assez d\'infos', k('vide'))
      + (a.bienEcrit.length ? '## Ce que j\'ai écrit : bien\n\n' + a.bienEcrit.map(x => '- ' + x).join('\n') + '\n\n' : '') + (a.revoirEcrit.length ? '## Ce que j\'ai écrit : à revoir\n\n' + a.revoirEcrit.map(x => '- ' + x).join('\n') + '\n\n' : '')
      + '## Pour la semaine suivante\n\n' + conseils(a).slice(0, 3).map((d, i) => `${i + 1}. ${d.conseil}`).join('\n') + '\n';
  }
  const api = { semaine, semaineGlissante, conseils, conseilDuJour, resume, md, lundi, plus, lisible };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else racine.Analyse = api;
})(typeof window !== 'undefined' ? window : globalThis);
