'use strict';
/* Thuisscherm als raster: tegels ingedrukt houden, slepen en schalen. Tablet en telefoon hebben elk een eigen indeling. */
const GAP = 14, ROW = 56, COLS = () => (wide() ? 12 : 4);
const gkey = () => (wide() ? 'w' : 's');
let gridW = 0;
const boxW = (w) => { const g = gridW || innerWidth - (wide() ? 280 : 40), c = (g + GAP) / COLS(); return w * c - GAP; };
const boxH = (h) => h * (ROW + GAP) - GAP;

/* ---------- inhoud van de tegels, passend bij hun maat in pixels ---------- */
function weatherTile(w, pw, ph) {
  if (!live(w)) return `<section class="card"><h2>Weer</h2><p class="mu">Niet bereikbaar</p></section>`;
  const a = at(w), t = days().find((x) => sameDay(new Date(x.datetime), day0())), slim = pw < 270, n = Math.min(8, Math.floor((pw - 24) / 56)), h = hours().filter((x) => new Date(x.datetime) > Date.now()).filter((_, i) => i % 2 === 0).slice(0, n), big = ph > 230;
  const cells = ph < 190 || n < 3 ? [] : h.length ? h.map((x) => { const q = new Date(x.datetime); return [q.getHours() + ':00', night(x.condition, q), x.temperature]; }) : days().filter((x) => new Date(x.datetime) >= day0(-1)).slice(0, n).map((x) => [new Date(x.datetime).toLocaleDateString('nl-NL', { weekday: 'short' }), x.condition, x.temperature]);
  return `<button class="card today" ${act('tab', 'weer')}><span class="now" style="${slim ? 'gap:8px' : ''}">${wxIcon(night(S[w].state, new Date()), slim ? 44 : big ? 76 : 60)}<span class="tt" style="${slim ? 'font-size:34px' : big ? '' : 'font-size:46px'}">${deg(a.temperature)}</span>${slim ? '' : `<span><b>${esc(wxText(S[w].state))}</b>${t ? `<span class="mu">${deg(t.temperature)}${t.templow != null ? ' / ' + deg(t.templow) : ''} vandaag</span>` : ''}</span>`}</span>${slim && ph > 110 ? `<span class="mu">${esc(wxText(S[w].state))}</span>` : ''}${cells.length ? `<span class="uren">${cells.map(([q, c, v]) => `<span><span class="mu">${esc(q)}</span>${wxIcon(c, 28)}<b>${deg(v)}</b></span>`).join('')}</span>` : ''}</button>`;
}
function agendaTile(pw, ph) {
  if (!ui.events) return ''; const now = new Date(), a = eventsOn(day0()).filter((e) => e.all || e.e > now), b = eventsOn(day0(-1)), use = a.length ? a : b, d = a.length ? day0() : day0(-1), n = Math.max(1, Math.floor((ph - 62) / 29));
  return `<button class="card" style="text-align:left;gap:10px" ${act('tab', 'agenda')}><span class="sb"><h2>${a.length ? 'Vandaag' : b.length ? 'Morgen' : 'Agenda'}</h2><span class="mu">${use.length > n ? '+ ' + (use.length - n) + ' meer' : ''}</span></span><span style="display:grid;gap:8px">${use.length ? use.slice(0, n).map((e) => evRow(e, d)).join('') : '<span class="mu">Vandaag en morgen niets gepland</span>'}</span></button>`;
}
function musicTile(s, pw, ph) {
  const [t, a] = song(s);
  if (ph >= 250 && pw < ph * 1.7) return `<section class="card tall">${cover(s, Math.round(Math.min(pw - 60, ph - 172)))}<div><h2>${esc(t)}</h2><p class="mu">${esc(a)}</p></div>${ctr(s)}</section>`;
  const c = Math.round(Math.min(ph - 32, pw * 0.4)), room = pw - c > 260 && ph >= 180;
  return `<section class="card"><div class="now" style="height:100%">${cover(s, Math.round(room ? c : Math.min(c, 94, pw * 0.3)))}<div class="cut" style="flex:1"><h2>${esc(t)}</h2><p class="mu">${esc(a)}</p>${room ? `<div style="margin-top:14px">${ctr(s)}</div>` : ''}</div>${room ? '' : playBtn(s)}</div></section>`;
}
function listTile(pw, ph) {
  const i = getList(); if (!i) return listCard(); const l = openItems(), f = Math.max(1, Math.floor((ph - 64) / 48)), n = l.length > f ? f : l.length;
  return `<section class="card" style="gap:6px"><button class="sb" style="text-align:left;min-height:28px" ${act('tab', 'lijst')}><h2>${esc(listName(i))}</h2><span class="mu">${l.length > n ? '+ ' + (l.length - n) + ' meer' : 'Bekijk'}</span></button>${l.length ? `<div>${l.slice(0, n).map(listItem).join('')}</div>` : `<p class="mu">${ui.items ? 'De lijst is leeg' : 'Laden'}</p>`}</section>`;
}
function warmTile(i, pw, ph) {
  if (live(i) && look().dial && ph >= 250 && pw >= 200) return dialCard(i).replace('class="dial"', `class="dial" style="max-width:${Math.round(Math.min(290, (ph - 70) * 1.25))}px"`);
  if (live(i) && ph < 150) { const a = at(i), t = a.temperature, b = (l, d, c) => `<button class="rnd" aria-label="${l}" ${act('temp', i + '|' + d)} ${t == null ? 'disabled' : ''}>${c}</button>`; return `<section class="card" style="justify-content:center"><div class="sb">${b('Lager', -1, '−')}<span style="text-align:center"><b style="display:block;font-size:26px;line-height:1.15;font-weight:500">${t == null ? '–' : nl(t) + '°'}</b><span class="mu">${a.current_temperature != null ? 'Nu ' + nl(a.current_temperature) + '°' : 'Verwarming'}</span></span>${b('Hoger', 1, '+')}</div></section>`; }
  const d = cfg.look; try { if (d && d.dial) cfg.look = { ...d, dial: false }; return climateCard(i); } finally { cfg.look = d; }
}
const coffeeTile = (c, pw, ph) => { const h = coffeeCard(c); return ph >= 150 ? h : h.replace(/<\/div><div style="display:flex;gap:8px">.*<\/section>$/s, '</div></section>'); };
const vacTile = (pw, ph) => { const h = vacCard(ph >= 330 ? 2 : ph >= 230 ? 1 : 0); return ph >= 230 ? h : h.replace(/<select.*<\/select>/s, ''); };

