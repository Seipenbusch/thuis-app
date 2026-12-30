'use strict';
/* Meekleuren met muziek en games, vertrekcheck, vakantiestand en de widget. */

/* ---------- wat speelt er nu, met afbeelding ---------- */
function nowArt() {
  const s = getSpot(), x = getXbox(), g = xboxGame(x);
  if (s && S[s].state === 'playing') return [at(s).entity_picture_local || at(s).entity_picture || '', at(s).media_title, at(s).media_artist];
  return g.t ? [g.p, g.t, 'Xbox'] : null;
}

/* ---------- lampen kleuren mee ---------- */
const picW = {}; let picN = 1;
window.onPic = (id, data) => { const p = picW[id]; delete picW[id]; if (p) p(data || ''); };
/* Haalt de afbeelding op als data, omdat een pagina de pixels van een andere server niet mag lezen. */
function picData(u) {
  if (N && N.pic) return new Promise((ok) => { const id = String(picN++); picW[id] = ok; N.pic(id, u); setTimeout(() => window.onPic(id, ''), 15000); });
  return fetch(u).then((r) => r.blob()).then((b) => new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); }), () => '');
}
/* De drie opvallendste kleuren die duidelijk van elkaar verschillen. Leeg bij een grijze afbeelding. */
function palette(px) {
  const bin = Array.from({ length: 24 }, () => [0, 0, 0, 0]); let n = 0;
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], g = px[i + 1], b = px[i + 2], hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo; n++; if (hi < 45 || d < 30) continue;
    const h = hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4, w = (d / hi) * (hi / 255), q = bin[Math.floor(h * 4) % 24]; q[0] += w; q[1] += r * w; q[2] += g * w; q[3] += b * w;
  }
  const out = [], l = bin.map((q, k) => ({ k, w: q[0], c: q[0] ? [q[1] / q[0], q[2] / q[0], q[3] / q[0]] : null })).filter((q) => q.w > n * 0.012).sort((a, b) => b.w - a.w);
  for (const q of l) if (out.length < 3 && out.every((o) => Math.min(Math.abs(o.k - q.k), 24 - Math.abs(o.k - q.k)) >= 3)) out.push(q);
  /* Lampen laten bleke kleuren wit lijken, dus maak ze verzadigder en op volle sterkte. */
  return out.map(({ c }) => { const hi = Math.max(...c), lo = Math.min(...c), k = lo * 0.75; return c.map((v) => Math.round((255 * (v - k)) / (hi - k))); });
}
async function artColors(p) {
  const data = await picData(/^https?:/.test(p) ? p : url + p); if (!data) return null;
  const im = new Image(); im.src = data; try { await im.decode(); } catch { return null; }
  const c = document.createElement('canvas'); c.width = c.height = 48; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, 48, 48); return palette(g.getImageData(0, 0, 48, 48).data);
}
const syncRoom = () => rooms().find((r) => r.id === cfg.sync.room && r.lights.some(canColor)) || [mainRoom(), ...rooms()].find((r) => r && r.lights.some(canColor));
let artLast = '', artT = 0, artRun = 0;
function followArt() {
  if (!cfg.sync.on || !online || hsAan()) return; const m = nowArt(), k = m && m[0] ? m[1] + '|' + m[0].split('?')[0] + '|' + (m[0].match(/cache=\w+/) || '') : '';
  if (!k || k === artLast) return; artLast = k; clearTimeout(artT); artT = setTimeout(() => paint(m[0]), 700);
}
async function paint(p) {
  const run = ++artRun, c = await artColors(p); if (run !== artRun || !cfg.sync.on) return; if (!c) { artLast = ''; return; }
  const r = syncRoom(); if (!r) return; const all = r.groep.filter((i) => live(i) && canColor(i)), l = all.some(on) ? all.filter(on) : all, b = cfg.sync.bri ? { brightness_pct: cfg.sync.bri } : all.some(on) ? {} : { brightness_pct: 50 };
  if (!c.length) return svc('light', 'turn_on', l, { color_temp_kelvin: 2700, transition: 2, ...b });
  c.forEach((q, n) => svc('light', 'turn_on', l.filter((_, i) => i % c.length === n), { rgb_color: q, transition: 2, ...b }));
}
const setSync = (k, v) => { cfg.sync = { ...cfg.sync, [k]: v }; save('cfg', cfg); };
const snap = (l) => ({ items: l.filter(live).map((i) => { const a = at(i), x = { i, on: on(i) }; if (x.on) { if (a.brightness) x.b = a.brightness; if (a.color_mode === 'color_temp' && a.color_temp_kelvin) x.k = a.color_temp_kelvin; else if (canColor(i) && a.rgb_color) x.c = a.rgb_color; } return x; }) });
ACT.sync = () => {
  const go = !cfg.sync.on, r = syncRoom(); if (!r) return toast('Geen lampen gevonden die van kleur kunnen veranderen');
  if (go) { save('before', snap(r.groep)); setSync('on', true); artLast = ''; followArt(); toast(nowArt() ? r.name + ' kleurt mee' : r.name + ' kleurt mee zodra er iets speelt'); }
  else { artRun++; clearTimeout(artT); setSync('on', false); const b = load('before', null); if (b) runSaved(b); }
  render();
};
function syncCard() {
  const l = rooms().filter((r) => r.lights.some(canColor)), r = syncRoom(), o = (v, t, c) => `<option value="${esc(v)}" ${String(v) === String(c) ? 'selected' : ''}>${esc(t)}</option>`; if (!l.length || !(getSpot() || getXbox())) return '';
  return `<section class="card"><div class="sb"><h2>Lampen kleuren mee</h2>${sw(cfg.sync.on, 'sync', '', 'Lampen kleuren mee')}</div><p class="mu">Je lampen nemen de kleuren over van je albumhoes of game. Zet je het uit, dan komt het licht van daarvoor terug.</p><label class="field">Kamer<select id="s-room" data-c="sync" data-v="room">${o('', 'Automatisch' + (r ? ': ' + r.name : ''), cfg.sync.room)}${l.map((q) => o(q.id, q.name, cfg.sync.room)).join('')}</select></label><label class="field">Helderheid<select id="s-bri" data-c="sync" data-v="bri">${o(0, 'Zoals de lamp nu staat', cfg.sync.bri)}${[20, 40, 60, 80, 100].map((v) => o(v, v + '%', cfg.sync.bri)).join('')}</select></label><p class="mu">Dit werkt zolang de app op dit toestel in beeld is. Een vaste tablet is er ideaal voor.</p></section>`;
}

