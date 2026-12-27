'use strict';
/* Boodschappenlijst, Welterusten met slaaptimer en de indeling van het thuisscherm. */

/* ---------- boodschappenlijst: de takenlijsten van Home Assistant ---------- */
const getList = () => (S[cfg.list] ? cfg.list : ids('todo').find((i) => plat(i) === 'shopping_list') || ids('todo').find((i) => /boodschap|shopping|grocer/i.test(i + name(i))) || ids('todo')[0] || '');
const listName = (i) => (plat(i) === 'shopping_list' ? 'Boodschappen' : name(i));
let listOn = '';
function followList() {
  const i = getList(); if (!online || !i || listOn === i) return; listOn = i; ui.items = null;
  const id = seq; subs[id] = (e) => { if (listOn === i) { ui.items = e.items || []; soon(); } };
  call('todo/item/subscribe', { entity_id: i }).catch(() => { if (listOn === i) listOn = ''; });
}
const todoCall = (service, data) => call('call_service', { domain: 'todo', service, service_data: data, target: { entity_id: getList() } });
const openItems = () => (ui.items || []).filter((x) => x.status !== 'completed');
async function addItems(l) { for (const t of l.map((x) => x.trim().slice(0, 120)).filter(Boolean)) { try { await todoCall('add_item', { item: t[0].toUpperCase() + t.slice(1) }); } catch (e) { toast('Toevoegen lukt niet. ' + e.message); return false; } } return true; }
ACT.tick = (u) => { const x = (ui.items || []).find((q) => q.uid === u); if (!x) return; const old = x.status, st = old === 'completed' ? 'needs_action' : 'completed'; x.status = st; render(); todoCall('update_item', { item: u, status: st }).catch((e) => { x.status = old; render(); toast('Bijwerken lukt niet. ' + e.message); }); };
ACT.cleared = () => { const l = (ui.items || []).filter((x) => x.status === 'completed').map((x) => x.uid); if (l.length) todoCall('remove_item', { item: l }).catch((e) => toast('Wissen lukt niet. ' + e.message)); };
ACT.listpick = (i) => { setCfg('list', i); followList(); render(); };
ACT.makelist = async () => {
  if (ui.making) return; ui.making = true; render();
  try {
    let r = await rest('POST', '/api/config/config_entries/flow', { handler: 'shopping_list' }); if (typeof r === 'string') r = JSON.parse(r);
    if (r && r.type === 'form') await rest('POST', '/api/config/config_entries/flow/' + r.flow_id, {});
    for (let n = 0; n < 20 && !getList(); n++) await nap(400);
    if (getList()) { followList(); toast('Je boodschappenlijst is klaar'); } else toast('De lijst is nog niet zichtbaar. Kijk of hij in Home Assistant is uitgeschakeld.');
  } catch (e) { toast(e.message); }
  ui.making = false; render();
};
const listItem = (x) => { const d = x.status === 'completed'; return `<button class="li ${d ? 'done' : ''}" data-k="li-${esc(x.uid)}" role="checkbox" aria-checked="${d}" ${act('tick', x.uid)}><i>${d ? svg('M5 12l5 5 9-10', 16) : ''}</i><span>${esc(x.summary)}</span></button>`; };
const makeList = () => (ui.admin === false ? '<p class="mu">Vraag de beheerder om in Home Assistant de integratie Boodschappenlijst toe te voegen.</p>' : `<button class="pill main" ${act('makelist')} ${ui.making ? 'disabled' : ''}>${ui.making ? 'Bezig' : 'Maak een boodschappenlijst'}</button>`);
function listCard() {
  const i = getList(); if (!i) return `<section class="card"><div><h2>Boodschappen</h2><p class="mu">Op al je toestellen dezelfde lijst</p></div>${makeList()}</section>`;
  const l = openItems(), n = l.length > 4 ? 3 : 4;
  return `<section class="card" style="gap:8px"><button class="sb" style="text-align:left;min-height:28px" ${act('tab', 'lijst')}><h2>${esc(listName(i))}</h2><span class="mu">${l.length > n ? '+ ' + (l.length - n) + ' meer' : 'Bekijk'}</span></button>${l.length ? `<div>${l.slice(0, n).map(listItem).join('')}</div>` : `<p class="mu">${ui.items ? 'De lijst is leeg' : 'Laden'}</p>`}</section>`;
}
PAGES.lijst = () => {
  const i = getList(), all = ids('todo'), l = openItems(), d = (ui.items || []).filter((x) => x.status === 'completed');
  if (!i) return back('thuis', 'Thuis') + head('Boodschappen') + `<section class="card"><p>De lijst staat in Home Assistant en loopt gelijk op je tablet en telefoon.</p>${makeList()}</section>`;
  return back('thuis', 'Thuis') + head(listName(i)) + (all.length > 1 ? `<div class="row">${all.map((q) => pill(listName(q), q === i, 'listpick', q)).join('')}</div>` : '')
    + `<form class="sb" data-f="lijst"><label class="field" style="flex:1"><input id="l-in" aria-label="Toevoegen" maxlength="200" autocomplete="off" placeholder="Bijvoorbeeld melk, brood"></label><button class="pill main" type="submit">Voeg toe</button></form>`
    + `<section class="card ls" style="gap:0;padding-block:8px">${l.length ? l.map(listItem).join('') : `<p class="mu" style="padding:12px 0">${ui.items ? 'De lijst is leeg' : 'Laden'}</p>`}</section>`
    + (d.length ? `<section class="card ls" style="gap:0;padding-block:12px 8px"><div class="sb"><h2>Afgevinkt</h2><button class="pill" ${act('cleared')}>Wis afgevinkte</button></div>${d.slice(0, 30).map(listItem).join('')}</section>` : '');
};
document.addEventListener('submit', async (e) => { if (e.target.dataset.f !== 'lijst') return; const i = $('#l-in'), v = i.value; if (!v.trim()) return; i.value = ''; if (!(await addItems(v.split(','))) && !i.value) i.value = v; });

