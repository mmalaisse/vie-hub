// Prépa semi-Ironman : calcule un planning et le refait quand un jour change. Aucun accès au stockage ici.
// Une semaine = { phase, recup, items: [{ id, k, s, nom, min, date, dur, pri, statut, fixe, doux, raison }] }, rangée sous la date de son lundi.
(function (racine) {
  'use strict';
  const p2 = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  const D = s => new Date(s + 'T12:00:00');
  const plus = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return iso(d); };
  const ecart = (a, b) => Math.round((D(b) - D(a)) / 864e5);
  const rang = s => (D(s).getDay() + 6) % 7;            // lundi = 0
  const lundi = s => plus(s, -rang(s));
  const copie = x => JSON.parse(JSON.stringify(x));
  const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
  const DEFAUT = { nom: '', date: '', nat: 20, velo: 60, course: 35, heures: 6, dispo: [45, 60, 45, 60, 0, 150, 120], faible: 'nat' };
  // ce qu'il est bon d'avoir déjà tenu à l'entraînement avant la course (repères prudents, pas une garantie)
  const REPERE = { nat: 50, velo: 165, course: 100 };
  const PLAFOND = { nat: 60, velo: 180, course: 110 };
  const HAUSSE = 1.08;
  const arr = m => Math.max(20, Math.round(m / 5) * 5);
  let n = 0; const nid = () => 'p' + Date.now().toString(36) + (n++).toString(36) + Math.random().toString(36).slice(2, 5);

  const nbSemaines = (reg, auj) => ecart(lundi(auj), lundi(reg.date)) / 7; // 0 = la course est cette semaine
  function phase(reste) { return reste === 0 ? 'Course' : reste <= 1 ? 'Affûtage' : reste <= 7 ? 'Spécifique' : reste <= 15 ? 'Construction' : 'Base'; }

  const nbSeances = reg => Math.min(6, reg.dispo.filter(m => m >= 20).length);
  // les séances d'une semaine ; h = nombre de semaines de progression déjà faites
  function seances(reg, ph, recup, h) {
    const f = ph === 'Course' ? 0.35 : ph === 'Affûtage' ? 0.6 : recup ? 0.65 : 1;
    const v = c => Math.min(PLAFOND[c], (Number(reg[c]) || DEFAUT[c]) * Math.pow(HAUSSE, h)) * f;
    const doux = recup || ph === 'Course', brique = ph === 'Spécifique' || ph === 'Construction';
    let l = [
      { k: 'velo-long', s: 'Vélo', nom: 'Vélo long', min: v('velo'), dur: !doux, pri: 1 },
      { k: 'course-longue', s: 'Course', nom: 'Course longue', min: v('course'), dur: !doux, pri: 2 },
      { k: 'nat-1', s: 'Natation', nom: ph === 'Base' ? 'Natation technique' : 'Natation continue', min: v('nat'), dur: false, pri: 3 },
      brique && !recup ? { k: 'velo-2', s: 'Vélo', nom: 'Enchaînement vélo puis course', min: v('velo') * 0.7, dur: true, pri: 4 } : { k: 'velo-2', s: 'Vélo', nom: 'Vélo souple', min: v('velo') * 0.65, dur: false, pri: 4 },
      ph === 'Base' || doux ? { k: 'course-2', s: 'Course', nom: 'Footing facile', min: v('course') * 0.75, dur: false, pri: 5 } : { k: 'course-2', s: 'Course', nom: 'Course avec du rythme', min: v('course') * 0.7, dur: true, pri: 5 },
      { k: 'nat-2', s: 'Natation', nom: 'Natation par séries', min: v('nat') * 0.9, dur: false, pri: 6 }
    ];
    const second = { nat: 'nat-2', velo: 'velo-2', course: 'course-2' }[reg.faible]; // le point faible passe avant
    l.forEach(x => { if (x.k === second) x.pri = 3.5; });
    l = l.sort((a, b) => a.pri - b.pri).slice(0, ph === 'Course' ? Math.min(3, nbSeances(reg)) : nbSeances(reg));
    // trop pour la semaine : on réduit d'abord les petites séances, les deux longues en dernier
    const max = (Number(reg.heures) || 6) * 60 * (f < 1 ? f : 1), som = q => q.reduce((s, x) => s + x.min, 0), longues = l.filter(x => x.pri <= 2), autres = l.filter(x => x.pri > 2);
    if (som(l) > max && autres.length) { const c = Math.max(0.55, (max - som(longues)) / som(autres)); autres.forEach(x => { x.min *= Math.min(1, x.s === 'Natation' ? Math.max(0.8, c) : c); }); }
    const c = Math.min(1, max / som(l)); l.forEach(x => { x.min = arr(x.min * c); if (ph === 'Course') x.nom = { 'velo-long': 'Vélo souple', 'course-longue': 'Footing court' }[x.k] || x.nom; });
    return l;
  }

  // minutes possibles un jour donné
  function libre(reg, jours, date) {
    const j = jours[date] || {};
    if (j.etat) return 0;
    if (j.max) return Number(j.max);
    return Number(reg.dispo[rang(date)]) || 0;
  }
  // place les séances sur les jours libres au moindre mal ; rend celles qui ne rentrent pas
  function placer(l, dates, reg, jours, occupes, aCote) {
    dates = dates.filter(d => !occupes.has(d) && libre(reg, jours, d) >= 20);
    l = l.slice().sort((a, b) => a.pri - b.pri);
    const dehors = l.splice(dates.length);
    let best = null, bc = Infinity; const pris = {};
    const voisin = d => pris[d] || (aCote || []).find(x => x.date === d);
    (function essaie(i, c) {
      if (c >= bc) return;
      if (i === l.length) { bc = c; best = Object.assign({}, pris); return; }
      const x = l[i];
      for (const d of dates) {
        if (pris[d]) continue;
        let k = c + Math.max(0, x.min - libre(reg, jours, d)) * (x.pri <= 2 ? 3 : 1) + (x.date ? Math.abs(ecart(x.date, d)) * 2 : 0);
        for (const o of [voisin(plus(d, -1)), voisin(plus(d, 1))]) if (o) k += (o.dur && x.dur ? 25 : 0) + (o.s === x.s ? 15 : 0);
        if (x.dur && (reg.autres || [])[rang(d)]) k += 20;
        pris[d] = x; essaie(i + 1, k); delete pris[d];
      }
    })(0, 0);
    const mis = [];
    for (const [d, x] of Object.entries(best || {})) { x.date = d; const m = libre(reg, jours, d); if (x.min > m) x.min = arr(Math.min(x.min, m)); mis.push(x); }
    return { mis, dehors };
  }

  const ratio = s => { const l = s.items.filter(x => x.k !== 'course-jour'), t = l.reduce((a, x) => a + x.min, 0); return t ? l.filter(x => x.statut === 'fait').reduce((a, x) => a + (Number(x.reel) || x.min), 0) / t : 0; };

  // (re)calcule cette semaine et les suivantes. Le passé, le fait et ce qui est épinglé ne bougent pas.
  function generer(reg, sem, jours, auj) {
    const l0 = lundi(auj), N = nbSemaines(reg, auj), debut = reg.debut || l0, out = {};
    if (!reg.date || N < 0) return out;
    // une semaine passée compte comme progression si au moins la moitié a été faite
    let h = Object.entries(sem).filter(([l, s]) => l < l0 && l >= debut && !s.recup && ratio(s) >= 0.5).length;
    for (let i = 0; i <= N; i++) {
      const l = plus(l0, 7 * i), reste = N - i, ph = phase(reste), recup = reste > 1 && (ecart(debut, l) / 7) % 4 === 3;
      const vieux = sem[l] ? copie(sem[l].items) : [];
      const garde = vieux.filter(x => x.k !== 'course-jour' && (x.statut !== 'prevu' || x.fixe || x.date < auj) && !(x.date >= reg.date));
      const fin = reste === 0 ? plus(reg.date, -2) : plus(l, 6);
      const dates = [...Array(7)].map((_, j) => plus(l, j)).filter(d => d >= auj && d <= fin);
      const faits = new Set(garde.map(x => x.k)), occupes = new Set(garde.filter(x => x.statut !== 'saute').map(x => x.date));
      let neuves = seances(reg, ph, recup, h).filter(x => !faits.has(x.k)).map(x => Object.assign({ id: nid(), statut: 'prevu' }, x));
      if (i === 0 && dates.length < 7) neuves.forEach(x => { x.min = arr(x.min); });
      const { mis } = placer(neuves, dates, reg, jours, occupes, garde);
      const items = [...garde, ...mis];
      if (reste === 0) items.push({ id: 'course-' + reg.date, k: 'course-jour', s: 'Course du jour J', nom: reg.nom || 'Semi-Ironman', min: 360, date: reg.date, dur: true, pri: 0, statut: 'prevu', fixe: true });
      out[l] = { phase: ph, recup, items: items.sort((a, b) => a.date.localeCompare(b.date)) };
      if (!recup && reste > 1) h++;
    }
    return out;
  }

  // refait la fin de la semaine après un changement ; « ids » = séances qui doivent quitter leur jour
  function refaire(reg, sem, jours, auj, de, etat) {
    const out = copie(sem), avant = {}, l = lundi(de); if (!out[l]) return { sem: out, notes: [] };
    Object.values(out).forEach(s => s.items.forEach(x => { avant[x.id] = { date: x.date, nom: x.nom }; }));
    const limite = plus(reg.date, -2), notes = [];
    const touche = d => (jours[d] || {}).etat;
    const semaine = (lun, plusDe) => {
      const s = out[lun]; if (!s) return plusDe;
      const bouge = s.items.filter(x => x.statut === 'prevu' && x.k !== 'course-jour' && (!x.fixe || touche(x.date)) && x.date >= auj);
      const reste = s.items.filter(x => !bouge.includes(x)); bouge.forEach(x => { delete x.fixe; });
      const dates = [...Array(7)].map((_, j) => plus(lun, j)).filter(d => d >= auj && d <= limite);
      const occ = new Set(reste.filter(x => x.statut !== 'saute').map(x => x.date));
      const tous = [...bouge, ...plusDe], max = (Number(reg.heures) || 6) * 66;
      // jamais tout rattraper : si la semaine déborde, la moins utile saute
      if (plusDe.length) while (tous.length > 3 && tous.concat(reste.filter(x => x.statut === 'fait')).reduce((a, x) => a + x.min, 0) > max) { const p = tous.reduce((a, b) => (b.pri > a.pri ? b : a)); tous.splice(tous.indexOf(p), 1); p.statut = 'saute'; p.raison = 'semaine trop chargée'; reste.push(p); }
      const { mis, dehors } = placer(tous, dates, reg, jours, occ, reste);
      s.items = [...reste, ...mis].sort((a, b) => a.date.localeCompare(b.date));
      return dehors;
    };
    const dehors = semaine(l, []);
    // une séance importante sans place cette semaine passe à la suivante, sauf si on est malade
    const suite = dehors.filter(x => x.pri <= 2 && etat !== 'malade' && out[plus(l, 7)] && out[plus(l, 7)].phase !== 'Course').slice(0, 1);
    dehors.filter(x => !suite.includes(x)).forEach(x => { x.statut = 'saute'; x.raison = 'plus de place cette semaine'; out[l].items.push(x); });
    if (suite.length) semaine(plus(l, 7), suite).forEach(x => { x.statut = 'saute'; x.raison = 'plus de place'; out[l].items.push(x); });
    // après un jour de fatigue, le lendemain reste facile
    if (etat === 'fatigue' || etat === 'malade') {
      const dem = Object.values(out).flatMap(s => s.items).find(x => x.statut === 'prevu' && x.k !== 'course-jour' && x.date > de && x.date <= plus(de, etat === 'malade' ? 3 : 1));
      if (dem && !dem.doux) { dem.doux = true; dem.dur = false; dem.min = arr(dem.min * (etat === 'malade' ? 0.6 : 0.8)); notes.push(dem.nom + ' : version facile, ' + dem.min + ' min'); }
    }
    for (const s of Object.values(out)) for (const x of s.items) {
      const a = avant[x.id]; if (!a) continue;
      if (x.statut === 'saute' && sem && !Object.values(sem).some(y => y.items.some(z => z.id === x.id && z.statut === 'saute'))) notes.push(x.nom + ' : on la laisse tomber (' + x.raison + ')');
      else if (a.date !== x.date) notes.push(x.nom + ' : ' + JOURS[rang(a.date)] + ' → ' + JOURS[rang(x.date)] + (lundi(a.date) !== lundi(x.date) ? ' prochain' : ''));
    }
    return { sem: out, notes };
  }

  // la séance en clair
  function contenu(x, ph) {
    const m = x.min, b = Math.max(1, Math.round((m - 20) / 9));
    if (x.k === 'course-jour') return ['1,9 km de natation, 90 km de vélo, 21,1 km de course.', 'Pars plus lentement que ton envie. Rien de nouveau aujourd\'hui : ni chaussures, ni gel, ni petit déjeuner.'];
    if (x.doux) return [m + ' min très facile, tu peux faire des phrases entières.', 'Si ça ne va pas après 10 min, tu rentres. Ça compte quand même.'];
    switch (x.k) {
      case 'nat-1': return ph === 'Base' ? ['5 min souples, puis 6 à 10 fois 25 m d\'éducatifs : un bras, rattrapé, battements.', 'Ensuite des 50 m calmes, 20 s de repos, jusqu\'à ' + m + ' min. Expire dans l\'eau.'] : ['10 min souples, puis nage continue la plus longue possible, sans t\'arrêter au mur.', 'Lève la tête une fois par longueur, comme en eau libre. Total ' + m + ' min.'];
      case 'nat-2': return ['10 min souples, puis ' + Math.max(4, Math.round((m - 15) / 3.5)) + ' fois 100 m réguliers, 20 s de repos.', 'Le dernier doit être aussi rapide que le premier. 5 min souples.'];
      case 'velo-long': return [m + ' min sans forcer, tu peux parler. Cadence souple.', m >= 90 ? 'Mange et bois toutes les 20 min : tu entraînes aussi ton ventre.' : 'Finis avec l\'impression de pouvoir continuer.'];
      case 'velo-2': return x.dur ? [Math.round(m * 0.75) + ' min de vélo, dont ' + Math.max(2, Math.round(m * 0.75 / 20)) + ' fois 8 min à l\'allure de la course.', 'Pose le vélo et cours ' + Math.max(8, Math.round(m * 0.25)) + ' min tout de suite, doucement. Jambes bizarres : c\'est normal.'] : [m + ' min souples, petits braquets, 90 tours par minute.', 'Plus 10 min de gainage si tu es en forme.'];
      case 'course-longue': return [m + ' min lentes, tu peux parler. Marche 1 min toutes les 15 min si besoin.', 'Le but est la durée, pas la vitesse.'];
      case 'course-2': return x.dur ? ['10 min faciles, puis ' + Math.min(6, b) + ' fois 5 min à un rythme soutenu mais régulier, 2 min trottées entre.', '10 min faciles pour finir.'] : [m + ' min faciles.', 'Finis par 4 accélérations de 20 s, relâché.'];
    }
    return [m + ' min'];
  }

  // où il en sera avant l'affûtage
  function prevision(sem, reg) {
    const max = { nat: 0, velo: 0, course: 0 };
    Object.values(sem).forEach(s => s.items.forEach(x => { if (x.statut === 'saute' || x.k === 'course-jour' || (x.statut === 'prevu' && x.doux)) return; const c = { Natation: 'nat', 'Vélo': 'velo', Course: 'course' }[x.s]; if (c && x.k !== 'velo-2') max[c] = Math.max(max[c], Number(x.statut === 'fait' ? x.reel || x.min : x.min)); }));
    return Object.keys(max).map(c => ({ c, max: max[c], vise: REPERE[c], ok: max[c] >= REPERE[c] * 0.95 }));
  }
  function avis(reg, sem, auj) {
    const N = nbSemaines(reg, auj), p = prevision(sem, reg), court = p.filter(x => !x.ok), nom = { nat: 'natation', velo: 'vélo', course: 'course' };
    if (N < 0) return 'La date est passée. Choisis ta prochaine course.';
    const li = court.map(x => nom[x.c]), noms = li.length > 1 ? li.slice(0, -1).join(', ') + ' et ' + li[li.length - 1] : li[0];
    const duree = court.length ? 'Avec ces réglages, tu n\'atteins pas les repères en ' + noms + '.' : 'Tu atteins les repères dans les trois sports avant l\'affûtage.';
    if (N < 8) return 'Très court : ' + N + ' semaine' + (N > 1 ? 's' : '') + '. ' + duree + ' Si tu pars de peu, choisis une course plus tard ou un format plus court.';
    if (court.length) {
      const quoi = [], jours = reg.dispo.slice().sort((a, b) => b - a);
      if (jours[0] < REPERE.velo) quoi.push('garde un jour avec 3 h libres pour le vélo');
      if (jours[1] < REPERE.course) quoi.push('un autre avec 2 h pour courir');
      if (reg.heures < 8) quoi.push('monte ton maximum vers 8 ou 9 h dans les derniers mois');
      return duree + ' Pour y arriver : ' + (quoi.length ? quoi.join(', ') : 'choisis une date plus tard') + '.' + (N < 16 && quoi.length ? ' Une date plus tard aiderait aussi.' : '');
    }
    return duree + (N > 30 ? ' Tu as de la marge : pas besoin de forcer maintenant.' : '');
  }

  racine.Prepa = { DEFAUT, REPERE, JOURS, plus, ecart, rang, lundi, nbSemaines, phase, generer, refaire, contenu, prevision, avis, ratio, libre, arr };
})(typeof window === 'undefined' ? globalThis : window);
