'use strict';
/* Buienradar, reistijd, zoeken in Spotify en Plex. */

/* ---------- vaste diensten buiten Home Assistant ---------- */
const webW = {}; let webN = 1;
window.onWeb = (id, code, t) => { const p = webW[id]; delete webW[id]; if (p) p(code, t); };
const web = (u, body, key) => new Promise((ok, no) => { if (!N || !N.web) return no(new Error('Dit kan alleen in de Android-app')); const id = String(webN++); webW[id] = (c, t) => (c ? ok({ c, t }) : no(new Error('Geen internetverbinding'))); N.web(id, u, body || '', key || ''); setTimeout(() => window.onWeb(id, 0, ''), 30000); });

/* ---------- Buienradar ---------- */
let rainT = 0, geo = null;
async function loadRain() {
  if (!online || !N || !N.web || Date.now() - rainT < 300000 || document.hidden) return; rainT = Date.now();
  try {
    if (!geo) { const c = await call('get_config'); geo = [c.latitude, c.longitude]; }
    const r = await web('https://gpsgadget.buienradar.nl/data/raintext?lat=' + geo[0].toFixed(2) + '&lon=' + geo[1].toFixed(2)); if (r.c !== 200) throw new Error();
    const l = [...r.t.matchAll(/(\d{1,3})\|(\d{2}:\d{2})/g)].map(([, v, t]) => ({ t, mm: +v ? 10 ** ((+v - 109) / 32) : 0 })); ui.rain = { l, at: Date.now() }; render();
  } catch { rainT = Date.now() - 240000; if (ui.rain && Date.now() - ui.rain.at > 1200000) { ui.rain = null; render(); } }
}
/* Metingen van voor nu vallen weg, want de lijst kan een paar minuten oud zijn. */
function rainNow() {
  if (!ui.rain) return null; const n = new Date(), m = n.getHours() * 60 + n.getMinutes(), min = (t) => { let q = +t.slice(0, 2) * 60 + +t.slice(3); if (q < m - 720) q += 1440; if (q > m + 720) q -= 1440; return q; };
  const l = ui.rain.l.filter((x) => min(x.t) >= m - 5); return l.length ? l : null;
}
const wetMm = 0.1, rainWord = (v) => (v >= 5 ? 'zware regen' : v >= 1.5 ? 'regen' : 'lichte regen');
function rainText(l) {
  const i = l.findIndex((x) => x.mm >= wetMm); if (i < 0) return 'Droog tot zeker ' + l[l.length - 1].t; const word = rainWord(Math.max(...l.map((x) => x.mm))), j = l.findIndex((x, q) => q > i && x.mm < wetMm);
  return i === 0 ? (j < 0 ? 'Nu ' + word + ', de komende tijd niet droog' : 'Nu ' + word + ', droog om ' + l[j].t) : word[0].toUpperCase() + word.slice(1) + ' vanaf ' + l[i].t + (j < 0 ? '' : ' tot ' + l[j].t);
}
function rainBody(h) {
  const l = rainNow(); if (!l) return `<p class="mu">${ui.rain ? 'Buienradar heeft hier geen gegevens' : 'Laden'}</p>`; const wet = l.some((x) => x.mm >= wetMm), top = Math.max(2.5, ...l.map((x) => x.mm));
  return `<p style="font-size:17px;font-weight:500;line-height:1.3">${esc(rainText(l))}</p>${h > 24 && wet ? `<div class="rain" style="height:${h}px" role="img" aria-label="${esc(rainText(l))}">${l.map((x) => `<i style="height:${x.mm < 0.05 ? 2 : Math.max(5, 100 * Math.sqrt(x.mm / top))}%"></i>`).join('')}</div><div class="sb mu" style="font-size:13px"><span>Nu</span><span>${l[Math.floor(l.length / 2)].t}</span><span>${l[l.length - 1].t}</span></div>` : ''}`;
}
const rainCard = (h) => `<section class="card" style="gap:10px"><div class="sb"><h2>Regen</h2><span class="mu" style="font-size:13px">Buienradar</span></div>${rainBody(h)}</section>`;

