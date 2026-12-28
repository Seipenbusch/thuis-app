/* ---------- de tv aanzetten ---------- */
/* Home Assistant zet een Samsung-tv niet meer uit zichzelf aan. Daarom stuurt de app zelf het wekbericht (Wake-on-LAN). */
const cleanMac = (m) => String(m || '').trim().toLowerCase().replace(/-/g, ':').replace(/^([0-9a-f]{12})$/, (x) => x.match(/../g).join(':'));
function tvMacs() {
  const e = E[getTv()], c = e && D[e.device_id] ? (D[e.device_id].connections || []).filter((q) => q[0] === 'mac').map((q) => q[1]) : [];
  return [...new Set([cfg.tvmac, ...c].map(cleanMac))].filter((m) => /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(m) && !/^(02:42|00:00:00|ff:ff:ff)/.test(m));
}
async function wakeTv(t) {
  if (playerOn(t) || ui.waking) return; const l = N && N.tv ? tvMacs() : [], ha = live(t) && can(t, 128); ui.wakefail = '';
  if (!l.length && !ha) { ui.wakefail = 'mac'; toast('De app weet nog niet hoe hij je tv wakker maakt. Kijk bij Media, Film.'); return render(); }
  ui.waking = true; toast('Tv wordt aangezet'); render(); let err = ''; if (ha) call('call_service', { domain: 'media_player', service: 'turn_on', service_data: {}, target: { entity_id: t } }).catch(() => {});
  for (let k = 0; k < 30 && !playerOn(t); k++) { if (l.length && k % 4 === 0 && k < 21) askTv('wek', box().ip || '', l).catch((e) => { err = e.message; }); await nap(1000); if (k % 6 === 5 && box().ip && N && N.tv) nudge(t); }
  ui.waking = false; if (!playerOn(t)) { ui.wakefail = err || 'stil'; toast('De tv reageert niet. Kijk bij Media, Film.'); } render();
}
/* Sommige tv's worden wel wakker maar houden het beeld uit. Alleen als de tv zelf zegt dat hij in stand-by staat, volgt de aan-toets. */
async function nudge(t) { try { const r = await askTv('mac', box().ip), m = remoteOf(t); if (r.stand === 'standby' && m && ui.waking && !playerOn(t)) await call('call_service', { domain: 'remote', service: 'send_command', service_data: { command: 'KEY_POWER' }, target: { entity_id: m } }); } catch { /* nog niet wakker */ } }
/* Staat de tv aan, dan onthoudt de app zijn mac-adres voor de volgende keer. */
let macT = 0;
async function learnMac() {
  const t = getTv(); if (!t || !playerOn(t) || !N || !N.tv || cleanMac(cfg.tvmac) || document.hidden || Date.now() - macT < 9e5 || ui.tvscan) return; macT = Date.now();
  try {
    let r = null; if (box().ip) r = await askTv('mac', box().ip); else { const l = (await askTv('zoek')).tvs || []; if (l.length === 1) r = l[0]; }
    if (r && r.kabel) { ui.kabel = true; } else if (r && cleanMac(r.mac)) { setCfg('tvmac', cleanMac(r.mac)); ui.wakefail = ''; render(); }
  } catch { /* buitenshuis of tv net uit */ }
}
setInterval(learnMac, 30000); setTimeout(learnMac, 9000);
const macField = () => `<label class="field">Mac-adres van de tv<input id="c-tvmac" data-c="cfg" data-v="tvmac" value="${esc(cfg.tvmac || tvMacs()[0] || '')}" maxlength="17" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="a1:b2:c3:d4:e5:f6"></label>`;
const WAKETIPS = '<li>Zet de tv aan met de afstandsbediening. Open op de tv <b>Instellingen, Alle instellingen, Verbinding</b> (of Algemeen)<b>, Netwerk, Expertinstellingen</b> en zet <b>Inschakelen met mobiel</b> (Power On with Mobile) aan.</li><li>Laat de tv een minuut aan staan met deze app open. De app onthoudt dan het mac-adres.</li>';
function wakeHelp() {
  const e = ui.wakefail; if (!e || playerOn(getTv())) return '';
  return `<section class="card"><div class="sb"><h2>De tv gaat niet aan</h2><button class="pill" ${act('wakeok')}>Sluiten</button></div>${e !== 'mac' && e !== 'stil' ? `<p>${esc(e)}</p>` : ''}<ol class="steps">${WAKETIPS}<li>Staat je tv met een kabel aangesloten? Vul dan zelf het mac-adres in. Je vindt het op de tv bij <b>Netwerkstatus</b> of in je router.</li></ol>${macField()}</section>`;
}
ACT.wakeok = () => { ui.wakefail = ''; render(); };
const wakeCard = () => `<section class="card"><div><h2>Tv aanzetten</h2><p class="mu">${tvMacs().length ? 'De app weet hoe hij je tv wakker maakt.' : 'Hiervoor heeft de app het mac-adres van je tv nodig.'}${ui.kabel ? ' Je tv zit met een kabel in het netwerk, dus vul het adres hieronder zelf in.' : ''}</p></div><ol class="steps">${WAKETIPS}</ol>${macField()}</section>`;

