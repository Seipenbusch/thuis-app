/* ---------- de tv aanzetten ---------- */
/* Home Assistant zet een Samsung-tv niet meer uit zichzelf aan. Daarom stuurt de app zelf het wekbericht (Wake-on-LAN). */
const cleanMac = (m) => String(m || '').trim().toLowerCase().replace(/-/g, ':').replace(/^([0-9a-f]{12})$/, (x) => x.match(/../g).join(':'));
function tvMacs() {
  const e = E[getTv()], c = e && D[e.device_id] ? (D[e.device_id].connections || []).filter((q) => q[0] === 'mac').map((q) => q[1]) : [];
  return [...new Set([cfg.tvmac, ...c].map(cleanMac))].filter((m) => /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(m) && !/^(02:42|00:00:00|ff:ff:ff)/.test(m));
}
/* Dezelfde tv in SmartThings, als die in Home Assistant gekoppeld is. Die kan hem via internet aanzetten. */
function stTv() {
  const l = Object.keys(S).filter((i) => plat(i) === 'smartthings'), m = l.filter((i) => dom(i) === 'media_player' && can(i, 128)), sws = l.filter((i) => dom(i) === 'switch'), tvish = (i) => /\b(tv|televisie|qled|oled|frame|samsung)\b/i.test(name(i) + ' ' + i.replace(/[._]/g, ' '));
  return (l.includes(cfg.tvst) && cfg.tvst) || m.find((i) => at(i).device_class === 'tv') || m.find(tvish) || sws.find(tvish) || '';
}
const stOn = () => { const i = stTv(); if (i && live(i)) call('call_service', { domain: dom(i), service: 'turn_on', service_data: {}, target: { entity_id: i } }).catch((e) => { ui.sterr = e.message; }); };
/* Drie wegen: SmartThings als dat gekoppeld is, een wekbericht, en de aan-toets als de tv zegt dat hij in stand-by staat. */
const tvIp = () => box().ip || cfg.tvip || '';
const tvKey = () => load('tvsleutel', '');
async function wakeTv(t) {
  if (playerOn(t) || ui.waking) return; const l = N && N.tv ? tvMacs() : [], ha = live(t) && can(t, 128), st = stTv(), near = N && N.tv; ui.wakefail = ''; ui.sterr = '';
  if (!l.length && !ha && !(st && live(st)) && !(near && tvIp())) { ui.wakefail = 'mac'; toast('De app weet nog niet hoe hij je tv wakker maakt. Kijk bij Media, Film.'); return render(); }
  const log = ui.wakelog = { wek: 0, stand: '', toets: 0, fout: '' }; let done = false, busy = false, pressed = 0; ui.waking = true; toast('Tv wordt aangezet'); render();
  if (ha) call('call_service', { domain: 'media_player', service: 'turn_on', service_data: {}, target: { entity_id: t } }).catch(() => {});
  const look = async () => {
    if (busy || !near || !tvIp()) return; busy = true;
    try {
      const r = await askTv('mac', tvIp()); log.stand = r.stand || 'onbekend'; if (r.stand === 'on') { done = true; return; }
      if (r.stand === 'standby' && log.toets < 2 && Date.now() - pressed > 9000) {
        pressed = Date.now(); const m = remoteOf(t);
        if (tvKey()) { const q = await askTv('aan', tvIp(), [tvKey()]); if (q.sleutel) save('tvsleutel', q.sleutel); log.toets++; }
        else if (m && live(m)) { await call('call_service', { domain: 'remote', service: 'send_command', service_data: { command: 'KEY_POWER' }, target: { entity_id: m } }); log.toets++; }
      }
    } catch (e) { log.fout = e.message; } finally { busy = false; }
  };
  for (let k = 0; k < 36 && !playerOn(t) && !done; k++) { if (k === 0 || k === 12) stOn(); if (l.length && k % 4 === 0 && k < 25) askTv('wek', tvIp(), l).then(() => { log.wek++; }, (e) => { log.fout = e.message; }); if (k % 3 === 1) look(); await nap(1000); }
  ui.waking = false; if (!playerOn(t) && !done) { ui.wakefail = ui.sterr || 'stil'; toast('De tv reageert niet. Kijk bij Media, Film.'); } else toast('Je tv staat aan'); render();
}
ACT.tvkoppel = async () => {
  if (ui.pairing) return; if (!N || !N.tv) return toast('Dit kan alleen in de Android-app'); ui.pairing = true; render();
  try {
    if (!tvIp()) { const q = (await askTv('zoek')).tvs || []; if (!q.length) throw new Error('Geen Samsung-tv gevonden. Zet de tv aan en gebruik dezelfde wifi.'); if (q.length > 1) throw new Error('Er zijn meer tv\u2019s gevonden. Kies de juiste hierboven bij Haal mijn apps op.'); setCfg('tvip', q[0].ip); if (cleanMac(q[0].mac)) setCfg('tvmac', cleanMac(q[0].mac)); }
    const r = await askTv('koppel', tvIp(), [tvKey()]); save('tvsleutel', r.sleutel || ''); if (!r.sleutel) throw new Error('De tv gaf geen sleutel terug'); ui.wakefail = ''; toast('Gekoppeld met je tv');
  } catch (e) { toast(e.message); }
  ui.pairing = false; render();
};
const pairCard = () => `<div><b style="font-weight:500">${tvKey() ? 'Gekoppeld met je tv' : 'Koppel de app met je tv'}</b><p class="mu">${ui.pairing ? 'Kijk op je tv en kies Toestaan.' : tvKey() ? 'De app kan je tv zelf de aan-toets sturen. Doe dit op elk toestel een keer.' : 'Zet de tv aan en tik op Koppel. Kies daarna op de tv voor Toestaan. Dit doe je op elk toestel één keer.'}</p></div><button class="pill ${tvKey() ? '' : 'main'}" ${act('tvkoppel')} ${ui.pairing ? 'disabled' : ''}>${ui.pairing ? 'Wacht op de tv' : tvKey() ? 'Koppel opnieuw' : 'Koppel'}</button>`;
/* Wat er bij de laatste poging gebeurde, zodat duidelijk is waar het vastloopt. */
function wakeLog() {
  const g = ui.wakelog; if (!g) return ''; const s = stTv();
  return `<div class="kwarn"><p>Laatste poging</p><p style="font-weight:400">${[g.wek ? 'Wekbericht verstuurd.' : tvMacs().length ? 'Wekbericht niet verstuurd.' : 'Geen mac-adres bekend.', !tvIp() ? 'Adres van de tv onbekend.' : !g.stand ? 'De tv antwoordt niet als hij uit staat.' : g.stand === 'standby' ? 'De tv antwoordt en staat in stand-by.' : 'De tv antwoordt, maar zegt niet of hij aan staat.', g.toets ? 'Aan-toets gestuurd.' : g.stand === 'standby' ? 'Aan-toets niet gestuurd: koppel de app eerst.' : '', s ? 'SmartThings: ' + esc(ui.sterr || 'opdracht gegeven') + '.' : ''].filter(Boolean).join(' ')}</p></div>`;
}
/* Staat de tv aan, dan onthoudt de app zijn mac-adres voor de volgende keer. */
let macT = 0;
async function learnMac() {
  const t = getTv(); if (!t || !playerOn(t) || !N || !N.tv || (cleanMac(cfg.tvmac) && tvIp()) || document.hidden || Date.now() - macT < 9e5 || ui.tvscan) return; macT = Date.now();
  try {
    let r = null; if (tvIp()) r = await askTv('mac', tvIp()); else { const l = (await askTv('zoek')).tvs || []; if (l.length === 1) { r = l[0]; setCfg('tvip', r.ip); } }
    if (r && r.kabel) { ui.kabel = true; } else if (r && cleanMac(r.mac)) { setCfg('tvmac', cleanMac(r.mac)); ui.wakefail = ''; render(); }
  } catch { /* buitenshuis of tv net uit */ }
}
setInterval(learnMac, 30000); setTimeout(learnMac, 9000);
const macField = () => `<label class="field">Mac-adres van de tv<input id="c-tvmac" data-c="cfg" data-v="tvmac" value="${esc(cfg.tvmac || tvMacs()[0] || '')}" maxlength="17" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="a1:b2:c3:d4:e5:f6"></label>`;
const WAKETIPS = '<li>Zet de tv aan met de afstandsbediening. Open op de tv <b>Instellingen, Alle instellingen, Verbinding</b> (of Algemeen)<b>, Netwerk, Expertinstellingen</b> en zet <b>Inschakelen met mobiel</b> (Power On with Mobile) aan.</li><li>Laat de tv een minuut aan staan met deze app open. De app onthoudt dan het mac-adres.</li>';
const ST_HELP = '<div><b style="font-weight:500">Met SmartThings</b><p class="mu">Dit kan ook, maar Samsung vraagt sinds november 2026 een betaald abonnement om SmartThings aan Home Assistant te koppelen. Heb je dat, voeg SmartThings dan toe in Home Assistant. Deze app gebruikt het vanzelf.</p></div>';
function wakeHelp() {
  const e = ui.wakefail; if (!e || playerOn(getTv())) return '';
  return `<section class="card"><div class="sb"><h2>De tv gaat niet aan</h2><button class="pill" ${act('wakeok')}>Sluiten</button></div>${e === 'mac' ? '' : wakeLog()}${pairCard()}<ol class="steps">${WAKETIPS}<li>Staat je tv met een kabel aangesloten? Vul dan zelf het mac-adres in. Je vindt het op de tv bij <b>Netwerkstatus</b> of in je router.</li></ol>${macField()}${stTv() ? '' : ST_HELP}</section>`;
}
ACT.wakeok = () => { ui.wakefail = ''; render(); };
const stPick = () => { const l = Object.keys(S).filter((i) => plat(i) === 'smartthings' && ['media_player', 'switch'].includes(dom(i))); return l.length ? `<label class="field">Je tv in SmartThings<select id="c-tvst" data-c="cfg" data-v="tvst"><option value="">Automatisch${stTv() ? ': ' + esc(name(stTv())) : ''}</option>${l.map((i) => `<option value="${esc(i)}" ${cfg.tvst === i ? 'selected' : ''}>${esc(name(i))}</option>`).join('')}</select></label>` : ''; };
const wakeCard = () => `<section class="card"><div><h2>Tv aanzetten</h2><p class="mu">${stTv() ? 'De app zet je tv aan via SmartThings (' + esc(name(stTv())) + ').' : tvMacs().length ? 'De app weet hoe hij je tv wakker maakt.' : 'Hiervoor heeft de app het mac-adres van je tv nodig.'}${ui.kabel ? ' Je tv zit met een kabel in het netwerk, dus vul het adres hieronder zelf in.' : ''}</p></div>${pairCard()}${stPick()}<ol class="steps">${WAKETIPS}</ol>${macField()}${stTv() ? '' : ST_HELP}</section>`;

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