/* naam, breedte en hoogte op tablet, hoogte op telefoon, kleinste breedte en hoogte, inhoud */
const TILES = {
  ruimte: ['Ruimte met lamp', 4, 5, 5, 3, 4, () => lampBlock()],
  klok: ['Grote klok', 4, 3, 2, 2, 2, (w, h) => clockBlock().replace('<strong>', `<strong style="font-size:${Math.round(Math.min(w / 2.55, h * 0.62, 150))}px">`)],
  weer: ['Weer', 5, 4, 4, 2, 2, (w, h) => { const i = getWeather(); return i ? weatherTile(i, w, h) : ''; }],
  agenda: ['Agenda', 3, 4, 3, 2, 2, (w, h) => agendaTile(w, h)],
  muziek: ['Muziek', 4, 4, 2, 3, 2, (w, h) => { const s = getSpot(); return s ? musicTile(s, w, h) : ''; }],
  lijst: ['Boodschappen', 4, 4, 4, 2, 2, (w, h) => listTile(w, h)],
  stroom: ['Stroom', 4, 3, 2, 3, 2, () => powerCard()],
  koffie: ['Koffie', 4, 3, 3, 3, 2, (w, h) => { const c = coffee(); return c ? coffeeTile(c, w, h) : ''; }],
  warm: ['Verwarming', 4, 3, 3, 3, 2, (w, h) => { const c = getClimate(); return c ? warmTile(c, w, h) : ''; }],
  robot: ['Robotstofzuiger', 4, 4, 4, 3, 3, (w, h) => vacTile(w, h)],
  lucht: ['Luchtreiniger', 4, 4, 4, 2, 2, (w, h) => luchtTile(w, h)],
  lampen: ['Lampen per kamer', 4, 4, 5, 3, 2, () => roomsCard()],
  tv: ['Televisie', 4, 5, 5, 3, 2, (w, h) => { const t = getTv(); return t ? tvTile(t, w, h) : ''; }],
  prijs: ['Goedkope stroom', 4, 3, 3, 3, 2, (w, h) => priceTile(w, h)],
  regen: ['Buienradar', 4, 3, 3, 2, 2, (w, h) => (N && N.web ? rainCard(h - 126) : '')],
  reis: ['Reistijd', 4, 3, 2, 2, 2, (w, h) => tripTile(w, h)],
  pakket: ['Pakketten', 4, 3, 3, 2, 2, (w, h) => pakTile(w, h)],
  plex: ['Plex', 6, 5, 5, 3, 3, (w, h) => plexTile(w, h)],
  recent: ['Laatst afgespeeld', 4, 4, 4, 2, 2, (w, h) => recentTile(w, h)],
  xbox: ['Xbox', 8, 5, 4, 3, 3, () => { const x = getXbox(); return x ? hero(x) : ''; }]
};
const TI = { app: 'M3 5h18v12H3zM8 21h8M10.500 8.500v5l4-2.500z', lamp: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900c.600.500 1 1.200 1 2.100h5c0-.900.400-1.600 1-2.100A6 6 0 0 0 12 3z', kamer: 'M9 3h6l3 9H6zM12 12v8M8 20h8', scene: 'M12 3l2.200 5.800L20 11l-5.800 2.200L12 19l-2.200-5.800L4 11l5.800-2.200z', stekker: 'M9 3v5M15 3v5M6 8h12v4a6 6 0 0 1-12 0zM12 18v3' };
const small = (k, a, t, sub, isOn, h) => `<button class="card tegel ${isOn ? 'aan' : ''} ${h < 100 ? 'plat' : ''}" ${a} ${isOn == null ? '' : `aria-pressed="${!!isOn}"`}>${svg(TI[k], 24)}<span class="cut"><b>${esc(t)}</b>${sub ? `<span class="mu">${esc(sub)}</span>` : ''}</span></button>`;
/* Lampen: het rondje met de lamp schakelt meteen, de rest van de tegel opent helderheid en kleur. */
const lampTile = (k, open, schakel, t, sub, isOn, h) => `<section class="card tegel lt ${isOn ? 'aan' : ''} ${h < 100 ? 'plat' : ''}"><button class="lopen" aria-label="${esc(t)}, ${esc(sub)}. Helderheid en kleur" ${open}></button><button class="ltk" aria-label="${esc(t)} aan of uit" aria-pressed="${!!isOn}" ${schakel}>${svg(TI[k], 24)}</button><span class="cut"><b>${esc(t)}</b><span class="mu">${esc(sub)}</span></span></section>`;
const measure = (i) => { const s = S[i].state, n = Number(s), u = at(i).unit_of_measurement || ''; if (dom(i) === 'binary_sensor') return { motion: ['Beweging', 'Rustig'], occupancy: ['Aanwezig', 'Leeg'], moisture: ['Water!', 'Droog'], smoke: ['Rook!', 'Veilig'] }[at(i).device_class]?.[on(i) ? 0 : 1] || (['door', 'window', 'opening', 'garage_door'].includes(at(i).device_class) ? (on(i) ? 'Open' : 'Dicht') : on(i) ? 'Aan' : 'Uit'); return !live(i) ? '–' : s !== '' && !isNaN(n) ? nl(n, Math.abs(n) >= 100 || n % 1 === 0 ? 0 : 1) + (u === '°C' ? '°' : u ? ' ' + u : '') : s; };
const parts = (k) => { const i = k.indexOf(':'); return [k.slice(0, i), k.slice(i + 1)]; };
/* Losse tegels heten soort:wat, bijvoorbeeld lamp:light.keuken. */
function oneTile(k, w, h) {
  const [s, v] = parts(k);
  if (s === 'lamp' && S[v] && dom(v) === 'light' && live(v) && canDim(v)) return lampTile('lamp', act('lampopen', v), act('toggle', v), name(v), on(v) ? (pct([v]) ? pct([v]) + '%' : 'Aan') : 'Uit', on(v), h);
  if (s === 'lamp') return S[v] ? small(dom(v) === 'light' ? 'lamp' : 'stekker', act('toggle', v), name(v), !live(v) ? 'Niet bereikbaar' : on(v) ? (dom(v) === 'light' && pct([v]) ? pct([v]) + '%' : 'Aan') : 'Uit', on(v), h) : '';
  if (s === 'kamer') { const r = rooms().find((x) => x.id === v); if (!r || !r.lights.length) return ''; const n = r.lights.filter(on).length; return lampTile('kamer', act('kameropen', v), act('room', v), r.name, n ? n + (n === 1 ? ' lamp aan' : ' lampen aan') : 'Uit', r.groep.some(on), h); }
  if (s === 'scene') return cfg.scenes.some((q) => q.n === v) ? small('scene', act('saved', v), v, '', null, h) : '';
  if (s === 'doe') return v === 'weg' ? small('scene', act('sheet', 'weg'), 'Ik ga weg', '', null, h) : RUN[v] ? small('scene', act('run', v), v, '', null, h) : '';
  if (s === 'app') return getTv() ? small('app', `style="background:${tint(v)};color:#fff" ` + act('app', v), v, ui.tvapp === v ? 'Staat open' : '', null, h) : '';
  if (s === 'cam') return S[v] ? camTile(v) : '';
  if (s === 'meet') return S[v] ? `<section class="card tegel"><span class="mu cut2">${esc(name(v))}</span><b class="meet" style="font-size:${h < 100 ? 20 : Math.round(Math.min(34, w / 5))}px">${esc(measure(v))}</b></section>` : '';
  return '';
}
const spec = (k) => { const t = TILES[k]; if (t) return { n: t[0], w: wide() ? t[1] : 4, h: wide() ? t[2] : t[3], mw: Math.min(t[4], COLS()), mh: t[5] }; const s = k.split(':')[0]; if (s === 'cam') return { n: tileName(k), w: 4, h: wide() ? 4 : 3, mw: 2, mh: 2 }; return { n: tileName(k), w: 2, h: 2, mw: wide() ? 2 : 1, mh: s === 'meet' ? 2 : 1 }; };
const tileName = (k) => { if (TILES[k]) return TILES[k][0]; const [s, v] = parts(k); return s === 'kamer' ? (rooms().find((r) => r.id === v) || { name: 'Kamer' }).name : s === 'doe' ? (v === 'weg' ? 'Ik ga weg' : v) : s === 'scene' || s === 'app' ? v : S[v] ? name(v) : 'Tegel'; };
const inside = (q) => { const pw = boxW(q.w), ph = boxH(q.h); try { return TILES[q.k] ? TILES[q.k][6](pw, ph) : oneTile(q.k, pw, ph); } catch (e) { console.error(e); return ''; } };

/* ---------- rekenen met het raster ---------- */
const hits = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/* Zet een tegel neer. Wat eronder ligt, wisselt naar de vrijgekomen plek als het daar past en schuift anders naar beneden. */
function settle(list, item) {
  const l = list.map((q) => (q.k === item.k ? { ...item } : { ...q })); if (!l.some((q) => q.k === item.k)) l.push({ ...item });
  const me = l.find((q) => q.k === item.k), old = list.find((q) => q.k === item.k);
  if (old && (old.x !== me.x || old.y !== me.y)) for (const b of l) if (b !== me && hits(me, b)) {
    seek: for (let y = old.y; y + b.h <= old.y + old.h; y++) for (let x = old.x; x + b.w <= old.x + old.w; x++) { const t = { ...b, x, y }; if (!l.some((q) => q !== b && hits(q, t))) { b.x = x; b.y = y; break seek; } }
  }
  const push = (a, deep) => { for (const b of l) if (b.k !== a.k && b.k !== item.k && hits(a, b)) { b.y = a.y + a.h; if (deep < 60) push(b, deep + 1); } };
  push(me, 0); return l;
}
function tidy(list) { const out = []; for (const q of [...list].sort((a, b) => a.y - b.y || a.x - b.x)) { const c = { ...q }; while (c.y > 0 && !out.some((o) => hits(o, { ...c, y: c.y - 1 }))) c.y--; out.push(c); } return out; }
function free(list, w, h) { for (let y = 0; y < 400; y++) for (let x = 0; x + w <= COLS(); x++) if (!list.some((q) => hits(q, { x, y, w, h }))) return { x, y }; return { x: 0, y: 0 }; }
/* Standaardindeling: vult rijen en rekt ze uit tot de volle breedte. */
function autoGrid() {
  const c = COLS(), rows = []; let r = [], n = 0;
  for (const q of layout().filter((x) => x.on && TILES[x.k])) { const s = spec(q.k), w = wide() ? (q.n ? q.n * 2 : s.w) : 4, h = q.k === 'warm' && look().dial ? 5 : s.h; if (!inside({ k: q.k, w, h })) continue; if (n + w > c) { rows.push(r); r = []; n = 0; } r.push({ k: q.k, w, h }); n += w; }
  if (r.length) rows.push(r); let y = 0; const out = [];
  for (const q of rows) { let left = c - q.reduce((a, b) => a + b.w, 0), x = 0; const h = Math.max(...q.map((b) => b.h)); for (let i = 0; left > 0; i = (i + 1) % q.length, left--) q[i].w++; for (const b of q) { out.push({ k: b.k, x, y, w: b.w, h }); x += b.w; } y += h; }
  return out;
}
const gridNow = () => (cfg.grid && cfg.grid[gkey()]) || autoGrid();
const keepGrid = (l) => { cfg.grid = { ...(cfg.grid || {}), [gkey()]: l }; save('cfg', cfg); };
let undo = [];
function changeGrid(l) { const old = JSON.stringify(gridNow()), nw = JSON.stringify(l); if (old === nw) return render(); undo = [...undo.slice(-19), old]; keepGrid(l); render(); }

/* ---------- tekenen ---------- */
const place = (q) => `--x:${q.x};--y:${q.y};--w:${q.w};--h:${q.h}`;
function homeGrid() {
  const l = gridNow(), ed = ui.grid, body = l.map((q) => {
    const h = inside(q); if (!h && !ed) return '';
    return `<div class="tile" data-k="b-${esc(q.k)}" data-t="${esc(q.k)}" style="${place(q)}" ${ed ? `tabindex="0" role="group" aria-label="${esc(tileName(q.k))}, kolom ${q.x + 1}, rij ${q.y + 1}, ${q.w} breed, ${q.h} hoog"` : ''}><div class="in0" ${ed ? 'inert' : ''}>${h || `<section class="card"><h2>${esc(tileName(q.k))}</h2><p class="mu">Niet beschikbaar</p></section>`}</div>${ed ? `<button class="weg" aria-label="${esc(tileName(q.k))} weghalen" ${act('tegelweg', q.k)}>${svg(XI.close, 16)}</button><span class="hoek" aria-hidden="true"></span>` : ''}</div>`;
  }).join('');
  const shownRows = l.filter((q) => ed || inside(q)), rows = shownRows.length ? Math.max(...shownRows.map((q) => q.y + q.h)) : 0;
  if (!rows && !ed) return `<section class="card"><h2>Je thuisscherm is leeg</h2><p class="mu">Zet er tegels op voor je lampen, het weer, je muziek en meer.</p><button class="pill main" ${act('grid')}>Tegels kiezen</button></section>`;
  return `<div class="grd" data-k="grd" style="--c:${COLS()};--rows:${rows + (ed ? 4 : 0)}">${body}</div>` + (ed ? '' : `<button class="pill ghost" style="align-self:center" ${act('grid')}>Tegels aanpassen</button>`);
}
const gridBar = () => `<div class="gtop" data-k="sc"><div class="gbar"><button class="pill main" ${act('grid')}>Klaar</button><button class="pill" ${act('sheet', 'tegel')}>+ Tegel</button><button class="pill" ${act('gridundo')} ${undo.length ? '' : 'disabled'}>Ongedaan</button><button class="pill" ${act('gridtidy')}>Aansluiten</button><button class="pill" ${act('gridreset')}>Standaard</button></div><p class="mu">${matchMedia('(pointer:coarse)').matches ? 'Houd een tegel even vast en sleep hem.' : 'Sleep een tegel naar zijn plek.'} Trek aan de hoek om hem groter of kleiner te maken.</p></div>`;
function gridFit() { const e = $('.grd'); if (e && e.clientWidth && Math.abs(e.clientWidth - gridW) > 1) { gridW = e.clientWidth; render(); } }
ACT.grid = () => { if (ui.tab !== 'thuis') { ui.tab = 'thuis'; ui.grid = false; } ui.grid = !ui.grid; ui.edit = false; undo = []; document.documentElement.classList.toggle('schik', ui.grid); render(); };
ACT.gridundo = () => { const o = undo.pop(); if (o) { keepGrid(JSON.parse(o)); render(); } };
ACT.gridtidy = () => changeGrid(tidy(gridNow()));
ACT.gridreset = () => { if (!confirm('De standaardindeling terugzetten? Losse tegels verdwijnen van dit scherm.')) return; const o = JSON.stringify(gridNow()); cfg.home = []; cfg.grid = { ...(cfg.grid || {}), [gkey()]: null }; save('cfg', cfg); undo.push(o); render(); };
ACT.tegelweg = (k) => changeGrid(gridNow().filter((q) => q.k !== k));
ACT.tegelbij = (k) => { const l = gridNow(), s = spec(k), p = free(l, s.w, s.h); ui.sheet = ''; changeGrid([...l, { k, ...p, w: s.w, h: s.h }]); if (!ui.grid) ACT.grid(); const e = document.querySelector(`[data-t="${CSS.escape(k)}"]`); if (e) e.scrollIntoView({ block: 'center' }); };
/* Thema's met een eigen blok zetten dat bovenaan. */
function gridBlock(k, want) {
  if (!cfg.grid) return; const g = { ...cfg.grid };
  for (const q of ['w', 's']) { if (!g[q]) continue; const has = g[q].some((x) => x.k === k), t = TILES[k]; if (want && !has) { const c = q === 'w' ? 12 : 4, h = q === 'w' ? t[2] : t[3]; g[q] = [{ k, x: 0, y: 0, w: q === 'w' ? t[1] : c, h }, ...g[q].map((x) => ({ ...x, y: x.y + h }))]; } if (!want && has) g[q] = tidy(g[q].filter((x) => x.k !== k)); }
  cfg.grid = g;
}
SHEETS.tegel = () => {
  const have = new Set(gridNow().map((q) => q.k)), b = (k, t) => `<button class="pill" ${act('tegelbij', k)}>${esc(t || tileName(k))}</button>`, group = (t, l) => { const m = l.filter(([k]) => !have.has(k)); return m.length ? `<div class="field">${t}<div class="wrap">${m.map(([k, n]) => b(k, n)).join('')}</div></div>` : ''; };
  const meet = [...ids('sensor').filter((i) => live(i) && ['temperature', 'humidity', 'power', 'energy', 'battery', 'carbon_dioxide', 'pm25', 'illuminance', 'monetary', 'gas', 'water'].includes(at(i).device_class)), ...ids('binary_sensor').filter((i) => ['door', 'window', 'opening', 'garage_door', 'motion', 'occupancy', 'moisture', 'smoke'].includes(at(i).device_class))].slice(0, 80);
  return top2('Tegel toevoegen') + (group('Blokken', Object.keys(TILES).filter((k) => TILES[k][6](300, 300)).map((k) => [k])) + group('Camera’s', cams().map((i) => ['cam:' + i])) + group('Kamers', rooms().filter((r) => r.lights.length).map((r) => ['kamer:' + r.id])) + group('Scènes en opdrachten', [...cfg.scenes.map((q) => ['scene:' + q.n]), ...Object.keys(RUN).filter((n) => (n !== 'Gamen' || getXbox()) && (n !== 'Film' || getTv())).map((n) => ['doe:' + n]), ['doe:weg']]) + group('Apps op de tv', tvApps().map((n) => ['app:' + n])) + group('Lampen', lights().map((i) => ['lamp:' + i])) + group('Stekkers en schakelaars', ids('switch').filter((i) => plat(i) !== 'home_connect' && !(E[i] && E[i].entity_category)).map((i) => ['lamp:' + i])) + group('Metingen', meet.map((i) => ['meet:' + i])) || '<p class="mu">Alles staat al op je thuisscherm.</p>');
};

/* ---------- slepen en schalen ---------- */
let G = null, press = null, swallow = 0;
const tileOf = (e) => e.target.closest && e.target.closest('.grd .tile');
function grab(tile, e, size) {
  const base = gridNow(), q = base.find((x) => x.k === tile.dataset.t), m = $('main'); if (!q) return; const r = tile.getBoundingClientRect();
  G = { id: e.pointerId, tile, base, q, size, list: base, m, px: e.clientX, py: e.clientY, ox: e.clientX - r.left, oy: e.clientY - r.top, rw: r.right - e.clientX, rh: r.bottom - e.clientY, r };
  ui.drag = true; tile.classList.add('los'); const g = tile.parentNode, s = document.createElement('div'); s.className = 'schim'; s.style.cssText = place(q); g.appendChild(s); G.ghost = s;
  (function edge() { if (!G) return; const b = m.getBoundingClientRect(), d = !G.moved ? 0 : G.py < b.top + 70 && G.py < e.clientY - 15 ? -1 : G.py > b.bottom - 70 && G.py > e.clientY + 15 ? 1 : 0; if (d) { m.scrollTop += d * 6; moveTo(); } G.raf = requestAnimationFrame(edge); })();
}
function moveTo() {
  const { tile, q, base, size } = G, g = tile.parentNode, b = g.getBoundingClientRect(), c = COLS(), cw = (b.width + GAP) / c, rh = ROW + GAP, s = spec(q.k); let n;
  if (size) {
    const w = Math.max(40, G.px + G.rw - b.left - q.x * cw), h = Math.max(40, G.py + G.rh - b.top - q.y * rh);
    n = { ...q, w: Math.max(s.mw, Math.min(c - q.x, Math.round((w + GAP) / cw))), h: Math.max(s.mh, Math.min(14, Math.round((h + GAP) / rh))) }; tile.style.width = Math.min(w, b.width - q.x * cw) + 'px'; tile.style.height = h + 'px';
  } else {
    const x = G.px - G.ox - b.left, y = G.py - G.oy - b.top; n = { ...q, x: Math.max(0, Math.min(c - q.w, Math.round(x / cw))), y: Math.max(0, Math.round(y / rh)) };
    tile.style.left = x + 'px'; tile.style.top = y + 'px';
  }
  const key = [n.x, n.y, n.w, n.h].join(); if (key === G.key) return; G.key = key; G.list = settle(base, n); G.ghost.style.cssText = place(n); g.style.setProperty('--rows', Math.max(...G.list.map((x) => x.y + x.h)) + 4);
  for (const x of G.list) if (x.k !== q.k) { const e = g.querySelector(`[data-t="${CSS.escape(x.k)}"]`); if (e) { e.style.setProperty('--x', x.x); e.style.setProperty('--y', x.y); } }
}
function letGo(keep) {
  if (!G) return; const { tile, ghost, list, base, raf, moved } = G; cancelAnimationFrame(raf); G = null; ghost.remove(); tile.classList.remove('los'); tile.removeAttribute('style'); ui.drag = false; swallow = Date.now() + 350;
  if (keep && moved) changeGrid(list); else render();
}
document.addEventListener('pointerdown', (e) => {
  if (e.button || G || ui.tab !== 'thuis' || ui.sheet) return; const t = tileOf(e); if (!t || e.target.closest('.weg') || (!ui.grid && e.target.closest('input,select,[data-h]'))) return;
  if (ui.grid && e.target.closest('.hoek')) { grab(t, e, true); return e.preventDefault(); }
  if (ui.grid && e.pointerType === 'mouse') { grab(t, e, false); return; }
  press = { x: e.clientX, y: e.clientY, t: setTimeout(() => { press = null; if (!ui.grid) { ACT.grid(); swallow = Date.now() + 1500; } const n = document.querySelector(`[data-t="${CSS.escape(t.dataset.t)}"]`); if (n) grab(n, e, false); }, ui.grid ? 170 : 550) };
});
document.addEventListener('pointermove', (e) => {
  if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 9) { clearTimeout(press.t); press = null; }
  if (G && e.pointerId === G.id) { if (!G.moved && Math.hypot(e.clientX - G.px, e.clientY - G.py) < 5) return; G.moved = true; G.px = e.clientX; G.py = e.clientY; moveTo(); }
});
document.addEventListener('pointerup', () => { if (press) { clearTimeout(press.t); press = null; } letGo(true); });
document.addEventListener('pointercancel', () => { if (press) { clearTimeout(press.t); press = null; } letGo(false); });
document.addEventListener('touchmove', (e) => { if (G && e.cancelable) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', (e) => { if (tileOf(e)) e.preventDefault(); });
document.addEventListener('click', (e) => { if (Date.now() < swallow && !e.target.closest('.gbar,.weg,.sheet')) { e.stopPropagation(); e.preventDefault(); swallow = 0; } }, true);
/* Met een toetsenbord: pijlen verplaatsen, shift en pijlen schalen, Delete haalt weg. */
document.addEventListener('keydown', (e) => {
  const t = ui.grid && document.activeElement && document.activeElement.closest('.tile'), d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!t) return; const k = t.dataset.t, q = gridNow().find((x) => x.k === k), s = spec(k);
  if (e.key === 'Delete') return ACT.tegelweg(k); if (!d || !q) return; e.preventDefault();
  changeGrid(settle(gridNow(), e.shiftKey ? { ...q, w: Math.max(s.mw, Math.min(COLS() - q.x, q.w + d[0])), h: Math.max(s.mh, q.h + d[1]) } : { ...q, x: Math.max(0, Math.min(COLS() - q.w, q.x + d[0])), y: Math.max(0, q.y + d[1]) }));
});
