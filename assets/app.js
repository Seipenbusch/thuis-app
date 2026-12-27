'use strict';
/* Thuis: bediening voor Home Assistant. Praat rechtstreeks met de server via WebSocket. */
const N = window.ThuisApp || null; // brug naar Android; ontbreekt in een gewone browser
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const nl = (v, d = 1) => Number(v).toLocaleString('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d });
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

let home = load('url', ''), away = load('url2', ''), url = home, tok = load('tok', null); // home: thuisadres, away: adres buitenshuis, url: wat nu in gebruik is
let ws = null, seq = 1, wait = {}, online = false, ready = false, retry = 0, problem = '', heard = 0, offSince = Date.now(), pinged = 0, busyConnect = false;
let drops = load('drops', []), subs = {};
let S = {}, E = {}, D = {}, A = {}, prefs = null;
const cfg = Object.assign({ tv: '', xbox: '', spotify: '', climate: '', coffee: '', weather: '', power: '', imp: [], exp: [], gas: [], act: {}, scenes: [], theme: 'auto', awake: false, repo: '', sync: { on: false, room: '', bri: 0 }, awayTemp: 0, widget: ['uit'], cal: '', bell: '', cam: '', rest: null, nightdim: true, tflash: '' }, load('cfg', {}));
const ui = { tab: 'thuis', room: null, range: 'dag', bar: null, gasBar: null, drag: false, update: null, updating: false, checked: '', games: null, lists: load('lists', null), stats: {}, confirmLogout: false };
if (cfg.hdmi) { cfg.act = { Gamen: { input: 'src:' + cfg.hdmi }, ...cfg.act }; delete cfg.hdmi; save('cfg', cfg); }
let cfgStamp = load('cfgStamp', 0);

/* ---------- verbinding ---------- */
const clean = (u) => { u = u.trim().replace(/\/+$/, ''); if (u && !/^https?:\/\//i.test(u)) u = 'http://' + u; try { const x = new URL(u); return x.protocol + '//' + x.host; } catch { return ''; } };
const clientId = () => ((tok && tok.cid) || home) + '/';
const backUrl = () => url + '/?thuis=1';
function startLogin() {
  const st = Math.random().toString(36).slice(2) + Date.now().toString(36);
  save('state', st);
  const u = url + '/auth/authorize?response_type=code&client_id=' + encodeURIComponent(clientId()) + '&redirect_uri=' + encodeURIComponent(backUrl()) + '&state=' + st;
  if (N) N.login(u, backUrl()); else location.href = u;
}
function timed(ms) { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; }
async function token(body) {
  const r = await fetch(url + '/auth/token', { method: 'POST', signal: timed(8000), body: new URLSearchParams({ ...body, client_id: clientId() }) });
  if (!r.ok) { const e = new Error('token'); e.denied = r.status === 400 || r.status === 401 || r.status === 403; throw e; }
  return r.json();
}
async function access() {
  if (tok.access && tok.until > Date.now() + 60000) return tok.access;
  const t = await token({ grant_type: 'refresh_token', refresh_token: tok.refresh });
  tok = { ...tok, access: t.access_token, until: Date.now() + t.expires_in * 1000 }; save('tok', tok);
  return tok.access;
}
function logout() {
  if (tok) fetch(url + '/auth/token', { method: 'POST', body: new URLSearchParams({ token: tok.refresh, action: 'revoke' }) }).catch(() => {});
  tok = null; save('tok', null); if (N && N.widget) N.widget(''); if (ws) { ws.onclose = null; ws.close(); ws = null; } ready = online = false; S = {}; url = home; problem = ''; render();
}
function call(type, data = {}) {
  return new Promise((ok, no) => {
    if (!ws || ws.readyState !== 1) return no(new Error('Geen verbinding'));
    const id = seq++; const t = setTimeout(() => { delete wait[id]; no(new Error('Home Assistant reageert niet')); }, 20000);
    wait[id] = { ok, no, t }; ws.send(JSON.stringify({ id, type, ...data }));
  });
}
let timer = null;
function again() { clearTimeout(timer); if (!tok) return; timer = setTimeout(connect, Math.min(10000, 500 * 2 ** retry++)); }
const offline = () => !online && Date.now() - offSince > 6000; // korte haperingen niet melden
/* Verbreekt meteen, zonder te wachten tot een dode verbinding zichzelf afmeldt. */
function drop(why) {
  const w = ws; ws = null; if (w) { w.onmessage = w.onclose = null; try { w.close(); } catch {} }
  if (online) { offSince = Date.now(); drops = [{ t: offSince, why }, ...drops].slice(0, 8); save('drops', drops); }
  online = false; pinged = 0;
  for (const p of Object.values(wait)) { clearTimeout(p.t); p.no(new Error('Verbinding verbroken')); } wait = {};
  problem = 'Home Assistant is niet bereikbaar op ' + url; setTimeout(render, 6100); render(); again();
}
async function connect() {
  clearTimeout(timer); timer = null;
  if (!tok || busyConnect || (ws && ws.readyState < 2)) return;
  busyConnect = true; let a;
  try { a = await access(); } catch (e) {
    busyConnect = false;
    if (e.denied) { problem = 'Je bent uitgelogd. Log opnieuw in.'; tok = null; save('tok', null); ready = false; url = home; }
    else { problem = 'Home Assistant is niet bereikbaar op ' + url; if (away) url = url === home ? away : home; again(); }
    online = false; return render();
  }
  busyConnect = false;
  const w = ws = new WebSocket(url.replace(/^http/, 'ws') + '/api/websocket');
  setTimeout(() => { if (w === ws && !online) { if (away) url = url === home ? away : home; drop('Verbinden duurde te lang'); } }, 12000);
  w.onmessage = (m) => {
    if (w !== ws) return;
    heard = Date.now(); pinged = 0;
    for (const d of [].concat(JSON.parse(m.data))) {
      if (d.type === 'auth_required') w.send(JSON.stringify({ type: 'auth', access_token: a }));
      else if (d.type === 'auth_invalid') { tok.until = 0; drop('Inlogsleutel verlopen'); return; }
      else if (d.type === 'auth_ok') { seq = 1; wait = {}; subs = {}; begin(); }
      else if (d.type === 'result' || d.type === 'pong') { const p = wait[d.id]; if (p) { clearTimeout(p.t); delete wait[d.id]; d.type === 'pong' || d.success ? p.ok(d.result) : p.no(new Error(d.error?.message || 'Mislukt')); } }
      else if (d.type === 'event') (subs[d.id] || event)(d.event);
    }
  };
  w.onclose = (e) => { if (w !== ws) return; if (!online && away) url = url === home ? away : home; drop('Verbroken door netwerk of server (code ' + e.code + ')'); };
}
/* Elke paar seconden: is er lang niets gehoord, vraag dan een teken van leven. */
function pulse() {
  if (!tok || document.hidden) return;
  if (!online) { if (!ws && !busyConnect && !timer) connect(); return; }
  if (pinged && Date.now() - pinged > 8000) return drop('Geen antwoord van de server');
  if (!pinged && Date.now() - heard > 15000) { pinged = Date.now(); call('ping').catch(() => {}); }
}
setInterval(pulse, 4000);
const reached = (ms = 7000) => new Promise((ok) => { const t = Date.now(); (function f() { if (online || Date.now() - t > ms) ok(); else setTimeout(f, 150); })(); });
async function begin() {
  try {
    await call('subscribe_events', { event_type: 'state_changed' });
    const [st] = await Promise.all([call('get_states'), registries()]);
    S = {}; for (const s of st) S[s.entity_id] = s;
    online = ready = true; problem = ''; retry = 0;
    if (drops[0] && !drops[0].d) { drops[0].d = Date.now() - drops[0].t; save('drops', drops); }
    render(); syncCfg();
    for (const t of ['area', 'device', 'entity']) call('subscribe_events', { event_type: t + '_registry_updated' }).catch(() => {});
    prefs = await call('energy/get_prefs').catch(() => null);
    loadStats(true); extras(); followWeather(); beginExtra(); render();
    call('auth/current_user').then((u) => { ui.admin = u.is_admin; }, () => {});
  } catch (e) { drop('Ophalen mislukte: ' + e.message); }
}
async function registries() {
  const by = (l, k) => Object.fromEntries(l.map((x) => [x[k], x]));
  const [e, d, a] = await Promise.all(['entity', 'device', 'area'].map((t) => call('config/' + t + '_registry/list').catch(() => [])));
  E = by(e, 'entity_id'); D = by(d, 'id'); A = by(a, 'area_id');
}
let regT = null;
function event(ev) {
  if (ev.event_type === 'state_changed') { const { entity_id: i, new_state: n, old_state: o } = ev.data; watchBell(i, n, o); if (n) S[i] = n; else delete S[i]; soon(); }
  else if (/_registry_updated$/.test(ev.event_type)) { clearTimeout(regT); regT = setTimeout(() => registries().then(render, () => {}), 800); }
}
/* Wat een speler nu kan verschilt per moment: Spotify zonder actieve speaker kan bijvoorbeeld alleen een speaker kiezen. */
const NEED = { turn_on: 128, turn_off: 256, volume_set: 4, volume_mute: 8, volume_up: 1028, volume_down: 1028, media_previous_track: 16, media_next_track: 32, media_play: 16384, media_pause: 1, play_media: 512, select_source: 2048 };
const can = (i, bit) => !!(at(i).supported_features & bit);
async function svc(domain, service, ids, data) {
  if (!ids || !ids.length) return;
  if (domain === 'media_player' && NEED[service]) {
    const l = [].concat(ids), ok = l.filter((i) => can(i, NEED[service])); if (!ok.length) return toast(cannot(l[0], service)); ids = ok;
  }
  if (!online) { connect(); await reached(); }
  return call('call_service', { domain, service, service_data: data || {}, target: { entity_id: [].concat(ids) } }).catch((e) => toast(e.message));
}

/* ---------- instellingen delen tussen tablet en telefoon ---------- */
const SHARED = ['tv', 'xbox', 'spotify', 'climate', 'coffee', 'weather', 'power', 'imp', 'exp', 'gas', 'scenes', 'repo', 'act', 'cal', 'bell', 'cam', 'tflash'];
async function syncCfg() {
  try {
    const r = await call('frontend/get_user_data', { key: 'thuis_app' }); const v = r && r.value;
    if (v && v.stamp > cfgStamp) { for (const k of SHARED) if (k in v) cfg[k] = v[k]; cfgStamp = v.stamp; save('cfg', cfg); save('cfgStamp', cfgStamp); loadStats(true); render(); }
    else if (cfgStamp && (!v || v.stamp < cfgStamp)) pushCfg();
  } catch {}
}
function pushCfg() { const value = { stamp: cfgStamp }; for (const k of SHARED) value[k] = cfg[k]; call('frontend/set_user_data', { key: 'thuis_app', value }).catch(() => {}); }
function setCfg(k, v) { cfg[k] = v; save('cfg', cfg); if (SHARED.includes(k)) { cfgStamp = Date.now(); save('cfgStamp', cfgStamp); if (online) pushCfg(); } }

/* ---------- apparaten vinden ---------- */
const dom = (i) => i.split('.')[0];
const at = (i) => (S[i] && S[i].attributes) || {};
const name = (i) => at(i).friendly_name || i;
const live = (i) => S[i] && !['unavailable', 'unknown'].includes(S[i].state);
const plat = (i) => (E[i] && E[i].platform) || '';
const uid = (i) => String((E[i] && E[i].unique_id) || '');
const shown = (i) => !E[i] || (!E[i].hidden_by && !E[i].disabled_by);
const area = (i) => { const e = E[i]; return e ? e.area_id || (D[e.device_id] && D[e.device_id].area_id) || null : null; };
const ids = (d) => Object.keys(S).filter((i) => dom(i) === d && shown(i)).sort((a, b) => name(a).localeCompare(name(b), 'nl'));
const on = (i) => S[i] && S[i].state === 'on';
const lights = () => ids('light').filter((i) => !at(i).is_hue_group && !Array.isArray(at(i).entity_id) && !(E[i] && E[i].entity_category));
const pick = (k, list, test) => (cfg[k] === '-' ? '' : S[cfg[k]] ? cfg[k] : list.find(test) || '');
const players = () => ids('media_player');
const getTv = () => { const l = players(); return pick('tv', l, (i) => plat(i) === 'samsungtv') || (cfg.tv === '-' ? '' : l.find((i) => at(i).device_class === 'tv') || ''); };
const getXbox = () => pick('xbox', players(), (i) => plat(i) === 'xbox');
const getSpot = () => pick('spotify', players(), (i) => /^spotify/.test(plat(i)));
const getClimate = () => pick('climate', ids('climate'), () => true);
/* Wat speelt er op de Xbox? De console herkent niet elke game, het Xbox-profiel weet het dan vaak wel. */
const noGame = (t) => !t || /^(home|xbox home|xbox|start|startscherm|dashboard|online|offline|unknown|unavailable|none)$/i.test(String(t).trim());
function xboxGame(x) {
  if (!x || !playerOn(x)) return { t: '', p: '' };
  const a = at(x), mine = (d, re) => Object.keys(S).filter((i) => dom(i) === d && plat(i) === 'xbox' && !(E[i] && E[i].config_subentry_id) && re.test(uid(i))), pics = a.entity_picture_local || a.entity_picture || '';
  if (!noGame(a.media_title)) return { t: a.media_title, p: pics };
  const n = mine('sensor', /now_playing$/).find((i) => live(i) && !noGame(S[i].state));
  if (n) { const g = mine('image', /now_playing$/).find((i) => live(i) && uid(i) === uid(n)) || mine('image', /now_playing$/).find(live); return { t: S[n].state, p: (g && at(g).entity_picture) || at(n).entity_picture || '' }; }
  const st = mine('sensor', /_status$/).find((i) => live(i) && !noGame(S[i].state) && !/^(last seen|laatst|online|offline)/i.test(S[i].state));
  return { t: st ? S[st].state : '', p: '' };
}
const playerOn = (i) => live(i) && !['off', 'standby'].includes(S[i].state);
function coffee() {
  if (cfg.coffee === '-') return null;
  const part = (l, re) => l.find((i) => re.test(uid(i)));
  const hc = Object.keys(S).filter((i) => plat(i) === 'home_connect');
  const sel = hc.find((i) => dom(i) === 'select' && /Root\.(SelectedProgram|ActiveProgram)$/.test(uid(i)) && (at(i).options || []).some((o) => /coffee_maker/.test(o)))
    || hc.find((i) => /CoffeeMaker/.test(uid(i)));
  if (!sel) return null;
  const root = uid(sel).split('-BSH.')[0].split('-ConsumerProducts.')[0];
  const mine = hc.filter((i) => uid(i).startsWith(root) || (E[sel].device_id && E[i].device_id === E[sel].device_id));
  const c = { selected: part(mine, /Root\.SelectedProgram$/), active: part(mine, /Root\.ActiveProgram$/), power: mine.find((i) => dom(i) === 'switch' && /PowerState$/.test(uid(i))), state: mine.find((i) => dom(i) === 'sensor' && /OperationState$/.test(uid(i))), stop: mine.find((i) => dom(i) === 'button' && /Stop/i.test(uid(i))), any: sel };
  const src = [c.selected, c.active].find((i) => i && (at(i).options || []).length);
  c.options = ((src && at(src).options) || []).filter((o) => /coffee_maker_program_(beverage|coffee_world)/.test(o));
  return c;
}
const DRINK = { caffe_crema: 'Caffè crema', caffe_grande: 'Caffè grande', caffe_latte: 'Caffè latte', coffee: 'Koffie', x_l_coffee: 'XL-koffie', hot_water: 'Heet water', milk_froth: 'Melkschuim', warm_milk: 'Warme melk', espresso_doppio: 'Dubbele espresso', cafe_au_lait: 'Café au lait', cafe_con_leche: 'Café con leche' };
const drink = (o) => { const k = String(o).replace(/^.*_program_(beverage|coffee_world)_/, ''); const t = DRINK[k] || k.replace(/_/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };
const OPS = { inactive: 'Stand-by', ready: 'Klaar voor gebruik', run: 'Wordt gezet', delayedstart: 'Start zo', delayed_start: 'Start zo', pause: 'Gepauzeerd', actionrequired: 'Kijk even bij het apparaat', action_required: 'Kijk even bij het apparaat', finished: 'Klaar', error: 'Storing', aborting: 'Stopt' };
function rooms() {
  const m = {};
  const put = (i, k) => { const a = area(i) || '-'; (m[a] = m[a] || { id: a, name: a === '-' ? 'Overig' : (A[a] && A[a].name) || a, lights: [], climate: [], media: [], sw: [], scenes: [] })[k].push(i); };
  lights().forEach((i) => put(i, 'lights')); ids('climate').forEach((i) => put(i, 'climate'));
  const tv = getTv();
  players().filter((i) => i !== getSpot() && (i === tv || plat(i) !== 'dlna_dmr')).forEach((i) => put(i, 'media'));
  ids('switch').filter((i) => plat(i) !== 'home_connect' && !(E[i] && E[i].entity_category) && !['hue', 'homewizard'].includes(plat(i))).forEach((i) => put(i, 'sw'));
  ids('scene').filter(area).forEach((i) => put(i, 'scenes'));
  const c = coffee(), ca = c && area(c.any); if (ca) { if (!m[ca]) { put(c.any, 'sw'); m[ca].sw = []; } m[ca].coffee = true; }
  return Object.values(m).sort((a, b) => (a.id === '-') - (b.id === '-') || b.lights.length - a.lights.length || a.name.localeCompare(b.name, 'nl'));
}

const cannot = (i, s) => (!live(i) ? name(i) + ' is niet bereikbaar' : i === getTv() && s === 'turn_on' ? 'Je tv kan nu niet op afstand aan. Zet hem aan met de afstandsbediening.' : i === getSpot() && !at(i).supported_features ? 'Spotify op afstand bedienen kan alleen met Premium' : name(i) + ' kan dit op dit moment niet');

/* ---------- Spotify ---------- */
const spotReady = (s) => can(s, 16384);
/* Zorgt dat er een speaker actief is. Geeft false als dat niet lukt. */
async function spotWake(speaker) {
  const s = getSpot(); if (!s || !live(s)) { toast('Spotify is niet bereikbaar'); return false; }
  if (!at(s).supported_features) { toast(cannot(s)); return false; }
  const l = at(s).source_list || [], last = load('speaker', ''), to = speaker && l.includes(speaker) ? speaker : spotReady(s) ? '' : l.includes(last) ? last : l.length === 1 ? l[0] : '';
  if (!to) { if (spotReady(s)) { if (speaker) toast(speaker + ' is nu niet beschikbaar'); return true; } toast(l.length ? 'Kies eerst een speaker bij Entertainment' : 'Geen speaker gevonden. Open Spotify op je telefoon of speaker en tik op Zoek speakers.'); return false; }
  if (at(s).source === to && spotReady(s)) return true;
  await svc('media_player', 'select_source', s, { source: to }); save('speaker', to);
  for (let n = 0; n < 24 && !(spotReady(s) && at(s).source === to); n++) await nap(350);
  if (spotReady(s)) return true;
  toast('Spotify start niet op ' + to + '. Speel daar eerst zelf even iets af.'); return false;
}
async function spot(service, data) { const s = getSpot(); if (service === 'media_pause' ? spotReady(s) : await spotWake()) return svc('media_player', service, s, data); }
async function spotOn(source) { if (await spotWake(source) && S[getSpot()].state !== 'playing') svc('media_player', 'media_play', getSpot()); }
async function findSpeakers() { ui.seek = true; render(); try { await call('call_service', { domain: 'homeassistant', service: 'reload_config_entry', service_data: {}, target: { entity_id: getSpot() } }); await nap(3500); } catch (e) { toast('Zoeken lukt niet. ' + e.message); } ui.seek = false; exT.s = 0; render(); }

/* ---------- licht ---------- */
const COL = [['Warm', '#ffc861', 2200], ['Zacht wit', '#ffe7b0', 2700], ['Daglicht', '#cfe3ff', 5500], ['Roze', '#ff9db3', [255, 70, 120]], ['Paars', '#c3a6ff', [150, 80, 255]], ['Blauw', '#7db0ff', [40, 110, 255]]];
const modes = (i) => at(i).supported_color_modes || [];
const canColor = (i) => modes(i).some((m) => ['hs', 'xy', 'rgb', 'rgbw', 'rgbww'].includes(m));
const canTemp = (i) => modes(i).includes('color_temp');
const canDim = (i) => modes(i).some((m) => m !== 'onoff');
const lit = (l) => { const x = l.filter(on); return x.length ? x : l.filter(live); };
const pct = (l) => { const x = l.filter((i) => on(i) && at(i).brightness); return x.length ? Math.max(1, Math.round(x.reduce((n, i) => n + at(i).brightness, 0) / x.length / 2.55)) : null; };
function setColor(l, c) {
  const t = lit(l), v = c[2];
  if (Array.isArray(v)) return svc('light', 'turn_on', t.filter(canColor), { rgb_color: v });
  return svc('light', 'turn_on', t.filter((i) => canTemp(i) || canColor(i)), { color_temp_kelvin: v });
}
const dot = (i) => { if (!on(i)) return 'transparent'; const c = at(i).rgb_color; return c ? `rgb(${c.join(',')})` : '#ffc861'; };
let last = 0, tail = null;
function dim(l, v, end) { clearTimeout(tail); const go = () => { last = Date.now(); const t = lit(l), d = t.filter(canDim), o = t.filter((i) => !canDim(i) && !on(i)); if (d.length) svc('light', 'turn_on', d, { brightness_pct: v }); if (o.length && end) svc('light', 'turn_on', o); }; if (end || Date.now() - last > 300) go(); else tail = setTimeout(go, 300); }

/* ---------- scènes ---------- */
const mainRoom = () => { const t = getTv(), a = t && area(t), r = rooms(); return r.find((x) => x.id === a && x.lights.length) || r.find((x) => x.lights.length && x.id !== '-') || r.find((x) => x.lights.length); };
const ACTDEF = { Goedemorgen: { light: 'sfeer', room: '', bri: 70, col: 'Zacht wit', fade: 10, coffee: true, list: '', speaker: '', vol: 20 },  Film: { light: 'sfeer', room: '', bri: 15, col: 'Warm', pause: true, xoff: false, input: '', keys: '', wait: 4 }, Gamen: { light: 'sfeer', room: '', bri: 30, col: 'Paars', pause: true, input: '', keys: '', wait: 4 } };
const getAct = (n) => ({ ...ACTDEF[n], ...((cfg.act || {})[n] || {}) });
const setAct = (n, k, v) => { putAct(n, k, v); if (n === 'Film') followFilm(); };
const putAct = (n, k, v) => setCfg('act', { ...cfg.act, [n]: { ...((cfg.act || {})[n] || {}), [k]: v } });
/* Opdrachten om lampen aan te zetten, per soort lamp. Ook gebruikt voor automatiseringen. */
function lampOn(l, p, col, fade) {
  const c = COL.find((x) => x[0] === col), v = c && c[2], t = fade ? { transition: fade * 60 } : {}, out = [], rest = [];
  const fits = l.filter((i) => canDim(i) && c && (Array.isArray(v) ? canColor(i) : canTemp(i) || canColor(i)));
  if (fits.length) out.push([fits, { brightness_pct: p, ...(Array.isArray(v) ? { rgb_color: v } : { color_temp_kelvin: v }), ...t }]);
  const dims = l.filter((i) => canDim(i) && !fits.includes(i)); if (dims.length) out.push([dims, { brightness_pct: p, ...t }]);
  const plain = l.filter((i) => !canDim(i)); if (plain.length) out.push([plain, {}]);
  return out;
}
function mood(a) {
  if (a.light === 'niet') return;
  if (a.light.startsWith('scene:')) { const q = cfg.scenes.find((x) => x.n === a.light.slice(6)); return q && runSaved(q); }
  const r = rooms().find((x) => x.id === a.room) || mainRoom(); if (!r) return;
  for (const [l, d] of lampOn(r.lights.filter((i) => live(i) && canDim(i)), a.bri, a.col)) svc('light', 'turn_on', l, d);
}
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
const remoteOf = (t) => { const d = E[t] && E[t].device_id, l = ids('remote'); return l.find((i) => d && E[i] && E[i].device_id === d) || l.find((i) => plat(i) === plat(t)) || ''; };
const keyList = (k) => String(k || '').toUpperCase().split(/[^A-Z0-9_]+/).filter(Boolean).map((x) => (x.startsWith('KEY_') ? x : 'KEY_' + x)).slice(0, 20);
async function sendKeys(keys) {
  const t = getTv(), m = t && remoteOf(t); if (!m) return toast('Geen afstandsbediening van de tv gevonden in Home Assistant');
  if (keys.length) await svc('remote', 'send_command', m, { command: keys, delay_secs: 0.4 });
}
async function setInput(a) {
  const t = getTv(), v = a.input; if (!t || !v || v === 'xbox') return;
  if (v.startsWith('key:')) return sendKeys([v.slice(4)]);
  if (v === 'reeks') return sendKeys(keyList(a.keys));
  if (v.startsWith('src:')) return svc('media_player', 'select_source', t, { source: v.slice(4) });
  if (v.startsWith('via:')) { const [i, n] = split(v.slice(4)); return svc('media_player', 'select_source', i, { source: n }); }
}
async function tvTo(a) {
  const t = getTv(); if (!t) return;
  if (!playerOn(t)) { if (a.input !== 'xbox') await svc('media_player', 'turn_on', t); for (let n = 0; n < 20 && !playerOn(t); n++) await nap(1000); await nap(a.wait * 1000); }
  await setInput(a);
}
const pauseMusic = () => { const s = getSpot(); if (s && S[s].state === 'playing') svc('media_player', 'media_pause', s); };
const RUN = {
  async Goedemorgen() { toast('Goedemorgen!'); const l = morningSteps(), a = getAct('Goedemorgen'); for (const [d, v, i, x] of l.filter((q) => q[0] !== 'media_player')) svc(d, v, i, x); const m = l.filter((q) => q[0] === 'media_player' && q[1] !== 'select_source'); if (m.length && await spotWake(a.speaker)) for (const [d, v, i, x] of m) await svc(d, v, i, x); },
  Film() { const a = getAct('Film'), x = getXbox(); mood(a); if (a.pause) pauseMusic(); if (a.xoff && x && playerOn(x)) svc('media_player', 'turn_off', x); tvTo(a); },
  Gamen() { const a = getAct('Gamen'), x = getXbox(); mood(a); if (a.pause) pauseMusic(); if (x && !playerOn(x)) svc('media_player', 'turn_on', x); tvTo(a); },
  'Alles uit'() { svc('light', 'turn_off', lights().filter(on)); pauseMusic(); svc('media_player', 'turn_off', [getTv(), getXbox()].filter((i) => i && playerOn(i))); }
};
function saveScene() {
  const n = prompt('Naam van de scène. De lampen zoals ze nu staan worden bewaard.', ''); if (!n || !n.trim()) return;
  const { items } = snap(lights());
  setCfg('scenes', [...cfg.scenes.filter((s) => s.n !== n.trim()), { n: n.trim().slice(0, 30), items }]); toast('Scène ' + n.trim() + ' is bewaard'); render();
}
function runSaved(s) {
  svc('light', 'turn_off', s.items.filter((x) => !x.on && on(x.i)).map((x) => x.i));
  for (const x of s.items.filter((y) => y.on && S[y.i])) svc('light', 'turn_on', x.i, sceneData(x));
}
const sceneData = (x) => ({ ...(x.b ? { brightness: x.b } : {}), ...(x.k ? { color_temp_kelvin: x.k } : x.c ? { rgb_color: x.c } : {}) });

/* ---------- automatiseringen: draaien in Home Assistant, ook als dit toestel uit staat ---------- */
let apiN = 1; const apiW = {};
window.onApi = (id, code, text) => { const p = apiW[id]; if (!p) return; delete apiW[id]; let j = {}; try { j = JSON.parse(text); } catch {} code >= 200 && code < 300 ? p.ok(j) : p.no(new Error(code === 401 || code === 403 ? 'Je account mag geen automatiseringen wijzigen. Log in als beheerder.' : code === 404 ? 'Home Assistant kan hier geen automatiseringen opslaan' : j.message || 'Opslaan is mislukt')); };
async function autoApi(method, id, body) {
  const a = await access(), path = '/api/config/automation/config/' + id, b = body ? JSON.stringify(body) : '';
  if (N && N.api) return new Promise((ok, no) => { const n = String(apiN++); apiW[n] = { ok, no }; N.api(n, method, url, path, b, a); });
  const r = await fetch(url + path, { method, body: b || undefined, headers: { Authorization: 'Bearer ' + a, 'Content-Type': 'application/json' } });
  return new Promise((ok, no) => { apiW.f = { ok, no }; r.text().then((t) => window.onApi('f', r.status, t)); });
}
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], DNL = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'];
const NEWAUTO = () => ({ n: '', on: 'onder', t: '07:00', off: 0, days: [0, 1, 2, 3, 4, 5, 6], sensor: '', dark: true, doe: 'aan', rooms: [], bri: 60, col: 'Warm', fade: 0, na: 0, scene: '', psens: '', watt: 5, wacht: 3, msg: '', flash: true });
const motion = () => ids('binary_sensor').filter((i) => ['motion', 'occupancy', 'presence'].includes(at(i).device_class));
const target = (m) => (m.rooms.length ? rooms().filter((r) => m.rooms.includes(r.id)).flatMap((r) => r.lights) : lights());
const pad = (v) => String(v).padStart(2, '0');
function buildAuto(m) {
  const sun = (e) => ({ trigger: 'sun', event: e, offset: (m.off < 0 ? '-' : '') + pad(Math.floor(Math.abs(m.off) / 60)) + ':' + pad(Math.abs(m.off) % 60) + ':00' });
  const trig = { tijd: { trigger: 'time', at: m.t + ':00' }, onder: sun('sunset'), op: sun('sunrise'), beweging: { trigger: 'state', entity_id: m.sensor, to: 'on' }, weg: { trigger: 'numeric_state', entity_id: 'zone.home', below: 1 }, thuis: { trigger: 'numeric_state', entity_id: 'zone.home', above: 0 }, klaar: { trigger: 'numeric_state', entity_id: m.psens, below: +m.watt, for: { minutes: +m.wacht } } }[m.on];
  const cond = []; if (m.days.length < 7) cond.push({ condition: 'time', weekday: m.days.map((d) => DAYS[d]) });
  if (m.dark && ['beweging', 'thuis', 'tijd'].includes(m.on)) cond.push({ condition: 'state', entity_id: 'sun.sun', state: 'below_horizon' });
  const act = [], q = m.doe === 'scene' && cfg.scenes.find((x) => x.n === m.scene), l = q ? q.items.map((x) => x.i) : target(m), fade = m.fade ? { transition: m.fade * 60 } : {};
  const add = (s, e, d) => e.length && act.push({ action: 'light.' + s, target: { entity_id: e }, ...(Object.keys(d || {}).length ? { data: d } : {}) });
  if (m.doe === 'melding') act.push(...noteActions(m, l));
  else if (m.doe === 'morgen') for (const [d, v, i, x] of morningSteps()) { act.push({ action: d + '.' + v, target: { entity_id: [].concat(i) }, ...(x ? { data: x } : {}), ...(d === 'media_player' ? { continue_on_error: true } : {}) }); if (v === 'select_source') act.push({ delay: { seconds: 5 } }); }
  else if (m.doe === 'uit') add('turn_off', l, fade);
  else if (q) { add('turn_off', q.items.filter((x) => !x.on).map((x) => x.i)); for (const x of q.items.filter((y) => y.on)) add('turn_on', [x.i], { ...sceneData(x), ...(x.b ? fade : {}) }); }
  else for (const [e, d] of lampOn(l, m.bri, m.col, m.fade)) add('turn_on', e, d);
  if (m.na && ['aan', 'scene'].includes(m.doe)) { act.push(m.on === 'beweging' ? { wait_for_trigger: [{ trigger: 'state', entity_id: m.sensor, to: 'off', for: { minutes: m.na } }] } : { delay: { minutes: m.na } }); add('turn_off', q ? q.items.filter((x) => x.on).map((x) => x.i) : l); }
  return { alias: m.n, description: 'Gemaakt met de app Thuis', mode: 'restart', triggers: [trig], conditions: cond, actions: act, variables: { thuis: { ...m, id: undefined } } };
}
const mins = (v) => (v >= 60 && v % 60 === 0 ? v / 60 + ' uur' : v + ' min');
function tellAuto(m) {
  const o = m.off ? mins(Math.abs(m.off)) + (m.off < 0 ? ' voor ' : ' na ') : 'Bij ', w = { tijd: 'Om ' + m.t, onder: o + 'zonsondergang', op: o + 'zonsopkomst', beweging: 'Bij beweging, ' + name(m.sensor), weg: 'Als iedereen weg is', thuis: 'Als iemand thuiskomt', klaar: 'Als ' + name(m.psens) + ' klaar is' }[m.on];
  const d = m.days.length === 7 ? '' : m.days.join() === '0,1,2,3,4' ? ', werkdagen' : m.days.join() === '5,6' ? ', weekend' : ', ' + m.days.map((x) => DNL[x]).join(' ');
  const where = m.rooms.length ? rooms().filter((r) => m.rooms.includes(r.id)).map((r) => r.name).join(', ') : 'Alle lampen';
  if (m.doe === 'melding') return w + d + '. Melding: ' + (m.msg || m.n);
  if (m.doe === 'morgen') return w + d + '. Goedemorgen';
  return w + d + '. ' + (m.doe === 'scene' ? 'Scène ' + m.scene : where + (m.doe === 'uit' ? ' uit' : ' aan op ' + m.bri + '%')) + (m.na && m.doe !== 'uit' ? ', weer uit na ' + mins(m.na) : '');
}
async function loadAutos() {
  const l = Object.keys(S).filter((i) => dom(i) === 'automation' && String(at(i).id || '').startsWith('thuis_')), o = {};
  await Promise.all(l.map((i) => call('automation/config', { entity_id: i }).then((r) => { const m = r.config && r.config.variables && r.config.variables.thuis; if (m) o[i] = { ...NEWAUTO(), ...m, id: at(i).id, n: r.config.alias }; }, () => {})));
  ui.autos = o; render();
}
async function saveAuto() {
  const m = ui.ed; m.n = m.n.replace(/[{}%]/g, '').trim().slice(0, 40);
  if (!m.n && m.doe === 'melding') m.n = m.msg.replace(/[{}%]/g, '').trim().slice(0, 40);
  if (!m.n) m.n = tellAuto({ ...m, rooms: [], na: 0 }).split('.')[0].slice(0, 40);
  if (!m.days.length) return toast('Kies minstens een dag');
  if (m.on === 'beweging' && !S[m.sensor]) return toast('Kies een bewegingssensor');
  if (m.on === 'tijd' && !/^\d\d:\d\d$/.test(m.t)) return toast('Vul een tijd in');
  if (m.doe === 'scene' && !cfg.scenes.some((x) => x.n === m.scene)) return toast('Kies een scène');
  if (m.on === 'klaar' && !S[m.psens]) return toast('Kies de stekker van het apparaat');
  if (m.doe === 'melding' && !m.msg.trim()) return toast('Vul de tekst van de melding in');
  if (['aan', 'uit'].includes(m.doe) && !target(m).length) return toast('In deze kamer zijn geen lampen gevonden');
  ui.saving = true; render();
  try { await autoApi('POST', m.id || 'thuis_' + Date.now().toString(36), buildAuto(m)); ui.ed = null; ui.tab = 'autos'; toast(m.n + ' is bewaard'); await nap(700); await loadAutos(); }
  catch (e) { toast(e.message); }
  ui.saving = false; render();
}

/* ---------- energie ---------- */
const sensors = (dc, u) => ids('sensor').filter((i) => at(i).device_class === dc && (!u || u.test(at(i).unit_of_measurement || '')));
function meters() {
  const src = (prefs && prefs.energy_sources) || [], grid = src.filter((s) => s.type === 'grid');
  const from = (g) => (g.flow_from || (g.stat_energy_from ? [g] : [])).map((f) => f.stat_energy_from).filter(Boolean);
  const to = (g) => (g.flow_to || (g.stat_energy_to ? [g] : [])).map((f) => f.stat_energy_to).filter(Boolean);
  const kwh = ids('sensor').filter((i) => at(i).device_class === 'energy' && /^(homewizard|dsmr|dsmr_reader|p1_monitor|slimmelezer|esphome|mqtt)$/.test(plat(i)));
  const auto = (yes, no) => { const l = kwh.filter((i) => yes.test(i + ' ' + uid(i)) && !no.test(i + ' ' + uid(i))); const tar = l.filter((i) => /t(arief|ariff)?_?[12]\b|t[12]_|tariff_[12]/i.test(i + ' ' + uid(i))); const tot = l.filter((i) => !tar.includes(i)); return tar.length === 2 ? tar : tot.slice(0, 1); };
  const pw = ids('sensor').filter((i) => at(i).device_class === 'power');
  return {
    imp: cfg.imp.length ? cfg.imp : grid.flatMap(from).length ? grid.flatMap(from) : auto(/import|consum|afgenomen|verbruik|usage|delivered/i, /export|return|produc|terug|gas/i),
    exp: cfg.exp.length ? cfg.exp : grid.flatMap(to).length ? grid.flatMap(to) : auto(/export|return|produc|terug/i, /import|gas/i),
    gas: cfg.gas.length ? cfg.gas : src.filter((s) => s.type === 'gas').map((s) => s.stat_energy_from).filter(Boolean).concat(src.some((s) => s.type === 'gas') ? [] : sensors('gas').slice(0, 1)),
    solar: src.filter((s) => s.type === 'solar').map((s) => s.stat_energy_from).filter(Boolean),
    power: S[cfg.power] ? cfg.power : grid.map((g) => g.stat_rate || (g.power_config && g.power_config.stat_rate)).find((i) => S[i]) || pw.find((i) => /active_power_w$/.test(uid(i))) || pw.find((i) => plat(i) === 'dsmr' && /usage|consum/i.test(uid(i) + i)) || pw.find((i) => ['homewizard', 'dsmr'].includes(plat(i))) || ''
  };
}
const day0 = (back = 0) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - back); return d; };
let statBusy = false;
async function loadStats(force) {
  if (!online || statBusy) return; if (!force && Date.now() - (ui.stats.t || 0) < 240000) return;
  statBusy = true;
  try {
    const m = meters(), all = [...new Set([...m.imp, ...m.exp, ...m.gas, ...m.solar])], o = { t: Date.now() };
    if (all.length) {
      const q = (start, period) => call('recorder/statistics_during_period', { start_time: start.toISOString(), statistic_ids: all, period, types: ['change'], units: { energy: 'kWh', volume: 'm³' } });
      const [h, d] = await Promise.all([q(day0(), 'hour'), q(day0(29), 'day')]);
      const per = (r, l, n, idx) => { const v = Array(n).fill(0); let any = false; for (const i of l) for (const x of r[i] || []) { const k = idx(new Date(x.start)); if (k >= 0 && k < n && x.change != null) { v[k] += x.change; any = true; } } return any ? v : null; };
      const hr = (t) => (t >= day0() ? t.getHours() : -1), dy = (t) => { t = new Date(t); t.setHours(0, 0, 0, 0); return 29 - Math.round((day0() - t) / 864e5); };
      for (const k of ['imp', 'exp', 'gas', 'solar']) { o[k + 'H'] = per(h, m[k], 24, hr); o[k + 'D'] = per(d, m[k], 30, dy); const s = o[k + 'H'], a = o[k + 'D']; if (s && a) a[29] = Math.max(a[29], s.reduce((x, y) => x + y, 0)); }
      const tar = [1, 2].map((n) => m.imp.filter((i) => new RegExp('t(arief|ariff)?_?' + n + '(\\b|_)', 'i').test(i + ' ' + uid(i))));
      if (tar[0].length && tar[1].length) o.tar = tar.map((l) => (per(d, l, 30, dy) || Array(30).fill(0)).slice(-7).reduce((a, b) => a + b, 0));
    }
    ui.stats = o;
  } catch (e) { ui.stats = { t: Date.now(), err: e.message }; }
  statBusy = false; render();
}

/* ---------- weer ---------- */
const getWeather = () => pick('weather', ids('weather'), live) || (cfg.weather === '-' ? '' : ids('weather')[0] || '');
let followed = '', followId = 0;
function followWeather() {
  const w = getWeather(), f = at(w).supported_features || 0; followed = w; const run = ++followId; ui.fc = {};
  if (!w || !online) return;
  for (const [k, bit] of [['daily', 1], ['hourly', 2]]) if (f & bit) {
    subs[seq] = (e) => { if (run === followId) { ui.fc[k] = e.forecast || []; soon(); } };
    call('weather/subscribe_forecast', { entity_id: w, forecast_type: k }).catch(() => {});
  }
}
const WX = { 'clear-night': ['Helder', 'm'], sunny: ['Zonnig', 's'], partlycloudy: ['Half bewolkt', 'sc'], 'half-nacht': ['Half bewolkt', 'mc'], cloudy: ['Bewolkt', 'c'], fog: ['Mist', 'cf'], rainy: ['Regen', 'cr'], pouring: ['Zware regen', 'crr'], 'snowy-rainy': ['Natte sneeuw', 'crn'], snowy: ['Sneeuw', 'cn'], hail: ['Hagel', 'cn'], lightning: ['Onweer', 'cb'], 'lightning-rainy': ['Onweer en regen', 'cbr'], windy: ['Winderig', 'w'], 'windy-variant': ['Bewolkt en winderig', 'w'], exceptional: ['Extreem weer', 'cb'] };
const wxText = (c) => (WX[c] || [c === 'unavailable' || c === 'unknown' || !c ? 'Niet bereikbaar' : c])[0];
/* Icoon opgebouwd uit delen: zon, maan, wolk, regen, sneeuw, bliksem, mist, wind */
function wxIcon(c, z = 24) {
  const k = (WX[c] || ['', 'c'])[1], h = (l) => k.includes(l), low = /[rnbf]/.test(k), p = [];
  const line = (d, col) => `<path d="${d}" stroke="${col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
  if (k === 's') p.push('<circle cx="16" cy="16" r="6" fill="var(--sun)"/>', line('M16 3v3M16 26v3M3 16h3M26 16h3M6.800 6.800l2.100 2.100M23.100 23.100l2.100 2.100M6.800 25.200l2.100-2.100M23.100 8.900l2.100-2.100', 'var(--sun)'));
  if (k === 'sc') p.push('<circle cx="12" cy="11" r="5" fill="var(--sun)"/>', line('M12 2v1.500M3 11h1.500M5.600 4.600l1.100 1.100M18.400 4.600l-1.100 1.100', 'var(--sun)'));
  if (k === 'm') p.push('<path d="M25 19A10.500 10.500 0 0 1 13 7a10 10 0 1 0 12 12z" fill="var(--moon)"/>');
  if (k === 'mc') p.push('<path transform="translate(1 -2) scale(.72)" d="M25 19A10.500 10.500 0 0 1 13 7a10 10 0 1 0 12 12z" fill="var(--moon)"/>');
  if (h('c')) p.push(`<path transform="translate(0 ${low ? -4 : 2})" d="M10 24a5.500 5.500 0 0 1-.6-10.960A7.500 7.500 0 0 1 23.800 14.200 5 5 0 0 1 23.500 24z" fill="var(--cloud)"/>`);
  if (h('r')) p.push(line(k === 'crr' ? 'M10 23l-1.500 5M15 23l-1.500 5M20 23l-1.500 5M25 23l-1.500 5' : h('b') || h('n') ? 'M10 23l-1.500 4' : 'M12 23l-1.500 4M17 23l-1.500 4M22 23l-1.500 4', 'var(--ac)'));
  if (h('n')) p.push('<g fill="var(--ac)"><circle cx="16" cy="25" r="1.600"/><circle cx="21" cy="28" r="1.600"/><circle cx="23" cy="23.500" r="1.600"/>' + (h('r') ? '' : '<circle cx="11" cy="28" r="1.600"/><circle cx="10" cy="23.500" r="1.600"/>') + '</g>');
  if (h('b')) p.push('<path d="M18 19l-5 6h4l-2 5 6-7h-4l2-4z" fill="var(--sun)"/>');
  if (h('f')) p.push(line('M7 24h18M10 28h12', 'var(--mu)'));
  if (h('w')) p.push(line('M4 12h15a3.500 3.500 0 1 0-3.500-3.500M4 17h20a3.500 3.500 0 1 1-3.500 3.500M4 22h9a3 3 0 1 1-3 3', 'var(--mu)'));
  return `<svg aria-hidden="true" width="${z}" height="${z}" viewBox="0 0 32 32" style="flex:none">${p.join('')}</svg>`;
}
const deg = (v) => (v == null || isNaN(v) ? '–' : Math.round(v) + '°');
const sameDay = (a, b) => a.toDateString() === b.toDateString();
const days = () => ((ui.fc && ui.fc.daily) || []).filter((d) => new Date(d.datetime) >= day0());
const hours = () => ((ui.fc && ui.fc.hourly) || []).filter((d) => new Date(d.datetime) > Date.now() - 36e5).slice(0, 24);
const dayName = (d) => (sameDay(d, day0()) ? 'Vandaag' : d.toLocaleDateString('nl-NL', { weekday: 'long' }).replace(/^./, (c) => c.toUpperCase()));
const night = (c, t) => { const n = S['sun.sun'] && at('sun.sun'), h = t.getHours(), up = n && n.next_rising ? new Date(n.next_rising) : null, dn = n && n.next_setting ? new Date(n.next_setting) : null, m = (x) => x.getHours() * 60 + x.getMinutes(), dark = up && dn ? m(t) < m(up) || m(t) >= m(dn) : h < 7 || h >= 20; return !dark ? c : c === 'sunny' ? 'clear-night' : c === 'partlycloudy' ? 'half-nacht' : c; };
/* Groot blok op het thuisscherm: het weer met daaronder de agenda. */
function todayCard(w) {
  const ag = agendaPart(); if (!w && !ag) return ''; let wx = '';
  if (w && !live(w)) wx = '<div><h2>Weer</h2><p class="mu">Niet bereikbaar</p></div>';
  else if (w) {
    const a = at(w), d = days(), t = d.find((x) => sameDay(new Date(x.datetime), day0())), h = hours().filter((x) => new Date(x.datetime) > Date.now()).filter((_, n) => n % 2 === 0).slice(0, 6);
    const cells = h.length ? h.map((x) => { const q = new Date(x.datetime); return [q.getHours() + ':00', night(x.condition, q), x.temperature]; }) : d.filter((x) => new Date(x.datetime) >= day0(-1)).slice(0, 5).map((x) => [new Date(x.datetime).toLocaleDateString('nl-NL', { weekday: 'short' }), x.condition, x.temperature]);
    wx = `<button class="tw" ${act('tab', 'weer')}><span class="now">${wxIcon(night(S[w].state, new Date()), 76)}<span class="tt">${deg(a.temperature)}</span><span><b>${esc(wxText(S[w].state))}</b>${t ? `<span class="mu">${deg(t.temperature)}${t.templow != null ? ' / ' + deg(t.templow) : ''} vandaag</span>` : ''}</span></span>${cells.length ? `<span class="uren">${cells.map(([n, c, v]) => `<span><span class="mu">${esc(n)}</span>${wxIcon(c, 28)}<b>${deg(v)}</b></span>`).join('')}</span>` : ''}</button>`;
  }
  return `<section class="card today" data-k="vandaag">${wx}${ag}</section>`;
}

/* ---------- games en playlists ---------- */
async function browse(i, find) {
  const top = await call('media_player/browse_media', { entity_id: i }); const c = (top.children || []).find(find); if (!c) return [];
  const r = await call('media_player/browse_media', { entity_id: i, media_content_type: c.media_content_type, media_content_id: c.media_content_id });
  return (r.children || []).filter((x) => x.can_play).slice(0, 24);
}
let exT = {};
async function extras() {
  const x = getXbox(), s = getSpot(), old = (k) => Date.now() - (exT[k] || 0) > 600000;
  if (x && playerOn(x) && old('x')) { exT.x = Date.now(); browse(x, (c) => /^game/i.test(c.media_content_id || '')).then((l) => { ui.games = l; render(); }, () => { exT.x = 0; }); }
  if (s && live(s) && can(s, 131072) && old('s')) { exT.s = Date.now(); browse(s, (c) => /current_user_playlists/.test(c.media_content_type + c.media_content_id)).then((l) => { ui.lists = l; save('lists', l); render(); }, () => { exT.s = Date.now() - 540000; }); }
}

/* ---------- updates ---------- */
const REPO = 'Seipenbusch/thuis-app';
const ver = () => { try { return JSON.parse(N.version()); } catch { return { code: 0, name: 'browser' }; } };
function check(loud) {
  if (!N) { if (loud) toast('Updaten kan alleen in de Android-app'); return; }
  ui.loud = loud; const repo = (cfg.repo.trim() || REPO).replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$|\/+$/g, '');
  N.check(url, /^[\w.-]+\/[\w.-]+$/.test(repo) ? repo : ''); if (loud) { ui.checked = 'Bezig met zoeken'; render(); }
}
window.onUpdate = (r) => { // {code,name,apk,notes} of {error}
  if (r.busy !== undefined) { ui.updating = r.busy; if (r.error) toast(r.error); return render(); }
  if (r.code > ver().code) { ui.update = r; ui.checked = 'Versie ' + r.name + ' staat klaar'; }
  else { ui.update = null; ui.checked = r.error || 'Je hebt de nieuwste versie'; }
  render();
};

/* ---------- beeld ---------- */
const P = { thuis: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6', kamers: 'M8 3h8l3 9H5zM12 12v8M8 20h8', media: 'M3 5h18v12H3zM8 21h8M10 8.5v5l4.5-2.500z', energie: 'M13 3L5 14h6l-1 7 8-11h-6z', meer: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5' };
const svg = (d, s = 24) => `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${d}"/></svg>`;
const solid = (d) => `<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="${d}"/></svg>`;
const act = (a, v = '') => `data-a="${esc(a)}" data-v="${esc(v)}"`;
const sw = (v, a, i, l) => `<button class="sw" role="switch" aria-checked="${!!v}" aria-label="${esc(l)}" ${act(a, i)}><span></span></button>`;
const pill = (t, p, a, v) => `<button class="pill" aria-pressed="${!!p}" ${act(a, v)}>${esc(t)}</button>`;
const broken = new Set(); // plaatjes die niet laden, zodat er geen leeg icoon blijft staan
const img = (p) => { if (!p) return ''; const u = /^https?:/.test(p) ? p : p.startsWith('/') ? url + p : ''; return u && !broken.has(u) ? `<img alt="" src="${esc(u)}">` : ''; };
const pic = (i) => img(at(i).entity_picture_local || at(i).entity_picture);
const head = (t, r = '') => `<div class="head"><h1>${esc(t)}</h1>${r}</div>`;
const status = () => { const n = lights().filter(on).length; return n === 0 ? 'Alle lampen uit' : n === 1 ? '1 lamp aan' : n + ' lampen aan'; };
const stateText = (i) => (!live(i) ? 'Niet bereikbaar' : playerOn(i) ? (i === getXbox() ? xboxGame(i).t : at(i).media_title) || at(i).source || at(i).app_name || 'Aan' : 'Uit');

function climateCard(i) {
  const a = at(i), t = a.temperature; if (!live(i)) return `<section class="card"><div><h2>${esc(name(i))}</h2><p class="mu">Niet bereikbaar</p></div></section>`;
  return `<section class="card" style="justify-content:space-between"><div><h2>${esc(ids('climate').length > 1 ? name(i) : 'Verwarming')}</h2><p class="mu">${a.current_temperature != null ? 'Nu ' + nl(a.current_temperature) + '°' : ''}${S[i].state === 'off' ? ', staat uit' : ''}</p></div><div class="sb"><button class="rnd" aria-label="Lager" ${act('temp', i + '|-1')} ${t == null ? 'disabled' : ''}>−</button><span class="big">${t == null ? '–' : nl(t) + '°'}</span><button class="rnd" aria-label="Hoger" ${act('temp', i + '|1')} ${t == null ? 'disabled' : ''}>+</button></div></section>`;
}
function coffeeCard(c) {
  const st = c.state && S[c.state] ? S[c.state].state : '', busy = /^run$|^delayed/.test(st), isOn = c.power ? on(c.power) : true;
  const off = [c.power, c.selected, c.active].filter(Boolean).every((i) => !live(i));
  const cur = ui.drink && c.options.includes(ui.drink) ? ui.drink : c.selected && c.options.includes(S[c.selected].state) ? S[c.selected].state : c.options[0];
  const line = off ? 'Niet bereikbaar. Zet het apparaat zelf aan.' : !isOn ? 'Stand-by' : OPS[st] || 'Aan';
  return `<section class="card" style="justify-content:space-between"><div class="sb"><div><h2>Koffie</h2><p class="mu">${esc(line)}</p></div>${c.power && live(c.power) ? sw(isOn, 'toggle', c.power, 'Koffieapparaat aan of uit') : ''}</div>${c.options.length && isOn && !off ? `<div style="display:flex;gap:8px"><label style="flex:1"><select class="pill" style="width:100%;border:0;font-family:inherit;color:inherit" aria-label="Drankje" data-c="drink">${c.options.map((o) => `<option value="${esc(o)}" ${o === cur ? 'selected' : ''}>${esc(drink(o))}</option>`).join('')}</select></label>${busy ? (c.stop ? `<button class="pill main" ${act('press', c.stop)}>Stop</button>` : '') : `<button class="pill main" ${act('brew', cur)}>Start</button>`}</div>` : ''}</section>`;
}
/* Laat zien wat Home Assistant doorgeeft, handig als er geen game verschijnt. */
function xboxInfo() {
  const x = getXbox(), l = Object.keys(E).filter((i) => plat(i) === 'xbox' && dom(i) === 'sensor' && /now_playing$/.test(uid(i)) && !E[i].config_subentry_id), n = l[0];
  return `<p class="mu">Console meldt: ${esc(at(x).media_title || 'geen game')}. Xbox-profiel meldt: ${esc(!n ? 'sensor ontbreekt' : E[n].disabled_by ? 'sensor staat uit in Home Assistant' : live(n) ? S[n].state : 'geen game')}.</p>`;
}
function hero(x, full) {
  const o = playerOn(x), g = xboxGame(x), t = g.t, playing = o && t;
  return `<section class="hero ${o ? '' : 'off'}"><span style="position:absolute;inset:0 0 25%;display:grid;place-items:center;opacity:.35">${svg("M7 7h10a5 5 0 0 1 5 5v3a3 3 0 0 1-5.500 1.500L15 15H9l-1.500 1.500A3 3 0 0 1 2 15v-3a5 5 0 0 1 5-5zM8 9.500v3M6.500 11h3M15.500 11h.01M17.500 11h.01", 72)}</span>${img(g.p)}<div class="t"><div><span>${playing ? 'Speelt nu op Xbox' : 'Xbox'}</span><strong>${esc(!live(x) ? 'Niet bereikbaar' : playing ? t : o ? 'Staat aan' : 'Staat uit')}</strong></div>${full && live(x) ? `<button class="pill" ${act('power', x)}>${o ? 'Zet uit' : 'Zet aan'}</button>` : !full && getTv() && playerOn(getTv()) && canStep(getTv()) ? `<div class="hv" role="group" aria-label="Volume van de tv">${volBtn(getTv(), -1)}<span>Tv</span>${volBtn(getTv(), 1)}</div>` : ''}</div></section>`;
}
const PLAY = 'M7 4v16l13-8z', PAUSE = 'M6 5h4v14H6zM14 5h4v14h-4z';
const skip = (s, l, v, d) => `<button class="ic" aria-label="${l} nummer" ${act('mp', s + '|' + v)} ${spotReady(s) ? '' : 'disabled'}>${solid(d)}</button>`;
const playBtn = (s) => { const p = S[s].state === 'playing'; return `<button class="play" aria-label="${p ? 'Pauzeren' : 'Afspelen'}" ${act('mp', s + '|' + (p ? 'media_pause' : 'media_play'))}>${solid(p ? PAUSE : PLAY)}</button>`; };
const ctr = (s) => `<div class="ctr">${skip(s, 'Vorige', 'media_previous_track', 'M5 5h3v14H5zM20 5v14L9 12z')}${playBtn(s)}${skip(s, 'Volgende', 'media_next_track', 'M16 5h3v14h-3zM4 5v14l11-7z')}</div>`;
const cover = (s, w) => `<div class="art" style="width:${w}px">${svg('M9 18V6l10-2v12M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zM19 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3z')}${pic(s)}</div>`;
const song = (s) => [at(s).media_title || (live(s) ? 'Er speelt niets' : 'Spotify is niet bereikbaar'), at(s).media_artist || (live(s) ? 'Spotify' : '')];
const wide = () => innerWidth >= 840;
function musicSmall(s) {
  const [t, a] = song(s);
  return wide() ? `<section class="card tall">${cover(s, Math.min(216, Math.max(110, innerHeight * 0.2)))}<div><h2>${esc(t)}</h2><p class="mu">${esc(a)}</p></div>${ctr(s)}</section>` : `<section class="card" style="padding:14px"><div class="now">${cover(s, 72)}<div style="flex:1"><h2>${esc(t)}</h2><p class="mu">${esc(a)}</p></div>${playBtn(s)}</div></section>`;
}
const mmss = (v) => Math.floor(v / 60) + ':' + String(Math.floor(v % 60)).padStart(2, '0');
function musicFull(s) {
  const [t, r] = song(s), a = at(s), len = a.media_duration; let pos = a.media_position || 0;
  if (S[s].state === 'playing' && a.media_position_updated_at) pos += (Date.now() - new Date(a.media_position_updated_at)) / 1000;
  pos = Math.max(0, Math.min(pos, len || 0)); const src = a.source_list || [];
  return `<section class="card" style="justify-content:space-between"><div class="now">${cover(s, 112)}<div><p class="mu">Spotify</p><h2 style="font-size:21px;line-height:1.2">${esc(t)}</h2><p class="mu">${esc(r)}</p></div></div>${len ? `<div><div class="bar"><i style="width:${(100 * pos) / len}%"></i></div><div class="sb mu" style="margin-top:6px;font-size:13px"><span>${mmss(pos)}</span><span>${mmss(len)}</span></div></div>` : ''}${ctr(s)}${!spotReady(s) && live(s) ? `<p class="mu">${src.length ? 'Kies waar je wilt luisteren.' : 'Open Spotify op je telefoon of speaker en tik dan op Zoek speakers.'}</p>` : ''}${src.length ? `<div class="fill">${src.slice(0, 6).map((n) => pill(n, n === a.source, 'src', s + '|' + n)).join('')}</div>` : ''}${!spotReady(s) && live(s) ? `<button class="pill" ${act('seek')} ${ui.seek ? 'disabled' : ''}>${ui.seek ? 'Bezig met zoeken' : 'Zoek speakers'}</button>` : ''}</section>`;
}
const canStep = (t) => at(t).supported_features & (1024 | 4);
function volStep(t, d) { const f = at(t).supported_features, v = at(t).volume_level; if (f & 1024) svc('media_player', d > 0 ? 'volume_up' : 'volume_down', t); else if (v != null) svc('media_player', 'volume_set', t, { volume_level: Math.max(0, Math.min(1, v + d * 0.02)) }); }
const volBtn = (t, d) => `<button class="rnd" aria-label="${d > 0 ? 'Harder' : 'Zachter'}" data-h="${esc(t + '|' + d)}">${d > 0 ? '+' : '−'}</button>`;
function volRow(t, id) {
  const a = at(t), v = a.volume_level != null ? Math.round(a.volume_level * 100) : null; if (!playerOn(t) || !(canStep(t) || v != null)) return '';
  return `<div class="sb">${volBtn(t, -1)}${v != null && a.supported_features & 4 ? `<input type="range" id="${id}" min="0" max="100" aria-label="Volume" value="${v}" data-r="vol" data-v="${esc(t)}">` : `<span style="flex:1;text-align:center;font-weight:500">Volume${v != null ? ' ' + v : ''}</span>`}${volBtn(t, 1)}<button class="pill" aria-pressed="${!!a.is_volume_muted}" ${act('mute', t)}>${a.is_volume_muted ? 'Gedempt' : 'Demp'}</button></div>`;
}
/* Bronnen van de tv zijn ingangen of apps. Apps krijgen een tegel. */
const isInput = (n) => /^((live ?)?tv|hdmi.*|av ?\d*|component.*|usb.*|scart.*|dvb.*|antenn.*|kabel.*|satelliet.*|pc|dvi.*|vga.*)$/i.test(n);
const tvApps = () => { const t = getTv(), u = load('appuse', {}); return t && live(t) ? (at(t).source_list || []).filter((n) => !isInput(n)).sort((a, b) => (u[b] || 0) - (u[a] || 0) || a.localeCompare(b, 'nl')) : []; };
const slug = (n) => n.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\+/g, ' plus').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const TINT = ['#8f2f3f', '#9a4a1f', '#6f5a14', '#2f6b46', '#1f6a72', '#28559a', '#4b45a0', '#7a3b86', '#8a3566', '#4d5a66'];
const tint = (n) => TINT[([...tvApps()].sort().indexOf(n) * 3) % TINT.length];
function openApp(n) {
  const t = getTv(); if (!t) return; const u = load('appuse', {}); u[n] = (u[n] || 0) + 1; save('appuse', u);
  if (!playerOn(t)) toast('Tv gaat aan en opent ' + n);
  return tvTo({ input: 'src:' + n, wait: getAct('Film').wait });
}
function appTiles() {
  const l = tvApps(), max = wide() ? 12 : 8, some = ui.allapps ? l : l.slice(0, max); if (!l.length) return '';
  return `<section class="col"><div class="sb"><h2>Apps op je tv</h2>${l.length > max ? `<button class="pill ghost" ${act('allapps')}>${ui.allapps ? 'Minder' : 'Alle ' + l.length}</button>` : ''}</div><div class="apps">${some.map((n) => `<button class="app" data-k="${esc(n)}" style="background:${tint(n)}" aria-label="Open ${esc(n)} op de tv" ${act('app', n)}><b>${esc(n)}</b>${img('/local/thuis/apps/' + slug(n) + '.png')}</button>`).join('')}</div></section>`;
}
function tvCard(t) {
  const a = at(t), o = playerOn(t), src = (a.source_list || []).filter(isInput);
  return `<section class="card"><div class="sb"><div><h2>Televisie</h2><p class="mu">${esc(stateText(t))}</p></div>${sw(o, 'power', t, 'Televisie aan of uit')}</div>${volRow(t, 'vol')}${o && remoteOf(t) ? `<button class="pill" ${act('sheet', 'remote')}>Afstandsbediening</button>` : ''}${o && src.length ? `<div class="fill">${src.slice(0, 12).map((n) => pill(n, n === a.source, 'src', t + '|' + n)).join('')}</div>` : ''}</section>`;
}
const thumbs = (title, l, i, sq) => (l && l.length ? `<section class="col"><h2>${esc(title)}</h2><div class="row thumbs">${l.map((g) => `<button class="th ${sq ? 'sq' : ''}" ${act('start', JSON.stringify([i, g.media_content_type, g.media_content_id]))}><span class="art" style="display:block">${img(g.thumbnail)}</span><b>${esc(g.title)}</b></button>`).join('')}</div></section>` : '');
const powerNow = (m) => { if (!live(m.power)) return null; const v = Number(S[m.power].state) * (/^kW$/.test(at(m.power).unit_of_measurement) ? 1000 : 1); return isNaN(v) ? null : Math.round(v); };
const sum = (l) => l.reduce((a, b) => a + b, 0);

const PAGES = {
  thuis() {
    const h = new Date().getHours(), x = getXbox(), s = getSpot(), t = getTv(), cl = getClimate(), c = coffee(), m = meters(), w = powerNow(m), st = ui.stats, wx = getWeather();
    const big = todayCard(wx), mus = s ? musicSmall(s) : '';
    const spark = st.impH ? st.impH.slice(Math.max(0, h - 11), Math.max(12, h + 1)) : null, top = spark ? Math.max(0.05, ...spark) : 1;
    const small = [w == null && !st.impH ? priceCard() : '', w != null || st.impH ? `<button class="card" style="text-align:left;justify-content:space-between" ${act('tab', 'energie')}><span class="sb"><h2>Stroom</h2><span class="mu">${st.impH ? nl(sum(st.impH)) + ' kWh vandaag' : ''}</span></span><span class="sb" style="align-items:flex-end"><span class="big">${w != null ? w.toLocaleString('nl-NL') + ' W' : '–'}</span>${spark ? `<span class="spark">${spark.map((v) => `<i style="height:${Math.max(3, (100 * v) / top)}%"></i>`).join('')}</span>` : ''}</span></button>` : '', c ? coffeeCard(c) : '', cl ? climateCard(cl) : ''].filter(Boolean);
    const sc = Object.keys(RUN).filter((n) => n !== 'Gamen' || x).filter((n) => n !== 'Film' || t).filter((n) => n !== 'Goedemorgen' || h < 12 || cfg.act.Goedemorgen).sort((p, q) => (q === 'Goedemorgen' && h < 12) - (p === 'Goedemorgen' && h < 12));
    return head(h < 6 ? 'Goedenacht' : h < 12 ? 'Goedemorgen' : h < 18 ? 'Goedemiddag' : 'Goedenavond', `<span class="hd"><span class="mu">${status()}</span><button class="rnd" aria-label="Timer" ${act('sheet', 'timer')}>${svg(XI.timer, 22)}</button><button class="rnd" aria-label="Praat of typ een opdracht" ${act('sheet', 'praat')}>${svg(XI.mic, 22)}</button></span>`)
      + holidayBar() + timerRow()
      + `<div class="row" data-k="sc">${ui.edit ? cfg.scenes.map((q) => `<button class="pill" aria-label="Verwijder scène ${esc(q.n)}" ${act('delscene', q.n)}>${esc(q.n)} <b style="margin-left:8px">×</b></button>`).join('') + `<button class="pill main" ${act('edit')}>Klaar</button>` : cfg.scenes.map((q) => pill(q.n, 0, 'saved', q.n)).join('') + sc.map((n) => pill(n, 0, 'run', n)).join('') + pill('Ik ga weg', 0, 'sheet', 'weg') + `<button class="pill ghost" ${act('newscene')}>+ Scène</button>${cfg.scenes.length ? `<button class="pill ghost" ${act('edit')}>Verwijderen</button>` : ''}`}</div>`
      + (big || mus ? `<div class="grid ${big && mus ? 'g21' : ''}">${big}${mus}</div>` : '') + (small.length ? `<div class="grid ${small.length === 4 ? 'g4' : small.length > 2 ? 'g3' : small.length > 1 ? 'g2' : ''}">${small.join('')}</div>` : '')
      + (!big && !mus && !small.length ? '<section class="card"><h2>Nog geen apparaten gevonden</h2><p class="mu">Koppel ze in Home Assistant. Ze verschijnen hier vanzelf.</p></section>' : '');
  },
  weer() {
    const w = getWeather(); if (!w) return back('thuis', 'Thuis') + head('Weer');
    const a = at(w), d = days().slice(0, 7), h = hours(), sun = at('sun.sun'), tm = (x) => (x ? new Date(x).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' }) : '–');
    const lo = Math.min(...d.map((x) => x.templow ?? x.temperature)), hi = Math.max(...d.map((x) => x.temperature)), span = Math.max(1, hi - lo);
    const wet = (x) => (x.precipitation > 0 ? nl(x.precipitation) + ' ' + esc(a.precipitation_unit || 'mm') : x.precipitation_probability >= 10 ? Math.round(x.precipitation_probability) + '%' : '');
    const fact = (t, v) => `<div><p class="mu">${t}</p><b>${v}</b></div>`;
    return back('thuis', 'Thuis') + head('Weer', `<span class="mu">${esc(name(w).replace(/^forecast /i, ''))}</span>`)
      + `<div class="grid g18 top"><div class="col"><section class="card"><div class="now" style="gap:18px">${wxIcon(night(S[w].state, new Date()), 84)}<div><div style="font-size:60px;line-height:1;font-weight:500;letter-spacing:-.04em">${deg(a.temperature)}</div><p style="margin-top:4px;font-size:17px;font-weight:500">${esc(wxText(S[w].state))}</p></div></div><div class="facts">${a.wind_speed != null ? fact('Wind', Math.round(a.wind_speed) + ' ' + esc(a.wind_speed_unit || '')) : ''}${a.humidity != null ? fact('Vochtigheid', Math.round(a.humidity) + '%') : ''}${sun.next_rising ? fact('Zon op', tm(sun.next_rising)) + fact('Zon onder', tm(sun.next_setting)) : ''}</div></section>
${h.length ? `<section class="card"><h2>Komende uren</h2><div class="row hrs">${h.map((x) => { const t = new Date(x.datetime); return `<div><span class="mu">${t.getHours()}:00</span>${wxIcon(night(x.condition, t), 30)}<b>${deg(x.temperature)}</b><span class="wet">${wet(x) || '&nbsp;'}</span></div>`; }).join('')}</div></section>` : ''}</div>
${d.length ? `<section class="card" style="gap:0"><h2 style="margin-bottom:8px">Komende dagen</h2>${d.map((x) => { const l = x.templow ?? x.temperature; return `<div class="dayr"><span>${esc(dayName(new Date(x.datetime)))}<span class="wet">${wet(x)}</span></span>${wxIcon(x.condition, 28)}<span class="mu">${deg(x.templow)}</span><i class="tb"><i style="left:${(100 * (l - lo)) / span}%;right:${(100 * (hi - x.temperature)) / span}%"></i></i><b>${deg(x.temperature)}</b></div>`; }).join('')}</section>` : '<section class="card"><p class="mu">Deze weerbron geeft geen verwachting.</p></section>'}</div>`;
  },
  kamers() {
    const l = rooms(); if (!l.length) return head('Kamers') + '<section class="card"><p class="mu">Nog geen lampen of apparaten gevonden.</p></section>';
    const r = l.find((q) => q.id === ui.room) || l[0], any = r.lights.some(on), p = pct(r.lights), n = r.lights.filter(on).length;
    const useCol = r.lights.some(canColor), useTemp = useCol || r.lights.some(canTemp), cur = r.lights.find((i) => on(i) && (canColor(i) || canTemp(i)));
    const match = (c) => { if (!cur) return false; const a = at(cur); return Array.isArray(c[2]) ? a.color_mode !== 'color_temp' && a.rgb_color && a.rgb_color.every((v, k) => Math.abs(v - c[2][k]) < 40) : a.color_mode === 'color_temp' && Math.abs(a.color_temp_kelvin - c[2]) < 260; };
    const light = r.lights.length ? `<section class="card"><div class="sb"><div><h2>Licht</h2><p class="mu">${any ? n + ' van ' + r.lights.length + (r.lights.length === 1 ? ' lamp' : ' lampen') + ' aan' : 'Alles uit'}</p></div>${sw(any, 'room', r.id, 'Alle lampen in ' + r.name)}</div>${r.lights.some(canDim) ? `<div class="sb"><input type="range" id="bri" min="1" max="100" aria-label="Helderheid" value="${p || 1}" data-r="bri" data-v="${esc(r.id)}"><span class="val" id="briv">${any ? (p || 100) + '%' : 'Uit'}</span></div>` : ''}${useTemp ? `<div class="sws">${COL.filter((c) => useCol || !Array.isArray(c[2])).map((c) => `<button aria-label="${c[0]}" aria-pressed="${match(c)}" ${act('color', r.id + '|' + c[0])}><span style="background:${c[1]}"></span></button>`).join('')}</div>` : ''}<div>${r.lights.map((i) => `<button class="lamp" role="switch" aria-checked="${on(i)}" ${act('toggle', i)}><i style="background:${dot(i)}"></i><b>${esc(name(i))}</b><span class="mu">${!live(i) ? 'Niet bereikbaar' : on(i) ? 'Aan' : 'Uit'}</span></button>`).join('')}</div></section>` : '';
    const line = (i, t, a, o) => `<section class="card" style="padding:14px 20px"><div class="sb"><div><h2>${esc(name(i))}</h2><p class="mu">${esc(t)}</p></div>${live(i) ? sw(o, a, i, name(i) + ' aan of uit') : ''}</div>${i === getTv() ? volRow(i, 'vol2') + (playerOn(i) && remoteOf(i) ? `<button class="pill" style="margin-top:10px" ${act('sheet', 'remote')}>Afstandsbediening</button>` : '') : ''}</section>`;
    const side = [...r.media.map((i) => line(i, stateText(i), 'power', playerOn(i))), ...r.sw.map((i) => line(i, !live(i) ? 'Niet bereikbaar' : on(i) ? 'Aan' : 'Uit', 'toggle', on(i))), r.coffee ? coffeeCard(coffee()) : '', ...r.climate.map(climateCard), r.scenes.length ? `<section class="card"><h2>Scènes</h2><div class="fill">${r.scenes.map((i) => pill(name(i).replace(new RegExp('^' + r.name.replace(/[^\w ]/g, '.') + '\\s+', 'i'), ''), 0, 'scene', i)).join('')}</div></section>` : ''].join('');
    return head(r.name, r.lights.length ? `<button class="pill" ${act('autonew', r.id)}>Automatisch</button>` : '') + `<div class="row" data-k="rm">${l.map((q) => pill(q.name, q === r, 'goroom', q.id)).join('')}</div><div class="grid top ${light && side ? 'g18' : ''}">${light}${side ? `<div class="col">${side}</div>` : ''}</div>`;
  },
  media() {
    const x = getXbox(), s = getSpot(), t = getTv();
    const a = [t && ['Tv kijken', 'Film'], x && ['Gamen', 'Gamen'], s && ['Muziek', 'Muziek']].filter(Boolean);
    if (!x && !s && !t) return head('Entertainment') + '<section class="card"><h2>Nog niets gekoppeld</h2><p class="mu">Koppel je tv, Xbox of Spotify in Home Assistant. Ze verschijnen hier vanzelf.</p></section>';
    const top = [x ? hero(x, true) : '', s ? musicFull(s) : ''].filter(Boolean);
    return head('Entertainment') + `<div class="row" data-k="ac">${a.map(([n, v]) => pill(n, n === 'Gamen' ? playerOn(x) : n === 'Muziek' ? S[s].state === 'playing' : playerOn(t) && !(x && playerOn(x)), 'activity', v)).join('')}${(s || x) && lights().some(canColor) ? pill('Lampen kleuren mee', cfg.sync.on, 'sync') : ''}</div>`
      + (top.length ? `<div class="grid ${top.length > 1 ? 'g18' : ''}">${top.join('')}</div>` : '') + (t ? `<div class="grid ${ui.games && ui.games.length ? 'g2 top' : ''}">${tvCard(t)}${thumbs('Je games', (ui.games || []).slice(0, 12), x)}</div>` : thumbs('Je games', ui.games, x)) + appTiles() + thumbs('Je playlists', ui.lists, s, true);
  },
  energie() {
    const m = meters(), st = ui.stats, w = powerNow(m), f = (d, o) => d.toLocaleDateString('nl-NL', o), days = { week: 7, maand: 30 }[ui.range];
    if (!m.power && !m.imp.length) return head('Energie') + '<section class="card"><h2>Nog geen slimme meter gevonden</h2><p class="mu">Koppel je P1-meter in Home Assistant, of kies de sensoren zelf bij Instellingen.</p></section>';
    const list = (H, Da, u, d) => (days ? (Da || []).slice(-days).map((v, i) => { const q = day0(days - 1 - i); return { v, l: days === 7 ? f(q, { weekday: 'short' }) : (days - 1 - i) % 7 === 0 ? f(q, { day: 'numeric', month: 'short' }) : '', t: f(q, { weekday: 'long', day: 'numeric', month: 'long' }) + ', ' + nl(v) + ' ' + u }; }) : (H || []).map((v, i) => ({ v, l: i % 6 === 0 ? i + ':00' : '', t: i + ':00 tot ' + (i + 1) + ':00, ' + nl(v, d) + ' ' + u })));
    const chart = (l, h, key) => { const mx = Math.max(...l.map((b) => b.v), 0.01), e = 10 ** Math.floor(Math.log10(mx)), top = [1, 1.2, 1.6, 2, 3, 4, 5, 6, 8, 10].map((k) => k * e).find((k) => k >= mx - 1e-9), dc = [0, 1, 2].find((k) => Math.abs((top / 2) * 10 ** k - Math.round((top / 2) * 10 ** k)) < 1e-6) ?? 2, sel = ui[key];
      return `<div class="chart"><div class="plot" style="height:${h}px">${[0, 50, 100].map((q) => `<i style="bottom:${q}%"></i>`).join('')}<div class="bars ${sel != null ? 'pick' : ''}">${l.map((b, i) => `<button aria-label="${esc(b.t)}" aria-pressed="${sel === i}" ${act('bar', key + '|' + i)}><span style="height:${(100 * Math.max(0, b.v)) / top}%"></span></button>`).join('')}</div></div><div class="ax" style="height:${h}px">${[0, 0.5, 1].map((q) => `<span style="bottom:${q * 100}%">${nl(top * q, dc)}</span>`).join('')}</div></div><div class="xl">${l.map((b) => `<span>${esc(b.l)}</span>`).join('')}</div>`; };
    const stat = (t, v, u, q) => `<div><p class="mu">${t}</p><strong>${v}<small> ${u}</small></strong><p class="mu" style="font-size:14px">${q || ''}</p></div>`;
    const y = (a) => (a ? 'Gisteren ' + nl(a[28]) : ''), el = list(st.impH, st.impD, 'kWh', 2), ga = (st.gasD || []).slice(-7).map((v, i) => { const q = day0(6 - i); return { v, l: f(q, { weekday: 'short' }), t: f(q, { weekday: 'long' }) + ', ' + nl(v) + ' m³' }; });
    const read = (l, k, u) => (ui[k] != null && l[ui[k]] ? l[ui[k]].t : 'Totaal ' + nl(sum(l.map((b) => b.v))) + ' ' + u);
    return head('Energie') + `<div class="stats">${w != null ? stat(w < 0 ? 'Nu teruglevering' : 'Nu', Math.abs(w).toLocaleString('nl-NL'), 'W', 'Heel het huis') : ''}${st.impH ? stat('Vandaag', nl(sum(st.impH)), 'kWh', y(st.impD)) : ''}${st.solarH ? stat('Opgewekt', nl(sum(st.solarH)), 'kWh', y(st.solarD)) : ''}${st.expH && sum(st.expD || [0]) > 0.05 ? stat('Teruggeleverd', nl(sum(st.expH)), 'kWh', y(st.expD)) : ''}${st.gasH ? stat('Gas vandaag', nl(sum(st.gasH)), 'm³', y(st.gasD)) : ''}</div>`
      + `<section class="card"><div class="sb" style="flex-wrap:wrap"><div><h2>Stroomverbruik</h2><p class="mu">${el.length ? esc(read(el, 'bar', 'kWh')) : st.err ? 'Ophalen lukt niet: ' + esc(st.err) : !st.t ? 'Laden' : 'Nog geen gegevens. Een nieuwe meter heeft een paar uur nodig.'}</p></div><div style="display:flex;gap:6px">${[['dag', 'Vandaag'], ['week', '7 dagen'], ['maand', '30 dagen']].map(([k, t]) => pill(t, ui.range === k, 'range', k)).join('')}</div></div>${el.length ? chart(el, wide() ? 220 : 170, 'bar') : ''}</section>`
      + `<div class="grid ${ga.length && st.tar ? 'g2' : ''}">${ga.length ? `<section class="card"><div><h2>Gas, laatste 7 dagen</h2><p class="mu">${esc(read(ga, 'gasBar', 'm³'))}</p></div>${chart(ga, 84, 'gasBar')}</section>` : ''}${st.tar && sum(st.tar) > 0 ? `<section class="card" style="justify-content:space-between"><div><h2>Dal en normaal tarief</h2><p class="mu">Stroom, laatste 7 dagen</p></div><div class="split"><i style="width:${(100 * st.tar[1]) / sum(st.tar)}%"></i><i></i></div><div class="sb"><div class="key"><i></i><div><h2>Normaal</h2><p class="mu">${nl(st.tar[1])} kWh</p></div></div><div class="key b"><i></i><div><h2>Dal</h2><p class="mu">${nl(st.tar[0])} kWh</p></div></div></div></section>` : ''}</div>`;
  },
  meer() {
    const v = N ? ver() : null, m = ready ? meters() : {}, opt = (k, l, auto) => `<select id="c-${k}" data-c="cfg" data-v="${k}"><option value="">Automatisch${auto ? ': ' + esc(name(auto)) : ''}</option>${l.map((i) => `<option value="${esc(i)}" ${[].concat(cfg[k]).includes(i) ? 'selected' : ''}>${esc(name(i))}</option>`).join('')}${['tv', 'xbox', 'spotify', 'climate', 'coffee', 'weather'].includes(k) ? `<option value="-" ${cfg[k] === '-' ? 'selected' : ''}>Niet tonen</option>` : ''}</select>`;
    const fld = (t, h) => `<label class="field">${t}${h}</label>`, pl = players(), kwh = sensors('energy'), t = getTv();
    return head('Instellingen') + `<div class="grid g2 top"><div class="col">
${ready ? `<section class="card" style="gap:0;padding-block:8px"><button class="link" ${act('tab', 'autos')}><span><b>Automatiseringen</b><span class="mu">Lampen op tijd, bij zonsondergang of beweging</span></span>${svg('M9 5l7 7-7 7', 20)}</button><button class="link" ${act('tab', 'acts')}><span><b>Scènes instellen</b><span class="mu">Goedemorgen, Film, Gamen en meekleuren</span></span>${svg('M9 5l7 7-7 7', 20)}</button>${N && N.widget ? `<button class="link" ${act('tab', 'widget')}><span><b>Widget</b><span class="mu">Knoppen op het beginscherm van je telefoon</span></span>${svg('M9 5l7 7-7 7', 20)}</button>` : ''}</section>` : ''}
<section class="card"><div><h2>Updates</h2><p class="mu">${v ? 'Versie ' + esc(v.name) : 'Alleen in de Android-app'}${ui.checked ? '. ' + esc(ui.checked) : ''}</p></div>${ui.update && ui.update.notes ? `<p style="font-size:15px;white-space:pre-line">${esc(ui.update.notes)}</p>` : ''}<div style="display:flex;gap:8px;flex-wrap:wrap">${ui.update ? `<button class="pill main" ${act('install')} ${ui.updating ? 'disabled' : ''}>${ui.updating ? 'Bezig met downloaden' : 'Bijwerken'}</button>` : ''}<button class="pill" ${act('check')}>Zoek naar update</button></div>${fld('Andere GitHub-repo voor updates (optioneel)', `<input id="c-repo" data-c="cfg" data-v="repo" value="${esc(cfg.repo)}" placeholder="${REPO}" autocapitalize="off" autocomplete="off" spellcheck="false">`)}<p class="mu">De app zoekt zelf naar updates op GitHub en in de map www/thuis van je Home Assistant.</p></section>
<section class="card"><h2>Scherm</h2>${fld('Kleur', `<select id="c-theme" data-c="cfg" data-v="theme">${[['auto', 'Donker na zonsondergang'], ['licht', 'Altijd licht'], ['donker', 'Altijd donker']].map(([k, n]) => `<option value="${k}" ${cfg.theme === k ? 'selected' : ''}>${n}</option>`).join('')}</select>`)}${N ? `<div class="sb"><div><b style="font-weight:500">Scherm aan houden</b><p class="mu">Handig voor een vaste tablet</p></div>${sw(cfg.awake, 'awake', '', 'Scherm aan houden')}</div>` : ''}${restSettings(fld)}</section>
<section class="card"><div><h2>Home Assistant</h2><p class="mu">${esc(url)}, ${online ? 'verbonden' : 'geen verbinding'}</p></div>${fld('Adres buitenshuis (optioneel)', `<input id="c-url2" data-c="url2" value="${esc(away)}" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="Bijvoorbeeld je Tailscale-adres">`)}${drops.length ? `<div><b style="font-weight:500">Laatste onderbrekingen</b>${drops.slice(0, 5).map((q) => `<p class="mu">${esc(new Date(q.t).toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}${q.d ? ', ' + Math.max(1, Math.round(q.d / 1000)) + ' sec' : ''}. ${esc(q.why)}</p>`).join('')}</div>` : ''}<button class="pill" ${act('logout')}>${ui.confirmLogout ? 'Tik nog een keer om uit te loggen' : 'Log uit'}</button></section></div>
<div class="col">${ready ? `<section class="card"><h2>Apparaten</h2>${fld('Televisie', opt('tv', pl, cfg.tv ? '' : t))}${fld('Xbox', opt('xbox', pl, cfg.xbox ? '' : getXbox()))}${getXbox() ? xboxInfo() : ''}${fld('Spotify', opt('spotify', pl, cfg.spotify ? '' : getSpot()))}${fld('Verwarming op het beginscherm', opt('climate', ids('climate'), cfg.climate ? '' : getClimate()))}${fld('Koffieapparaat', opt('coffee', [], ''))}${fld('Weer', opt('weather', ids('weather'), cfg.weather ? '' : getWeather()))}${moreDevices(fld)}</section>
<section class="card"><div><h2>Slimme meter</h2><p class="mu">Laat op automatisch staan als de energiepagina klopt.</p></div>${fld('Vermogen nu', opt('power', sensors('power'), cfg.power ? '' : m.power))}${fld('Verbruik', opt('imp', kwh, cfg.imp.length ? '' : m.imp[0]))}${fld('Teruglevering', opt('exp', kwh, cfg.exp.length ? '' : m.exp[0]))}${fld('Gas', opt('gas', sensors('gas'), cfg.gas.length ? '' : m.gas[0]))}</section>` : ''}</div></div>`;
  },
  acts() {
    const t = getTv(), x = getXbox(), src = (at(t).source_list || []).filter((n) => n !== 'HDMI'), fld = (l, h) => `<label class="field">${l}${h}</label>`, tog = (n, k, l, v) => `<div class="sb"><b style="font-weight:500">${l}</b>${sw(v, 'acttog', n + '|' + k, l)}</div>`;
    const o = (v, l, c) => `<option value="${esc(v)}" ${v === c ? 'selected' : ''}>${esc(l)}</option>`, sel = (n, k, h) => `<select id="a-${n}-${k}" data-c="act" data-v="${n}|${k}">${h}</select>`;
    const other = players().filter((i) => i !== t && at(i).device_class === 'tv').flatMap((i) => (at(i).source_list || []).map((n) => ['via:' + i + '|' + n, n + ' (via ' + name(i) + ')']));
    const card = (n) => { const a = getAct(n), r = rooms().filter((q) => q.lights.length);
      return `<section class="card"><h2>${n}</h2>${fld('Licht', sel(n, 'light', o('sfeer', 'Sfeer instellen', a.light) + cfg.scenes.map((q) => o('scene:' + q.n, 'Scène ' + q.n, a.light)).join('') + o('niet', 'Lampen niet aanpassen', a.light)))}
${a.light === 'sfeer' ? fld('Kamer', sel(n, 'room', o('', 'Automatisch' + (mainRoom() ? ': ' + mainRoom().name : ''), a.room) + r.map((q) => o(q.id, q.name, a.room)).join(''))) + `<label class="field">Helderheid<span class="sb"><input type="range" min="1" max="100" value="${a.bri}" data-r="act" data-v="${n}|bri"><span class="val">${a.bri}%</span></span></label><div class="sws">${COL.map((c) => `<button aria-label="${c[0]}" aria-pressed="${a.col === c[0]}" ${act('actcol', n + '|' + c[0])}><span style="background:${c[1]}"></span></button>`).join('')}</div>` : ''}
${t ? fld('Tv-ingang', sel(n, 'input', o('', 'Niet wisselen', a.input) + (n === 'Gamen' ? o('xbox', 'Xbox wisselt zelf (HDMI-CEC)', a.input) : '') + [1, 2, 3, 4].map((h) => o('key:KEY_HDMI' + h, 'HDMI ' + h, a.input)).join('') + o('src:HDMI', 'Algemene HDMI-knop', a.input) + src.map((q) => o('src:' + q, q, a.input)).join('') + other.map(([v, l]) => o(v, l, a.input)).join('') + o('reeks', 'Eigen knoppenreeks', a.input))) : ''}
${a.input === 'xbox' ? '<p class="mu">Zet HDMI-CEC aan op de Xbox en Anynet+ op de tv. De Xbox zet de tv dan zelf aan en kiest zijn eigen ingang.</p>' : /^key:/.test(a.input) ? '<p class="mu">Niet elke Samsung reageert op deze knoppen. Gebeurt er niets bij Test, kies dan een andere manier.</p>' : ''}
${a.input === 'reeks' ? fld('Knoppen, gescheiden door een komma', `<input id="a-${n}-keys" data-c="act" data-v="${n}|keys" value="${esc(a.keys)}" placeholder="SOURCE, RIGHT, RIGHT, ENTER" autocapitalize="characters" autocomplete="off" spellcheck="false">`) + '<p class="mu">Dit zijn de knoppen die je op de afstandsbediening zou gebruiken. Mogelijk zijn onder meer SOURCE, HOME, UP, DOWN, LEFT, RIGHT, ENTER en RETURN.</p>' : ''}
${t && a.input && a.input !== 'xbox' ? fld('Wachten nadat de tv aangaat', sel(n, 'wait', [2, 4, 6, 8, 12].map((q) => o(String(q), q + ' seconden', String(a.wait))).join(''))) + `<button class="pill" ${act('acttest', n)}>Test de ingang</button>` : ''}
${getSpot() ? tog(n, 'pause', 'Spotify pauzeren', a.pause) : ''}${n === 'Film' && x ? tog(n, 'xoff', 'Xbox uitzetten', a.xoff) : ''}${n === 'Film' ? fld('Licht dimt mee met', sel(n, 'follow', o('', 'Niet meedimmen', a.follow || '') + players().filter((i) => i !== getSpot()).map((i) => o(i, name(i), a.follow)).join(''))) + '<p class="mu">Dimt na zonsondergang zodra de film speelt en gaat zacht aan bij pauze. Dit werkt met een Apple TV, Chromecast of Android TV. Een Samsung geeft meestal niet door of er iets speelt.</p>' : ''}</section>`; };
    return back('meer', 'Instellingen') + head('Scènes instellen') + `<div class="grid ${x && t ? 'g2' : ''} top">${x ? card('Gamen') : ''}${t ? card('Film') : ''}${morningCard()}${syncCard()}</div>`;
  },
  autos() {
    const mine = Object.entries(ui.autos || {}).filter(([i]) => S[i]), rest = ids('automation').filter((i) => !String(at(i).id || '').startsWith('thuis_'));
    return back('meer', 'Instellingen') + head('Automatiseringen', `<button class="pill main" ${act('autonew')}>Nieuw</button>`)
      + (ui.admin === false ? '<div class="banner soft">Je account is geen beheerder. Je kunt automatiseringen wel aan en uit zetten, maar niet wijzigen.</div>' : '')
      + (mine.length ? `<section class="card" style="gap:0;padding-block:8px">${mine.map(([i, m]) => `<div class="link"><button ${act('autoopen', i)}><b>${esc(name(i))}</b><span class="mu">${esc(tellAuto(m))}</span></button>${sw(on(i), 'toggle', i, name(i) + ' aan of uit')}</div>`).join('')}</section>` : `<section class="card"><h2>Nog geen automatiseringen</h2><p class="mu">Laat lampen vanzelf aangaan bij zonsondergang, op een vaste tijd of bij beweging. Ze draaien in Home Assistant, dus ook als je tablet uit staat.</p></section>`)
      + (rest.length ? `<section class="card" style="gap:0;padding-block:8px"><h2 style="padding:12px 0">Gemaakt in Home Assistant</h2>${rest.map((i) => `<div class="link"><span><b>${esc(name(i))}</b></span>${sw(on(i), 'toggle', i, name(i) + ' aan of uit')}</div>`).join('')}</section>` : '');
  },
  auto() {
    const m = ui.ed; if (!m) { ui.tab = 'autos'; return PAGES.autos(); }
    const fld = (l, h) => `<label class="field">${l}${h}</label>`, o = (v, l, c) => `<option value="${esc(v)}" ${String(v) === String(c) ? 'selected' : ''}>${esc(l)}</option>`, sel = (k, h) => `<select id="e-${k}" data-c="ed" data-v="${k}">${h}</select>`, seg = (k, l) => `<div class="fill">${l.map(([v, t]) => pill(t, m[k] === v, 'autoset', k + '|' + v)).join('')}</div>`;
    const mo = motion(), ppl = ids('person').length && S['zone.home'], r = rooms().filter((q) => q.lights.length), sun = m.on === 'onder' || m.on === 'op';
    return back('autos', 'Automatiseringen') + head(m.id ? m.n || 'Automatisering' : 'Nieuwe automatisering') + `<div class="grid g2 top"><div class="col"><section class="card"><h2>Wanneer</h2>
${fld('Start', sel('on', o('onder', 'Zonsondergang', m.on) + o('op', 'Zonsopkomst', m.on) + o('tijd', 'Vaste tijd', m.on) + (mo.length ? o('beweging', 'Beweging', m.on) : '') + (sensors('power').length ? o('klaar', 'Apparaat is klaar (slimme stekker)', m.on) : '') + (ppl ? o('weg', 'Iedereen is weg', m.on) + o('thuis', 'Iemand komt thuis', m.on) : '')))}
${m.on === 'tijd' ? fld('Tijd', `<input type="time" id="e-t" data-c="ed" data-v="t" value="${esc(m.t)}">`) : ''}${sun ? fld('Moment', sel('off', [-120, -60, -30, -15, 0, 15, 30, 60, 120].map((v) => o(v, v ? mins(Math.abs(v)) + (v < 0 ? ' ervoor' : ' erna') : 'Precies op dat moment', m.off)).join(''))) : ''}${m.on === 'beweging' ? fld('Sensor', sel('sensor', o('', 'Kies een sensor', m.sensor) + mo.map((i) => o(i, name(i), m.sensor)).join(''))) : ''}${m.on === 'klaar' ? fld('Stekker', sel('psens', o('', 'Kies een vermogenssensor', m.psens) + sensors('power').map((i) => o(i, name(i), m.psens)).join(''))) + fld('Klaar als het verbruik lager is dan', sel('watt', [2, 5, 10, 20, 50].map((v) => o(v, v + ' watt', m.watt)).join(''))) + fld('Gedurende', sel('wacht', [1, 3, 5, 10].map((v) => o(v, mins(v), m.wacht)).join(''))) : ''}
<div class="field">Dagen<div class="days">${DNL.map((d, i) => `<button aria-pressed="${m.days.includes(i)}" ${act('autoday', i)}>${d}</button>`).join('')}</div></div>
${['beweging', 'thuis', 'tijd'].includes(m.on) ? `<div class="sb"><b style="font-weight:500">Alleen als het donker is</b>${sw(m.dark, 'autotog', 'dark', 'Alleen als het donker is')}</div>` : ''}</section>
<section class="card">${fld('Naam (optioneel)', `<input id="e-n" data-c="ed" data-v="n" maxlength="40" value="${esc(m.n)}" placeholder="Bijvoorbeeld Avondlicht" autocomplete="off">`)}</section></div>
<div class="col"><section class="card"><h2>Wat gebeurt er</h2>${seg('doe', [['aan', 'Lampen aan'], ['uit', 'Lampen uit'], ...(cfg.scenes.length ? [['scene', 'Eigen scène']] : []), ['morgen', 'Goedemorgen'], ['melding', 'Melding']])}
${m.doe === 'melding' ? fld('Tekst', `<input id="e-msg" data-c="ed" data-v="msg" maxlength="120" value="${esc(m.msg)}" placeholder="De was is klaar" autocomplete="off">`) + `<div class="sb"><b style="font-weight:500">Lampen laten knipperen</b>${sw(m.flash, 'autotog', 'flash', 'Lampen laten knipperen')}</div>` : ''}${m.doe === 'morgen' ? '<p class="mu">Voert je instellingen voor Goedemorgen uit. Wijzig je die later, bewaar deze automatisering dan opnieuw.</p>' : ''}
${m.doe === 'scene' ? fld('Scène', sel('scene', o('', 'Kies een scène', m.scene) + cfg.scenes.map((q) => o(q.n, q.n, m.scene)).join(''))) : m.doe === 'morgen' || (m.doe === 'melding' && !m.flash) ? '' : `<div class="field">Waar<div class="wrap">${pill('Alle lampen', !m.rooms.length, 'autoroom', '')}${r.map((q) => pill(q.name, m.rooms.includes(q.id), 'autoroom', q.id)).join('')}</div></div>`}
${m.doe === 'aan' ? `<label class="field">Helderheid<span class="sb"><input type="range" min="1" max="100" value="${m.bri}" data-r="ed" data-v="bri"><span class="val">${m.bri}%</span></span></label><div class="sws">${COL.map((c) => `<button aria-label="${c[0]}" aria-pressed="${m.col === c[0]}" ${act('autoset', 'col|' + c[0])}><span style="background:${c[1]}"></span></button>`).join('')}</div>` : ''}
${['morgen', 'melding'].includes(m.doe) ? '' : fld(m.doe === 'uit' ? 'Langzaam doven' : 'Langzaam aan', sel('fade', [0, 1, 5, 10, 15, 30].map((v) => o(v, v ? 'In ' + v + (v === 1 ? ' minuut' : ' minuten') : 'Nee, meteen', m.fade)).join('')))}${['aan', 'scene'].includes(m.doe) ? fld(m.on === 'beweging' ? 'Weer uit als er geen beweging is' : 'Weer uit na', sel('na', [0, 1, 2, 5, 10, 15, 30, 60, 120, 240].map((v) => o(v, v ? mins(v) : 'Nee, laat aan', m.na)).join(''))) : ''}</section>
<div class="wrap"><button class="pill main" ${act('autosave')} ${ui.saving ? 'disabled' : ''}>${ui.saving ? 'Bezig' : 'Bewaar'}</button>${m.id ? `<button class="pill" ${act('autotry', m.id)}>Nu uitvoeren</button><button class="pill" ${act('autodel', m.id)}>Verwijder</button>` : ''}</div></div></div>`;
  }
};
const back = (t, l) => `<button class="back" ${act('tab', t)}>${svg('M15 5l-7 7 7 7', 20)}${l}</button>`;
const TABS = [['thuis', 'Thuis'], ['kamers', 'Kamers'], ['media', 'Media'], ['energie', 'Energie'], ['meer', 'Meer']];
function view() {
  if (!tok) return `<div class="login"><form id="login"><div><h1 style="margin-bottom:8px">Thuis</h1><p class="mu">Vul het adres van je Home Assistant in. Daarna log je in op je eigen server.</p></div>${problem ? `<div class="banner soft">${esc(problem)}</div>` : ''}<label class="field">Adres<input id="adres" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="192.168.1.10:8123" value="${esc(home)}"></label><button class="pill main" type="submit">Verder naar inloggen</button></form></div>`;
  const now = new Date(), d = now.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });
  const nav = `<nav aria-label="Menu"><div class="clock"><strong>${now.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })}</strong><span>${esc(d[0].toUpperCase() + d.slice(1))}</span></div>${TABS.map(([k, t]) => `<button ${k === (UP[ui.tab] === 'thuis' ? 'thuis' : UP[ui.tab] ? 'meer' : ui.tab) ? 'aria-current="page"' : ''} ${act('tab', k)}>${svg(P[k])}${t === 'Media' && wide() ? 'Entertainment' : t === 'Meer' && wide() ? 'Instellingen' : t}</button>`).join('')}</nav>`;
  const bar = (!online && (!ready || offline()) ? `<div class="banner soft"><span>${esc(offline() && problem ? problem : 'Verbinden met Home Assistant')}</span>${offline() ? `<button class="pill" ${act('retry')}>Opnieuw</button>` : ''}</div>` : '') + (ui.update && ui.tab !== 'meer' ? `<div class="banner"><span>Versie ${esc(ui.update.name)} staat klaar</span><button class="pill" ${act('install')} ${ui.updating ? 'disabled' : ''}>${ui.updating ? 'Bezig' : 'Bijwerken'}</button></div>` : '');
  return `<div class="shell">${nav}<main><div class="page" data-k="${ui.tab}">${bar}${ready || ui.tab === 'meer' ? notes() + PAGES[ui.tab]() : ''}</div></main></div>${sheet()}`;
}
/* werkt alleen bij wat veranderd is, zodat scrollen en schuiven doorlopen */
function morph(a, b) {
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName || (a.dataset && a.dataset.k !== b.dataset.k)) { a.replaceWith(b); return; }
  if (a.nodeType === 3) { if (a.data !== b.data) a.data = b.data; return; }
  if (a.nodeType !== 1) return;
  for (const { name: n } of [...a.attributes]) if (!b.hasAttribute(n)) a.removeAttribute(n);
  for (const { name: n, value: v } of [...b.attributes]) if (a.getAttribute(n) !== v) a.setAttribute(n, v);
  if (a === document.activeElement && /^(INPUT|SELECT)$/.test(a.nodeName) && a.type !== 'range') return;
  if (a.nodeName === 'INPUT') { if (a.value !== b.getAttribute('value')) a.value = b.getAttribute('value') || ''; return; }
  const x = [...a.childNodes], y = [...b.childNodes];
  y.forEach((n, i) => (x[i] ? morph(x[i], n) : a.appendChild(n)));
  x.slice(y.length).forEach((n) => n.remove());
  if (a.nodeName === 'SELECT') { const s = [...a.options].findIndex((o) => o.hasAttribute('selected')); a.selectedIndex = s < 0 ? 0 : s; }
}
let themed = '';
function render() {
  if (ui.drag) return;
  const sun = S['sun.sun'], h = new Date().getHours(), t = cfg.theme !== 'auto' ? cfg.theme : (sun ? sun.state === 'below_horizon' : h < 7 || h >= 20) ? 'donker' : 'licht';
  if (t !== themed) { themed = t; document.documentElement.dataset.theme = t; if (N) N.bars(t === 'donker'); }
  const n = document.createElement('div'); n.id = 'app';
  try { n.innerHTML = view(); } catch (e) { console.error(e); n.innerHTML = `<div class="login"><div class="card"><h2>Er ging iets mis</h2><p class="mu">${esc(e.message)}</p><button class="pill" ${act('tab', 'meer')}>Naar instellingen</button></div></div>`; }
  morph($('#app'), n);
}
let rt = null;
function soon() { if (!rt) rt = setTimeout(() => { rt = null; render(); extras(); followArt(); pushWidget(); if (online && ready && getWeather() !== followed) followWeather(); }, 80); }
let tt = null;
function toast(m) { const e = $('#toast'); e.textContent = m; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 4000); }

