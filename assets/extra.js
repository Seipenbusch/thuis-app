'use strict';
/* Extra's: rustscherm, afstandsbediening, timers, agenda, stroomprijzen, meldingen, deurbel en spraak. */
const XI = {
  mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4', timer: 'M12 7a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 11v3M10 3h4', close: 'M6 6l12 12M18 6L6 18',
  up: 'M6 14l6-6 6 6', down: 'M6 10l6 6 6-6', left: 'M14 6l-6 6 6 6', right: 'M10 6l6 6-6 6', power: 'M12 4v8M7.500 7a7 7 0 1 0 9 0', home: P.thuis, back: 'M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10'
};
const fetchData = async (domain, service, data, ids) => (await call('call_service', { domain, service, service_data: data, ...(ids ? { target: { entity_id: ids } } : {}), return_response: true })).response;

/* ---------- na elke nieuwe verbinding ---------- */
function beginExtra() {
  ui.notes = {};
  subs[seq] = (e) => { const had = Object.keys(ui.notes).length; if (e.type === 'current') ui.notes = { ...e.notifications }; else if (e.type === 'removed') for (const k in e.notifications) delete ui.notes[k]; else { Object.assign(ui.notes, e.notifications); if (e.type === 'added') { beep(2); if (Object.keys(ui.notes).length > had) restOff(); } } soon(); };
  call('persistent_notification/subscribe').catch(() => {});
  call('get_services').then((s) => { ui.svcs = s; }, () => {});
  loadPrices(true);
  loadAgenda(true);
  ui.items = null; listOn = '';
}
setInterval(() => { if (online && !document.hidden) { loadAgenda(); loadPrices(); } }, 60000);

/* ---------- meldingen uit Home Assistant ---------- */
const plain = (t) => String(t || '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`#]/g, '');
function notes() {
  const l = Object.entries(ui.notes || {}).filter(([k]) => k.startsWith('thuis_') || ui.tab === 'meer').slice(0, 5);
  return l.map(([k, n]) => `<div class="banner ${k.startsWith('thuis_') ? '' : 'soft'}"><span>${n.title && n.title !== n.message ? `<b>${esc(plain(n.title))}</b><br>` : ''}${esc(plain(n.message)).slice(0, 400)}</span><button class="pill" ${act('notedel', k)}>Oké</button></div>`).join('');
}
ACT.notedel = (k) => { delete ui.notes[k]; call('call_service', { domain: 'persistent_notification', service: 'dismiss', service_data: { notification_id: k } }).catch(() => {}); render(); };
function noteActions(m, l) {
  const msg = m.msg.replace(/[{}%]/g, ''), out = [{ action: 'persistent_notification.create', data: { title: m.n, message: msg, notification_id: 'thuis_' + (m.id || 'melding').replace('thuis_', '') } }];
  for (const s of Object.keys((ui.svcs && ui.svcs.notify) || {}).filter((x) => x.startsWith('mobile_app_'))) out.push({ action: 'notify.' + s, data: { title: m.n, message: msg }, continue_on_error: true });
  const f = l.filter((i) => at(i).supported_features & 8); if (m.flash && f.length) out.push({ action: 'light.turn_on', target: { entity_id: f }, data: { flash: 'long' }, continue_on_error: true });
  return out;
}

/* ---------- panelen ---------- */
const closeSheet = () => { ui.sheet = ''; clearTimeout(bellT); render(); };
ACT.sheet = (v) => { ui.sheet = v; if (v === 'praat') ui.said = null; render(); };
ACT.close = closeSheet;
document.addEventListener('click', (e) => { if (e.target.classList.contains('scrim')) closeSheet(); });
const top2 = (t) => `<div class="sb"><h2 style="font-size:22px">${esc(t)}</h2><button class="rnd" style="display:grid;place-items:center" aria-label="Sluiten" ${act('close')}>${svg(XI.close, 20)}</button></div>`;
const sheet = () => (ui.sheet && SHEETS[ui.sheet] ? `<div class="scrim" data-k="sheet-${ui.sheet}"><div class="sheet" role="dialog" aria-modal="true">${SHEETS[ui.sheet]()}</div></div>` : '');
const key = (k, l, c = '', h = false) => `<button class="${c}" aria-label="${esc(l)}" ${h ? `data-h="${k}"` : act('key', k)}>`;
const SHEETS = {
  remote() {
    const t = getTv(); if (!t) return top2('Afstandsbediening');
    const arrow = (k, l, i) => key('KEY_' + k, l, '', true) + svg(i, 28) + '</button>', b = (k, l) => key('KEY_' + k, l) + l + '</button>';
    return top2('Afstandsbediening') + `<div class="pad"><button aria-label="Tv aan of uit" ${act('power', t)}>${svg(XI.power, 26)}</button>${arrow('UP', 'Omhoog', XI.up)}${key('KEY_HOME', 'Home')}${svg(XI.home, 26)}</button>${arrow('LEFT', 'Links', XI.left)}${key('KEY_ENTER', 'OK', 'ok')}OK</button>${arrow('RIGHT', 'Rechts', XI.right)}${key('KEY_RETURN', 'Terug')}${svg(XI.back, 26)}</button>${arrow('DOWN', 'Omlaag', XI.down)}${key('KEY_SOURCE', 'Bron')}Bron</button></div>${volRow(t, 'vol3')}<div class="keys">${b('CHUP', 'Zender +')}${b('CHDOWN', 'Zender −')}${b('PLAY', 'Speel')}${b('PAUSE', 'Pauze')}${b('MENU', 'Menu')}${b('GUIDE', 'Gids')}${b('INFO', 'Info')}${b('EXIT', 'Sluit')}</div>`;
  },
  timer() {
    return top2('Timer') + (timers.length ? timerRow() : '') + `<div class="keys">${[1, 3, 5, 8, 10, 15, 30, 60].map((m) => `<button ${act('timernew', m)}>${m} min</button>`).join('')}</div><form class="sb" data-f="timer"><label class="field" style="flex:1">Zelf kiezen, in minuten<input id="t-min" inputmode="decimal" autocomplete="off" placeholder="12"></label><label class="field" style="flex:2">Naam (optioneel)<input id="t-name" maxlength="24" autocomplete="off" placeholder="Pasta"></label></form><button class="pill main" ${act('timerown')}>Start</button><label class="field">Lampen laten knipperen<select id="c-tflash" data-c="cfg" data-v="tflash"><option value="">Nee</option>${rooms().filter((q) => q.lights.length).map((q) => `<option value="${esc(q.id)}" ${cfg.tflash === q.id ? 'selected' : ''}>${esc(q.name)}</option>`).join('')}</select></label><p class="mu">Een timer gaat alleen af als de app open is op dit toestel.</p>`;
  },
  praat() {
    const s = ui.said, ex = ['Maak het gezellig in de ' + ((mainRoom() && mainRoom().name) || 'woonkamer').toLowerCase(), 'Timer 10 minuten', 'Alle lampen uit'];
    return top2('Wat zal ik doen?') + (s ? `<div class="say"><p class="mu">${esc(s.q)}</p><p style="font-size:17px;font-weight:500">${esc(s.a)}</p></div>` : '') + `<form class="sb" data-f="praat"><label class="field" style="flex:1"><input id="p-in" aria-label="Opdracht" autocomplete="off" placeholder="Typ een opdracht"></label><button class="pill main" type="submit">Doe maar</button></form>${N && N.listen ? `<button class="pill" style="height:64px;display:flex;align-items:center;justify-content:center;gap:10px" ${act('listen')}>${svg(XI.mic, 24)}Inspreken</button>` : ''}<div class="wrap">${ex.map((x) => pill(x, 0, 'say', x)).join('')}</div>`;
  },
  bel() {
    const c = getCam(), a = at(c), k = a.access_token;
    return top2('Er wordt aangebeld') + (c && live(c) && k ? `<div class="bel"><img alt="Beeld van de deurbel" src="${esc(url + '/api/camera_proxy_stream/' + c + '?token=' + k)}"></div>` : c ? '<p class="mu">Het camerabeeld is niet bereikbaar.</p>' : '');
  }
};
ACT.key = (k) => sendKeys([k]);

/* ---------- geluid ---------- */
let audio = null;
function beep(n = 3) {
  try {
    audio = audio || new AudioContext(); audio.resume();
    for (let i = 0; i < n; i++) { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.32; o.frequency.value = i % 2 ? 1046 : 880; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.28); }
  } catch {}
}