/* ---------- opdrachten die in Home Assistant doorlopen als de app dicht is ---------- */
const autoOf = (id) => Object.keys(S).find((i) => dom(i) === 'automation' && at(i).id === id);
async function runInHA(id, alias, actions) {
  await autoApi('POST', id, { alias, description: 'Gemaakt met de app Thuis', mode: 'restart', triggers: [{ trigger: 'event', event_type: 'thuis_start', event_data: { id } }], conditions: [], actions });
  for (let n = 0; n < 20 && !(autoOf(id) && name(autoOf(id)) === alias); n++) await nap(250);
  const a = autoOf(id); if (a && !on(a)) { await svc('automation', 'turn_on', a); await nap(300); }
  await nap(300); await call('fire_event', { event_type: 'thuis_start', event_data: { id } });
}

/* ---------- slaaptimer: zachter in stappen, dan pauze, daarna het oude volume terug ---------- */
const SLEEP = 'thuis_slaaptimer';
const sleepSteps = (s, m) => {
  const go = (action, data) => ({ action: 'media_player.' + action, target: { entity_id: s }, ...(data ? { data } : {}), continue_on_error: true });
  return [{ delay: { minutes: m } }, { condition: 'state', entity_id: s, state: 'playing' }, { variables: { vol: `{{ state_attr('${s}', 'volume_level') | float(0.3) }}` } },
    { repeat: { count: 6, sequence: [go('volume_set', { volume_level: '{{ [vol * (1 - repeat.index / 7), 0.01] | max | round(2) }}' }), { delay: { seconds: 8 } }] } }, go('media_pause'), { delay: { seconds: 2 } }, go('volume_set', { volume_level: '{{ vol }}' })];
};
async function sleepMusic(m) {
  const s = getSpot(); if (!s || S[s].state !== 'playing') return toast('Er speelt nu geen muziek');
  try { await runInHA(SLEEP, 'Slaaptimer muziek, ' + m + ' min', sleepSteps(s, m)); toast('Muziek stopt over ' + mins(m)); } catch (e) { toast('Slaaptimer lukt niet. ' + e.message); }
}
function sleepEnd() { const a = autoOf(SLEEP); if (!a || !(at(a).current > 0) || !at(a).last_triggered) return null; const m = +(name(a).match(/(\d+) min/) || [])[1]; return m ? new Date(+new Date(at(a).last_triggered) + m * 60000) : null; }
ACT.sleep = (m) => { closeSheet(); sleepMusic(+m); };
ACT.sleepstop = async () => { try { await autoApi('DELETE', SLEEP); toast('Slaaptimer gestopt'); } catch (e) { toast(e.message); } closeSheet(); };
SHEETS.slaap = () => { const e = sleepEnd(); return top2('Slaaptimer') + (e ? `<div class="tm"><span>De muziek stopt om ${clock(e)}</span><button class="pill" ${act('sleepstop')}>Annuleer</button></div>` : '') + `<div class="keys">${[10, 15, 20, 30, 45, 60, 90, 120].map((m) => `<button ${act('sleep', m)}>${m} min</button>`).join('')}</div><p class="mu">De muziek gaat in de laatste minuut zachter en stopt dan. Dit loopt door als je de app sluit.</p>`; };
const sleepPill = () => { const s = getSpot(), e = sleepEnd(); return s && (S[s].state === 'playing' || e) && ui.admin !== false ? pill(e ? 'Muziek stopt om ' + clock(e) : 'Slaaptimer', !!e, 'sheet', 'slaap') : ''; };

