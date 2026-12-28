'use strict';
/* Apps op de Samsung-tv en wat er het laatst op Spotify speelde. */

/* Naam en app-nummers; bij meer nummers staat dat voor nieuwere tv's achteraan. */
const KNOWN = [['Netflix', '11101200001', '3201907018807'], ['YouTube', '111299001912'], ['Disney+', '3201901017640', '3202009021709', '3202204027038'], ['Prime Video', '3201512006785', '3201910019365'], ['HBO Max', '3201601007230', '3202301029760'], ['Videoland', '3201810017074'], ['NPO Start', '3201706014250'], ['NLZIET', '3202012022421'], ['KIJK', '3201901017768'], ['RTL XL', '3201906018642'], ['Ziggo GO', '3202304030712'], ['KPN iTV', '3201803015963'], ['Canal Digitaal', '3201803015869'], ['Viaplay', '11111300404'], ['ESPN', '3201708014618'], ['SkyShowtime', '3202208028071'], ['Apple TV', '3201807016597'], ['Pathé Thuis', '3201506003175'], ['Discovery+', '3201803015944'], ['Spotify', '3201606009684'], ['Plex', '3201512006963'], ['Emby', '3201606009872'], ['YouTube Kids', '3201611010983'], ['Rakuten TV', '3201511006428'], ['Pluto TV', '3201808016802'], ['Paramount+', '3201710014981', '3202110025305'], ['DAZN', '3201806016390'], ['Eurosport', '3201703012079'], ['Red Bull TV', '3201602007756'], ['Twitch', '3202203026841'], ['TikTok', '3202008021577'], ['Xbox', '3202203026799'], ['Steam Link', '3201702011851'], ['Apple Music', '3201908019041'], ['Amazon Music', '3201710014874'], ['Deezer', '3201608010191'], ['TIDAL', '3201805016367'], ['TuneIn', '121299000101'], ['ARTE', '3202011022316'], ['Joyn', '3201502001386'], ['IPTV Smarters', '3201812017585', '3202009021808'], ['SmartThings', '3201710015016', '3201910019378'], ['Internet', '3201907018784', '3202010022079', 'org.tizen.browser']];
const plainName = (n) => slug(n).replace(/-(music-and-podcasts|en|nl|tv|start|go)$/g, '').replace(/-/g, '');
const sameApp = (a, b) => slug(a) === slug(b) || plainName(a) === plainName(b);
const box = () => cfg.tvbox || {};
const boxApps = () => box().l || [];
const appId = (n) => (boxApps().find(([a]) => a === n) || [])[1] || '';
const allApps = () => { const t = getTv(); if (!t || !live(t)) return []; const l = (at(t).source_list || []).filter((n) => !isInput(n)); return [...l, ...boxApps().map(([n]) => n).filter((n) => !l.some((q) => sameApp(q, n)))]; };
const tvApps = () => { const u = load('appuse', {}), h = cfg.tvhide || []; return allApps().filter((n) => !h.includes(n)).sort((a, b) => (u[b] || 0) - (u[a] || 0) || a.localeCompare(b, 'nl')); };

/* ---------- praten met de tv zelf ---------- */
const tvW = {}; let tvN = 1;
window.onTv = (id, r) => { const p = tvW[id]; delete tvW[id]; if (p) p(r); };
const askTv = (what, ip, l) => new Promise((ok, no) => { if (!N || !N.tv) return no(new Error('Dit kan alleen in de Android-app')); const id = String(tvN++); tvW[id] = (r) => (r.fout ? no(new Error(r.fout)) : ok(r)); N.tv(id, what, ip || '', (l || []).join(',')); setTimeout(() => window.onTv(id, { fout: 'De tv antwoordt niet' }), 45000); });
async function readApps(ip) {
  const own = boxApps().filter(([n]) => !KNOWN.some(([k]) => k === n)), all = [...KNOWN.flatMap(([, ...l]) => l), ...own.map(([, i]) => i)], r = (await askTv('apps', ip, all)).apps, l = [];
  for (const [n, ...q] of KNOWN) { const i = [...q].reverse().find((x) => x in r); if (i) l.push([n, i]); }
  setCfg('tvbox', { ip, l: [...l, ...own], t: Date.now() }); return l.length;
}
ACT.tvscan = async (pick) => {
  if (ui.tvscan) return; ui.tvscan = true; ui.tvs = null; render();
  try {
    let ip = pick || box().ip || '', n = null;
    if (ip) try { n = await readApps(ip); } catch (e) { if (pick) throw e; }
    if (n == null) {
      const l = (await askTv('zoek')).tvs; if (!l.length) throw new Error('Geen Samsung-tv gevonden. Zet de tv aan en gebruik dezelfde wifi.');
      const e = E[getTv()], c = e && D[e.device_id] ? (D[e.device_id].connections || []).map((q) => String(q[1]).toLowerCase()) : [], hit = l.length === 1 ? l[0] : l.find((q) => c.includes(String(q.mac).toLowerCase()));
      if (!hit) { ui.tvs = l; ui.tvscan = false; return render(); } n = await readApps(hit.ip);
    }
    toast(n ? n + (n === 1 ? ' app' : ' apps') + ' gevonden op je tv' : 'De tv antwoordt, maar ik herken geen apps. Kies ze hieronder zelf.');
  } catch (e) { toast(e.message); }
  ui.tvscan = false; render();
};
async function launch(t, n, id) {
  await svc('media_player', 'play_media', t, { media_content_type: 'app', media_content_id: id }); if (!N || !N.tv || !box().ip) return;
  await nap(3500); try { const r = await askTv('apps', box().ip, [id]); if (r.apps[id] === false) await askTv('open', box().ip, [id]); setTimeout(watchTv, 2500); } catch { /* buitenshuis is de tv niet rechtstreeks te bereiken */ }
}
/* Welke app staat nu in beeld? Alleen vragen als de tv aanstaat en je ernaar kijkt. */
let tvRest = 0;
async function watchTv() {
  const t = getTv(); if (!t || !playerOn(t)) { if (ui.tvapp) { ui.tvapp = ''; render(); } return; }
  if (!N || !N.tv || !box().ip || document.hidden || !['thuis', 'media'].includes(ui.tab) || Date.now() < tvRest || !boxApps().length) return;
  try { const r = (await askTv('apps', box().ip, boxApps().map(([, i]) => i))).apps, a = boxApps().find(([, i]) => r[i]); const n = a ? a[0] : ''; if (n !== ui.tvapp) { ui.tvapp = n; render(); } if (Date.now() - (box().t || 0) > 7 * 864e5) readApps(box().ip).catch(() => {}); }
  catch { tvRest = Date.now() + 300000; ui.tvapp = ''; }
}
setInterval(watchTv, 20000);