/* ---------- acties ---------- */
const split = (v) => { const i = v.indexOf('|'); return [v.slice(0, i), v.slice(i + 1)]; };
const ACT = {
  tab(v) { ui.tab = v; ui.edit = false; ui.confirmLogout = false; render(); const m = $('main'); if (m) m.scrollTop = 0; if (v === 'energie') loadStats(); if (v === 'autos') loadAutos(); extras(); },
  goroom(v) { ui.room = v; render(); },
  room(v) { const r = rooms().find((x) => x.id === v); if (!r) return; const o = r.lights.filter(on); svc('light', o.length ? 'turn_off' : 'turn_on', o.length ? o : r.lights.filter(live)); },
  toggle(v) { if (!live(v)) return toast(name(v) + ' is niet bereikbaar'); svc(dom(v), on(v) ? 'turn_off' : 'turn_on', v); },
  power(v) { svc('media_player', playerOn(v) ? 'turn_off' : 'turn_on', v); },
  color(v) { const [r, c] = split(v), q = rooms().find((x) => x.id === r); if (q) setColor(q.lights, COL.find((x) => x[0] === c)); },
  temp(v) { const [i, d] = split(v), a = at(i), st = a.target_temp_step || 0.5, t = Math.min(a.max_temp ?? 30, Math.max(a.min_temp ?? 5, Math.round((a.temperature + d * st) / st) * st)); S[i] = { ...S[i], attributes: { ...a, temperature: t } }; render(); clearTimeout(ACT.tt); ACT.tt = setTimeout(() => svc('climate', 'set_temperature', i, { temperature: Number(t.toFixed(2)) }), 600); },
  mp(v) { const [i, s] = split(v); i === getSpot() ? spot(s) : svc('media_player', s, i); },
  seek: findSpeakers,
  src(v) { const [i, s] = split(v); i === getSpot() ? spotOn(s) : svc('media_player', 'select_source', i, { source: s }); },
  mute(v) { svc('media_player', 'volume_mute', v, { is_volume_muted: !at(v).is_volume_muted }); },
  async start(v) { const [i, t, c] = JSON.parse(v); if (i === getSpot() && !(await spotWake())) return; svc('media_player', 'play_media', i, { media_content_type: t, media_content_id: c }); },
  scene(v) { svc('scene', 'turn_on', v); },
  run(v) { RUN[v](); }, saved(v) { const s = cfg.scenes.find((x) => x.n === v); if (s) runSaved(s); },
  newscene: saveScene,
  delscene(v) { if (!confirm('Scène ' + v + ' verwijderen?')) return; setCfg('scenes', cfg.scenes.filter((s) => s.n !== v)); if (!cfg.scenes.length) ui.edit = false; render(); },
  edit() { ui.edit = !ui.edit; render(); },
  autoday(v) { const d = ui.ed.days; ui.ed.days = d.includes(+v) ? d.filter((x) => x !== +v) : [...d, +v].sort(); render(); },
  autoroom(v) { const l = ui.ed.rooms; ui.ed.rooms = !v ? [] : l.includes(v) ? l.filter((x) => x !== v) : [...l, v]; render(); },
  autoset(v) { const [k, x] = split(v); ui.ed[k] = x; render(); },
  actcol(v) { const [n, c] = split(v); setAct(n, 'col', c); render(); },
  autotog(k) { ui.ed[k] = !ui.ed[k]; render(); },
  autonew(v) { ui.ed = NEWAUTO(); if (v) ui.ed.rooms = [v]; ACT.tab('auto'); },
  autoopen(v) { ui.ed = JSON.parse(JSON.stringify(ui.autos[v])); ACT.tab('auto'); },
  autosave: saveAuto,
  async autodel(v) { if (!confirm('Automatisering verwijderen?')) return; try { await autoApi('DELETE', v); ui.ed = null; ui.tab = 'autos'; await nap(500); await loadAutos(); } catch (e) { toast(e.message); } },
  autotry(v) { const i = Object.keys(S).find((x) => at(x).id === v); if (i) { svc('automation', 'trigger', i, { skip_condition: true }); toast('Uitgevoerd'); } },
  acttog(v) { const [n, k] = split(v); setAct(n, k, !getAct(n)[k]); render(); },
  async acttest(v) { const a = getAct(v); if (!playerOn(getTv())) return toast('Zet eerst de tv aan'); await setInput(a); toast(a.input === 'xbox' ? 'De Xbox wisselt zelf zodra je hem aanzet' : 'Opdracht verstuurd. Kijk of de tv wisselt.'); },
  activity(v) { if (v === 'Muziek') { const s = getSpot(); if (S[s].state !== 'playing') spot('media_play'); } else RUN[v](); },
  press(v) { svc('button', 'press', v); },
  brew(v) { const c = coffee(); if (!c || !c.active) return toast('Dit apparaat kan niet op afstand starten'); if (!confirm(drink(v) + ' zetten? Zet eerst een kopje onder het apparaat.')) return; svc('select', 'select_option', c.active, { option: v }); },
  range(v) { ui.range = v; ui.bar = null; render(); },
  bar(v) { const [k, i] = split(v); ui[k] = ui[k] === +i ? null : +i; render(); },
  awake() { setCfg('awake', !cfg.awake); if (N) N.awake(cfg.awake); render(); },
  check() { check(true); },
  install() { if (N && ui.update) { ui.updating = true; render(); N.install(ui.update.apk); } },
  app: openApp, allapps() { ui.allapps = !ui.allapps; render(); },
  retry() { retry = 0; offSince = Date.now(); if (ws) drop('Opnieuw verbinden'); clearTimeout(timer); connect(); render(); },
  logout() { if (!ui.confirmLogout) { ui.confirmLogout = true; return render(); } ui.confirmLogout = false; ui.tab = 'thuis'; logout(); }
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) ACT[b.dataset.a](b.dataset.v); });
document.addEventListener('submit', (e) => {
  e.preventDefault(); if (e.target.id !== 'login') return; const u = clean($('#adres').value); if (!u) { problem = 'Dit adres klopt niet. Voorbeeld: 192.168.1.10:8123'; return render(); }
  url = home = u; save('url', url); problem = ''; startLogin();
});
function slide(e, end) {
  const { r, v } = e.target.dataset, n = +e.target.value;
  if (r === 'bri') { const q = rooms().find((x) => x.id === v); $('#briv').textContent = n + '%'; if (q) dim(q.lights, n, end); }
  if (r === 'act' || r === 'ed') { e.target.parentNode.querySelector('.val').textContent = n + '%'; if (end) { if (r === 'ed') ui.ed[v] = n; else setAct(...split(v), n); } }
  if (r === 'vol' && end) svc('media_player', 'volume_set', v, { volume_level: n / 100 });
}
document.addEventListener('input', (e) => { if (e.target.dataset.r) { ui.drag = true; slide(e, false); } });
document.addEventListener('change', (e) => {
  const t = e.target, { r, c, v } = t.dataset;
  if (r) { slide(e, true); setTimeout(() => { ui.drag = false; render(); }, 700); }
  if (c === 'drink') { ui.drink = t.value; t.blur(); render(); }
  if (c === 'ed') { ui.ed[v] = ['off', 'fade', 'na'].includes(v) ? +t.value : t.value; t.blur(); render(); }
  if (c === 'act') { const [n, k] = split(v); setAct(n, k, k === 'wait' ? +t.value : t.value); t.blur(); render(); }
  if (c === 'url2') { const u = clean(t.value); if (t.value.trim() && !u) return toast('Dit adres klopt niet'); away = u; save('url2', u); t.blur(); render(); }
  if (c === 'cfg') { setCfg(v, ['imp', 'exp', 'gas'].includes(v) ? (t.value ? [t.value] : []) : t.value); t.blur(); if (['imp', 'exp', 'gas'].includes(v)) loadStats(true); if (v === 'weather') followWeather(); if (v === 'cal') loadAgenda(true); if (v === 'rest') cfg.rest = +t.value, save('cfg', cfg); render(); }
});
document.addEventListener('error', (e) => { if (e.target.nodeName === 'IMG') { broken.add(e.target.getAttribute('src')); soon(); } }, true);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { retry = 0; broken.clear(); if (!online) { offSince = Date.now(); connect(); } else { heard = 0; pulse(); } render(); loadStats(); } });
addEventListener('resize', render);
addEventListener('online', () => { retry = 0; if (!online) { if (ws) drop('Ander netwerk'); connect(); } });
const UP = { widget: 'meer', auto: 'autos', autos: 'meer', acts: 'meer', weer: 'thuis', agenda: 'thuis' };
window.onBack = () => { if (ui.sheet) { closeSheet(); return true; } if (tok && ui.tab !== 'thuis') { ACT.tab(UP[ui.tab] || 'thuis'); return true; } return false; };
setInterval(() => { if (!document.hidden) { render(); if (online && (ui.tab === 'energie' || ui.tab === 'thuis')) loadStats(); } }, 10000);
setInterval(() => check(false), 6 * 3600e3);