/* ---------- Welterusten ---------- */
const bedroom = () => { const a = getAct('Welterusten'), l = rooms().filter((r) => r.lights.length); return l.find((r) => r.id === a.room) || l.find((r) => /slaap|bed/i.test(r.name)); };
async function goodnight() {
  const a = getAct('Welterusten'), r = a.light === 'lamp' ? bedroom() : null, keep = r ? r.lights.filter(live) : [], s = getSpot(), c = coffee(), cl = getClimate(), o = openings();
  const rest = lights().filter((i) => on(i) && !keep.includes(i)); if (cfg.sync.on) setSync('on', false);
  if (rest.length) svc('light', 'turn_off', rest);
  for (const i of [getTv(), getXbox()]) if (i && playerOn(i)) svc('media_player', 'turn_off', i);
  if (c && c.power && on(c.power)) svc('switch', 'turn_off', c.power);
  if (+a.temp && cl && live(cl) && at(cl).temperature > +a.temp) svc('climate', 'set_temperature', cl, { temperature: +a.temp });
  toast(o.length ? 'Let op, nog open: ' + o.map(name).join(', ') : 'Slaap lekker!');
  if (s && S[s].state === 'playing') { if (+a.mus && ui.admin !== false) { try { await runInHA(SLEEP, 'Slaaptimer muziek, ' + +a.mus + ' min', sleepSteps(s, +a.mus)); } catch (e) { toast('Slaaptimer lukt niet. ' + e.message); } } else svc('media_player', 'media_pause', s); }
  if (!keep.length) return;
  if (ui.admin === false) return svc('light', 'turn_off', keep.filter(on));
  try { await runInHA('thuis_welterusten', 'Welterusten', [{ delay: { minutes: +a.after } }, { action: 'light.turn_off', target: { entity_id: keep }, data: { transition: 20 } }]); for (const [l, d] of lampOn(keep, a.bri, 'Warm')) svc('light', 'turn_on', l, d); }
  catch (e) { svc('light', 'turn_off', keep.filter(on)); toast('De lamp kan niet nog even aan blijven. ' + e.message); }
}
function nightCard() {
  const n = 'Welterusten', a = getAct(n), r = rooms().filter((q) => q.lights.length), b = bedroom(), cl = getClimate(), o = (v, l, x) => `<option value="${esc(v)}" ${String(v) === String(x) ? 'selected' : ''}>${esc(l)}</option>`, f = (l, k, h) => `<label class="field">${l}<select id="a-${n}-${k}" data-c="act" data-v="${n}|${k}">${h}</select></label>`;
  return `<section class="card"><div><h2>${n}</h2><p class="mu">Zet alles uit en waarschuwt als er nog een deur of raam open is.</p></div>${f('Lamp in de slaapkamer', 'light', o('lamp', 'Nog even aan', a.light) + o('niet', 'Meteen uit', a.light))}${a.light === 'lamp' ? f('Kamer', 'room', o('', 'Automatisch: ' + (b && !a.room ? b.name : 'geen slaapkamer gevonden'), a.room) + r.map((q) => o(q.id, q.name, a.room)).join('')) + `<label class="field">Helderheid<span class="sb"><input type="range" min="1" max="100" value="${a.bri}" data-r="act" data-v="${n}|bri"><span class="val">${a.bri}%</span></span></label>` + f('Lamp uit na', 'after', [5, 10, 15, 20, 30, 45].map((v) => o(v, mins(v), a.after)).join('')) : ''}${getSpot() ? f('Muziek', 'mus', o(0, 'Meteen stoppen', a.mus) + [15, 30, 45, 60].map((v) => o(v, 'Langzaam uit na ' + mins(v), a.mus)).join('')) : ''}${cl ? f('Verwarming', 'temp', o(0, 'Laat staan', a.temp) + [14, 15, 16, 17, 18, 19].map((v) => o(v, 'Zet op ' + v + '°', a.temp)).join('')) : ''}<button class="pill" ${act('run', n)}>Nu proberen</button></section>`;
}

