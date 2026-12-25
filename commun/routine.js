// Routine du jour : 3 × 10 minutes (clarté à l'oral, traduction, calcul rapide et mémoire).
// Coché tout seul quand l'app concernée a une séance aujourd'hui, sinon à la main.
(() => {
  const jour = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const ITEMS = [
    { k: 'clarte', e: '🎙️', t: '10 min de clarté à l\'oral', d: 'Parole : parler clairement, sans tics', u: '../parole-fr/', c: '#be123c',
      auto: ds => Object.values(Store.peek('parolefr', 'sessions') || {}).some(s => s && s.date === ds) },
    { k: 'trad', e: '🔁', t: '10 min de traduction', d: 'Italiano : cartes, quiz ou discussion', u: '../../italienapp/', c: '#15803d',
      auto: ds => !!((Store.peek('italien', 'sessions') || {})[ds] || {}).n || Object.values(Store.peek('paroleen', 'sessions') || {}).some(s => s && s.date === ds) },
    { k: 'calcul', e: '🧮', t: '10 min de calcul rapide et mémoire', d: 'Calcul & mémoire', u: '../calcul/', c: '#ca8a04',
      auto: ds => ((Store.peek('calcul', 'sessions') || {})[ds] || {}).min >= 1 }
  ];
  const etat = (ds = jour()) => { const m = (Store.peek('annee2027', 'routine') || {})[ds] || {}; return ITEMS.map(x => ({ ...x, fait: !!m[x.k] || x.auto(ds), autoFait: x.auto(ds) })); };
  function html(ds = jour()) {
    const l = etat(ds), n = l.filter(x => x.fait).length;
    return `<div style="margin-top:14px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><b style="font-size:15px">Ma routine de 30 min</b><small style="color:var(--mute,#6f685e)">${n}/3</small></div>` +
      l.map(x => `<div class="ob-act${x.fait ? ' ok' : ''}" style="--oc:${x.c}"><input type="checkbox" data-rout="${x.k}" ${x.fait ? 'checked' : ''} ${x.autoFait ? 'disabled title="Fait dans l\'app"' : ''} aria-label="Fait"><span><b>${x.e} ${x.t}</b><a href="${x.u}" style="font-size:13px;color:var(--mute,#6f685e)">${x.d} ›</a></span></div>`).join('') + '</div>';
  }
  document.addEventListener('change', ev => {
    const k = ev.target.dataset.rout; if (!k) return; const ds = jour();
    const all = Store.peek('annee2027', 'routine') || {}; const d = { ...(all[ds] || {}), date: ds, [k]: ev.target.checked };
    Store.poke('annee2027', 'routine', ds, d); ev.target.closest('.ob-act').classList.toggle('ok', ev.target.checked);
  });
  window.Routine = { ITEMS, etat, html };
})();