/* ---------- reistijd ---------- */
const trips = () => ids('sensor').filter((i) => ['waze_travel_time', 'google_travel_time', 'here_travel_time'].includes(plat(i)) && (plat(i) !== 'here_travel_time' || at(i).device_class === 'duration'));
/* De gewone reistijd zonder files, om de vertraging te kunnen tonen. Eén keer per dag. */
const baseTry = {};
async function loadBase() {
  const b = load('reisbasis', {}), d = new Date().toDateString();
  for (const i of trips().filter((q) => plat(q) === 'waze_travel_time' && live(q) && (b[q] || {}).d !== d && !(Date.now() - baseTry[q] < 6e5))) {
    baseTry[i] = Date.now(); const a = at(i); if (!a.origin || !a.destination) continue;
    try { const r = await call('call_service', { domain: 'waze_travel_time', service: 'get_travel_times', service_data: { origin: String(a.origin), destination: String(a.destination), region: 'eu', realtime: false }, return_response: true }), l = (r.response && r.response.routes) || [], m = Math.min(...l.map((x) => x.duration)); if (isFinite(m)) { b[i] = { d, m }; save('reisbasis', b); render(); } } catch { /* dan zonder vertraging */ }
  }
}
function trip(i) {
  if (!live(i)) return null; const u = at(i).unit_of_measurement, m = Math.round(Number(S[i].state) * (u === 's' ? 1 / 60 : u === 'h' ? 60 : 1)); if (isNaN(m)) return null; const b = (load('reisbasis', {})[i] || {}).m, late = b ? Math.round(m - b) : 0, k = at(i).distance;
  return { m, late: late >= 3 ? late : 0, eta: clock(new Date(Date.now() + m * 60000)), via: at(i).route || '', km: k ? Math.round(k) : 0 };
}
const tripTime = (m) => (m >= 60 ? Math.floor(m / 60) + ' u ' + (m % 60 ? (m % 60) + ' min' : '') : m + ' min');
function tripRow(i, big) { const t = trip(i); return `<div class="reis"><div class="cut"><b>${esc(name(i))}</b><span class="mu">${t ? esc((t.late ? t.late + ' min vertraging' : 'Vlot door') + ', aankomst ' + t.eta) : 'Nu geen reistijd'}</span>${big && t ? `<span class="mu">${esc([t.via, t.km ? t.km + ' km' : ''].filter(Boolean).join(', '))}</span>` : ''}</div><strong>${t ? tripTime(t.m) : '–'}</strong></div>`; }
function tripTile(w, h) { const l = trips(); return `<button class="card" style="gap:6px;text-align:left" ${act('tab', 'reis')}><h2>Reistijd</h2>${l.length ? `<div style="width:100%">${l.slice(0, Math.max(1, Math.floor((h - 58) / 56))).map((i) => tripRow(i)).join('')}</div>` : '<span class="mu">Tik om je werk of een andere plek toe te voegen</span>'}</button>`; }
PAGES.reis = () => back('thuis', 'Thuis') + head('Reistijd') + (trips().length ? `<section class="card" style="gap:0;padding-block:10px">${trips().map((i) => tripRow(i, true)).join('')}</section>` : '')
  + (ui.admin === false ? '<p class="mu">Alleen een beheerder van Home Assistant kan een bestemming toevoegen.</p>' : `<section class="card"><div><h2>Bestemming toevoegen</h2><p class="mu">De reistijd met de auto vanaf je huis, met files erbij. Dit loopt via Waze in Home Assistant.</p></div><form class="col" data-f="reis" style="gap:10px"><label class="field">Naam<input id="r-n" value="${esc((ui.reisin || [])[0] || '')}" maxlength="24" autocomplete="off" placeholder="Werk"></label><label class="field">Adres<input id="r-a" value="${esc((ui.reisin || [])[1] || '')}" maxlength="120" autocomplete="off" placeholder="Straat 1, Plaats"></label><button class="pill main" type="submit" ${ui.tripping ? 'disabled' : ''}>${ui.tripping ? 'Waze zoekt de route' : 'Voeg toe'}</button></form></section>`) + (trips().length ? '<p class="mu">Een bestemming verwijder je in Home Assistant bij Instellingen, Apparaten en diensten, Waze.</p>' : '');
document.addEventListener('submit', async (e) => {
  if (e.target.dataset.f !== 'reis' || ui.tripping) return; const n = $('#r-n').value.trim(), a = $('#r-a').value.trim(); if (!n || !a) return toast('Vul een naam en een adres in'); ui.reisin = [n, a]; ui.tripping = true; render();
  try {
    const j = (r) => (typeof r === 'string' ? JSON.parse(r) : r), f = j(await rest('POST', '/api/config/config_entries/flow', { handler: 'waze_travel_time' })), r = j(await rest('POST', '/api/config/config_entries/flow/' + f.flow_id, { name: n, origin: 'zone.home', destination: a, region: 'eu' }));
    if (r.type !== 'create_entry') throw new Error('Waze vindt geen route naar dit adres. Schrijf het voluit, met plaatsnaam.'); ui.reisin = null; $('#r-n').value = $('#r-a').value = ''; toast(n + ' is toegevoegd');
  } catch (x) { toast(x.message); }
  ui.tripping = false; render();
});