/* ---------- indeling van het thuisscherm, per toestel ---------- */
function powerCard() {
  const h = new Date().getHours(), w = powerNow(meters()), st = ui.stats; if (w == null && !st.impH) return priceCard();
  const spark = st.impH ? st.impH.slice(Math.max(0, h - 11), Math.max(12, h + 1)) : null, top = spark ? Math.max(0.05, ...spark) : 1;
  return `<button class="card" style="text-align:left;justify-content:space-between" ${act('tab', 'energie')}><span class="sb"><h2>Stroom</h2><span class="mu">${st.impH ? nl(sum(st.impH)) + ' kWh vandaag' : ''}</span></span><span class="sb" style="align-items:flex-end"><span class="big">${w != null ? w.toLocaleString('nl-NL') + ' W' : '–'}</span>${spark ? `<span class="spark">${spark.map((v) => `<i style="height:${Math.max(3, (100 * v) / top)}%"></i>`).join('')}</span>` : ''}</span></button>`;
}
function roomsCard() { const l = rooms().filter((r) => r.lights.length); return l.length ? `<section class="card" style="gap:0;padding-block:12px"><h2 style="padding:8px 0">Lampen</h2>${l.map((r) => { const n = r.lights.filter(on).length; return `<div class="sb"><span>${esc(r.name)} <span class="mu">${n ? n + ' aan' : ''}</span></span>${sw(n, 'room', r.id, r.name + ' aan of uit')}</div>`; }).join('')}</section>` : ''; }
/* naam, breedte in zesden, standaard aan, inhoud */
const BLOCKS = {
  weer: ['Weer', 4, 1, (o) => { const w = getWeather(); return w ? todayCard(w, o.includes('agenda')) : ''; }],
  agenda: ['Agenda', 2, 1, (o) => (o.includes('weer') && getWeather() ? '' : todayCard(null, true))],
  muziek: ['Muziek', 2, 1, () => { const s = getSpot(); return s ? musicSmall(s) : ''; }],
  lijst: ['Boodschappen', 2, 1, () => listCard()],
  stroom: ['Stroom', 2, 1, () => powerCard()],
  koffie: ['Koffie', 2, 1, () => { const c = coffee(); return c ? coffeeCard(c) : ''; }],
  warm: ['Verwarming', 2, 1, () => { const c = getClimate(); return c ? climateCard(c) : ''; }],
  robot: ['Robotstofzuiger', 2, 1, () => vacCard()],
  lampen: ['Lampen per kamer', 2, 0, () => roomsCard()],
  tv: ['Televisie', 2, 0, () => { const t = getTv(); return t ? tvCard(t) : ''; }],
  xbox: ['Xbox', 4, 0, () => { const x = getXbox(); return x ? hero(x) : ''; }],
  ruimte: ['Ruimte met lamp', 2, 0, () => lampBlock()],
  klok: ['Grote klok', 2, 0, () => clockBlock()]
};
const layout = () => { const l = (cfg.home || []).filter((q) => BLOCKS[q.k]); return [...l, ...Object.keys(BLOCKS).filter((k) => !l.some((q) => q.k === k)).map((k) => ({ k, on: !!BLOCKS[k][2] }))]; };
/* Vult rijen van zes en rekt de laatste blokken op, zodat er geen gaten vallen. */
function packRows(l) {
  const rows = []; let r = [], n = 0;
  for (const q of l) { if (n + q.n > 6) { rows.push(r); r = []; n = 0; } r.push(q); n += q.n; }
  if (r.length) { const p = rows[rows.length - 1]; if (r.length === 1 && r[0].n === 2 && p && p.length === 3) r.unshift(p.pop()); rows.push(r); }
  for (const q of rows) { const t = q.reduce((a, b) => a + b.n, 0); if (t < 6) { if (q.length === 1) q[0].n = 6; else for (const b of q) b.n = 6 / q.length; } }
  return rows.flat();
}
function homeGrid() {
  const y = layout().filter((q) => q.on), o = y.map((q) => q.k), l = packRows(y.map(({ k, n }) => ({ k, n: n || BLOCKS[k][1], h: BLOCKS[k][3](o) })).filter((q) => q.h));
  if (!l.length) return `<section class="card"><h2>Je thuisscherm is leeg</h2><p class="mu">Kies welke blokken je wilt zien. Apparaten koppel je in Home Assistant.</p><button class="pill main" ${act('tab', 'indeling')}>Thuisscherm indelen</button></section>`;
  return `<div class="six">${l.map((q) => `<div data-k="b-${q.k}" style="--n:${q.n};display:grid">${q.h}</div>`).join('')}</div>`;
}
const saveHome = (l) => { cfg.home = l; save('cfg', cfg); render(); };
ACT.blokaan = (k) => saveHome(layout().map((q) => (q.k === k ? { ...q, on: !q.on } : q)));
ACT.blok = (v) => { const [k, d] = split(v), l = layout(), i = l.findIndex((q) => q.k === k), j = i + +d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; saveHome(l); };
const WIDTH = { 2: 'Smal', 3: 'Half', 4: 'Breed', 6: 'Vol' };
ACT.blokn = (k) => saveHome(layout().map((q) => (q.k === k ? { ...q, n: { 2: 3, 3: 4, 4: 6, 6: 2 }[q.n || BLOCKS[k][1]] } : q)));
ACT.blokreset = () => saveHome([]);
PAGES.indeling = () => { const l = layout(); return back('meer', 'Instellingen') + head('Thuisscherm indelen') + `<section class="card" style="gap:0;padding-block:8px">${l.map((q, i) => { const n = BLOCKS[q.k][0]; return `<div class="ord" data-k="o-${q.k}"><b>${n}</b><button class="pill only-wide" aria-label="${n}, breedte ${WIDTH[q.n || BLOCKS[q.k][1]]}" ${act('blokn', q.k)}>${WIDTH[q.n || BLOCKS[q.k][1]]}</button><button class="rnd" aria-label="${n} omhoog" ${act('blok', q.k + '|-1')} ${i ? '' : 'disabled'}>${svg(XI.up, 20)}</button><button class="rnd" aria-label="${n} omlaag" ${act('blok', q.k + '|1')} ${i < l.length - 1 ? '' : 'disabled'}>${svg(XI.down, 20)}</button>${sw(q.on, 'blokaan', q.k, n + ' tonen')}</div>`; }).join('')}</section><p class="mu">Dit geldt alleen voor dit toestel, dus je tablet en telefoon mogen verschillen. Staan weer en agenda allebei aan, dan delen ze één blok. Blokken rekken mee als er in een rij ruimte over is.</p><button class="pill" ${act('blokreset')}>Zet de standaard terug</button>`; };
