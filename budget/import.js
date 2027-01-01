// Import d'un export CSV de banque. La lecture, le classement et la recherche d'abonnements se font sur l'appareil, sans IA.
(() => {
  const plat = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  // ---------- lecture du fichier ----------
  function decoder(buf) { try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return new TextDecoder('windows-1252').decode(buf); } }
  function decouper(txt, sep) {
    const rows = []; let r = [], c = '', q = false;
    for (let i = 0; i < txt.length; i++) {
      const ch = txt[i];
      if (q) { if (ch === '"') { if (txt[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
      else if (ch === '"' && !c.trim()) { q = true; c = ''; }
      else if (ch === sep) { r.push(c.trim()); c = ''; }
      else if (ch === '\n') { r.push(c.trim()); rows.push(r); r = []; c = ''; }
      else if (ch !== '\r') c += ch;
    }
    if (c || r.length) { r.push(c.trim()); rows.push(r); }
    return rows.filter(x => x.some(Boolean));
  }
  const MOTS = {
    date: [/^date d'?execution|^completed date|^data contabile|^data operazione/, /^date|^data\b|date$/],
    desc: [/nom de la contrepartie|^description|^descrizione|beneficiaire|counterparty|^merchant/, /libelle|causale|communication|details|^name|^nom\b/],
    montant: [/^montant|^amount|^importo|^bedrag/, /debit|addebiti|^dare|uscite/],
    credit: [/^credit|accrediti|^avere|entrate/],
    devise: [/devise|currency|divisa|valuta$/],
    statut: [/^statut|^state$|^status|^stato/]
  };
  function lire(txt) {
    txt = txt.replace(/^\uFEFF/, '');
    const best = [';', ',', '\t'].map(s => { const rows = decouper(txt, s); const n = {}; rows.forEach(r => { if (r.length > 1) n[r.length] = (n[r.length] || 0) + 1; }); return { rows, score: Math.max(0, ...Object.entries(n).map(([k, v]) => v * Math.min(+k, 8))) }; }).sort((a, b) => b.score - a.score)[0].rows;
    // certaines banques mettent des lignes de présentation avant les titres de colonnes
    const note = r => { const h = r.map(plat); return ['date', 'desc', 'montant'].filter(k => MOTS[k].some(re => h.some(x => re.test(x)))).length; };
    let hi = 0, hs = 0; best.slice(0, 25).forEach((r, i) => { const n = note(r); if (r.length > 2 && n > hs) { hs = n; hi = i; } });
    return { titres: best[hi] || [], lignes: best.slice(hi + 1) };
  }
  function deviner(titres) {
    const h = titres.map(plat), o = {};
    for (const [k, res] of Object.entries(MOTS)) { o[k] = -1; for (const re of res) { const i = h.findIndex(x => re.test(x)); if (i >= 0) { o[k] = i; break; } } }
    if (o.credit === o.montant) o.credit = -1;
    return o;
  }
  function nombre(s) {
    let x = String(s || '').replace(/[−–]/g, '-').replace(/[^\d,.\-()]/g, ''); if (!/\d/.test(x)) return null;
    const neg = /-|\(/.test(x); x = x.replace(/[-()]/g, '');
    const v = x.lastIndexOf(','), p = x.lastIndexOf('.'), d = Math.max(v, p);
    // un seul séparateur suivi de trois chiffres : ce sont des milliers
    if (d >= 0 && (v >= 0 && p >= 0 || x.length - d - 1 !== 3)) x = x.slice(0, d).replace(/[.,]/g, '') + '.' + x.slice(d + 1); else x = x.replace(/[.,]/g, '');
    const n = parseFloat(x); return isFinite(n) ? (neg ? -n : n) : null;
  }
  function dateur(vals) {
    const mdy = vals.some(v => { const m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-]/.exec(v); return m && +m[2] > 12; });
    return v => {
      let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(v), a, mo, j;
      if (m) [, a, mo, j] = m; else if ((m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4}|\d{2})(?!\d)/.exec(v))) { [, j, mo, a] = m; if (mdy) [j, mo] = [mo, j]; if (a.length === 2) a = '20' + a; } else return '';
      const t = new Date(+a, +mo - 1, +j); if (t.getMonth() !== +mo - 1 || t.getDate() !== +j) return '';
      return a + '-' + String(mo).padStart(2, '0') + '-' + String(j).padStart(2, '0');
    };
  }

  // ---------- classement ----------
  const BRUIT = /\b(paiement|payment|pagamento|achat|acquisto|avec|la|le|carte|carta|card|de|di|du|debit|debito|credit|bancontact|maestro|visa|mastercard|debitmastercard|contactless|sans contact|numero|nr|pos|sepa|domiciliation|virement|europeen|en euros|transaction|operazione|presso|date|valeur|reference|banque|execute|via|to|from|paypal|sumup|www|com|srl|spa|sa|bv|nv|ltd)\b/g;
  const marchand = s => plat(s).replace(/[^a-z\s]/g, ' ').replace(BRUIT, ' ').replace(/\b[a-z]\b/g, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 2).join(' ');
  const REGLES = [
    ['voyage', /ryanair|easyjet|brussels airlines|ita airways|wizz|vueling|booking|airbnb|hostel|hotel|flixbus|trenitalia|italo|sncb|eurostar|blablacar/],
    ['transport', /\batm\b|trenord|stib|mivb|uber(?! ?eats)|bolt(?! ?food)|taxi|\blime\b|dott|parking|\btec\b|malpensa express/],
    ['resto', /uber ?eats|deliveroo|glovo|just ?eat|takeaway|mcdo|burger|pizz|ristorante|restaurant|trattoria|osteria|\bbar\b|cafe|caffe|starbucks|sushi|kebab|gelat|poke|bakery|boulangerie/],
    ['courses', /esselunga|carrefour|lidl|aldi|delhaize|colruyt|conad|\bcoop\b|pam\b|penny|eurospin|supermercat|supermarche|albert heijn|proxi|spar\b|iper|naturasi/],
    ['sport', /basic ?fit|gym|fitness|decathlon|palestra|virgin active|mcfit|boxe|piscin/],
    ['etudes', /polimi|politecnico|ichec|librairie|libreria|feltrinelli|copisteria|university|universite/],
    ['sortie', /cinema|theatre|teatro|museo|musee|spotify|netflix|disney|ticket|eventbrite|club|concert|steam|dice/],
    ['shopping', /amazon|zalando|zara|h ?& ?m|uniqlo|vinted|ikea|fnac|mediaworld|apple|primark|sephora|nike|adidas/]
  ];
  const TRANSFERT = /epargne|savings|pocket|top-?up|rechargement|retrait|withdrawal|prelievo|cash|vers compte|to eur|giroconto|bonifico|virement/;
  const classer = (desc, regles) => { const m = marchand(desc); if (m && regles[m]) return [regles[m], true]; const p = plat(desc); const r = REGLES.find(([, re]) => re.test(p)); return r ? [r[0], true] : ['autre', false]; };
  const hache = s => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33 ^ c) >>> 0; b = (b * 31 + c) >>> 0; } return a.toString(36) + b.toString(36); };
  const jours = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;

  function analyser(f, col, { depenses, fixes, regles }) {
    const date = dateur(f.lignes.map(r => r[col.date] || '')), vus = {}, out = []; let ignores = 0;
    const main = Object.entries(depenses).filter(([id]) => !id.startsWith('csv-')).map(([, d]) => d);
    const fix = Object.values(fixes).map(x => Math.abs(+x.montant || 0)).filter(Boolean);
    for (const r of f.lignes) {
      const d = date(r[col.date] || ''); let n = nombre(r[col.montant]);
      if (col.credit >= 0) { const c = nombre(r[col.credit]); n = n ? -Math.abs(n) : c ? Math.abs(c) : null; }
      if (!d || !n || (col.statut >= 0 && /refus|revert|declin|fail|annul|pending|rifiut/.test(plat(r[col.statut])))) { ignores++; continue; }
      const desc = (r[col.desc] || r.filter((x, i) => i !== col.date && i !== col.montant && /[a-z]{3}/i.test(x)).sort((a, b) => b.length - a.length)[0] || '').replace(/\s+/g, ' ');
      const cle = [d, n.toFixed(2), plat(desc)].join('|'); vus[cle] = (vus[cle] || 0) + 1;
      const id = 'csv-' + hache(cle + '|' + vus[cle]), m = Math.abs(n);
      const [categorie, sur] = classer(desc, regles), dev = col.devise >= 0 ? (r[col.devise] || '').trim().toUpperCase() : '';
      const x = { id, date: d, montant: m, entree: n > 0, desc, categorie, pourquoi: '' };
      if (depenses[id]) x.deja = true;
      else if (x.entree) x.pourquoi = '';
      else if (dev && dev !== 'EUR' && dev !== '€') x.pourquoi = 'montant en ' + dev;
      else if (fix.some(v => Math.abs(v - m) < .01)) x.pourquoi = 'même montant qu\'un frais fixe';
      else if (main.some(y => Math.abs(y.montant - m) < .01 && jours(y.date, d) <= 2)) x.pourquoi = 'déjà noté à la main ?';
      else if (TRANSFERT.test(plat(desc))) x.pourquoi = 'virement, retrait ou épargne ?';
      else if (!sur) x.pourquoi = 'catégorie à choisir';
      x.choisi = !x.deja && !x.entree && (!x.pourquoi || x.pourquoi === 'catégorie à choisir');
      out.push(x);
    }
    return { lignes: out.sort((a, b) => b.date.localeCompare(a.date)), ignores };
  }

  // ---------- abonnements : même marchand, montant proche, rythme régulier ----------
  function abonnements(depenses) {
    const g = {}; for (const d of Object.values(depenses)) { const m = marchand(d.note); if (m && d.date && +d.montant) (g[m] = g[m] || []).push(d); }
    const med = l => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)], out = [];
    for (const [m, l] of Object.entries(g)) {
      l.sort((a, b) => a.date.localeCompare(b.date)); if (l.length < 2) continue;
      const prix = med(l.map(x => +x.montant)), ec = l.slice(1).map((x, i) => jours(x.date, l[i].date));
      if (l.some(x => Math.abs(x.montant - prix) > prix * .15)) continue;
      const ry = [['semaine', 52, 6, 8], ['mois', 12, 26, 35], ['an', 1, 350, 380]].find(([, , a, b]) => ec.every(e => e >= a && e <= b));
      if (!ry || (ry[0] === 'semaine' && l.length < 4)) continue;
      const fin = jours(l[l.length - 1].date, today()) > ry[3] + 15;
      out.push({ nom: l[l.length - 1].note || m, prix, rythme: ry[0], an: prix * ry[1], sur: l.length > 2, fin, dernier: l[l.length - 1].date });
    }
    return out.sort((a, b) => a.fin - b.fin || b.an - a.an);
  }

  window.ImportCSV = { decoder, lire, deviner, analyser, abonnements, marchand, nombre };
})();