/* ---------- Spotify: eigen aanmelding, alleen om te zoeken en voor de geschiedenis ---------- */
const SPOTBACK = 'http://127.0.0.1:8765/thuis';
let sp = load('sptok', null), spWait = null;
const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), form = (o) => new URLSearchParams(o).toString();
/* SHA-256 zelf uitrekenen, want de versleuteling van de browser werkt niet op een app-pagina. */
function sha256(t) {
  const K = [], H = [], fr = (x) => ((x - Math.floor(x)) * 4294967296) | 0; for (let n = 2; K.length < 64; n++) { let p = true; for (let i = 2; i * i <= n; i++) if (n % i === 0) { p = false; break; } if (p) { if (H.length < 8) H.push(fr(Math.sqrt(n))); K.push(fr(Math.cbrt(n))); } }
  const b = [...new TextEncoder().encode(t)], len = b.length * 8; b.push(128); while (b.length % 64 !== 56) b.push(0); for (let i = 7; i >= 0; i--) b.push(Math.floor(len / 2 ** (8 * i)) & 255); const rr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < b.length; o += 64) { const w = []; for (let i = 0; i < 64; i++) w[i] = i < 16 ? (b[o + i * 4] << 24) | (b[o + i * 4 + 1] << 16) | (b[o + i * 4 + 2] << 8) | b[o + i * 4 + 3] : (w[i - 16] + (rr(w[i - 15], 7) ^ rr(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + w[i - 7] + (rr(w[i - 2], 17) ^ rr(w[i - 2], 19) ^ (w[i - 2] >>> 10))) | 0;
    let [a, c, d, e, f, g, h, k] = H; for (let i = 0; i < 64; i++) { const x = (k + (rr(f, 6) ^ rr(f, 11) ^ rr(f, 25)) + ((f & g) ^ (~f & h)) + K[i] + w[i]) | 0, y = ((rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & c) ^ (a & d) ^ (c & d))) | 0; k = h; h = g; g = f; f = (e + x) | 0; e = d; d = c; c = a; a = (x + y) | 0; }
    [a, c, d, e, f, g, h, k].forEach((v, i) => { H[i] = (H[i] + v) | 0; }); }
  return new Uint8Array(H.flatMap((v) => [v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]));
}
const keepSp = (t) => { sp = t; save('sptok', t); };
async function spToken(body) {
  const r = await web('https://accounts.spotify.com/api/token', form(body)), j = JSON.parse(r.t || '{}'); if (r.c !== 200) { if (j.error === 'invalid_grant') keepSp(null); throw new Error(j.error === 'invalid_grant' ? 'Meld je opnieuw aan bij Spotify' : 'Spotify weigert de aanmelding. ' + (j.error_description || '')); }
  keepSp({ id: body.client_id, a: j.access_token, r: j.refresh_token || body.refresh_token, u: Date.now() + (j.expires_in - 60) * 1000 });
}
let spBusy = null;
async function spGet(path) {
  if (!sp) throw new Error('Meld je eerst aan bij Spotify'); if (Date.now() > sp.u) { spBusy = spBusy || spToken({ grant_type: 'refresh_token', refresh_token: sp.r, client_id: sp.id }).finally(() => { spBusy = null; }); await spBusy; }
  const r = await web('https://api.spotify.com/v1/' + path, '', sp.a); if (r.c === 401) { sp.u = 0; throw new Error('Probeer het nog eens'); } if (r.c === 429) throw new Error('Even rustig aan, Spotify laat nu geen zoekopdrachten toe'); if (r.c === 403) throw new Error('Spotify geeft geen toegang. Is je account Premium en eigenaar van de Spotify-app?'); if (r.c !== 200) throw new Error('Spotify antwoordt niet goed (' + r.c + ')'); return JSON.parse(r.t);
}
ACT.splogin = () => {
  const id = ($('#sp-id') ? $('#sp-id').value : cfg.spotid || '').trim(); if (!/^[0-9a-f]{32}$/i.test(id)) return toast('De Client ID bestaat uit 32 letters en cijfers'); if (!N || !N.spotify) return toast('Dit kan alleen in de Android-app'); setCfg('spotid', id);
  const v = b64(crypto.getRandomValues(new Uint8Array(48))), st = b64(crypto.getRandomValues(new Uint8Array(12))); spWait = { id, v, st }; save('spwait', spWait);
  N.spotify('https://accounts.spotify.com/authorize?' + form({ client_id: id, response_type: 'code', redirect_uri: SPOTBACK, code_challenge_method: 'S256', code_challenge: b64(sha256(v)), state: st, scope: 'user-read-recently-played' }));
};
window.onSpotify = async (q, err) => {
  if (err) return toast(err); const p = new URLSearchParams(q), w = spWait || load('spwait', null); if (!w || p.get('state') !== w.st) return toast('De aanmelding klopt niet. Probeer het opnieuw.'); spWait = null; save('spwait', null); if (!p.get('code')) return toast('Je hebt Spotify geen toestemming gegeven');
  try { await spToken({ grant_type: 'authorization_code', code: p.get('code'), redirect_uri: SPOTBACK, client_id: w.id, code_verifier: w.v }); toast('Gelukt, je kunt nu zoeken'); recT = 0; loadRecent(); } catch (e) { toast(e.message); } render();
};
ACT.splogout = () => { if (confirm('Zoeken in Spotify uitzetten op dit toestel?')) { keepSp(null); ui.found = null; render(); } };
const thumbOf = (l) => (l && l.length ? (l[l.length > 1 ? 1 : 0] || {}).url || '' : ''), who = (l) => (l || []).map((a) => a.name).join(', ');
const spItem = (x) => ({ title: x.name, media_content_type: 'spotify://' + x.type, media_content_id: x.uri, thumbnail: thumbOf(x.images || (x.album && x.album.images)), sub: x.type === 'track' ? who(x.artists) : x.type === 'album' ? who(x.artists) : x.type === 'playlist' ? 'Playlist' + (x.owner && x.owner.display_name ? ' van ' + x.owner.display_name : '') : 'Artiest' });
async function spSearch(q) { const r = await spGet('search?' + form({ q, type: 'track,artist,album,playlist', limit: 8 })), l = (k) => ((r[k] && r[k].items) || []).filter(Boolean).map(spItem); return { q, tracks: l('tracks'), artists: l('artists'), albums: l('albums'), playlists: l('playlists') }; }
async function spRecent() { const r = await spGet('me/player/recently-played?limit=50'), seen = new Set(); return (r.items || []).map((x) => x.track).filter((x) => x && !seen.has(x.uri) && seen.add(x.uri)).slice(0, 24).map(spItem); }
let findT = 0, findN = 0;
async function find(q) { const n = ++findN; q = q.trim(); if (q.length < 2) { ui.found = null; return render(); } ui.finding = true; render(); try { const r = await musSearch(q); if (n === findN) ui.found = r; } catch (e) { if (n === findN) toast(e.message); } if (n === findN) { ui.finding = false; render(); } }
document.addEventListener('input', (e) => { if (e.target.id === 'sz') { clearTimeout(findT); findT = setTimeout(() => find(e.target.value), 450); } });
document.addEventListener('submit', (e) => { if (e.target.dataset.f === 'zoek') { clearTimeout(findT); $('#sz').blur(); find($('#sz').value); } });
const hitRow = (g) => `<button class="rec" data-k="hit-${esc(g.media_content_id)}" ${act('start', JSON.stringify([getSpot(), g.media_content_type, g.media_content_id]))}><span class="art" ${/artist/.test(g.media_content_type) ? 'style="border-radius:50%"' : ''}>${pimg(g)}</span><span class="cut"><b>${esc(g.title)}</b><span class="mu">${esc(g.sub)}</span></span></button>`;
ACT.sphulp = () => { ui.sphulp = !ui.sphulp; render(); };
function spotSearch() {
  const r = ui.found;
  if (!maOn() && !sp && !ui.sphulp) return `<button class="pill" style="align-self:flex-start" ${act('sphulp')}>Zoeken in Spotify instellen</button>`;
  if (!maOn() && !sp) return `<section class="card"><div class="sb"><h2>Eén keer aanmelden</h2><button class="pill" ${act('sphulp')}>Later</button></div><div><p class="mu">Home Assistant kan niet in Spotify zoeken. Daarom praat deze app zelf met Spotify, via de Spotify-app die je voor Home Assistant hebt gemaakt.</p></div><ol class="steps"><li>Open op je computer <b>developer.spotify.com/dashboard</b> en kies je app. Klik op <b>Settings</b> en dan <b>Edit</b>.</li><li>Voeg bij <b>Redirect URIs</b> dit adres toe en klik op <b>Save</b>:<br><code>${SPOTBACK}</code></li><li>Kopieer de <b>Client ID</b> en plak hem hieronder. De Client Secret heb je niet nodig.</li></ol><label class="field">Client ID<input id="sp-id" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(cfg.spotid || '')}"></label><button class="pill main" ${act('splogin')}>Aanmelden bij Spotify</button></section>`;
  const g = (t, l) => (l.length ? `<section class="card" style="gap:6px"><h2>${t}</h2><div>${l.map((q) => (queueBtn(q) ? `<div class="sb" data-k="hr-${esc(q.media_content_id)}">${hitRow(q)}${queueBtn(q)}</div>` : hitRow(q))).join('')}</div></section>` : '');
  return `<form data-f="zoek" class="sb"><label class="field" style="flex:1"><input id="sz" type="search" enterkeyhint="search" aria-label="Zoeken" autocomplete="off" maxlength="80" placeholder="Artiest, nummer, album of playlist"></label></form>`
    + (r ? (r.tracks.length + r.artists.length + r.albums.length + r.playlists.length + (r.radio || []).length ? `<div class="grid g2 top"><div class="col">${g('Nummers', r.tracks)}${g('Playlists', r.playlists)}</div><div class="col">${g('Artiesten', r.artists.slice(0, 4))}${g('Albums', r.albums)}${g('Radio', r.radio || [])}</div></div>` : `<p class="mu">Niets gevonden voor ${esc(r.q)}</p>`) : ui.finding ? '<p class="mu">Zoeken</p>' : '');
}
/* Speelt wat je zegt: een artiest als de naam precies klopt, anders het eerste nummer. */
function saySong(text) {
  const m = String(text).match(/^\s*(?:speel|draai|zet)\s+(.+?)(?:\s+(?:op|via|van)\s+spotify)?(?:\s+op)?[.!]?\s*$/i); if (!m || !getSpot() || (/^\s*zet/i.test(text) && !/spotify|\sop[.!]?\s*$/i.test(text)) || (!sp && !maOn())) return null; const [q0, to] = saySpeaker(m[1]), q = q0.replace(/^(?:iets|wat|muziek|het nummer|nummers?|het album|liedjes?)\s+(?:van\s+)?/i, '').trim(); if (q.length < 2) return null;
  (async () => { try { const r = await musSearch(q), a = r.artists.find((x) => flat(x.title) === flat(q)), l = (r.playlists || []).find((x) => flat(x.title) === flat(q)), h = a || r.tracks[0] || l || r.albums[0]; if (!h) return toast('Niets gevonden voor ' + q); toast(h.title + (h.sub && h !== a ? ', ' + h.sub : '')); if (isMa(to)) setCfg('spk', to); ACT.start(JSON.stringify([to, h.media_content_type, h.media_content_id])); } catch (e) { toast(e.message); } })();
  return 'Ik zoek ' + q;
}