/* ---------- vertrekcheck ---------- */
const plugsOn = () => ids('switch').filter((i) => on(i) && plat(i) !== 'home_connect' && !(E[i] && E[i].entity_category) && !['hue', 'homewizard'].includes(plat(i)));
const openings = () => ids('binary_sensor').filter((i) => on(i) && ['door', 'window', 'opening', 'garage_door'].includes(at(i).device_class));
function stillOn() {
  const l = rooms().map((r) => ({ t: r.name, d: (n => n + (n === 1 ? ' lamp' : ' lampen') + ' aan')(r.lights.filter(on).length), off: ['light', 'turn_off', r.lights.filter(on)] })).filter((q) => q.off[2].length), c = coffee();
  for (const [i, t] of [[getTv(), 'Televisie'], [getXbox(), 'Xbox']]) if (i && playerOn(i)) l.push({ t, d: stateText(i), off: ['media_player', 'turn_off', [i]] });
  const s = getSpot(); if (s && S[s].state === 'playing') l.push({ t: musName(s), d: at(s).media_title || 'Speelt', off: ['media_player', 'media_pause', [s]] });
  if (c && c.power && on(c.power)) l.push({ t: 'Koffieapparaat', d: 'Aan', off: ['switch', 'turn_off', [c.power]] });
  for (const i of plugsOn()) l.push({ t: name(i), d: 'Aan', keep: true, off: ['switch', 'turn_off', [i]] });
  return l;
}
const holiday = () => Object.keys(S).find((i) => dom(i) === 'automation' && at(i).id === 'thuis_vakantie' && on(i));
SHEETS.weg = () => {
  const l = stillOn(), o = openings(), cl = getClimate(), main = l.filter((q) => !q.keep), warm = cl && live(cl) && at(cl).temperature != null;
  return top2('Ik ga weg') + (o.length ? `<div class="banner"><span><b>Nog open</b><br>${o.map((i) => esc(name(i))).join(', ')}</span></div>` : '')
    + (l.length ? `<div>${l.map((q, n) => `<div class="lamp"><b><span style="font-weight:500">${esc(q.t)}</span> <span class="mu">${esc(q.d)}</span></b><button class="pill" ${act('offone', n)}>Uit</button></div>`).join('')}</div>` : '<p style="font-size:17px;font-weight:500">Alles staat uit. Fijne dag!</p>')
    + (warm ? `<label class="field">Verwarming, nu ${nl(at(cl).temperature)}°<select id="w-temp" data-c="cfg" data-v="awayTemp">${[[0, 'Laat staan'], ...[14, 15, 16, 17, 18].map((v) => [v, 'Zet op ' + v + '°'])].map(([v, t]) => `<option value="${v}" ${+cfg.awayTemp === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>` : '')
    + vacAway() + `<button class="pill main" style="height:56px" ${act('leave')}>${main.length ? 'Alles uit' : 'Klaar'}</button>` + (l.some((q) => q.keep) ? '<p class="mu">Stekkers blijven aan, want daar kan een koelkast of router op zitten. Zet ze zo nodig zelf uit.</p>' : '')
    + (holiday() ? '' : `<button class="pill" ${act('holiday')}>Langer weg? Zet de vakantiestand aan</button>`);
};
ACT.offone = (n) => { const q = stillOn()[n]; if (q) svc(...q.off); };
function leaveNow() { for (const q of stillOn().filter((x) => !x.keep)) svc(...q.off); const c = getClimate(); if (+cfg.awayTemp && c && live(c) && at(c).temperature > +cfg.awayTemp) { save('warm', at(c).temperature); svc('climate', 'set_temperature', c, { temperature: +cfg.awayTemp }); } }
ACT.leave = () => { if (cfg.sync.on) setSync('on', false); leaveNow(); const v = cfg.awayVac && vacReady(); if (v) svc('vacuum', 'start', v); closeSheet(); toast(v ? 'Tot straks! De robot gaat stofzuigen' : 'Tot straks!'); };

/* ---------- vakantiestand: draait in Home Assistant ---------- */
function holidayAuto() {
  const l = lights().filter((i) => live(i)), all = { entity_id: l };
  /* Elk half uur, met een willekeurige wachttijd die altijd klaar is voor de volgende ronde. */
  return { alias: 'Vakantiestand', description: 'Gemaakt met de app Thuis', mode: 'restart', triggers: [{ trigger: 'time_pattern', minutes: '/30' }], conditions: [{ condition: 'time', after: '15:00:00' }],
    actions: [{ delay: { seconds: '{{ range(0, 840) | random }}' } }, { choose: [{ conditions: [{ condition: 'time', after: '23:15:00' }], sequence: [{ action: 'light.turn_off', target: all }] }, { conditions: [{ condition: 'state', entity_id: 'sun.sun', state: 'below_horizon' }],
      sequence: [{ variables: { lampen: l } }, { variables: { kies: '{{ [lampen | random, lampen | random] | unique | list }}' } }, { variables: { rest: '{{ lampen | reject("in", kies) | list }}' } }, { action: 'light.turn_on', target: { entity_id: '{{ kies }}' }, data: { brightness_pct: 70 } }, { if: [{ condition: 'template', value_template: '{{ rest | length > 0 }}' }], then: [{ action: 'light.turn_off', target: { entity_id: '{{ rest }}' } }] }] }] }] };
}
ACT.holiday = async () => {
  if (!confirm('Vakantiestand aanzetten? Alles gaat uit. ’s Avonds gaan er tot ongeveer kwart voor twaalf wisselende lampen aan, alsof je thuis bent.')) return;
  try { await autoApi('POST', 'thuis_vakantie', holidayAuto()); const old = Object.keys(S).find((i) => at(i).id === 'thuis_vakantie'); if (old && !on(old)) svc('automation', 'turn_on', old); if (cfg.sync.on) setSync('on', false); leaveNow(); closeSheet(); toast('Vakantiestand staat aan. Goede reis!'); } catch (e) { toast(e.message); }
};
ACT.home = async () => { try { await autoApi('DELETE', 'thuis_vakantie'); const c = getClimate(), w = load('warm', 0); if (w && c && live(c)) { svc('climate', 'set_temperature', c, { temperature: w }); save('warm', 0); } toast('Welkom thuis!'); } catch (e) { toast(e.message); } };
const holidayBar = () => (holiday() ? `<div class="banner"><span>De vakantiestand staat aan</span><button class="pill" ${act('home')}>Ik ben terug</button></div>` : '');

/* ---------- widget op het beginscherm ---------- */
const WMAX = 4;
function widgetChoices() { return [['uit', 'Alles uit'], ...rooms().filter((r) => r.lights.length).map((r) => ['kamer:' + r.id, r.name]), ...cfg.scenes.map((q) => ['scene:' + q.n, q.n])]; }
function widgetButton(k) {
  if (k === 'uit') { const p = [getTv(), getXbox()].filter((i) => i && can(i, 256)); return { t: 'Alles uit', calls: [['light', 'turn_off', { entity_id: lights() }], ...p.map((i) => ['media_player', 'turn_off', { entity_id: i }])] }; }
  if (k.startsWith('kamer:')) { const r = rooms().find((x) => x.id === k.slice(6)); return r && r.lights.length ? { t: r.name, toggle: r.groep } : null; }
  const q = cfg.scenes.find((x) => 'scene:' + x.n === k); if (!q) return null; const off = q.items.filter((x) => !x.on).map((x) => x.i);
  return { t: q.n, calls: [...(off.length ? [['light', 'turn_off', { entity_id: off }]] : []), ...q.items.filter((x) => x.on).map((x) => ['light', 'turn_on', { entity_id: x.i, ...sceneData(x) }])] };
}
let widgetLast = '';
function pushWidget() {
  if (!N || !N.widget || !tok || !ready || !Object.keys(E).length) return;
  const j = JSON.stringify({ urls: [...new Set([home, away].filter(Boolean))], cid: clientId(), refresh: tok.refresh, knoppen: cfg.widget.map(widgetButton).filter(Boolean).slice(0, WMAX) });
  if (j !== widgetLast) { widgetLast = j; N.widget(j); }
}
ACT.widget = (k) => { const l = cfg.widget; if (l.includes(k)) cfg.widget = l.filter((x) => x !== k); else if (l.length >= WMAX) return toast('Er passen vier knoppen op de widget'); else cfg.widget = [...l, k]; save('cfg', cfg); pushWidget(); render(); };
ACT.widgetpin = () => N.pin();
PAGES.widget = () => { const c = widgetChoices(), l = cfg.widget.filter((k) => c.some(([q]) => q === k)); return back('meer', 'Instellingen') + head('Widget') + `<section class="card"><div><h2>Kies tot vier knoppen</h2><p class="mu">De volgorde waarin je ze aantikt, is de volgorde op de widget.</p></div><div class="wrap">${c.map(([k, t]) => `<button class="pill" aria-pressed="${l.includes(k)}" ${act('widget', k)}>${l.includes(k) ? l.indexOf(k) + 1 + '. ' : ''}${esc(t)}</button>`).join('')}</div><p class="mu">Een kamer gaat aan of uit, afhankelijk van hoe hij nu staat. Buitenshuis werkt de widget als je bij Instellingen een adres voor buitenshuis hebt ingevuld.</p></section><button class="pill main" ${act('widgetpin')} ${l.length ? '' : 'disabled'}>Zet op mijn beginscherm</button>`; };

document.addEventListener('change', (e) => { const { c, v } = e.target.dataset; if (c === 'sync') { setSync(v, v === 'bri' ? +e.target.value : e.target.value); artLast = ''; e.target.blur(); followArt(); render(); } });