/* ---------- tonen ---------- */
const appBtn = (n) => `<button class="app" data-k="app-${esc(n)}" style="background:${tint(n)}" aria-label="Open ${esc(n)} op de tv" ${act('app', n)}><b>${esc(n)}</b>${img('/local/thuis/apps/' + slug(n) + '.png')}</button>`;
function appGrid(max, more) {
  const l = tvApps(), some = more && ui.allapps ? l : l.slice(0, max); if (!l.length) return `<button class="pill" ${act('tab', 'tvapps')}>Apps van je tv toevoegen</button>`;
  return `<div class="apps">${some.map(appBtn).join('')}</div>${more ? `<div class="fill">${l.length > max ? `<button class="pill" ${act('allapps')}>${ui.allapps ? 'Minder' : 'Alle ' + l.length + ' apps'}</button>` : ''}<button class="pill" ${act('tab', 'tvapps')}>Apps aanpassen</button></div>` : ''}`;
}
function tvCard(t, max, more, h = 999) {
  const a = at(t), o = playerOn(t), src = (a.source_list || []).filter(isInput);
  return `<section class="card"><div class="sb"><div><h2>Televisie</h2><p class="mu">${esc(o && ui.tvapp ? ui.tvapp + ' staat open' : stateText(t))}</p></div>${sw(o, 'power', t, 'Televisie aan of uit')}</div>${h < 180 ? '' : volRow(t, 'vol')}${max && live(t) ? appGrid(max, more) : ''}${h > 270 && o && remoteOf(t) ? `<button class="pill" ${act('sheet', 'remote')}>Afstandsbediening</button>` : ''}${h > 270 && o && src.length ? `<div class="fill">${src.slice(0, 12).map((n) => pill(n, n === a.source, 'src', t + '|' + n)).join('')}</div>` : ''}</section>`;
}
const tvTile = (t, w, h) => tvCard(t, h < 180 ? 0 : Math.max(2, Math.floor((w - 26) / 112)) * Math.max(0, Math.floor((h - (playerOn(t) ? 252 : 156)) / 80)), false, h);
PAGES.tvapps = () => {
  const t = getTv(); if (!t) return back('media', 'Media') + head('Apps op je tv') + '<section class="card"><p class="mu">Koppel eerst je tv in Home Assistant.</p></section>';
  const have = tvApps(), all = [...new Set([...allApps(), ...KNOWN.map(([n]) => n).filter((n) => !allApps().some((q) => sameApp(q, n)))])], out = all.filter((n) => !have.includes(n)).sort((a, b) => a.localeCompare(b, 'nl'));
  return back('media', 'Media') + head('Apps op je tv') + `<section class="card"><div><h2>Uit je tv halen</h2><p class="mu">Zet de tv aan en gebruik dezelfde wifi. De app vraagt je tv dan zelf wat erop staat.</p></div><button class="pill main" ${act('tvscan')} ${ui.tvscan ? 'disabled' : ''}>${ui.tvscan ? 'Bezig met zoeken, even geduld' : boxApps().length ? 'Zoek opnieuw' : 'Haal mijn apps op'}</button>${ui.tvs ? `<div class="field">Welke tv is het?<div class="wrap">${ui.tvs.map((q) => `<button class="pill" ${act('tvscan', q.ip)}>${esc(q.naam)}, ${esc(q.ip)}</button>`).join('')}</div></div>` : ''}</section>`
    + wakeCard() + `<section class="card"><div><h2>Deze apps zie je</h2><p class="mu">Tik op een app om hem te verbergen. Je meest gebruikte apps staan vooraan.</p></div>${have.length ? `<div class="wrap">${have.map((n) => pill(n, true, 'tvapp', n)).join('')}</div>` : '<p class="mu">Nog geen apps</p>'}</section>`
    + `<section class="card"><div><h2>Zelf toevoegen</h2><p class="mu">Staat er een app op je tv die niet is gevonden? Tik hem aan.</p></div><div class="wrap">${out.map((n) => pill(n, false, 'tvapp', n)).join('')}</div><form class="col" data-f="tvapp" style="gap:10px"><label class="field">Andere app, naam<input id="ta-n" maxlength="24" autocomplete="off" placeholder="Bijvoorbeeld F1 TV"></label><label class="field">App-nummer, of de link van samsung.com<input id="ta-i" maxlength="300" autocomplete="off" placeholder="…samsung-tv-apps-detail/?appId=3202…"></label><button class="pill" type="submit">Voeg toe</button></form></section>`;
};
const saveBox = (l) => setCfg('tvbox', { ...box(), l });
ACT.tvapp = (n) => {
  const h = cfg.tvhide || []; if (tvApps().includes(n)) { const native = (at(getTv()).source_list || []).includes(n); if (native) setCfg('tvhide', [...h, n]); else saveBox(boxApps().filter(([q]) => q !== n)); }
  else if (h.includes(n)) setCfg('tvhide', h.filter((q) => q !== n)); else { const k = KNOWN.find(([q]) => q === n); if (k) saveBox([...boxApps(), [n, k[k.length - 1]]]); }
  render();
};
document.addEventListener('submit', (e) => {
  if (e.target.dataset.f !== 'tvapp') return; const n = $('#ta-n').value.trim(), v = $('#ta-i').value.trim(), i = (v.match(/appId=([0-9A-Za-z._-]+)/i) || v.match(/^([0-9]{9,14}|[A-Za-z0-9]+(\.[A-Za-z0-9_-]+)+)$/) || [])[1];
  if (!n || !i) return toast(n ? 'Dit nummer klopt niet. Het bestaat meestal uit 11 tot 13 cijfers.' : 'Vul een naam in'); saveBox([...boxApps().filter(([q]) => q !== n), [n, i]]); $('#ta-n').value = $('#ta-i').value = ''; toast(n + ' is toegevoegd'); render();
});

