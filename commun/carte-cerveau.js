// Le cerveau dessiné : une zone par thème, un point par note.
// Même fichier dans vie-hub/commun et second-cerveau/app/public.
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  // d : contour, t : place du titre, plis : sillons décoratifs
  const ZONES = {
    objectifs: { nom: 'Objectifs', c: '#e2574c', p: '#fbd9d4', t: [232, 205], d: 'M428 36C330 34 205 62 134 138C74 204 58 290 92 352C122 404 190 420 250 398C300 380 330 338 392 326C372 230 440 130 428 36Z', plis: ['M150 170C200 130 230 180 280 140S350 90 400 110', 'M95 290C150 250 170 310 230 270S320 260 385 250', 'M170 385C200 340 250 370 300 325'] },
    sante: { nom: 'Santé et sport', c: '#2f9e6a', p: '#cfeedd', t: [462, 190], d: 'M428 36C462 33 500 35 536 42C552 140 486 232 506 330C468 322 430 320 392 326C372 230 440 130 428 36Z', plis: ['M440 90C470 110 500 80 535 105', 'M400 270C430 250 460 285 495 262'] },
    projets: { nom: 'Projets', c: '#2b7fc9', p: '#d0e6f8', t: [614, 205], d: 'M536 42C600 52 660 74 712 112C690 190 668 262 668 352C614 346 560 336 506 330C486 232 552 140 536 42Z', plis: ['M550 110C590 90 620 140 680 120', 'M505 280C550 250 590 310 665 275'] },
    idees: { nom: 'Idées', c: '#d98a00', p: '#fdebc2', t: [754, 270], d: 'M712 112C786 166 830 244 828 322C826 384 790 424 736 434C710 438 688 436 664 430C666 404 666 378 668 352C668 262 690 190 712 112Z', plis: ['M725 185C750 200 770 190 795 215', 'M672 365C710 340 750 385 815 350'] },
    moi: { nom: 'Moi', c: '#8a5bd0', p: '#e5daf7', t: [470, 372], d: 'M250 398C300 380 330 338 392 326C478 312 580 342 668 352C666 378 666 404 664 430C560 446 420 424 268 452C246 436 240 416 250 398Z', plis: ['M340 372C380 350 410 395 450 412', 'M540 400C580 370 610 405 655 390'] },
    discussions: { nom: 'Discussions', c: '#cf4f93', p: '#f9d6e8', t: [452, 482], d: 'M268 452C420 424 560 446 664 430C650 480 600 520 530 534C440 552 330 542 284 494C270 480 264 466 268 452Z', plis: ['M300 480C330 500 350 470 380 520', 'M530 470C560 500 590 460 630 480'] },
    etudes: { nom: 'Études', c: '#0e8c93', p: '#c8ecec', t: [716, 512], d: 'M664 440C710 446 760 444 800 424C832 462 822 530 776 566C726 602 650 596 616 556C598 532 632 494 664 440Z', plis: ['M650 485C700 470 750 480 812 465', 'M625 535C680 545 740 550 795 535'] },
    decisions: { nom: 'Décisions', c: '#5b6478', p: '#dfe3ea', t: [482, 622], d: 'M520 546C560 538 588 526 608 512C594 540 600 564 620 580C622 612 628 640 640 664C604 676 572 676 548 668C552 626 544 584 520 546Z', plis: [] },
  };
  const el = (n, a, dans) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); dans && dans.appendChild(e); return e; };
  const hasard = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ h >>> 15, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; };
  let numero = 0;

  // options : { note(id), zone(cle|null) } ; retourne { afficher(notes, zone, choisie) }
  window.CarteCerveau = (hote, options) => {
    const u = 'cc' + (++numero), svg = el('svg', { viewBox: '40 14 812 672', class: 'carte', role: 'group', 'aria-label': 'Carte du cerveau' });
    const bulle = document.createElement('div'); bulle.className = 'carte-bulle'; bulle.hidden = true;
    hote.classList.add('carte-hote'); hote.replaceChildren(svg, bulle);
    const defs = el('defs', {}, svg), G = {}; let premiere = true;
    for (const [k, z] of Object.entries(ZONES)) {
      el('path', { d: z.d }, el('clipPath', { id: u + k }, defs));
      const g = el('g', { class: 'zone', tabindex: 0, role: 'button' }, svg), forme = el('path', { d: z.d, fill: z.p, class: 'forme' }, g);
      const plis = el('g', { 'clip-path': `url(#${u + k})`, class: 'plis' }, g); z.plis.forEach(d => el('path', { d }, plis));
      const points = el('g', {}, g), titre = el('text', { x: z.t[0], y: z.t[1], 'text-anchor': 'middle', fill: z.c, class: 'titre' }, g);
      z.nom.split(' et ').forEach((m, i, l) => { el('tspan', { x: z.t[0], dy: i ? 24 : 0 }, titre).textContent = i ? 'et ' + m : m; });
      const n = el('tspan', { x: z.t[0], dy: 25, class: 'nombre' }, titre);
      const choisir = () => options.zone(g.getAttribute('aria-pressed') === 'true' ? null : k);
      g.addEventListener('click', e => { const p = e.target.closest('.point'); p ? options.note(p.dataset.id) : choisir(); });
      g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choisir(); } });
      G[k] = { g, forme, points, titre, n };
    }
    svg.addEventListener('pointermove', e => {
      const p = e.target.closest && e.target.closest('.point'); bulle.hidden = !p; if (!p) return;
      const r = hote.getBoundingClientRect(), x = e.clientX - r.left; bulle.textContent = p.dataset.titre;
      bulle.style.top = e.clientY - r.top + 18 + 'px'; bulle.style.left = Math.max(4, Math.min(x - bulle.offsetWidth / 2, r.width - bulle.offsetWidth - 4)) + 'px';
    });
    svg.addEventListener('pointerleave', () => { bulle.hidden = true; });

    function semer(k, l) {
      const { forme, points, titre } = G[k], b = forme.getBBox(), t = titre.getBBox(), alea = hasard(k), pris = [], r = Math.max(4, Math.min(9, 10 - l.length / 14));
      const dedans = (x, y) => { const p = svg.createSVGPoint(); p.x = x; p.y = y; return forme.isPointInFill(p); };
      points.replaceChildren();
      l.forEach((n, i) => {
        for (let essai = 0, ecart = Math.max(r * 2.6, Math.min(70, Math.sqrt(b.width * b.height * .5 / l.length))); essai < 600; essai++, ecart *= .992) {
          const x = b.x + alea() * b.width, y = b.y + alea() * b.height, m = r + 7;
          if (x > t.x - m && x < t.x + t.width + m && y > t.y - m && y < t.y + t.height + m) continue;
          if (pris.some(p => Math.hypot(p[0] - x, p[1] - y) < ecart)) continue;
          if (![[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]].every(([dx, dy]) => dedans(x + dx, y + dy))) continue;
          pris.push([x, y]); const c = el('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r, fill: ZONES[k].c, class: 'point' + (premiere ? ' pousse' : '') }, points);
          c.dataset.id = n.id; c.dataset.titre = n.titre; if (premiere) c.style.animationDelay = Math.min(900, i * 28) + 'ms'; break;
        }
      });
    }
    let avant = '';
    return {
      afficher(notes, zone, choisie) {
        const par = {}; for (const k in ZONES) par[k] = [];
        for (const n of notes) (par[n.zone] || par.idees).push(n);
        const cle = notes.map(n => n.id + n.zone + n.titre).join('|');
        for (const k in ZONES) {
          const { g, n } = G[k]; n.textContent = par[k].length;
          if (cle !== avant) semer(k, par[k].sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.id.localeCompare(b.id)).slice(-120));
          g.setAttribute('aria-pressed', zone === k); g.setAttribute('aria-label', `${ZONES[k].nom}, ${par[k].length} notes`); g.classList.toggle('efface', Boolean(zone) && zone !== k);
        }
        if (cle !== avant && notes.length) premiere = false;
        avant = cle;
        svg.querySelectorAll('.point').forEach(p => p.classList.toggle('choisi', p.dataset.id === choisie));
      },
    };
  };
  window.CarteCerveau.ZONES = ZONES;
})();
