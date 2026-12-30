'use strict';
/* Onderste rij op het rustscherm: korte meldingen, alleen als er iets speelt. Laagste getal is het belangrijkst. */
const RI = { regen: 'M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z', reis: 'M5 11l2-5h10l2 5M3 11h18v6H3zM6 17v2M18 17v2M7 14h.01M17 14h.01', pakket: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8' };
const RMELD = [['stof', 'Stofzuiger', () => !!getVac()], ['regen', 'Regen binnen een uur', () => !!(N && N.web)], ['reis', 'Reistijd', () => trips().length > 0], ['pakket', 'Pakketten', () => pakIn().length > 0], ['lucht', 'Filter van de luchtreiniger', () => !!getAir()]];
const rAan = (k) => !(cfg.restoff || []).includes(k);
const REISVAK = [['5.5-8', 'Werkdagen van 5:30 tot 8:00'], ['6.5-9', 'Werkdagen van 6:30 tot 9:00'], ['7.5-10', 'Werkdagen van 7:30 tot 10:00'], ['5-20', 'Werkdagen, de hele dag']];
const reisNu = (n) => { const [a, b] = (cfg.restreis || '6.5-9').split('-').map(Number), u = n.getHours() + n.getMinutes() / 60; return n.getDay() % 6 !== 0 && u >= a && u < b; };
const werkReis = () => { const l = trips().filter((i) => trip(i)); return l.find((i) => /werk|kantoor/i.test(name(i))) || l[0]; };
const RBRON = {
  stof() { const v = getVac(), s = v && S[v].state; return s === 'error' ? [0, 'Stofzuiger heeft hulp nodig', 1] : s === 'cleaning' ? [5, 'Stofzuiger is bezig'] : s === 'returning' ? [5, 'Stofzuiger gaat terug'] : null; },
  regen(n) {
    const l = rainNow(); if (!l) return null; const m = n.getHours() * 60 + n.getMinutes(), over = (t) => { const q = +t.slice(0, 2) * 60 + +t.slice(3) - m; return q < -720 ? q + 1440 : q; }, i = l.findIndex((x) => x.mm >= wetMm); if (i < 0 || over(l[i].t) > 60) return null;
    const j = l.findIndex((x, q) => q > i && x.mm < wetMm), w = rainWord(Math.max(...l.slice(i, j < 0 ? undefined : j).map((x) => x.mm))), o = over(l[i].t), W = w[0].toUpperCase() + w.slice(1); return [2, o <= 2 ? W + (j < 0 ? ', blijft voorlopig' : ', droog om ' + l[j].t) : `${W} over ${o} minuten`];
  },
  reis(n) { if (!reisNu(n)) return null; const i = werkReis(), t = i && trip(i); return t ? [3, `${/^(het )?werk$/i.test(name(i)) ? 'Naar werk' : name(i)} ${tripTime(t.m)}${t.late ? `, ${t.late} min vertraging` : ''}`] : null; },
  pakket(n) {
    const l = pakketten(), v = l.filter((p) => pakVandaag(p) && p.status !== 'at_pickup_point'), k = l.filter((p) => p.status === 'at_pickup_point'), w = (v.filter((p) => +pakD(p.planned_to) > +n).map((p) => pakWanneer(p)).find((x) => / tussen /.test(x)) || '').replace(/^.* tussen (.*) en /, '$1 – ');
    if (v.length) return [4, (v.length === 1 ? 'Vandaag een pakket' : `Vandaag ${v.length} pakketten`) + (w ? (v.length === 1 ? ', ' : ', eerste ') + w : '')]; if (!k.length) return null; const p = k[0].pickup_point; return [6, k.length > 1 ? k.length + ' pakketten liggen klaar' : 'Pakket ligt klaar' + (p ? ' bij ' + p : '')];
  },
  lucht() {
    const a = luchtNu(); if (!a) return null; const e = a.l.map((q) => S[q].state), f = luchtFilters(a.l).filter((q) => (q.over != null ? q.over <= 0 : q.proc <= 0)).map((q) => q.w), w = f.includes('vervangen') || e.includes('filter_replace') ? 'vervangen' : f.length || e.includes('pre_filter_clean') ? 'schoonmaken' : ''; return w ? [1, 'Filter luchtreiniger ' + w, 1] : null;
  },
};
function restRij(n) {
  const l = RMELD.filter(([k, , er]) => rAan(k) && er()).map(([k]) => { const r = RBRON[k](n); return r && [k, ...r]; }).filter(Boolean).sort((a, b) => a[1] - b[1]).slice(0, 4);
  return l.length ? `<div class="rb">${l.map(([k, , t, fout]) => `<span class="${fout ? 'fout' : ''}">${svg(KI[k] || RI[k], 24)}${esc(t)}</span>`).join('')}</div>` : '';
}
function restKeuzes(fld) {
  const l = RMELD.filter(([, , er]) => er()); if (!l.length) return ''; return `<div><b style="font-weight:600">Meldingen op het rustscherm</b><p class="mu">Je ziet ze alleen als er iets speelt.</p></div>${l.map(([k, t]) => `<div class="sb"><b style="font-weight:500">${t}</b>${sw(rAan(k), 'restmeld', k, t + ' op het rustscherm')}</div>`).join('')}${trips().length && rAan('reis') ? fld('Wanneer reistijd', `<select id="c-restreis" data-c="cfg" data-v="restreis">${REISVAK.map(([v, t]) => `<option value="${v}" ${(cfg.restreis || '6.5-9') === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`) : ''}`;
}
ACT.restmeld = (k) => { const l = cfg.restoff || []; setCfg('restoff', l.includes(k) ? l.filter((q) => q !== k) : [...l, k]); render(); };
