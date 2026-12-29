'use strict';
/* Thuis als startscherm van de tablet, met een menu voor de andere apps. */
let appL = null, appI = {}; /* de lijst en de pictogrammen, per app pakket/scherm */
const magStart = () => !!(N && N.startscherm);
const isStart = () => { try { return !!cfg.start && magStart() && N.startstand() === 'ja'; } catch { return false; } };
const pakId = (a) => a.p + '/' + a.a;
const loadApps = () => { if (magStart()) N.apps(); };
window.onApps = (l) => { appL = l.sort((a, b) => a.n.localeCompare(b.n, 'nl')); const ok = new Set(l.map(pakId)); for (const k in appI) if (!ok.has(k)) delete appI[k]; if (ui.tab === 'apps') render(); };
window.onAppPic = (o) => { Object.assign(appI, o); if (ui.tab === 'apps') render(); };
/* Op de startknop gedrukt: terug naar het begin, zoals je van een startscherm verwacht. */
window.onStart = () => { restOff(); ui.sheet = ''; if (ui.grid) ACT.grid(); ACT.tab('thuis'); };
PAGES.apps = () => {
  if (!appL) return head('Apps') + '<p class="mu">Apps ophalen</p>'; const q = flat(ui.appq || ''), ed = ui.apped, fav = cfg.appfav || [], hid = cfg.apphid || [], l = appL.filter((a) => (ed || !hid.includes(pakId(a))) && flat(a.n).includes(q)), top = q || ed ? [] : fav.map((k) => appL.find((a) => pakId(a) === k)).filter(Boolean);
  const btn = (a) => { const k = pakId(a), s = fav.includes(k) ? 'Favoriet' : hid.includes(k) ? 'Verborgen' : ''; return `<button class="appb ${ed && hid.includes(k) ? 'weg' : ''}" data-k="ap-${esc(k)}" ${act(ed ? 'appkeus' : 'appopen', k)}>${appI[k] ? `<img alt="" src="${appI[k]}">` : '<i></i>'}<span>${esc(a.n)}</span>${ed ? `<small>${s || 'Gewoon'}</small>` : ''}</button>`; }, grid = (x) => `<div class="appg">${x.map(btn).join('')}</div>`;
  return head('Apps', `<button class="pill" aria-pressed="${!!ed}" ${act('apped')}>${ed ? 'Klaar' : 'Aanpassen'}</button>`) + (ed ? '<p class="mu">Tik op een app om te wisselen tussen favoriet, verborgen en gewoon.</p>' : `<label class="field"><input id="appq" data-appq type="search" value="${esc(ui.appq || '')}" placeholder="Zoek een app" aria-label="Zoek een app" autocomplete="off" autocapitalize="off" spellcheck="false"></label>`)
    + (top.length ? `<section class="col" data-k="apf"><h2>Favorieten</h2>${grid(top)}</section>` : '') + `<section class="col" data-k="apa">${top.length ? '<h2>Alle apps</h2>' : ''}${l.length ? grid(l) : '<p class="mu">Geen app gevonden.</p>'}</section>`;
};
document.addEventListener('input', (e) => { if ('appq' in e.target.dataset) { ui.appq = e.target.value; render(); } });
ACT.apped = () => { ui.apped = !ui.apped; ui.appq = ''; render(); };
ACT.appkeus = (k) => { let f = cfg.appfav || [], h = cfg.apphid || []; if (f.includes(k)) { f = f.filter((x) => x !== k); h = [...h, k]; } else if (h.includes(k)) h = h.filter((x) => x !== k); else f = [...f, k]; setCfg('appfav', f); setCfg('apphid', h); render(); };
ACT.appopen = (k) => { const i = k.indexOf('/'); ui.appq = ''; if (!N.appstart(k.slice(0, i), k.slice(i + 1))) { toast('Deze app gaat niet open'); loadApps(); } };
const tab0 = ACT.tab; ACT.tab = (v) => { if (v === 'apps') loadApps(); else { ui.apped = false; ui.appq = ''; } tab0(v); };
/* Terug van een andere app: misschien is er iets bij gekomen of net het startscherm gekozen. */
document.addEventListener('visibilitychange', () => { if (!document.hidden && magStart()) { if (ui.tab === 'apps') loadApps(); if (ui.tab === 'meer') setTimeout(render, 300); } });
ACT.startaan = () => { const a = !cfg.start; setCfg('start', a); if (!a && ui.tab === 'apps') ui.tab = 'thuis'; N.startscherm(a); setTimeout(render, 400); render(); };
ACT.startkies = () => N.startscherm(true);
function startKaart() {
  if (!magStart()) return ''; const ja = isStart();
  return `<section class="card"><div class="sb"><div><h2>Startscherm</h2><p class="mu">${!cfg.start ? 'Gebruik Thuis als launcher, met een menu voor je andere apps' : ja ? 'Thuis is het startscherm van dit toestel' : 'Nog één stap: kies Thuis als start-app'}</p></div>${sw(cfg.start, 'startaan', '', 'Thuis als startscherm')}</div>${cfg.start && !ja ? `<button class="pill main" ${act('startkies')}>Start-app kiezen</button>` : ''}</section>`;
}