/* ---------- timers ---------- */
let timers = load('timers', []).filter((t) => t.end > Date.now() - 600000);
const left = (t) => { const s = Math.max(0, Math.ceil((t.end - Date.now()) / 1000)); return (s >= 3600 ? Math.floor(s / 3600) + ':' + pad(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + pad(s % 60); };
function addTimer(min, n) { min = Number(String(min).replace(',', '.')); if (!(min > 0 && min <= 1440)) { toast('Vul een tijd in minuten in'); return false; } timers.push({ id: Date.now().toString(36), n: n || '', min, end: Date.now() + min * 60000 }); save('timers', timers); if (!audio) beep(0); render(); return true; }
const timerRow = () => (timers.length ? `<div class="col" style="gap:8px">${timers.map((t) => { const d = t.end <= Date.now(); return `<div class="tm ${d ? 'ring' : ''}"><b data-end="${t.id}">${left(t)}</b><span>${esc(t.n || (d ? 'Timer is klaar' : 'Timer van ' + mins(t.min)))}</span><button class="pill" ${act('timerdel', t.id)}>${d ? 'Stop' : 'Annuleer'}</button></div>`; }).join('')}</div>` : '');
ACT.timernew = (m) => { if (addTimer(m, ($('#t-name') || {}).value)) closeSheet(); };
ACT.timerown = () => { if (addTimer($('#t-min').value, $('#t-name').value.trim())) closeSheet(); };
ACT.timerdel = (id) => { timers = timers.filter((t) => t.id !== id); save('timers', timers); render(); };
let ringT = 0;
setInterval(() => {
  for (const e of document.querySelectorAll('[data-end]')) { const t = timers.find((x) => x.id === e.dataset.end); if (t) e.textContent = left(t); }
  const d = timers.filter((t) => t.end <= Date.now()); if (!d.length) return;
  const fresh = d.filter((t) => !t.rung);
  if (fresh.length) { fresh.forEach((t) => { t.rung = 1; }); save('timers', timers); restOff(); render(); const r = rooms().find((q) => q.id === cfg.tflash), f = r ? r.lights.filter((i) => live(i) && at(i).supported_features & 8) : []; svc('light', 'turn_on', f, { flash: 'long' }); }
  if (Date.now() - ringT > 2500 && d.some((t) => Date.now() - t.end < 300000)) { ringT = Date.now(); beep(4); }
}, 500);

/* ---------- agenda ---------- */
let agendaT = 0;
const cals = () => (cfg.cal === '-' ? [] : S[cfg.cal] ? [cfg.cal] : ids('calendar').filter(live));
async function loadAgenda(force) {
  const l = cals(); if (!l.length) { ui.events = null; return; } if (!force && Date.now() - agendaT < 600000) return; agendaT = Date.now();
  try {
    const z = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
    const res = await fetchData('calendar', 'get_events', { start_date_time: z(day0()), end_date_time: z(day0(-7)) }, l), out = [];
    for (const i in res) for (const e of res[i].events || []) { const all = !/T/.test(e.start), p = (v) => (all ? new Date(v + 'T00:00:00') : new Date(v)); out.push({ t: e.summary || 'Afspraak', where: e.location || '', all, s: p(e.start), e: p(e.end) }); }
    ui.events = out.sort((a, b) => a.s - b.s || b.all - a.all); render();
  } catch { agendaT = 0; }
}
const eventsOn = (d) => (ui.events || []).filter((e) => { const n = new Date(d); n.setDate(n.getDate() + 1); return e.s < n && (e.e > d || (e.s >= d && e.s.getTime() === e.e.getTime())); });
const clock = (d) => d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
const evRow = (e, d, place) => `<span class="ev"><span>${e.all || e.s < d ? 'Hele dag' : clock(e.s)}</span><span style="color:inherit"><b style="display:block">${esc(e.t)}</b>${place && e.where ? `<span>${esc(e.where)}</span>` : ''}</span></span>`;
PAGES.agenda = () => back('thuis', 'Thuis') + head('Agenda') + ([0, 1, 2, 3, 4, 5, 6].map((i) => { const d = day0(-i), l = eventsOn(d); return l.length ? `<section class="card"><h2>${i === 1 ? 'Morgen' : esc(dayName(d))}<span class="mu" style="font-weight:400"> ${esc(d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' }))}</span></h2>${l.map((e) => evRow(e, d, true)).join('')}</section>` : ''; }).join('') || '<section class="card"><p class="mu">De komende zeven dagen staat er niets gepland.</p></section>');

/* ---------- stroomprijzen ---------- */
let priceT = 0;
async function loadPrices(force) {
  if (!force && Date.now() - priceT < 900000) return; priceT = Date.now();
  const src = [['energyzero', 'get_energy_prices'], ['easyenergy', 'get_energy_usage_prices'], ['nordpool', 'get_prices_for_date']];
  for (const [d, s] of src) try {
    const en = (await call('config_entries/get', { domain: d })).find((e) => e.state === 'loaded'); if (!en) continue;
    const ymd = (x) => `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`, h = {};
    const put = (t, v) => { const k = new Date(String(t).replace(' ', 'T')); k.setMinutes(0, 0, 0); (h[+k] = h[+k] || []).push(v); };
    for (const day of [day0(), day0(-1)]) try {
      if (d === 'nordpool') { const res = await fetchData(d, s, { config_entry: en.entry_id, date: ymd(day), currency: 'EUR' }); for (const e of Object.values(res)[0] || []) put(e.start, (e.price / 1000) * 1.21); }
      else for (const e of (await fetchData(d, s, { config_entry: en.entry_id, incl_vat: true, start: ymd(day) + ' 00:00:00', end: ymd(day) + ' 23:59:59' })).prices || []) put(e.timestamp, e.price);
    } catch {}
    const from = +day0(), to = +day0(-2), l = Object.entries(h).map(([t, v]) => ({ t: new Date(+t), v: sum(v) / v.length })).filter((x) => +x.t >= from && +x.t < to).sort((a, b) => a.t - b.t);
    if (l.length) { ui.prices = l; return render(); }
  } catch {}
  if (online) { ui.prices = null; ui.noPrices = true; render(); }
}
const ct = (v) => nl(v * 100, 1) + ' ct';
const hourNow = () => { const d = new Date(); d.setMinutes(0, 0, 0); return +d; };
function cheapest(n = 3) { const l = (ui.prices || []).filter((x) => +x.t >= hourNow()); let b = null; for (let i = 0; i + n <= l.length; i++) { if (l[i + n - 1].t - l[i].t !== (n - 1) * 36e5) continue; const v = sum(l.slice(i, i + n).map((x) => x.v)) / n; if (!b || v < b.v - 1e-9) b = { v, s: l[i].t, e: new Date(+l[i + n - 1].t + 36e5) }; } return b; }
const span2 = (b) => `${sameDay(b.s, day0()) ? '' : 'morgen '}${b.s.getHours()}:00 tot ${b.e.getHours()}:00`;
function priceCard() {
  const p = (ui.prices || []).find((x) => +x.t === hourNow()), b = cheapest(); if (!p) return '';
  return `<button class="card" style="text-align:left;justify-content:space-between" ${act('tab', 'energie')}><span class="sb"><h2>Stroomprijs</h2><span class="mu">per kWh</span></span><span class="sb" style="align-items:flex-end"><span class="big">${ct(p.v)}</span>${b ? `<span class="mu" style="text-align:right">Goedkoopst<br><b style="color:var(--ink);font-weight:500">${span2(b)}</b></span>` : ''}</span></button>`;
}
function priceBlock() {
  if (!ui.prices) return ui.noPrices ? '<section class="card"><h2>Stroomprijzen per uur</h2><p class="mu">Voeg in Home Assistant de integratie EnergyZero toe. Die is gratis en vraagt geen account. Daarna zie je hier de goedkoopste uren.</p></section>' : '';
  const day = ui.pday === 'morgen' ? day0(-1) : day0(), l = ui.prices.filter((x) => sameDay(x.t, day)), tm = ui.prices.some((x) => sameDay(x.t, day0(-1))), b = cheapest(), now = ui.prices.find((x) => +x.t === hourNow());
  const hi = Math.max(0.01, ...l.map((x) => x.v)), lo = Math.min(0, ...l.map((x) => x.v)), sp = hi - lo, y = (v) => (100 * (v - lo)) / sp, sel = l[ui.pbar], marks = [...new Set([lo, 0, hi / 2, hi])].filter((v, i, a) => !(v < 0 && y(0) < 12));
  return `<section class="card"><div class="sb" style="flex-wrap:wrap"><div><h2>Stroomprijzen per uur</h2><p class="mu">${sel ? sel.t.getHours() + ':00 tot ' + ((sel.t.getHours() + 1) % 24 || 24) + ':00, ' + ct(sel.v) : (now ? 'Nu ' + ct(now.v) + '. ' : '') + (b ? 'Goedkoopste drie uur: ' + span2(b) : '')}</p></div>${tm ? `<div style="display:flex;gap:6px">${pill('Vandaag', ui.pday !== 'morgen', 'pday', '')}${pill('Morgen', ui.pday === 'morgen', 'pday', 'morgen')}</div>` : ''}</div>
<div class="chart"><div class="plot" style="height:170px">${marks.map((v) => `<i style="bottom:${y(v)}%"></i>`).join('')}<div class="pbars">${l.map((x, i) => `<button class="${b && x.t >= b.s && x.t < b.e ? 'lo' : ''}" aria-pressed="${ui.pbar === i}" aria-label="${x.t.getHours()}:00, ${ct(x.v)}" ${act('pbar', i)}><i style="bottom:${y(Math.min(0, x.v))}%;height:${Math.max(0.8, (100 * Math.abs(x.v)) / sp)}%"></i></button>`).join('')}</div></div><div class="ax" style="height:170px">${marks.map((v) => `<span style="bottom:${y(v)}%">${nl(v * 100, 0)}</span>`).join('')}</div></div><div class="xl">${l.map((x, i) => `<span>${i % 6 === 0 ? x.t.getHours() + ':00' : ''}</span>`).join('')}</div><p class="mu" style="font-size:14px">In cent per kWh, inclusief btw. Energiebelasting en de opslag van je leverancier komen er nog bij.</p></section>`;
}
ACT.pday = (v) => { ui.pday = v; ui.pbar = null; render(); };
ACT.pbar = (v) => { ui.pbar = ui.pbar === +v ? null : +v; render(); };
const energieBase = PAGES.energie;
PAGES.energie = () => { const h = energieBase(), t = head('Energie'); return t + priceBlock() + h.slice(t.length); };

/* ---------- goedemorgen en meedimmen ---------- */
function morningSteps() {
  const a = getAct('Goedemorgen'), out = [], r = rooms().find((x) => x.id === a.room) || mainRoom(), c = coffee(), s = realSpot();
  if (a.light !== 'niet' && r) for (const [l, d] of lampOn(r.lights.filter(live), a.bri, a.col, +a.fade)) out.push(['light', 'turn_on', l, d]);
  if (a.coffee && c && c.power) out.push(['switch', 'turn_on', c.power, {}]);
  if (a.list && /^ma:/.test(a.speaker)) { const [t, i] = split(a.list), m = a.speaker.slice(3), u = maUri(i); if (S[m] && u) { if (a.vol) out.push(['media_player', 'volume_set', m, { volume_level: a.vol / 100 }]); out.push(['music_assistant', 'play_media', m, u]); } }
  else if (s && a.list) { const [t, i] = split(a.list); if (a.speaker) out.push(['media_player', 'select_source', s, { source: a.speaker }]); if (a.vol) out.push(['media_player', 'volume_set', s, { volume_level: a.vol / 100 }]); out.push(['media_player', 'play_media', s, { media_content_type: t, media_content_id: i }]); }
  return out;
}
function morningCard() {
  const a = getAct('Goedemorgen'), n = 'Goedemorgen', s = realSpot(), c = coffee(), o = (v, l, x) => `<option value="${esc(v)}" ${String(v) === String(x) ? 'selected' : ''}>${esc(l)}</option>`, f = (l, k, h) => `<label class="field">${l}<select id="a-${n}-${k}" data-c="act" data-v="${n}|${k}">${h}</select></label>`;
  const lists = (ui.lists || []).map((g) => [g.media_content_type + '|' + g.media_content_id, g.title]); if (a.list && !lists.some(([v]) => v === a.list)) lists.unshift([a.list, 'Gekozen playlist']);
  return `<section class="card"><h2>${n}</h2>${f('Licht', 'light', o('sfeer', 'Langzaam aan', a.light) + o('niet', 'Lampen niet aanpassen', a.light))}${a.light === 'niet' ? '' : f('Kamer', 'room', o('', 'Automatisch' + (mainRoom() ? ': ' + mainRoom().name : ''), a.room) + rooms().filter((q) => q.lights.length).map((q) => o(q.id, q.name, a.room)).join('')) + `<label class="field">Helderheid<span class="sb"><input type="range" min="1" max="100" value="${a.bri}" data-r="act" data-v="${n}|bri"><span class="val">${a.bri}%</span></span></label><div class="sws">${COL.map((q) => `<button aria-label="${q[0]}" aria-pressed="${a.col === q[0]}" ${act('actcol', n + '|' + q[0])}><span style="background:${q[1]}"></span></button>`).join('')}</div>` + f('Tijd tot volle sterkte', 'fade', [0, 1, 5, 10, 15, 30].map((v) => o(v, v ? mins(v) : 'Meteen', a.fade)).join(''))}
${s ? f('Playlist op Spotify', 'list', o('', 'Geen muziek', a.list) + lists.map(([v, l]) => o(v, l, a.list)).join('')) + (a.list ? (a.speaker ? '' : '<p class="mu">Kies ook een speaker. ’s Ochtends speelt er nog niets, dus dan weet Spotify niet waar het moet beginnen.</p>') + f('Speaker', 'speaker', o('', 'Laatst gebruikte', a.speaker) + [...new Set([...(at(s).source_list || []), ...(a.speaker && !/^ma:/.test(a.speaker) ? [a.speaker] : [])])].map((v) => o(v, v, a.speaker)).join('') + maList().map((i) => o('ma:' + i, name(i), a.speaker)).join('')) + `<label class="field">Volume<span class="sb"><input type="range" min="1" max="100" value="${a.vol}" data-r="act" data-v="${n}|vol"><span class="val">${a.vol}%</span></span></label>` : '') : ''}
${c && c.power ? `<div class="sb"><b style="font-weight:500">Koffieapparaat aanzetten</b>${sw(a.coffee, 'acttog', n + '|coffee', 'Koffieapparaat aanzetten')}</div>` : ''}<button class="pill" ${act('run', n)}>Nu proberen</button><p class="mu">Elke ochtend vanzelf? Maak een automatisering met een vaste tijd en kies daar Goedemorgen.</p></section>`;
}
let filmT = null;
function followFilm() {
  clearTimeout(filmT);
  filmT = setTimeout(async () => {
    const a = getAct('Film'), id = 'thuis_filmlicht', has = Object.keys(S).some((i) => at(i).id === id), r = rooms().find((x) => x.id === a.room) || mainRoom();
    try {
      if (!a.follow) { if (has) await autoApi('DELETE', id); return; } if (!r) return;
      const go = (p, c) => lampOn(r.lights.filter(canDim), p, c).map(([e, d]) => ({ action: 'light.turn_on', target: { entity_id: e }, data: { ...d, transition: 3 } }));
      await autoApi('POST', id, { alias: 'Licht dimt mee met film', description: 'Gemaakt met de app Thuis', mode: 'restart', triggers: [{ trigger: 'state', entity_id: a.follow, to: 'playing', id: 'speelt' }, { trigger: 'state', entity_id: a.follow, from: 'playing', to: ['paused', 'idle', 'off', 'standby'], id: 'pauze' }], conditions: [{ condition: 'state', entity_id: 'sun.sun', state: 'below_horizon' }], actions: [{ choose: [{ conditions: [{ condition: 'trigger', id: 'speelt' }], sequence: go(a.bri, a.col) }], default: go(40, 'Warm') }] });
      toast('Licht dimt mee met ' + name(a.follow));
    } catch (e) { toast(e.message); }
  }, 1200);
}

/* ---------- deurbel ---------- */
const bells = () => [...ids('event').filter((i) => at(i).device_class === 'doorbell'), ...ids('binary_sensor')];
const getBell = () => (cfg.bell === '-' ? '' : S[cfg.bell] ? cfg.bell : bells().find((i) => at(i).device_class === 'doorbell' || /deurbel|doorbell/i.test(i + name(i))) || '');
const getCam = () => { const l = ids('camera'), b = getBell(), d = b && E[b] && E[b].device_id; return cfg.cam === '-' ? '' : S[cfg.cam] ? cfg.cam : l.find((i) => d && E[i] && E[i].device_id === d) || l.find((i) => /deurbel|doorbell/i.test(i + name(i))) || (l.length === 1 ? l[0] : ''); };
let bellT = 0;
function watchBell(i, n, o) {
  if (!ready || !n || i !== getBell() || !o || ['unavailable', 'unknown'].includes(n.state) || n.state === o.state) return;
  if (dom(i) === 'binary_sensor' ? n.state !== 'on' || o.state !== 'off' : o.state === 'unavailable') return;
  restOff(); ui.sheet = 'bel'; beep(4); render(); clearTimeout(bellT); bellT = setTimeout(() => { if (ui.sheet === 'bel') closeSheet(); }, 90000);
}
function moreDevices(fld) {
  const o = (v, l, c) => `<option value="${esc(v)}" ${v === c ? 'selected' : ''}>${esc(l)}</option>`, sel = (k, l, auto) => `<select id="c-${k}" data-c="cfg" data-v="${k}">${o('', 'Automatisch' + (auto ? ': ' + name(auto) : ''), cfg[k])}${l.map((i) => o(i, name(i), cfg[k])).join('')}${o('-', 'Niet gebruiken', cfg[k])}</select>`;
  const c = ids('calendar'), b = bells(), k = ids('camera');
  return (c.length ? fld('Agenda', `<select id="c-cal" data-c="cfg" data-v="cal">${o('', 'Alle agenda’s', cfg.cal)}${c.map((i) => o(i, name(i), cfg.cal)).join('')}${o('-', 'Niet tonen', cfg.cal)}</select>`) : '') + (b.length ? fld('Deurbel', sel('bell', b, cfg.bell ? '' : getBell())) : '') + (k.length ? fld('Camera bij de deurbel', sel('cam', k, cfg.cam ? '' : getCam())) + `<button class="pill" ${act('sheet', 'bel')}>Bekijk de deurbel</button>` : '');
}

/* ---------- rustscherm ---------- */
let touched = Date.now(), resting = false, shift = 0;
const restMin = () => (cfg.rest == null ? (Math.min(innerWidth, innerHeight) >= 600 ? 5 : 0) : cfg.rest);
function restSettings(fld) { const m = restMin(); return fld('Rustscherm met klok', `<select id="c-rest" data-c="cfg" data-v="rest">${[[0, 'Niet gebruiken'], [1, 'Na 1 minuut'], [2, 'Na 2 minuten'], [5, 'Na 5 minuten'], [10, 'Na 10 minuten'], [30, 'Na 30 minuten']].map(([v, l]) => `<option value="${v}" ${m === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`) + `<div class="sb"><b style="font-weight:500">Rustscherm ’s nachts extra donker</b>${sw(cfg.nightdim, 'nightdim', '', 'Rustscherm ’s nachts extra donker')}</div>${N && N.cam ? fld('Donker tot er iemand is', `<select id="c-sense" data-c="cfg" data-v="sense">${[['', 'Uit'], ['dicht', 'Aan bij iemand dichtbij'], ['kamer', 'Aan bij beweging in de kamer']].map(([v, l]) => `<option value="${v}" ${(cfg.sense || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`) + `<p class="mu">${ui.camfout === 'nee' && cfg.sense ? 'De app mag de camera niet gebruiken. Sta dit toe bij de instellingen van je toestel, Apps, Thuis, Machtigingen.' : ui.camfout === 'fout' && cfg.sense ? 'De camera werkt nu niet. Het rustscherm blijft daarom zichtbaar.' : 'Het rustscherm wordt zwart als er een halve minuut niets beweegt. De voorcamera kijkt alleen tijdens het rustscherm. Beelden worden niet bewaard of verstuurd.'}</p>` : ''}<button class="pill" ${act('restnow')}>Bekijk het rustscherm</button>${restMin() && N && !cfg.awake ? '<p class="mu">Zet ook Scherm aan houden aan, anders gaat het scherm vanzelf uit.</p>' : ''}`; }
ACT.nightdim = () => { setCfg('nightdim', !cfg.nightdim); render(); };
ACT.restnow = () => setTimeout(restOn, 300);
function restDraw() {
  const n = new Date(), w = getWeather(), night = cfg.nightdim && (n.getHours() >= 23 || n.getHours() < 7);
  const m = nowArt();
  const d = n.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' }), e = $('#rust'), next = (ui.events || []).find((q) => !q.all && q.s > n && sameDay(q.s, day0()));
  e.className = night ? 'nacht' : ''; const h = document.createElement('div'); h.id = 'rust';
  h.className = e.className; h.innerHTML = `${m ? img(m[0]) : ''}<div class="rc" style="transform:translate(${Math.round(18 * Math.sin(shift))}px,${Math.round(14 * Math.cos(shift * 1.3))}px)"><div><time>${clock(n)}</time><p style="margin-top:14px">${esc(d[0].toUpperCase() + d.slice(1))}</p>${w && live(w) ? `<div class="rw">${wxIcon(window.nightIcon(S[w].state, n), 40)}<span>${deg(at(w).temperature)} ${esc(wxText(S[w].state).toLowerCase())}</span></div>` : ''}${next ? `<p style="margin-top:10px">${clock(next.s)} ${esc(next.t)}</p>` : ''}${timers.map((t) => `<p style="margin-top:10px">Timer <span data-end="${t.id}">${left(t)}</span></p>`).join('')}</div>${m ? `<div class="rm">${img(m[0])}<b>${esc(m[1])}</b><span>${esc(m[2])}</span></div>` : ''}</div>`;
  morph(e, h); if (N && N.bright) N.bright(night ? 0.02 : -1);
}
window.nightIcon = (c, t) => night(c, t);
/* Zwart tot de camera beweging ziet. Vlak na een wissel telt beweging niet, want het scherm verlicht dan zelf de kamer. */
let asleep = false, nearT = 0, swapT = 0;
function sleepy(on) { if (asleep === on) return; asleep = on; swapT = Date.now(); $('#rust').classList.toggle('slaap', on); if (on) { if (N.bright) N.bright(0); } else if (resting) restDraw(); }
const senseOn = () => N && N.cam && cfg.sense && !ui.camfout;
window.onNear = () => { if (Date.now() - swapT < 2500) return; nearT = Date.now(); if (resting) sleepy(false); };
window.onCam = (s) => { ui.camfout = s === 'ok' ? '' : s; if (ui.camfout) { sleepy(false); if (N.cam) N.cam(0); } render(); };
function restOn() { if (resting || !tok || !ready || ui.sheet) return; resting = true; $('#rust').hidden = false; document.documentElement.classList.add('rust'); if (N) { N.bars(true); if (N.tint) N.tint('#000000', '#000000'); } nearT = swapT = Date.now(); restDraw(); if (N && N.cam && cfg.sense && ui.camfout !== 'nee') { ui.camfout = ''; N.cam(cfg.sense === 'dicht' ? 1 : 2); } }
function restOff() { touched = Date.now(); if (!resting) return; resting = false; $('#rust').hidden = true; sleepy(false); if (N && N.cam) N.cam(0); if (N) { if (N.bright) N.bright(-1); } bgKey = ''; applyLook(); }
for (const n of ['pointerdown', 'keydown', 'input']) document.addEventListener(n, () => { touched = Date.now(); }, true);
$('#rust').addEventListener('click', (e) => { e.stopPropagation(); restOff(); });
setInterval(() => { shift += 0.02; const m = restMin(); if (resting) { if (senseOn() && !asleep && Date.now() - nearT > 30000) sleepy(true); if (!asleep) restDraw(); } else if (m && !document.hidden && Date.now() - touched > m * 60000 && !/^(INPUT|SELECT)$/.test((document.activeElement || {}).nodeName)) restOn(); }, 2000);

/* ---------- opdrachten typen of inspreken ---------- */
const NUM = { een: 1, twee: 2, drie: 3, vier: 4, vijf: 5, zes: 6, zeven: 7, acht: 8, negen: 9, tien: 10, twaalf: 12, vijftien: 15, kwartier: 15, twintig: 20, vijfentwintig: 25, dertig: 30, veertig: 40, vijfenveertig: 45, vijftig: 50, zestig: 60, zeventig: 70, tachtig: 80, negentig: 90, honderd: 100 };
const flat = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9%,. ]+/g, ' ').replace(/[.,](?!\d)/g, ' ').replace(/\s+/g, ' ').trim();
const lampWord = /\b(licht|lichten|lamp|lampen)\b/;
/* Begrijpt gewone opdrachten zelf. Geeft null als Home Assistant het moet proberen. */
function understand(text) {
  const t = flat(text), has = (re) => re.test(t), w = t.split(' ').map((x) => (NUM[x] ? String(NUM[x]) : x)).join(' '), n = parseFloat((w.match(/\d+([.,]\d+)?/) || [''])[0].replace(',', '.')), aan = has(/\b(aan|start|begin)\b/), uit = has(/\buit\b/);
  if (has(/\b(timer|kookwekker|wekker)\b/)) { const half = has(/anderhalf uur|anderhalfuur/) ? 90 : has(/half uur|halfuur/) ? 30 : 0, m = half ? half : has(/\bkwartier\b/) && !(n > 0 && n !== 15) ? 15 : has(/\b(uur|uren)\b/) ? n * 60 : has(/second/) ? n / 60 : n; return m > 0 && addTimer(m, '') ? 'Timer van ' + (m < 1 ? Math.round(m * 60) + ' seconden' : mins(m)) + ' loopt' : 'Hoe lang moet de timer lopen? Zeg bijvoorbeeld: timer 10 minuten'; }
  const q = cfg.scenes.find((x) => flat(x.n) && (' ' + t + ' ').includes(' ' + flat(x.n) + ' ')); if (q && !uit) { runSaved(q); return 'Scène ' + q.n; }
  if (has(/^(alles uit)/)) { RUN['Alles uit'](); return 'Alles gaat uit'; }
  if (has(/^(welterusten|slaap lekker|goedenacht)/)) { RUN.Welterusten(); return 'Slaap lekker'; }
  const buy = String(text).match(/^\s*(?:zet|voeg|schrijf)\s+(.+?)\s+(?:toe\s+)?(?:op|aan|bij)\s+(?:de\s+|het\s+|mijn\s+)?(?:boodschappen(?:lijst(?:je)?)?|lijst(?:je)?)(?:\s+toe)?[.!]?\s*$/i); if (buy) { if (!getList()) return 'Er is nog geen boodschappenlijst. Maak hem aan bij Lijst op je thuisscherm.'; const l = buy[1].split(/\s*,\s*|\s+en\s+/i).filter(Boolean); addItems(l); return l.join(', ') + (l.length > 1 ? ' staan' : ' staat') + ' op de lijst'; }
  const vac = vacSay(t); if (vac) return vac;
  if (getSpot() && has(/\b(slaaptimer|muziek|spotify)\b/) && (n > 0 || has(/half uur|halfuur|kwartier/)) && has(/\b(slaaptimer|over|na)\b/)) { const m = has(/anderhalf uur|anderhalfuur/) ? 90 : has(/half uur|halfuur/) ? 30 : has(/kwartier/) ? 15 : has(/\b(uur|uren)\b/) ? n * 60 : n; if (m > 240) return 'Kies hoogstens vier uur'; sleepMusic(Math.round(m)); return 'Muziek stopt over ' + mins(Math.round(m)); }
  if (has(/^(ik ga weg|we gaan weg|ik ben weg|tot straks|doei)\b/)) { setTimeout(() => ACT.sheet('weg'), 600); return 'Ik laat zien wat er nog aanstaat'; }
  if (has(/^goedemorgen|goede morgen/)) { RUN.Goedemorgen(); return 'Goedemorgen!'; }
  if (getXbox() && has(/\b(gamen|game)\b/) && !uit) { RUN.Gamen(); return 'Veel plezier met gamen'; }
  if (getTv() && has(/\bfilm\b/) && !uit) { RUN.Film(); return 'Filmstand aan'; }
  const tv = getTv(), xb = getXbox(), sp = getSpot(), cl = getClimate(), louder = has(/\b(harder|luider)\b/), softer = has(/\bzachter\b/);
  if (xb && has(/\bxbox\b/) && (aan || uit)) { svc('media_player', uit ? 'turn_off' : 'turn_on', xb); return 'Xbox gaat ' + (uit ? 'uit' : 'aan'); }
  if (/^(speel|draai) ((iets|wat|muziek|nummers?|liedjes?) van|het nummer|het album) \w/.test(t)) { const song = saySong(text); if (song) return song; }
  if (sp && has(/\b(muziek|spotify|nummer|liedje)\b/)) { const s = has(/volgend/) ? 'media_next_track' : has(/vorig/) ? 'media_previous_track' : uit || has(/pauz|stop/) ? 'media_pause' : aan || has(/speel|draai|hervat/) ? 'media_play' : ''; if (s) { spot(s); return { media_next_track: 'Volgende nummer', media_previous_track: 'Vorige nummer', media_pause: 'Muziek gepauzeerd', media_play: 'Muziek speelt' }[s]; } }
  const app = tv && /^(start|open|zet|speel|kijk|ga naar)\b/.test(t) && !uit && tvApps().filter((x) => flat(x).length > 2 && (' ' + t + ' ').includes(' ' + flat(x) + ' ')).sort((a, b) => b.length - a.length)[0]; if (app) { openApp(app); return app + ' wordt geopend'; }
  if (tv && (has(/\b(tv|televisie|teevee)\b/) || louder || softer) && (aan || uit || louder || softer)) { if (louder || softer) { for (let i = 0; i < 4; i++) setTimeout(() => volStep(tv, louder ? 1 : -1), i * 250); return louder ? 'Tv gaat harder' : 'Tv gaat zachter'; } svc('media_player', uit ? 'turn_off' : 'turn_on', tv); return 'Tv gaat ' + (uit ? 'uit' : 'aan'); }
  if (cl && has(/\b(verwarming|thermostaat|graden|warmer|kouder)\b/)) { const now = at(cl).temperature, g = has(/warmer/) ? now + 1 : has(/kouder/) ? now - 1 : n; if (g >= (at(cl).min_temp ?? 5) && g <= (at(cl).max_temp ?? 30)) { svc('climate', 'set_temperature', cl, { temperature: g }); return 'Verwarming op ' + nl(g, g % 1 ? 1 : 0) + ' graden'; } return 'Welke temperatuur wil je? Zeg bijvoorbeeld: verwarming op 20 graden'; }
  if (coffee() && !uit && has(/\b(koffie|espresso|cappuccino|latte|ristretto|macchiato|flat white|cortado|americano)\b/)) { const q = sayCoffee(t); if (q) return q; }
  if (has(/\bweer\b/) && getWeather() && live(getWeather()) && !lampWord.test(t)) { const w = getWeather(), d = days().find((x) => sameDay(new Date(x.datetime), day0(has(/morgen/) ? -1 : 0))); return has(/morgen/) && d ? 'Morgen ' + wxText(d.condition).toLowerCase() + ', maximaal ' + deg(d.temperature) : 'Het is ' + deg(at(w).temperature) + ' en ' + wxText(S[w].state).toLowerCase(); }
  const MOOD = [[/gezellig|knus|sfeer/, 30, 'Warm'], [/romantisch/, 15, 'Roze'], [/\bwerk|focus|concentr/, 100, 'Daglicht'], [/\blees|\blezen/, 80, 'Zacht wit'], [/ontspan|relax|rustig/, 40, 'Warm']].find(([re]) => has(re)), c = COL.find((x) => has(new RegExp('\\b' + flat(x[0]) + '\\b'))) || (has(/\bblauwe\b/) ? COL[5] : has(/\b(paarse)\b/) ? COL[4] : has(/\bwit\b/) ? COL[1] : null);
  const r = rooms().filter((x) => x.lights.length).find((x) => t.includes(flat(x.name))), all = has(/\b(alle|alles|overal|hele huis)\b/), lamp = has(/\b(licht|lichten|lamp|lampen)\b/), one = lights().find((i) => flat(name(i)).length > 3 && t.includes(flat(name(i))));
  if ((!lamp && !MOOD) || (/^(speel|draai)\b/.test(t) && !/\b(de|het|alle) (licht|lichten|lamp|lampen)\b/.test(t))) { const song = saySong(text); if (song) return song; }
  if (!(MOOD || lamp || r || one)) return null;
  const l = one && !lamp && !MOOD ? [one] : one && !r ? [one] : all ? lights() : (r || mainRoom() || { lights: [] }).lights, where = l.length === 1 ? name(l[0]) : all ? 'Alle lampen' : (r || mainRoom() || {}).name, ok = l.filter(live);
  if (!ok.length) return 'Daar vind ik geen lampen die bereikbaar zijn';
  const on2 = (p, k) => { for (const [e, d] of lampOn(ok, p, k)) svc('light', 'turn_on', e, d); };
  if (MOOD) { on2(MOOD[1], c ? c[0] : MOOD[2]); return where + ' staat klaar'; }
  if (uit) { svc('light', 'turn_off', ok); return where + ' uit'; }
  if (has(/lichter|feller|donkerder|\bdim/) && !(n > 0)) { const p = Math.max(5, Math.min(100, (pct(ok) || 50) + (has(/lichter|feller/) ? 25 : -25))); on2(p); return where + ' op ' + p + '%'; }
  if (n > 0 && n <= 100) { on2(n, c && c[0]); return where + ' op ' + n + '%'; }
  if (c) { on2(pct(ok) || 60, c[0]); return where + ' ' + c[0].toLowerCase(); }
  if (aan) { svc('light', 'turn_on', ok); return where + ' aan'; }
  return null;
}
async function command(text) {
  text = String(text || '').trim().slice(0, 200); if (!text) return; let a = understand(text);
  if (a == null) { ui.said = { q: text, a: 'Even kijken' }; render(); try { const r = await call('conversation/process', { text, language: 'nl' }); a = r.response.speech.plain.speech; } catch { a = 'Dat begrijp ik nog niet'; } }
  ui.said = { q: text, a }; if (ui.sheet === 'praat') render(); else toast(a);
}
ACT.say = command;
ACT.listen = () => N.listen();
window.onSpeech = (t, err) => { if (t) command(t); else if (err) toast(err); };
document.addEventListener('submit', (e) => { const f = e.target.dataset.f; if (f === 'praat') { const i = $('#p-in'), v = i.value; i.value = ''; i.blur(); command(v); } if (f === 'timer') ACT.timerown(); });