/* ---------- Spotify: laatst afgespeeld ---------- */
let recT = 0, recKey = null, recWait = 0;
async function loadRecent() {
  if (maOn()) { ui.recent = maRecent(); return render(); } const s = realSpot(); if (sp && online) { recT = Date.now(); try { ui.recent = await spRecent(); save('recent', ui.recent); return render(); } catch { /* dan via Home Assistant */ } } if (!s || !live(s) || !can(s, 131072)) return; recT = Date.now();
  try { const l = await browse(s, (c) => /recently_played/.test(c.media_content_type + c.media_content_id), 50), seen = new Set(); ui.recent = l.filter((g) => !seen.has(g.media_content_id) && seen.add(g.media_content_id)).slice(0, 24); save('recent', ui.recent); render(); } catch { recT = Date.now() - 240000; }
}
/* Spotify zet een nummer pas in de geschiedenis als het even heeft gespeeld of klaar is. */
function followSpot() {
  const s = realSpot(); if (!online || !s || maOn()) return; if (Date.now() - recT > 300000) loadRecent();
  const a = at(s), k = (a.media_content_id || '') + (a.media_title || ''); if (recKey !== null && k !== recKey) { clearTimeout(recWait); recWait = setTimeout(loadRecent, 8000); } recKey = k;
  if (S[s].state === 'playing' && a.media_playlist) { const u = load('listuse', {}); if (Date.now() - (u[a.media_playlist] || 0) > 60000) { u[a.media_playlist] = Date.now(); save('listuse', u); } }
}
const myLists = () => { const u = load('listuse', {}); return [...(ui.lists || [])].sort((a, b) => (u[b.title] || 0) - (u[a.title] || 0)); };
function recentTile(w, h) {
  const s = getSpot(), l = ui.recent || []; if (!s) return ''; const n = Math.max(1, Math.floor((h - 58) / 54));
  return `<section class="card" style="gap:6px"><h2>Laatst afgespeeld</h2>${l.length ? `<div>${l.slice(0, n).map((g) => `<button class="rec" data-k="rec-${esc(g.media_content_id)}" ${act('start', JSON.stringify([s, g.media_content_type, g.media_content_id]))}><span class="art">${img(g.thumbnail)}</span><span class="cut"><b>${esc(g.title)}</b>${g.sub ? `<span class="mu">${esc(g.sub)}</span>` : ''}</span></button>`).join('')}</div>` : '<p class="mu">Nog niets gevonden</p>'}</section>`;
}
