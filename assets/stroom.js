/* ---------- goedkope stroom ---------- */
/* Uurprijzen van EnergyZero: beursprijs met energiebelasting en btw. De opslag van je eigen leverancier wijkt iets af, het goedkoopste uur is hetzelfde. */
const PR0 = { on: false, eve: false, dur: 2, from: 7, to: 23 };
const prOpt = () => ({ ...PR0, ...(cfg.prijs || {}) });
const dkey = (d) => `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;
let prices = load('prijzen', {}), prT = 0;
function keepDay(k, l, kind) { if (l.length < 20) return; const keep = [dkey(day0(1)), dkey(day0()), dkey(day0(-1))]; prices[k] = l; for (const q in prices) if (!keep.includes(q)) delete prices[q]; save('prijzen', prices); ui.prkaal = kind; ui.prerr = ''; }
async function loadPrices(force) {
  const now = new Date(), days = [day0(), ...(now.getHours() >= 13 ? [day0(-1)] : [])], miss = () => days.filter((d) => !prices[dkey(d)]); if (!force && Date.now() - prT < 9e5) return; if (!miss().length) return; prT = Date.now();
  if (N && N.web) for (const d of miss()) try {
    const r = JSON.parse((await web(`https://public.api.energyzero.nl/public/v1/prices?energyType=ENERGY_TYPE_ELECTRICITY&date=${dkey(d)}&interval=INTERVAL_HOUR`)).t), full = r.all_in_with_vat && r.all_in_with_vat.length;
    keepDay(dkey(d), ((full ? r.all_in_with_vat : r.base_with_vat) || []).map((x) => [+new Date(x.start), +x.price.value]).filter((x) => !isNaN(x[0] + x[1])), !full);
  } catch (e) { if (+d === +day0()) ui.prerr = e.message; }
  if (miss().length && online) await haPrices(miss()); render();
}
/* Tweede weg: een prijsdienst die in Home Assistant is gekoppeld. */
async function haPrices(days) {
  for (const [d, s] of [['energyzero', 'get_energy_prices'], ['easyenergy', 'get_energy_usage_prices'], ['nordpool', 'get_prices_for_date']]) try {
    const en = (await call('config_entries/get', { domain: d })).find((e) => e.state === 'loaded'); if (!en) continue; const ymd = (x) => `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`, h = {};
    const put = (t, v) => { const k = new Date(String(t).replace(' ', 'T')); k.setMinutes(0, 0, 0); (h[+k] = h[+k] || []).push(v); };
    for (const day of days) try {
      if (d === 'nordpool') { const r = await fetchData(d, s, { config_entry: en.entry_id, date: ymd(day), currency: 'EUR' }); for (const e of Object.values(r)[0] || []) put(e.start, (e.price / 1000) * 1.21); }
      else for (const e of (await fetchData(d, s, { config_entry: en.entry_id, incl_vat: true, start: ymd(day) + ' 00:00:00', end: ymd(day) + ' 23:59:59' })).prices || []) put(e.timestamp, e.price);
    } catch { /* deze dag is er nog niet */ }
    for (const day of days) { const n = new Date(day); n.setDate(n.getDate() + 1); keepDay(dkey(day), Object.entries(h).map(([t, v]) => [+t, sum(v) / v.length]).filter(([t]) => t >= +day && t < +n).sort((a, b) => a[0] - b[0]), true); }
    if (Object.keys(h).length) return;
  } catch { /* volgende dienst */ }
}
const dayPrices = (back = 0) => prices[dkey(day0(back))] || [];
/* Goedkoopste aaneengesloten blok op één dag, binnen de gekozen uren. Met after alleen wat nog komt. */
function cheapest(l, after = 0) {
  const o = prOpt(), n = +o.dur; let best = null;
  for (let i = 0; i + n <= l.length; i++) { const h = new Date(l[i][0]).getHours(); if (l[i + n - 1][0] - l[i][0] !== (n - 1) * 36e5 || h < o.from || h + n > o.to || l[i][0] < after) continue; const p = l.slice(i, i + n).reduce((a, x) => a + x[1], 0) / n; if (!best || p < best.p - 1e-9) best = { i, s: l[i][0], e: l[i + n - 1][0] + 36e5, p }; }
  return best;
}
const cent = (p) => Math.round(p * 100) + ' cent', hm = (t) => clock(new Date(t));
/* Wat nu nuttig is: het blok van vandaag, anders het beste dat nog komt, anders morgen. */
function priceNow() {
  const l = dayPrices(), b = cheapest(l), t = Date.now(), m = cheapest(dayPrices(-1)); if (!b) return m ? { k: 'morgen', b: m } : null;
  if (t >= b.s && t < b.e) return { k: 'nu', b }; if (t < b.s) return { k: 'straks', b }; if (m) return { k: 'morgen', b: m }; const r = cheapest(l, t); return r ? { k: 'rest', b: r } : { k: 'voorbij', b };
}
const priceLine = (q) => ({ nu: `Nu het goedkoopst, tot ${hm(q.b.e)}`, straks: `Het goedkoopst van ${hm(q.b.s)} tot ${hm(q.b.e)}`, morgen: `Morgen het goedkoopst van ${hm(q.b.s)} tot ${hm(q.b.e)}`, rest: `Vandaag nog het goedkoopst van ${hm(q.b.s)} tot ${hm(q.b.e)}`, voorbij: `Het goedkoopst was van ${hm(q.b.s)} tot ${hm(q.b.e)}` }[q.k]);
function priceBars(back, h) {
  const l = dayPrices(back), b = cheapest(l), lo = Math.min(0, ...l.map((x) => x[1])), hi = Math.max(0.01, ...l.map((x) => x[1])), now = Date.now(), sel = ui.prsel && ui.prsel[0] === back ? ui.prsel[1] : -1;
  return `<div class="prbars" style="height:${h}px">${l.map(([t, p], i) => `<button aria-label="${hm(t)} tot ${hm(t + 36e5)}, ${cent(p)}" aria-pressed="${i === sel}" class="${b && i >= b.i && i < b.i + +prOpt().dur ? 'laag' : ''} ${now >= t && now < t + 36e5 ? 'nu' : ''}" ${act('prsel', back + '|' + i)}><span style="height:${Math.max(3, (100 * (p - lo)) / (hi - lo)).toFixed(1)}%"></span></button>`).join('')}</div><div class="xl" style="padding:0">${l.map(([t], i) => `<span>${i % 6 === 0 ? hm(t) : ''}</span>`).join('')}</div>`;
}
ACT.prsel = (v) => { const [a, b] = split(v).map(Number); ui.prsel = ui.prsel && ui.prsel[0] === a && ui.prsel[1] === b ? null : [a, b]; render(); };
ACT.prday = (v) => { ui.prday = +v; ui.prsel = null; render(); };
function priceCard() {
  if (!dayPrices().length && (!N || !N.web)) return ''; const back = ui.prday === -1 && dayPrices(-1).length ? -1 : 0, l = dayPrices(back), b = cheapest(l), q = priceNow(), s = ui.prsel && ui.prsel[0] === back && l[ui.prsel[1]], o = prOpt(), cur = dayPrices().find(([t]) => Date.now() >= t && Date.now() < t + 36e5);
  const sel = (k, r, f) => `<select data-c="prijs" data-v="${k}" id="pr-${k}">${r.map((v) => `<option value="${v}" ${+o[k] === v ? 'selected' : ''}>${f(v)}</option>`).join('')}</select>`, h = (v) => pad(v % 24) + ':00', rg = (a, z) => Array.from({ length: z - a + 1 }, (_, i) => a + i);
  return `<section class="card" data-k="prijs"><div class="sb" style="flex-wrap:wrap"><div><h2>Goedkoopste stroom</h2><p class="mu">${s ? `${hm(s[0])} tot ${hm(s[0] + 36e5)}, ${cent(s[1])} per kWh` : !l.length ? (ui.prerr ? 'Prijzen ophalen lukt niet: ' + esc(ui.prerr) : 'Prijzen worden opgehaald') : back ? (b ? `Morgen van ${hm(b.s)} tot ${hm(b.e)}, ongeveer ${cent(b.p)} per kWh` : '') : q ? `${priceLine(q)}, ongeveer ${cent(q.b.p)} per kWh` : ''}</p></div><div style="display:flex;gap:6px">${pill('Vandaag', !back, 'prday', '0')}${dayPrices(-1).length ? pill('Morgen', !!back, 'prday', '-1') : ''}</div></div>${l.length ? priceBars(back, wide() ? 150 : 120) : ''}${cur && !s ? `<p class="mu">Nu ${cent(cur[1])} per kWh, met btw. ${ui.prkaal ? 'Energiebelasting en de opslag van je leverancier komen er nog bij.' : 'Energiebelasting zit erin. De opslag van je leverancier kan iets afwijken.'}</p>` : ''}
<div class="prset"><label class="field">Duur${sel('dur', rg(1, 6), (v) => v + ' uur')}</label><label class="field">Niet voor${sel('from', rg(0, 18), h)}</label><label class="field">Klaar om${sel('to', rg(6, 24), h)}</label></div>
${N.stroom ? `<div class="sb"><div><b style="font-weight:500">Melding als het blok begint</b><p class="mu">Ook als de app dicht is</p></div>${sw(o.on, 'pron', 'on', 'Melding als het blok begint')}</div>${o.on ? `<div class="sb"><div><b style="font-weight:500">Ook de avond ervoor</b><p class="mu">Om 20:00, zodat je de was kunt klaarzetten</p></div>${sw(o.eve, 'pron', 'eve', 'Ook de avond ervoor')}</div>` : ''}${ui.meldfout && o.on ? '<p class="mu">Meldingen staan uit voor deze app. Zet ze aan bij de instellingen van je toestel, Apps, Thuis, Meldingen.</p>' : ''}` : ''}</section>`;
}
function setPr(k, v) { const o = { ...prOpt(), [k]: v }; if (o.to - o.from < o.dur) { if (k === 'to') o.from = Math.max(0, o.to - o.dur); else o.to = Math.min(24, +o.from + +o.dur); } setCfg('prijs', o); tellPr(); render(); }
const tellPr = () => { if (N && N.stroom) { const o = prOpt(); N.stroom(JSON.stringify({ on: !!o.on, eve: !!o.eve, dur: +o.dur, from: +o.from, to: +o.to })); } };
ACT.pron = (k) => { const v = !prOpt()[k]; setPr(k, v); if (k === 'on' && v && N.meldask) N.meldask(); };
window.onMeld = (s) => { ui.meldfout = s !== 'ok'; render(); };
document.addEventListener('change', (e) => { const t = e.target; if (t.dataset && t.dataset.c === 'prijs') { t.blur(); setPr(t.dataset.v, +t.value); } });
const curPrice = () => dayPrices().find(([t]) => Date.now() >= t && Date.now() < t + 36e5);
function priceMini() { const c = curPrice(), q = priceNow(); return c ? `<button class="card" style="text-align:left;justify-content:space-between" ${act('tab', 'energie')}><span class="sb"><h2>Stroomprijs</h2><span class="mu">per kWh</span></span><span class="big">${ct(c[1])}</span><span class="mu">${q ? priceLine(q) : ''}</span></button>` : ''; }
function priceTile(w, h) { const q = priceNow(), l = dayPrices(); if (!l.length && (!N || !N.web)) return ''; return `<section class="card" style="gap:8px"><button class="sb" style="text-align:left;min-height:28px" ${act('tab', 'energie')}><h2>Goedkope stroom</h2><span class="mu">${q ? cent(q.b.p) : ''}</span></button><p class="mu">${q ? priceLine(q) : 'Prijzen worden opgehaald'}</p>${l.length && h > 190 ? priceBars(0, h - 148) : ''}</section>`; }
setTimeout(() => { loadPrices(true); tellPr(); }, 4000);