/* + en - blijven doorgaan zolang je ze ingedrukt houdt */
const holdGo = (v) => { if (v.startsWith('KEY_')) sendKeys([v]); else { const [i, d] = split(v); volStep(i, +d); } };
let hold = null;
const stopHold = () => { clearTimeout(hold); hold = null; };
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('[data-h]'); if (!b || e.button) return;
  const go = () => holdGo(b.dataset.h); go(); stopHold();
  (function next(ms) { hold = setTimeout(() => { go(); next(220); }, ms); })(450);
});
for (const n of ['pointerup', 'pointercancel', 'blur', 'scroll']) addEventListener(n, stopHold, true);
document.addEventListener('contextmenu', (e) => { if (e.target.closest('button')) e.preventDefault(); });
document.addEventListener('click', (e) => { const b = e.target.closest('[data-h]'); if (b && e.detail === 0) holdGo(b.dataset.h); });

/* ---------- start ---------- */
async function start() {
  if (N) N.awake(cfg.awake);
  const q = new URLSearchParams(location.hash.slice(1) || location.search), code = q.get('code');
  if (code) {
    history.replaceState(null, '', location.pathname);
    if (q.get('state') !== load('state', null)) problem = 'Inloggen is mislukt. Probeer het opnieuw.';
    else try { const t = await token({ grant_type: 'authorization_code', code }); tok = { cid: home, refresh: t.refresh_token, access: t.access_token, until: Date.now() + t.expires_in * 1000 }; save('tok', tok); } catch { problem = 'Inloggen is mislukt. Probeer het opnieuw.'; }
    save('state', null);
  } else if (q.get('fout')) problem = 'Home Assistant is niet bereikbaar op ' + url + '. Klopt het adres?';
  render(); connect(); setTimeout(() => check(false), 4000);
}