/* ---------- speakers via Music Assistant ---------- */
const isMa = (i) => plat(i) === 'music_assistant';
const maUri = (c) => { const m = String(c).match(/spotify:(track|album|artist|playlist):(\w+)/); return m && { media_id: `spotify://${m[1]}/${m[2]}`, media_type: m[1] }; };
async function playMa(i, t, c) {
  const u = maUri(c); if (!live(i)) return toast(name(i) + ' is niet bereikbaar'); if (!u) return toast('Dit kan niet op deze speaker'); toast('Start op ' + name(i));
  try { await call('call_service', { domain: 'music_assistant', service: 'play_media', service_data: u, target: { entity_id: i } }); } catch (e) { toast('Afspelen lukt niet. Is Spotify toegevoegd in Music Assistant? ' + e.message); }
}
ACT.spkr = async (v) => {
  const [k, n] = split(v), old = getSpot(); if (k === 'ma') { if (old !== n && S[old] && S[old].state === 'playing') svc('media_player', 'media_pause', old); setCfg('spk', n); toast(name(n) + ' gekozen'); return render(); }
  if (isMa(old) && S[old].state === 'playing') svc('media_player', 'media_pause', old); setCfg('spk', ''); render(); spotOn(n);
};
function speakers(s) {
  const r = realSpot(), src = (r && at(r).source_list) || [], m = maList(), a = at(r).source, ready1 = isMa(s) || spotReady(s);
  return `${!ready1 && live(s) ? `<p class="mu">${src.length || m.length ? 'Kies waar je wilt luisteren.' : 'Spotify ziet nu geen speakers.'}</p>` : ''}${src.length || m.length ? `<div class="fill">${m.map((i) => pill(name(i), i === s, 'spkr', 'ma|' + i)).join('')}${src.slice(0, 6).map((n) => pill(n, !isMa(s) && n === a, 'spkr', 'sp|' + n)).join('')}</div>` : ''}<div class="fill">${r && live(r) && !spotReady(r) ? `<button class="pill" ${act('seek')} ${ui.seek ? 'disabled' : ''}>${ui.seek ? 'Bezig met zoeken' : 'Zoek speakers'}</button>` : ''}${m.length ? '' : `<button class="pill" ${act('sheet', 'nest')}>Google Nest toevoegen</button>`}</div>`;
}

/* ---------- zit Home Assistant in een afgesloten Docker-netwerk? ---------- */
let netT = 0;
async function loadNet() { if (!online || Date.now() - netT < 6e5) return; netT = Date.now(); try { const r = await call('network'); ui.net = (r.adapters || []).filter((x) => x.enabled).flatMap((x) => (x.ipv4 || []).map((q) => q.address)).filter((q) => !/^(127|169\.254)\./.test(q)); render(); } catch { ui.net = null; } }
function bridged() { const l = ui.net || [], h = (String(url).match(/^https?:\/\/(\d+\.\d+\.\d+)\./) || [])[1]; return l.length > 0 && l.every((q) => /^172\.(1[6-9]|2\d|3[01])\./.test(q)) && !l.some((q) => h && q.startsWith(h + '.')); }
const netHint = () => (bridged() ? `<div class="kwarn"><p>Home Assistant draait in een afgesloten Docker-netwerk (${esc(ui.net[0])}). Het ziet daardoor geen speakers en andere apparaten in huis.</p></div><p class="mu">Zet in Unraid de container van Home Assistant op netwerktype <b>Host</b>. Het adres wordt daarna het adres van je Unraid met poort 8123.</p>` : '');
SHEETS.nest = () => { loadNet(); return top2('Google Nest toevoegen') + `<div><b style="font-weight:500">Nu meteen</b><p class="mu">Spotify laat een Nest pas zien als er iets op speelt.</p></div><ol class="steps"><li>Zeg: <b>Hey Google, speel muziek op Spotify</b>. Koppel Spotify eerst in de Google Home-app als dat nog niet is gedaan.</li><li>Tik hieronder op Zoek speakers. De Nest staat er dan bij.</li></ol><button class="pill" ${act('seek')} ${ui.seek ? 'disabled' : ''}>${ui.seek ? 'Bezig met zoeken' : 'Zoek speakers'}</button>
<div><b style="font-weight:500">Voorgoed, met Music Assistant</b><p class="mu">Een gratis programma naast Home Assistant dat Spotify zelf naar je Nest stuurt. Je hebt Spotify Premium nodig.</p></div><ol class="steps"><li>Installeer in Unraid <b>Music Assistant</b> en zet het netwerktype op <b>Host</b>.</li><li>Open het adres van je Unraid met poort 8095. Voeg daar <b>Spotify</b> en <b>Google Cast</b> toe.</li><li>Voeg in Home Assistant bij Apparaten en diensten de integratie <b>Music Assistant</b> toe.</li></ol><p class="mu">Je Nest verschijnt daarna vanzelf bij Muziek.</p>${netHint()}`; };
