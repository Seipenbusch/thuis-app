/* ---------- muziek via Music Assistant ---------- */
const isMa = (i) => plat(i) === 'music_assistant';
const maList = () => players().filter(isMa);
/* Is Music Assistant er, dan loopt alles daarlangs: zoeken, playlists en speakers. Kan uit bij Instellingen. */
const maOn = () => cfg.mus !== 'spotify' && maList().length > 0;
const getSpot = () => { if (!maOn()) return realSpot(); const l = maList(); return (l.includes(cfg.spk) && cfg.spk) || l.find((i) => S[i].state === 'playing') || l.find(live) || l[0]; };
const maEntry = () => { const i = maList().find((x) => E[x] && E[x].config_entry_id); return i ? E[i].config_entry_id : ''; };
const MAKIND = ['track', 'album', 'artist', 'playlist', 'radio', 'podcast', 'audiobook'];
/* Ook nummers en playlists uit de tijd dat de app nog rechtstreeks met Spotify praatte blijven werken. */
const maUri = (c, t) => { const m = String(c).match(/spotify:(track|album|artist|playlist):(\w+)/); if (m) return { media_id: `spotify://${m[1]}/${m[2]}`, media_type: m[1] }; return /^[\w.-]+:\/\/\w+\/.+/.test(c) ? { media_id: String(c), ...(MAKIND.includes(t) ? { media_type: t } : {}) } : null; };
const maItem = (x) => ({ title: x.name + (x.version ? ' (' + x.version + ')' : ''), media_content_type: x.media_type, media_content_id: x.uri, thumbnail: x.image || '', sub: (x.artists || []).map((a) => a.name).join(', ') || { playlist: 'Playlist', artist: 'Artiest', radio: 'Radiozender', album: 'Album' }[x.media_type] || '' });
async function maSearch(q) {
  const r = await fetchData('music_assistant', 'search', { config_entry_id: maEntry(), name: q, media_type: ['track', 'artist', 'album', 'playlist', 'radio'], limit: 8 }), l = (k) => (r[k] || []).map(maItem);
  return { q, tracks: l('tracks'), artists: l('artists'), albums: l('albums'), playlists: l('playlists'), radio: l('radio') };
}
const musSearch = (q) => (maOn() ? maSearch(q) : spSearch(q));
/* De volgorde die we vragen kent niet elke versie. Dan gewoon op naam. */
async function maLib(kind, order, limit) { const get = (o) => fetchData('music_assistant', 'get_library', { config_entry_id: maEntry(), media_type: kind, limit, order_by: o }); let r; try { r = await get(order); } catch { r = await get('name'); } return (r.items || []).map(maItem); }
let maT = 0, maBusy = false;
async function loadMa(force) {
  if (!online || !maOn() || maBusy || (!force && Date.now() - maT < 6e5)) return; maBusy = true; maT = Date.now();
  try { ui.lists = await maLib('playlist', 'last_played_desc', 60); save('lists', ui.lists); ui.maerr = ''; } catch (e) { ui.maerr = e.message; maT = Date.now() - 54e4; }
  try { ui.radio = await maLib('radio', 'last_played_desc', 24); } catch { ui.radio = []; }
  maBusy = false; ui.recent = maRecent(); render();
}
/* Laatst afgespeeld: Music Assistant geeft dit niet door, dus de app houdt het zelf bij. */
const maRecent = () => load('mahist', []);
function remember(g) { if (!g.media_content_id || !g.title) return; const l = [g, ...maRecent().filter((x) => x.media_content_id !== g.media_content_id)].slice(0, 24); save('mahist', l); ui.recent = l; }
let maKey = null;
function followMa() {
  if (!online || !maOn()) return; loadMa(); for (const i of maList()) { const a = at(i), u = String(a.media_content_id || ''), k = i + u; if (S[i].state === 'playing' && /^[\w.-]+:\/\/track\//.test(u) && a.media_title && !(maRecent()[0] && maRecent()[0].media_content_id === u)) remember({ title: a.media_title, sub: a.media_artist || '', media_content_type: 'track', media_content_id: u, thumbnail: /^https?:/.test(a.entity_picture || '') ? a.entity_picture : '' }); if (i === getSpot() && k !== maKey) { maKey = k; loadNext(i); } }
}
async function loadNext(i) { try { const r = await fetchData('music_assistant', 'get_queue', {}, i), q = (r && (r[i] || r)) || {}, n = q.next_item; ui.next1 = n ? { i, t: n.media_item && n.media_item.artists && n.media_item.artists[0] ? n.media_item.name + ', ' + n.media_item.artists[0].name : n.name } : null; } catch { ui.next1 = null; } render(); }
setInterval(followMa, 3000);

async function playMa(i, t, c, add) {
  const u = maUri(c, t); if (!live(i)) return toast(name(i) + ' is niet bereikbaar'); if (!u) return toast('Dit kan niet op deze speaker');
  try { await call('call_service', { domain: 'music_assistant', service: 'play_media', service_data: { ...u, ...(add ? { enqueue: 'add' } : {}) }, target: { entity_id: i } }); toast(add ? 'Staat in de wachtrij' : 'Start op ' + name(i)); if (add) setTimeout(() => loadNext(i), 800); else if (u.media_type === 'playlist') { const g = (ui.lists || []).find((x) => x.media_content_id === c); if (g) { const n = load('listuse', {}); n[g.title] = Date.now(); save('listuse', n); } } }
  catch (e) { toast('Afspelen lukt niet. Is Spotify toegevoegd in Music Assistant? ' + e.message); }
}
ACT.qadd = (v) => { const [t, c] = split(v); playMa(getSpot(), t, c, true); };
ACT.shuf = (i) => svc('media_player', 'shuffle_set', i, { shuffle: !at(i).shuffle });
/* Een andere speaker kiezen neemt de muziek mee. */
ACT.spkr = async (v) => {
  const [k, n] = split(v), old = getSpot(); if (k !== 'ma') return spotOn(n); if (!live(n)) return toast(name(n) + ' is niet bereikbaar'); setCfg('spk', n); maKey = null; render();
  if (old === n || !isMa(old) || S[old].state !== 'playing' || S[n].state === 'playing') return toast(name(n) + ' gekozen');
  try { await call('call_service', { domain: 'music_assistant', service: 'transfer_queue', service_data: { source_player: old, auto_play: true }, target: { entity_id: n } }); toast('Muziek gaat naar ' + name(n)); } catch (e) { toast('Verplaatsen lukt niet. ' + e.message); }
};
function speakers(s) {
  if (isMa(s)) { const l = maList().filter((i) => live(i) || i === s).sort((a, b) => name(a).localeCompare(name(b), 'nl')), n = ui.next1 && ui.next1.i === s && S[s].state === 'playing' ? `<p class="mu">Hierna: ${esc(ui.next1.t)}</p>` : ''; return `${n}${live(s) ? volRow(s, 'mvol') : `<p class="mu">${esc(name(s))} is niet bereikbaar</p>`}<div class="wrap">${can(s, 32768) ? pill('Willekeurig', !!at(s).shuffle, 'shuf', s) : ''}</div>${l.length > 1 ? `<div><b style="font-weight:500">Speaker</b><div class="wrap" style="margin-top:8px">${l.map((i) => pill(name(i) + (i !== s && S[i].state === 'playing' ? ', speelt' : ''), i === s, 'spkr', 'ma|' + i)).join('')}</div></div>` : ''}`; }
  const src = at(s).source_list || [];
  return `${!spotReady(s) && live(s) ? `<p class="mu">${src.length ? 'Kies waar je wilt luisteren.' : 'Spotify ziet nu geen speakers.'}</p>` : ''}${src.length ? `<div class="fill">${src.slice(0, 6).map((n) => pill(n, n === at(s).source, 'spkr', 'sp|' + n)).join('')}</div>` : ''}<div class="fill">${live(s) && !spotReady(s) ? `<button class="pill" ${act('seek')} ${ui.seek ? 'disabled' : ''}>${ui.seek ? 'Bezig met zoeken' : 'Zoek speakers'}</button>` : ''}${maList().length ? '' : `<button class="pill" ${act('sheet', 'nest')}>Google Nest toevoegen</button>`}</div>`;
}
const queueBtn = (g) => (maOn() && g.media_content_type === 'track' ? `<button class="rnd" aria-label="${esc(g.title)} in de wachtrij" ${act('qadd', 'track|' + g.media_content_id)}>+</button>` : '');
const musName = (s) => (isMa(s) ? name(s) : 'Spotify');
const musField = (fld) => (maList().length ? fld('Muziek via', `<select id="c-mus" data-c="cfg" data-v="mus"><option value="">Music Assistant</option><option value="spotify" ${cfg.mus === 'spotify' ? 'selected' : ''}>Spotify rechtstreeks</option></select>`) : '');
/* "speel Regen in de keuken": hoort het laatste stuk bij een speaker, dan gaat het daarheen. */
function saySpeaker(q) { if (!maOn()) return [q, getSpot()]; const m = q.match(/^(.+?)\s+(?:op|in)\s+(?:de\s+|het\s+|mijn\s+)?(.+)$/i), w = m && flat(m[2]), i = m && maList().filter(live).find((x) => flat(name(x)) === w || flat(name(x)).split(/[^a-z0-9]+/).includes(w)); return i ? [m[1], i] : [q, getSpot()]; }