/* ---------- Plex ---------- */
const plexAll = () => Object.keys(S).filter((i) => dom(i) === 'media_player' && plat(i) === 'plex');
/* Home Assistant geeft de bibliotheek alleen via een speler die sinds de laatste herstart gezien is, of via een Chromecast. */
const plexHas = () => Object.keys(E).some((i) => plat(i) === 'plex') || plexAll().length > 0;
const plexKey = () => { const l = plexAll().filter((i) => !at(i).restored); return l.find(live) || l[0] || (plexHas() && ids('media_player').find((i) => plat(i) === 'cast' && live(i) && can(i, 131072))) || ''; };
const plexScan = () => { const b = Object.keys(S).find((x) => dom(x) === 'button' && plat(x) === 'plex'); return b && svc('button', 'press', b); };
ACT.plexscan = async () => { ui.pscan = true; render(); plexScan(); for (let k = 0; k < 8 && !plexKey(); k++) await nap(1500); ui.pscan = false; if (plexKey()) loadPlex(true); else toast('Nog geen Plex-speler gevonden'); render(); };
const plexHelp = () => `<section class="card"><div><h2>Plex</h2><p class="mu">Home Assistant toont je bibliotheek pas als hij een Plex-speler ziet, en vergeet die na een herstart. Open Plex op je tv of telefoon, start eventueel kort een film, en tik dan op Zoek speler.</p></div><button class="pill main" style="align-self:flex-start" ${act('plexscan')} ${ui.pscan ? 'disabled' : ''}>${ui.pscan ? 'Zoeken' : 'Zoek speler'}</button></section>`;
const plexNow = () => plexAll().filter((i) => ['playing', 'paused'].includes(S[i].state));
const plexCan = () => [...plexAll(), ...ids('media_player').filter((i) => plat(i) === 'cast')].filter((i) => live(i) && can(i, 512) && (plat(i) === 'cast' || can(i, 16384)));
const onTvs = (i) => /samsung|tizen/i.test(name(i) + ' ' + JSON.stringify(E[i] && D[E[i].device_id] ? [D[E[i].device_id].manufacturer, D[E[i].device_id].model] : ''));
const hasPlexTv = () => tvApps().some((n) => sameApp(n, 'Plex'));
let plexT = 0;
const pBrowse = (type, id) => call('media_player/browse_media', { entity_id: plexKey(), ...(type ? { media_content_type: type, media_content_id: id } : plat(plexKey()) === 'cast' ? { media_content_type: 'plex', media_content_id: '' } : {}) });
const pItem = (x) => ({ title: x.title, media_content_type: x.media_content_type, media_content_id: x.media_content_id, thumbnail: x.thumbnail, open: x.can_expand });
async function loadPlex(force) {
  if (!online || !plexKey() || (!force && Date.now() - plexT < 600000)) return; plexT = Date.now();
  try {
    let r = await pBrowse(); if (r.media_content_type === 'plex_root') r = await pBrowse(r.children[0].media_content_type, r.children[0].media_content_id); ui.plexlib = r.children.filter((c) => c.media_content_type === 'library').map((c) => ({ title: c.title, t: c.media_content_type, i: c.media_content_id }));
    const rec = r.children.find((c) => /\/Recommended$/.test(c.media_content_id)), hubs = rec ? (await pBrowse(rec.media_content_type, rec.media_content_id)).children : [], id = (h) => decodeURIComponent(h.media_content_id).toLowerCase(), cont = hubs.filter((h) => /continue|ondeck|inprogress/.test(id(h))), neu = hubs.filter((h) => /recent/.test(id(h)) && !/music|artist|album|photo|viewed|played/.test(id(h))), pick = [...cont.slice(0, 1), ...neu.slice(0, 3)], out = [];
    for (const h of pick.length ? pick : hubs.slice(0, 3)) { try { const l = (await pBrowse(h.media_content_type, h.media_content_id)).children.map(pItem); if (l.length) out.push({ title: cont.includes(h) ? 'Verder kijken' : /movie|film/.test(id(h) + h.title.toLowerCase()) ? 'Nieuwe films' : /television|show|tv|serie/.test(id(h) + h.title.toLowerCase()) ? 'Nieuwe afleveringen' : h.title, l: l.slice(0, 24) }); } catch { /* deze rij overslaan */ } }
    psign = {}; ui.plex = out; save('plex', out); render();
  } catch { plexT = Date.now() - 540000; }
}
/* Plex-posters: Home Assistant geeft ze alleen op een ondertekend adres, een dag geldig. */
let psign = {}, pwant = new Set(), psT = null;
const ppath = (id) => { const m = String(id).match(/^plex:\/\/([\w-]+)\/(\d+)/); return m && '/api/plex_image_proxy/' + m[1] + '/' + m[2]; };
function pimg(g) {
  const p = g.thumbnail && ppath(g.media_content_id); if (!p) return img(g.thumbnail); const s = psign[p]; if (s && Date.now() - s.t < 72e6) return img(s.u).replace('<img ', '<img loading="lazy" decoding="async" ');
  pwant.add(p); if (!psT) psT = setTimeout(signAll, 30); return '';
}
async function signAll() {
  const l = [...pwant]; pwant = new Set(); if (!online) { psT = null; return; }
  await Promise.all(l.map(async (p) => { try { psign[p] = { u: (await call('auth/sign_path', { path: p, expires: 86400 })).path, t: Date.now() }; } catch { psign[p] = { u: '', t: Date.now() }; } })); psT = null; render();
}
const poster = (g) => `<button class="th poster" data-k="px-${esc(g.media_content_id)}" ${act('plexopen', JSON.stringify(g))}><span class="art" style="display:block">${pimg(g)}</span><b>${esc(g.title)}</b></button>`;
const posters = (t, l) => (l && l.length ? `<section class="col"><h2>${esc(t)}</h2><div class="row thumbs pwall">${l.slice(0, wide() ? 10 : 20).map(poster).join('')}</div></section>` : '');
function plexPlaying(i) { const a = at(i), p = S[i].state === 'playing', t = a.media_series_title ? a.media_series_title : a.media_title || 'Plex', sub = [a.media_series_title ? a.media_title : '', a.username, name(i).replace(/^plex \((.*)\)$/i, '$1')].filter(Boolean).join(', '); return `<div class="now"><div class="art plexart">${pic(i)}</div><div class="cut" style="flex:1"><h2>${esc(t)}</h2><p class="mu">${esc(sub)}</p></div>${can(i, 16384) ? `<button class="play" aria-label="${p ? 'Pauzeren' : 'Afspelen'}" ${act('mp', i + '|' + (p ? 'media_pause' : 'media_play'))}>${solid(p ? PAUSE : PLAY)}</button>` : `<span class="mu">${p ? 'Speelt' : 'Pauze'}</span>`}</div>`; }
ACT.plexopen = async (v) => { if (!plexKey()) return goMedia('film'); const g = JSON.parse(v); if (ui.pbusy) return ACT.sheet('plex'); ui.pfail = null; ui.px = g; ui.pxl = null; ACT.sheet('plex'); if (!g.open) return; try { const l = (await pBrowse(g.media_content_type, g.media_content_id)).children.map(pItem); if (ui.px === g) { ui.pxl = l; render(); } } catch { /* zonder afleveringen */ } };
SHEETS.plex = () => {
  const g = ui.px; if (!g) return ''; const l = plexCan().filter((i) => !(hasPlexTv() && onTvs(i))), show = ['show', 'season', 'artist'].includes(g.media_content_type), b = (i, t) => `<button class="pill main" ${act('plexplay', i)} ${ui.pbusy ? 'disabled' : ''}>${esc(t)}</button>`;
  return top2(g.title) + (ui.pstat ? `<p role="status" style="font-weight:500">${esc(ui.pstat)}</p>` : '') + plexWhy() + `<div class="now" style="align-items:flex-start"><div class="art plexart" style="width:104px">${pimg(g)}</div><div class="col" style="flex:1;gap:8px">${show && ui.pxl ? '<p class="mu">Kies hieronder wat je wilt zien.</p>' : (hasPlexTv() ? b('tv', 'Speel op de tv') : '') + l.map((i) => b(i, 'Speel op ' + name(i).replace(/^plex \((.*)\)$/i, '$1'))).join('')}${hasPlexTv() || l.length ? '' : '<p class="mu">Ik zie nu geen speler. Open Plex op je tv of een ander toestel en zet daar “Adverteer als speler” aan.</p>'}</div></div>` + (ui.pxl ? `<div>${ui.pxl.map((x) => `<button class="rec" data-k="pxl-${esc(x.media_content_id)}" ${act('plexopen', JSON.stringify(x))}><span class="art">${pimg(x)}</span><b>${esc(x.title)}</b></button>`).join('')}</div>` : '');
};
const playOn = (i, g) => call('call_service', { domain: 'media_player', service: 'play_media', service_data: { media_content_type: plat(i) === 'cast' ? 'plex' : g.media_content_type, media_content_id: g.media_content_id }, target: { entity_id: i } });
/* Een net geopende Plex-app mist het eerste seintje vaak. Daarom kijkt de app of de film echt loopt en probeert hij het opnieuw. */
async function plexGo(q, g) {
  const b = S[q] || {}, was = b.state === 'playing' ? String(at(q).media_content_id) : '', runs = () => S[q] && ['playing', 'buffering'].includes(S[q].state) && (!was || String(at(q).media_content_id) !== was || String(g.media_content_id).split('?')[0].endsWith('/' + was)); let err = '';
  for (let n = 0; n < 2; n++) { ui.pstat = n ? 'De tv reageerde niet, ik probeer het nog een keer' : 'De tv krijgt de film door'; render(); try { await playOn(q, g); err = ''; } catch (e) { err = e.message; } for (let k = 0; k < (err ? 4 : 20); k++) { await nap(1000); if (runs()) return ''; } }
  return err || 'stil';
}
ACT.plexplay = async (i) => {
  const g = ui.px; if (!g || ui.pbusy) return; ui.pbusy = true; ui.pfail = null; const find1 = () => plexCan().find((q) => plat(q) === 'plex' && onTvs(q)); let q = i === 'tv' ? null : i;
  try {
    if (i === 'tv') {
      q = playerOn(getTv()) ? find1() : null;
      if (!q) { ui.pstat = 'Plex wordt geopend op de tv'; render(); await openApp(tvApps().find((x) => sameApp(x, 'Plex'))); for (let k = 0; k < 15 && !(q = find1()); k++) { if (k % 3 === 0) plexScan(); await nap(3000); } if (q) { ui.pstat = 'Plex start op'; render(); await nap(6000); } }
    }
    const e = q ? await plexGo(q, g) : 'weg'; ui.pstat = ''; ui.pbusy = false;
    if (!e) { if (ui.sheet === 'plex') closeSheet(); toast(g.title + ' speelt'); } else { ui.pfail = e; ui.px = g; ui.sheet = 'plex'; }
  } finally { ui.pbusy = false; ui.pstat = ''; render(); }
};
/* Het adres waarop Home Assistant Plex gebruikt. Dat adres krijgt de tv ook. */
function plexHost() { const u = [...(ui.plexall || []), ...(ui.plex || []).flatMap((h) => h.l)].map((x) => x.thumbnail || '').find((x) => /^https?:/.test(x)); try { return u ? new URL(u).host : ''; } catch { return ''; } }
const lanHost = (h) => /^(192-168|10-\d+|172-(1[6-9]|2\d|3[01]))-/.test(h) || /^(192\.168|10\.\d+|172\.(1[6-9]|2\d|3[01]))\./.test(h);
function plexWhy() {
  const e = ui.pfail; if (!e) return ''; const h = plexHost(), ip = (h.match(/^(\d+[-.]\d+[-.]\d+[-.]\d+)/) || [''])[0].replace(/-/g, '.');
  return `<div class="kwarn"><p>${e === 'weg' ? 'Plex staat open, maar de tv meldt zich niet als speler.' : e === 'stil' ? 'De tv krijgt de film door, maar speelt hem niet af.' : 'Home Assistant meldt: ' + esc(e)}</p></div><ol class="steps">${e === 'weg' ? '<li>Zet in de Plex-app op je tv <b>Adverteer als speler</b> aan.</li><li>Kies daar je profiel als Plex om een gebruiker vraagt.</li>' : '<li>Vraagt Plex op de tv om een profiel? Kies het en probeer opnieuw.</li><li>Zet in de Plex-app op je tv <b>Kwaliteitssuggesties</b> (Quality Suggestions) uit.</li><li>Start de film één keer met de afstandsbediening. Lukt dat ook niet, dan ligt het aan Plex op de tv.</li>'}</ol>${ip ? `<p class="mu">Home Assistant gebruikt voor Plex het adres ${esc(ip)}.${!lanHost(h) || /^172\./.test(ip) ? ' Dat lijkt geen adres in je thuisnetwerk, dus de tv kan de film daar niet ophalen.' : ''}</p>` : ''}`;
}
async function loadPlexAll() { if (ui.plexall || ui.plexing || !ui.plexlib) return; ui.plexing = true; const out = []; for (const l of ui.plexlib) { try { out.push(...(await pBrowse(l.t, l.i)).children.filter((x) => x.can_play).map((x) => ({ ...pItem(x), lib: l.i }))); } catch { /* deze bibliotheek overslaan */ } } ui.plexall = out; ui.plexing = false; render(); }
document.addEventListener('input', (e) => { if (e.target.id === 'pz') { ui.pq = e.target.value; render(); } });
document.addEventListener('submit', (e) => { if (e.target.dataset.f === 'plexzoek') $('#pz').blur(); });
ACT.plib = (v) => { ui.plib = v; ui.pn = 60; ui.pq = ''; const e = $('#pz'); if (e) e.value = ''; render(); };
ACT.pmeer = () => { ui.pn = (ui.pn || 60) + 60; render(); };
function plexPage() {
  if (!plexKey()) return plexHelp();
  loadPlexAll(); const q = flat(ui.pq || ''), l = q.length > 1 && ui.plexall ? ui.plexall.filter((x) => flat(x.title).includes(q)).slice(0, 60) : null;
  const top = `<form data-f="plexzoek"><label class="field"><input id="pz" type="search" enterkeyhint="search" aria-label="Zoek in je Plex" autocomplete="off" maxlength="60" placeholder="Zoek een film, serie of artiest"></label></form>`, wait = '<p class="mu">Je bibliotheek wordt geladen</p>', wall = (x) => `<div class="wall">${x.map(poster).join('')}</div>`;
  if (q.length > 1) return top + (!ui.plexall ? wait : l.length ? wall(l) : '<p class="mu">Niets gevonden</p>');
  const libs = ui.plexlib || [], lib = libs.find((x) => x.i === ui.plib), tabs = libs.length ? `<div class="row">${pill('Overzicht', !lib, 'plib', '')}${libs.map((x) => pill(x.title, x === lib, 'plib', x.i)).join('')}</div>` : '';
  if (lib) { const a = (ui.plexall || []).filter((x) => x.lib === lib.i), n = ui.pn || 60; return top + tabs + (!ui.plexall ? wait : a.length ? wall(a.slice(0, n)) + (a.length > n ? `<button class="pill" style="align-self:center" ${act('pmeer')}>Toon meer</button>` : '') : '<p class="mu">Deze bibliotheek is leeg</p>'); }
  return top + tabs + (plexNow().length ? `<section class="card"><h2>Nu op Plex</h2>${plexNow().map(plexPlaying).join('')}</section>` : '') + (ui.plex || []).map((h) => posters(h.title, h.l)).join('');
}
function plexTile(w, h) {
  if (!plexHas()) return ''; if (!plexKey() && !(ui.plex || []).length) return `<section class="card"><button class="sb" style="text-align:left" ${act('mtab', 'film')}><h2>Plex</h2><span class="mu">Bekijk</span></button><p class="mu">Open Plex op je tv of telefoon om je bibliotheek te laden</p></section>`; const now = plexNow()[0], hub = (ui.plex || [])[0], ph = h - (now ? 202 : 98), pw = Math.round(ph / 1.5), n = Math.max(1, Math.floor((w - 24) / (pw + 12)));
  return `<section class="card" style="gap:10px"><button class="sb" style="text-align:left" ${act('mtab', 'film')}><h2>${now ? 'Nu op Plex' : hub ? esc(hub.title) : 'Plex'}</h2><span class="mu">Bekijk</span></button>${now ? plexPlaying(now) : ''}${hub && ph > 70 ? `<div style="display:flex;gap:12px">${hub.l.slice(0, n).map((g) => poster(g).replace('class="th poster"', `class="th poster" style="width:${pw}px"`)).join('')}</div>` : now ? '' : '<p class="mu">Nog niets om verder te kijken</p>'}</section>`;
}
/* Ophalen wat in beeld is. */
function followOut() {
  if (!online || document.hidden) return; const g = ui.tab === 'thuis' ? gridNow().map((q) => q.k) : []; if (g.includes('regen') || ui.tab === 'weer') loadRain(); if (g.includes('reis') || ui.tab === 'reis') loadBase(); if (g.includes('plex') || ui.tab === 'media') loadPlex();
}

