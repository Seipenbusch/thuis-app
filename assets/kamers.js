'use strict';
/* Tabblad Kamers: tegels per kamer, of een plattegrond met de lampen op hun plek. De plattegrond zelf staat niet in de app maar in de instellingen van de gebruiker. */
const KI = { tv: 'M3 5h18v12H3zM8 21h8', koffie: 'M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 11h2a2 2 0 0 1 0 5h-2M8 3v3M12 3v3', stof: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z', lucht: 'M4 9h10a3 3 0 1 0-3-3M4 13h14a3 3 0 1 1-3 3M4 17h6', muziek: 'M9 18V6l10-2v12M9 18a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0zM19 16a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0z' };
/* Apparaten die op de plattegrond kunnen: sleutel, naam, stand, aan, wat er opent. */
function kDing() {
  const u = [], t = getTv(), c = coffee(), v = getVac(), a = luchtNu(), s = getSpot();
  if (t) u.push({ k: 'tv', i: t, n: 'Televisie', aan: playerOn(t), s: playerOn(t) ? 'Tv aan' : '', tab: 'media' });
  if (c) { const q = brewer(); u.push({ k: 'koffie', i: c.any, n: 'Koffieapparaat', aan: !!(q && q.on), s: q && q.busy ? 'Koffieapparaat bezig' : q && q.on ? 'Koffieapparaat aan' : '', tab: 'koffie' }); }
  if (v) u.push({ k: 'stof', i: v, n: name(v), aan: S[v].state === 'cleaning', s: S[v].state === 'cleaning' ? 'Stofzuiger rijdt' : S[v].state === 'error' ? 'Stofzuiger heeft hulp nodig' : '', fout: S[v].state === 'error', tab: 'stof' });
  if (a) u.push({ k: 'lucht', i: a.i, n: 'Luchtreiniger', aan: a.aan, s: a.aan ? 'Luchtreiniger ' + (a.stand ? luchtN(a.stand).toLowerCase() : 'aan') : '', tab: 'lucht' });
  if (s) u.push({ k: 'muziek', i: s, n: name(s), aan: S[s].state === 'playing', s: S[s].state === 'playing' ? 'Muziek speelt' : '', tab: 'media' });
  return u;
}
const kStat = (r) => { const n = r.lights.filter(on).length; return !r.lights.length ? 'Geen lampen' : n ? n + (n === 1 ? ' lamp aan' : ' lampen aan') : 'Uit'; };

/* ---------- tegels ---------- */
function kTegels(l) {
  const d = kDing(); return `<div class="kgrid">${l.map((r) => {
    const aan = r.groep.some(on), p = pct(r.groep), st = [...d.filter((q) => q.s && area(q.i) === r.id).map((q) => q.s), ...r.climate.filter((i) => live(i) && at(i).current_temperature != null).slice(0, 1).map((i) => nl(at(i).current_temperature) + '°'), ...r.sw.filter(on).slice(0, 2).map((i) => name(i) + ' aan')].slice(0, 3), open = r.lights.length ? act('kameropen', r.id) : act('goroom', r.id);
    return `<section class="card ktile ${aan ? 'aan' : ''}" data-k="kt-${esc(r.id)}"><button class="lopen" aria-label="${esc(r.name)}, ${esc(kStat(r))}" ${open}></button><div class="sb">${r.lights.length ? `<button class="ltk" aria-label="Lampen in ${esc(r.name)} aan of uit" aria-pressed="${aan}" ${act('room', r.id)}>${svg(TI.kamer, 24)}</button>` : '<span></span>'}<b>${aan && p ? p + '%' : ''}</b></div><div class="kt"><h2>${esc(r.name)}</h2><span class="mu">${esc(kStat(r))}</span>${st.length ? `<span class="kst">${st.map((x) => `<i>${esc(x)}</i>`).join('')}</span>` : ''}</div>${r.lights.length ? `<div class="kbar"><u style="width:${aan ? p || 100 : 0}%"></u></div>` : ''}</section>`;
  }).join('')}</div>`;
}

/* ---------- plattegrond ---------- */
/* Opbouw: b = kader, k = kamers met hoekpunten, d = deuren, r = ramen, m = vaste meubels, a = beginplek per naam. */
function planLees(t) {
  let j; try { j = JSON.parse(String(t).replace(/[“”]/g, '"').trim()); } catch { return null; } const G = (l, n) => Array.isArray(l) && l.length <= 60 && l.every((x) => Array.isArray(x) && x.length === n && x.every((y) => Number.isFinite(y) && Math.abs(y) < 1e4));
  if (!j || j.v !== 1 || !G([j.b], 4) || !(j.b[2] > j.b[0] && j.b[3] > j.b[1]) || !Array.isArray(j.k) || !j.k.length || j.k.length > 40) return null;
  const k = []; for (const q of j.k) { const p = Array.isArray(q) && Array.isArray(q[1]) ? q[1] : []; if (p.length < 6 || p.length % 2 || p.length > 80 || !p.every((y) => Number.isFinite(y) && Math.abs(y) < 1e4)) return null; k.push([String(q[0]).slice(0, 30), p, q[2] ? 1 : 0]); }
  for (const s of ['d', 'r', 'm']) if (j[s] && !G(j[s], 4)) return null; const a = (Array.isArray(j.a) ? j.a : []).filter((x) => Array.isArray(x) && x.length === 3 && Number.isFinite(x[1]) && Number.isFinite(x[2])).slice(0, 30).map((x) => [String(x[0]).slice(0, 30), x[1], x[2]]);
  return { v: 1, b: j.b, k, d: j.d || [], r: j.r || [], m: j.m || [], a };
}
const planOk = () => cfg.plan && cfg.plan.v === 1, kVorm = () => (planOk() ? cfg.kvorm || (Math.min(innerWidth, innerHeight) >= 600 ? 'plan' : 'tegels') : 'tegels');
const inVlak = (p, x, y) => { let u = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > y !== p[j + 1] > y && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) u = !u; return u; };
const vlakGr = (p) => { let a = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1]; return Math.abs(a / 2); };
/* Een punt dat zeker binnen de kamer ligt, zo dicht mogelijk bij het midden. */
function midden(p) { const xs = p.filter((_, i) => i % 2 === 0), ys = p.filter((_, i) => i % 2), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys), mx = (a + b) / 2, my = (c + d) / 2; let best = [mx, my], bd = 1e9; for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) { const x = a + ((b - a) * i) / 10, y = c + ((d - c) * j) / 10, q = Math.hypot(x - mx, y - my); if (q < bd && inVlak(p, x, y)) { bd = q; best = [x, y]; } } return best; }
function planPlek() {
  const P = cfg.plan, eigen = cfg.plek || {}, u = {}, groot = P.k.filter((q) => !q[2]).sort((a, b) => vlakGr(b[1]) - vlakGr(a[1]))[0] || P.k[0], los = {};
  const thuis = (n) => { const f = flat(n), a = P.a.find((q) => flat(q[0]) === f); if (a) return [a[1], a[2], P.k.find((q) => inVlak(q[1], a[1], a[2])) || groot]; const k = P.k.find((q) => { const g = flat(q[0]); return g && (f.includes(g) || g.includes(f)); }); if (k) return [...midden(k[1]), k]; return [...midden(groot[1]), groot]; };
  /* Elk ding krijgt de dichtstbijzijnde vrije plek in zijn kamer. Eigen plekken tellen hier niet mee, anders verspringt de rest tijdens het slepen. */
  const vol = [], zet = (x, y, k, b, h) => {
    const p = k[1], xs = p.filter((_, i) => i % 2 === 0), ys = p.filter((_, i) => i % 2), past = (a, c, m) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([q, r]) => inVlak(p, a + (q * b * m) / 2, c + (r * h * m) / 2)); let best = null, bd = 1e9;
    for (let a = Math.min(...xs) + 10; a < Math.max(...xs); a += 20) for (let c = Math.min(...ys) + 10; c < Math.max(...ys); c += 20) { const q = Math.hypot(a - x, (c - y) * 1.2); if (q < bd && past(a, c, 1) && !vol.some((v) => Math.abs(v[0] - a) < (v[2] + b) / 2 && Math.abs(v[1] - c) < (v[3] + h) / 2)) { bd = q; best = [a, c]; } }
    if (!best) best = inVlak(p, x, y) ? [x, y] : midden(p); vol.push([...best, b, h]); return best;
  };
  const R = rooms().filter((r) => r.lights.length).map((r) => [r, thuis(r.name)]);
  for (const [r, [x, y, k]] of R) los[r.id] = [x, y, k];
  for (const [r] of R) { const [x, y, k] = los[r.id]; r.lights.forEach((i) => { u['l:' + i] = zet(x, y, k, 78, 78); }); }
  kDing().forEach((q) => { const h = los[area(q.i)] || thuis({ koffie: 'Keuken' }[q.k] || 'Woonkamer'); u['d:' + q.k] = zet(h[0], h[1] - 80, h[2], 74, 74); });
  for (const k in u) if (Array.isArray(eigen[k])) u[k] = eigen[k]; return u;
}
const lampKl = (i) => { const c = at(i).rgb_color; return c ? `rgb(${c.join(',')})` : '#ffd58a'; };
function planBeeld() {
  const P = cfg.plan, [x0, y0, x1, y1] = P.b, W = x1 - x0, H = y1 - y0, ed = ui.kedit, weg = cfg.plekweg || [], pl = planPlek(), R = rooms().filter((r) => r.lights.length), lamps = R.flatMap((r) => r.lights), pts = (p) => p.join(' '), pos = (k) => `left:${(((pl[k][0] - x0) / W) * 100).toFixed(2)}%;top:${(((pl[k][1] - y0) / H) * 100).toFixed(2)}%`, lijn = (l) => l.map(([a, b, c, d]) => `M${a} ${b}L${c} ${d}`).join('');
  const aan = lamps.filter((i) => on(i) && !weg.includes('l:' + i)), sterk = (i) => (canDim(i) ? pct([i]) || 100 : 100) / 100, vlak = P.k.map(([, p]) => aan.filter((i) => inVlak(p, ...pl['l:' + i])));
  const kn = (k, cls, st, lab, a, inh) => (weg.includes(k) ? '' : `<button class="${cls}" data-k="pl-${esc(k)}" data-plek="${esc(k)}" style="${pos(k)}${st}" aria-label="${esc(lab)}" ${ed ? '' : a}>${inh}${ed ? `<em data-plekweg="${esc(k)}" aria-hidden="true">×</em>` : ''}</button>`);
  return `<div class="pgrond ${ed ? 'schuif' : ''}" style="aspect-ratio:${W}/${H};--v:${(W / H).toFixed(3)}"><svg viewBox="${P.b[0]} ${P.b[1]} ${W} ${H}" aria-hidden="true"><defs>${P.k.map(([, p], n) => `<clipPath id="pk${n}"><polygon points="${pts(p)}"/></clipPath>`).join('')}${aan.map((i, n) => `<radialGradient id="pg${n}"><stop offset="0" stop-color="${lampKl(i)}" stop-opacity=".95"/><stop offset=".35" stop-color="${lampKl(i)}" stop-opacity=".5"/><stop offset="1" stop-color="${lampKl(i)}" stop-opacity="0"/></radialGradient>`).join('')}</defs>
<g class="pmuur">${P.k.filter((q) => !q[2]).map(([, p]) => `<polygon points="${pts(p)}"/>`).join('')}</g>${P.k.map(([, p, b], n) => { const s = vlak[n].length ? Math.max(...vlak[n].map(sterk)) : 0; return `<g><polygon class="pvloer ${b ? 'buiten' : ''}" points="${pts(p)}"/>${s ? `<polygon class="plicht" points="${pts(p)}" style="opacity:${(0.1 + 0.2 * s).toFixed(2)}"/><g clip-path="url(#pk${n})">${vlak[n].map((i) => { const [x, y] = pl['l:' + i], q = sterk(i); return `<circle cx="${x}" cy="${y}" r="${Math.round(110 + 190 * q)}" fill="url(#pg${aan.indexOf(i)})" opacity="${(0.35 + 0.5 * q).toFixed(2)}"/>`; }).join('')}</g>` : ''}</g>`; }).join('')}
<path class="pdeur" d="${lijn(P.d)}"/><path class="praam" d="${lijn(P.r)}"/><g class="pmeub">${P.m.map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/>`).join('')}</g></svg>
${lamps.map((i) => kn('l:' + i, 'plamp ' + (!live(i) ? 'dood' : on(i) ? 'aan' : ''), `;--l:${lampKl(i)}`, name(i) + ', ' + lampSt(i), live(i) ? act('toggle', i) : act('lampopen', i), `<i></i>${ed ? `<small>${esc(name(i))}</small>` : ''}`)).join('')}${kDing().map((q) => kn('d:' + q.k, `pding ${q.aan ? 'aan' : ''} ${q.fout ? 'fout' : ''}`, '', q.n + (q.s ? ', ' + q.s : ', uit'), act('tab', q.tab), svg(KI[q.k], 20))).join('')}</div>`;
}
/* De kamers als vaste knoppen naast (of op een smal scherm onder) de plattegrond. */
const planKnop = () => `<div class="pkams">${rooms().filter((r) => r.lights.length).map((r) => { const aan = r.groep.some(on), p = pct(r.groep); return `<section class="card pkam ${aan ? 'aan' : ''}" data-k="pk-${esc(r.id)}"><button class="lopen" aria-label="${esc(r.name)}, ${esc(kStat(r))}" ${act('kameropen', r.id)}></button><button class="ltk" aria-label="Lampen in ${esc(r.name)} aan of uit" aria-pressed="${aan}" ${act('room', r.id)}>${svg(TI.kamer, 22)}</button><span class="cut"><b>${esc(r.name)}</b><span class="mu">${esc(kStat(r))}${aan && p ? `<u>, ${p}%</u>` : ''}</span></span></section>`; }).join('')}</div>`;
/* Slepen tijdens het indelen. Plekken worden bewaard in de maat van de plattegrond, dus elk scherm toont hetzelfde. */
let pSleep = null;
document.addEventListener('pointerdown', (e) => {
  if (!ui.kedit || ui.sheet || (e.button != null && e.button > 0)) return; const x = e.target.closest('[data-plekweg]'); if (x) { e.preventDefault(); const k = x.dataset.plekweg; setCfg('plekweg', [...(cfg.plekweg || []).filter((q) => q !== k), k]); return render(); }
  const b = e.target.closest('[data-plek]'), v = b && b.closest(".pgrond"); if (!b) return; e.preventDefault(); pSleep = { b, v, k: b.dataset.plek, id: e.pointerId, p: null }; ui.drag = true; b.classList.add('pakt'); try { b.setPointerCapture(e.pointerId); } catch {}
});
document.addEventListener('pointermove', (e) => {
  if (!pSleep || e.pointerId !== pSleep.id) return; const r = pSleep.v.getBoundingClientRect(), x = Math.max(0.01, Math.min(0.99, (e.clientX - r.left) / r.width)), y = Math.max(0.01, Math.min(0.99, (e.clientY - r.top) / r.height)); pSleep.b.style.left = x * 100 + '%'; pSleep.b.style.top = y * 100 + '%'; const [x0, y0, x1, y1] = cfg.plan.b; pSleep.p = [Math.round(x0 + x * (x1 - x0)), Math.round(y0 + y * (y1 - y0))];
});
const pLos = (goed) => { if (!pSleep) return; const q = pSleep; pSleep = null; ui.drag = false; q.b.classList.remove('pakt'); if (goed && q.p) setCfg('plek', { ...(cfg.plek || {}), [q.k]: q.p }); render(); };
document.addEventListener('pointerup', () => pLos(true)); document.addEventListener('pointercancel', () => pLos(false));

/* ---------- pagina ---------- */
const kamerDetail = PAGES.kamers;
PAGES.kamers = () => {
  const l = rooms(); if (!l.length) return kamerDetail(); if (ui.room && l.some((r) => r.id === ui.room)) return back('kamers', 'Kamers') + kamerDetail(); ui.room = '';
  const n = lights().filter(on).length, vorm = kVorm(), ed = ui.kedit && vorm === 'plan', weg = (cfg.plekweg || []).filter((k) => !k.startsWith('k:')).map((k) => [k, k.startsWith('l:') ? S[k.slice(2)] && name(k.slice(2)) : (kDing().find((q) => 'd:' + q.k === k) || {}).n]).filter(([, t]) => t);
  if (ed) return head('Indelen', `<button class="pill main" ${act('kedit')}>Klaar</button>`) + `<p class="mu">Sleep lampen en apparaten naar hun plek. Met het kruisje haal je iets van de plattegrond.</p>${planBeeld()}${weg.length ? `<div class="fill">${weg.map(([k, t]) => `<button class="pill" ${act('plekterug', k)}>+ ${esc(t)}</button>`).join('')}</div>` : ''}<div class="fill"><button class="pill" ${act('plekreset')}>Alles terug naar het begin</button><button class="pill" ${act('sheet', 'plan')}>Andere plattegrond</button></div>`;
  return head('Kamers', `<span class="hd"><span class="mu">${n ? n + (n === 1 ? ' lamp aan' : ' lampen aan') : 'Alles uit'}</span>${n ? `<button class="pill" ${act('lampuit')}>Alles uit</button>` : ''}</span>`)
    + `<div class="row" data-k="kv">${planOk() ? pill('Tegels', vorm === 'tegels', 'kvorm', 'tegels') + pill('Plattegrond', vorm === 'plan', 'kvorm', 'plan') + (vorm === 'plan' ? `<button class="pill ghost" ${act('kedit')}>Indelen</button>` : '') : `<button class="pill" ${act('sheet', 'plan')}>Plattegrond toevoegen</button>`}</div>${hsAan() ? '<p class="mu">Hue Sync is bezig. De lampen bij je tv volgen nu het beeld.</p>' : ''}` + (vorm === 'plan' ? `<div class="pzij">${planBeeld()}${planKnop()}</div>` : kTegels(l));
};
SHEETS.plan = () => top2('Plattegrond') + `<p>Plak hier de code van je plattegrond. Hij wordt bewaard in je eigen Home Assistant en komt vanzelf ook op je andere toestel.</p><label class="field">Code<textarea id="plancode" rows="5" spellcheck="false" autocomplete="off" autocapitalize="off" placeholder='{"v":1, …}'></textarea></label><button class="pill main" ${act('planzet')}>Bewaren</button>${planOk() ? `<button class="pill" ${act('planweg')}>Plattegrond verwijderen</button>` : ''}`;
ACT.planzet = () => { const p = planLees($('#plancode').value); if (!p) return toast('Deze code klopt niet. Kopieer hem helemaal, van het eerste tot en met het laatste haakje.'); setCfg('plek', {}); setCfg('plekweg', []); setCfg('plan', p); setCfg('kvorm', 'plan'); ui.sheet = ''; ui.kedit = true; ui.room = ''; ui.tab = 'kamers'; render(); toast('Plattegrond staat erin. Sleep de lampen naar hun plek.'); };
ACT.planweg = () => { if (!confirm('Plattegrond verwijderen? De plekken van je lampen gaan ook weg.')) return; setCfg('plan', null); setCfg('plek', {}); setCfg('plekweg', []); ui.kedit = false; closeSheet(); };
ACT.kvorm = (v) => { setCfg('kvorm', v); ui.kedit = false; render(); };
ACT.kedit = () => { ui.kedit = !ui.kedit; render(); };
ACT.plekterug = (k) => { setCfg('plekweg', (cfg.plekweg || []).filter((q) => q !== k)); render(); };
ACT.plekreset = () => { if (confirm('Alle plekken terug naar het begin?')) { setCfg('plek', {}); setCfg('plekweg', []); render(); } };
ACT.lampuit = () => svc('light', 'turn_off', lights().filter(on));
ACT.kamermeer = (v) => { ui.sheet = ''; ACT.tab('kamers'); ui.room = v; render(); };
const tab1 = ACT.tab; ACT.tab = (v) => { ui.kedit = false; if (v === 'kamers') ui.room = ''; tab1(v); };
const terug0 = window.onBack; window.onBack = () => { if (!ui.sheet && ui.tab === 'kamers' && (ui.kedit || ui.room)) { ui.kedit = false; ui.room = ''; render(); return true; } return terug0(); };