/* ---------- agenda op het rustscherm ---------- */
const RESTAG = [['niet', 'Niet tonen'], ['eerst', 'Eerstvolgende afspraak'], ['dag', 'Vandaag'], ['twee', 'Vandaag en morgen'], ['week', 'Komende dagen']];
function restAgenda(n) {
  const k = cfg.restag || 'eerst', ev = (ui.events || []).filter((q) => !cfg.restcal || q.c === cfg.restcal); if (k === 'niet' || k === 'eerst') return ''; const days = { dag: 1, twee: 2, week: 7 }[k], max = innerHeight < 700 ? 5 : 8; let left = max, out = '';
  for (let i = 0; i < days && left > 0; i++) { const d = day0(-i), nx = day0(-i - 1), l = ev.filter((e) => e.s < nx && (e.e > d || (e.s >= d && +e.s === +e.e)) && (e.all || e.e > n)).slice(0, left); if (!l.length && !(k !== 'week' && i === 0)) continue; left -= l.length; out += `<h3>${i === 0 ? 'Vandaag' : i === 1 ? 'Morgen' : esc(d.toLocaleDateString('nl-NL', { weekday: 'long' }).replace(/^./, (c) => c.toUpperCase()))}</h3>${l.length ? l.map((e) => `<div class="ra"><span>${e.all ? 'Hele dag' : e.s < d ? 'Tot ' + clock(e.e) : clock(e.s)}</span><b>${esc(e.t)}</b></div>`).join('') : '<div class="ra"><b>Geen afspraken</b></div>'}`; }
  return out ? `<div class="rag">${out}</div>` : '';
}
const restNext = (n) => { if ((cfg.restag || 'eerst') !== 'eerst') return ''; const q = (ui.events || []).find((e) => (!cfg.restcal || e.c === cfg.restcal) && !e.all && e.s > n && sameDay(e.s, day0())); return q ? `<p style="margin-top:10px">${clock(q.s)} ${esc(q.t)}</p>` : ''; };
const restPrice = () => { const q = cfg.restprijs && priceNow(); return q && q.k !== 'voorbij' ? `<p style="margin-top:10px">${q.k === 'nu' ? 'Goedkope stroom tot ' + hm(q.b.e) : (q.k === 'morgen' ? 'Morgen g' : 'G') + 'oedkope stroom van ' + hm(q.b.s) + ' tot ' + hm(q.b.e)}</p>` : ''; };
function restExtra(fld) {
  const c = ids('calendar'), o = (v, l, x) => `<option value="${esc(v)}" ${v === x ? 'selected' : ''}>${esc(l)}</option>`;
  return (c.length && cfg.cal !== '-' ? fld('Agenda op het rustscherm', `<select id="c-restag" data-c="cfg" data-v="restag">${RESTAG.map(([v, l]) => o(v, l, cfg.restag || 'eerst')).join('')}</select>`) + (cals().length > 1 && cfg.restag !== 'niet' ? fld('Welke agenda', `<select id="c-restcal" data-c="cfg" data-v="restcal">${o('', 'Alle agenda’s', cfg.restcal || '')}${cals().map((i) => o(i, name(i), cfg.restcal || '')).join('')}</select>`) : '') : '') + (dayPrices().length || (N && N.web) ? `<div class="sb"><b style="font-weight:500">Goedkope stroom op het rustscherm</b>${sw(!!cfg.restprijs, 'restprijs', '', 'Goedkope stroom op het rustscherm')}</div>` : '');
}
ACT.restprijs = () => { setCfg('restprijs', !cfg.restprijs); render(); };
