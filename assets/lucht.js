'use strict';
/* Luchtreiniger: werkt met de koppelingen Philips HomeID, Philips Air+ en Philips AirPurifier, en met andere die net zo zijn opgebouwd. */
const AIR = { SPEED: 1, PRESET: 8 }, LUCHTP = ['philips_homeid', 'philips_airplus', 'philips_airpurifier', 'philips_airpurifier_coap'];
const luchtBij = (i) => { const d = E[i] && E[i].device_id; return d ? Object.keys(S).filter((q) => q !== i && E[q] && E[q].device_id === d && !E[q].disabled_by && (dom(q) === 'button' ? S[q].state !== 'unavailable' : live(q))) : []; };
const isPm = (i) => dom(i) === 'sensor' && (at(i).device_class === 'pm25' || /pm_?25/.test(uid(i) + i));
const getAir = () => { const l = ids('fan'); return l.find((i) => LUCHTP.includes(plat(i))) || l.find((i) => luchtBij(i).some((q) => isPm(q) || /filter/.test(uid(q) + q))) || ''; };
const LUCHTST = { gentle: 'Normaal', auto: 'Automatisch', sleep: 'Slaap', turbo: 'Turbo', medium: 'Normaal', fast: 'Snel', manual: 'Handmatig', night: 'Nacht', allergen: 'Allergie', bacteria: 'Bacteriën' }, luchtN = (m) => LUCHTST[String(m).toLowerCase()] || String(m).charAt(0).toUpperCase() + String(m).slice(1).replace(/_/g, ' ');
/* Fijnstof in woorden, met de grenzen die Philips ook gebruikt. */
const pmOordeel = (n) => (n <= 12 ? ['Goed', '#4fc79a'] : n <= 35 ? ['Redelijk', '#8fb4f0'] : n <= 55 ? ['Matig', '#e5a13b'] : ['Slecht', '#ff7a5c']);
/* De AC0650 heeft geen luchtsensor. Zou er toch een getal binnenkomen, dan zegt dat niets. */
const zonderMeter = (i) => /AC0650/i.test(((D[E[i] && E[i].device_id] || {}).model || '') + ' ' + name(i));
/* Een losse luchtmeter in huis telt ook. */
const pmLos = (l) => ids('sensor').find((i) => at(i).device_class === 'pm25' && !l.includes(i) && !isNaN(parseFloat(S[i].state)) && !/buiten|outdoor|outside|station|waqi|luchtmeetnet|open_meteo|airly/i.test(i + ' ' + name(i) + ' ' + plat(i)));

/* ---------- lucht buiten ---------- */
let buitenT = 0;
async function loadBuiten() {
  if (!online || !N || !N.web || Date.now() - buitenT < 1800000 || document.hidden) return; buitenT = Date.now();
  try {
    if (!geo) { const c = await call('get_config'); geo = [c.latitude, c.longitude]; }
    const r = await web('https://air-quality-api.open-meteo.com/v1/air-quality?latitude=' + geo[0].toFixed(2) + '&longitude=' + geo[1].toFixed(2) + '&current=european_aqi,pm2_5,pm10,birch_pollen,grass_pollen'); if (r.c !== 200) throw new Error(); const c = JSON.parse(r.t).current; if (!c || c.european_aqi == null) throw new Error(); ui.buiten = { ...c, at: Date.now() }; render();
  } catch { buitenT = Date.now() - 1500000; if (ui.buiten && Date.now() - ui.buiten.at > 3 * 36e5) { ui.buiten = null; render(); } }
}
const buitenO = (n) => (n <= 20 ? ['Goed', '#4fc79a'] : n <= 40 ? ['Redelijk', '#8fb4f0'] : n <= 60 ? ['Matig', '#e5a13b'] : n <= 80 ? ['Slecht', '#ff7a5c'] : ['Zeer slecht', '#d6456b']);
function buitenKaart() {
  if (!N || !N.web) return ''; loadBuiten(); const b = ui.buiten; if (!b) return '<section class="card"><h2>Lucht buiten</h2><p class="mu">Nog geen gegevens</p></section>'; const o = buitenO(b.european_aqi), po = [['Berkenpollen', b.birch_pollen], ['Graspollen', b.grass_pollen]].filter(([, n]) => n >= 10).map(([t, n]) => `${t}: ${n >= 50 ? 'veel' : 'matig'}`);
  return `<section class="card"><div class="sb"><h2>Lucht buiten</h2><span class="luchtq"><i style="background:${o[1]}"></i>${o[0]}</span></div><p>${b.european_aqi > 60 ? 'Houd de ramen liever dicht.' : b.european_aqi > 40 ? 'Kort luchten kan, laat ramen niet lang open.' : 'Een goed moment om te luchten.'}</p><p class="mu">Fijnstof ${nl(b.pm2_5, 0)} µg/m³ (PM2,5) en ${nl(b.pm10, 0)} µg/m³ (PM10)${po.length ? '. ' + po.join(', ') : ''}</p><p class="mu" style="font-size:13px">Berekend voor je omgeving. Open-Meteo en CAMS</p></section>`;
}
setInterval(() => { if (ui.tab === 'lucht') loadBuiten(); }, 60000);
function luchtNu() {
  const i = getAir(); if (!i) return null; const l = luchtBij(i), eigen = zonderMeter(i) ? '' : l.find(isPm), los = eigen ? '' : pmLos(l), q = eigen || los, n = q ? parseFloat(S[q].state) : NaN; return { i, l, aan: on(i), er: live(i), pm: isNaN(n) ? null : n, los, stand: at(i).preset_mode || '', modes: (at(i).supported_features & AIR.PRESET && at(i).preset_modes) || [] };
}
const luchtZin = (a) => (!a.er ? 'Niet bereikbaar' : a.aan ? 'Aan' + (a.stand ? ', ' + luchtN(a.stand).toLowerCase() : '') : 'Uit');
function luchtBeeld(a, klein) {
  const kl = a.pm == null ? '#5fd6bd' : pmOordeel(a.pm)[1], gaat = a.aan && !(zn && Date.now() - touched > 60000), v = { sleep: 5, night: 5, turbo: 1.4, fast: 2 }[String(a.stand).toLowerCase()] || 3;
  return `<svg class="luchtb ${gaat ? 'gaat' : ''}" style="--t:${v}s${klein ? ';max-height:110px' : ''}" viewBox="0 0 320 200" role="img" aria-label="Luchtreiniger, ${a.aan ? 'aan' : 'uit'}"><ellipse cx="160" cy="186" rx="86" ry="9" fill="#000" opacity=".12"/>
${a.aan ? `<g fill="none" stroke="${kl}" stroke-width="5" stroke-linecap="round"><path class="wind" d="M118 44c-10-12 10-18 0-32"/><path class="wind w2" d="M160 40c-10-12 10-18 0-34"/><path class="wind w3" d="M202 44c-10-12 10-18 0-32"/></g>` : ''}
<path d="M104 70a56 16 0 0 1 112 0l-6 104a50 13 0 0 1-100 0z" fill="#f4f8f7"/><path d="M216 70l-6 104a50 13 0 0 1-30 11c10-30 14-74 12-126a56 16 0 0 1 24 11z" fill="#dbe4e1"/><ellipse cx="160" cy="70" rx="56" ry="16" fill="#e6edeb"/><ellipse cx="160" cy="70" rx="43" ry="11" fill="#2b3532"/><g class="blad" style="transform-origin:160px 70px"><path d="M126 70h68M137 63.500l46 13M137 76.500l46-13" stroke="#4d5b57" stroke-width="3"/></g>
<g fill="#c5d1cd">${[122, 134, 146, 158].map((y, r) => Array.from({ length: 9 }, (_, k) => `<circle cx="${125 + k * 8.700 + (r % 2 ? 0 : 0)}" cy="${y + Math.round(Math.sin(((k + 0.5) / 9) * Math.PI) * 5)}" r="1.800"/>`).join('')).join('')}</g><rect x="138" y="97" width="44" height="9" rx="4.500" fill="${a.aan ? kl : '#c5d1cd'}"/></svg>`;
}
/* Twee filtertellers: schoonmaken en vervangen. Soms een percentage, soms uren met een totaal erbij. */
function luchtFilters(l) {
  const n = (i) => parseFloat(S[i].state), z = (re) => l.find((i) => dom(i) === 'sensor' && re.test(uid(i)) && !isNaN(n(i))), k = (re) => l.find((i) => dom(i) === 'button' && re.test(uid(i)));
  return [['Filter schoonmaken', /filter0_remaining|filter_clean_hours/, /filter0_lifetime/, /filter_clean_perc/, /reset_filter_clean/, 'schoongemaakt'], ['Filter vervangen', /filter1_remaining|filter_replace_hours/, /filter1_lifetime/, /filter_replace_perc/, /reset_filter_replace/, 'vervangen']].map(([t, r, tot, pc, kn, w]) => {
    const u = z(r), m = z(tot), p = z(pc), over = u ? n(u) : null, proc = p ? n(p) : u && m && n(m) > 0 ? (over / n(m)) * 100 : null; return over == null && proc == null ? null : { t, over, proc: proc == null ? null : Math.max(0, Math.min(100, Math.round(proc))), kn: k(kn), w };
  }).filter(Boolean);
}
const uurTekst = (h) => (h <= 0 ? 'Nu nodig' : h < 48 ? `Nog ${nl(h, 0)} uur` : h < 24 * 60 ? `Nog ${nl(h / 24, 0)} dagen draaien` : `Nog ${nl(h / 730, 0)} maanden draaien`);
const LUCHTSEL = { timer: 'Vanzelf uit', lamp_mode: 'Lamp', brightness: 'Helderheid van het scherm', preferred_index: 'Op het scherm' }, LUCHTOPT = { off: 'Uit', low: 'Laag', bright: 'Fel', automatic: 'Automatisch', warm: 'Warm', dawn: 'Zonsopgang', calm: 'Rustig', breath: 'Ademen', indoor_air_index: 'Luchtindex', pm25: 'Fijnstof' };
const luchtOpt = (o) => LUCHTOPT[o] || String(o).replace(/^30_min$/, '30 minuten').replace(/^(\d+)_h$/, '$1 uur').replace(/_/g, ' ');
const luchtStanden = (a) => (a.modes.length > 1 ? `<div class="fill">${a.modes.map((m) => `<button class="pill" aria-pressed="${a.aan && m === a.stand}" ${act('luchtstand', m)}>${esc(luchtN(m))}</button>`).join('')}</div>` : '');
PAGES.lucht = () => {
  const a = luchtNu(); if (!a) return back('thuis', 'Thuis') + head('Luchtreiniger') + `<section class="card"><h2>Koppelen</h2><p>Dit werkt met een Philips-luchtreiniger die al in de Air+ app staat.</p><ol class="stap"><li>Open Home Assistant en ga naar Instellingen, Marketplace. Op een oudere versie dan 2026.11 heet dit HACS.</li><li>Zoek Philips HomeID en installeer hem. Start Home Assistant opnieuw op.</li><li>Ga naar Apparaten en diensten, Integratie toevoegen, en kies Philips HomeID.</li><li>Kies inloggen met je Philips-account. Je krijgt een code per mail.</li><li>Kies je luchtreiniger, daar staat [Air+] bij.</li></ol></section>`;
  const { i, l } = a, o = a.pm != null ? pmOordeel(a.pm) : null, f = luchtFilters(l), pv = at(i).supported_features & AIR.SPEED && !a.modes.length, sel = l.filter((q) => dom(q) === 'select' && !/mode$/.test(uid(q).replace(/lamp_mode$/, '')) && !/operation|D0310C/.test(uid(q)) && (at(q).options || []).length > 1).slice(0, 5), num = l.filter((q) => dom(q) === 'number' && /beep|volume/.test(uid(q) + q)).slice(0, 1), sws = l.filter((q) => dom(q) === 'switch' && !(zonderMeter(i) && /standby/.test(uid(q) + q))).slice(0, 5), kort = (q) => { const n = name(q), v = name(i); const k = n.toLowerCase().startsWith(v.toLowerCase() + ' ') ? n.slice(v.length + 1) : n; return k.charAt(0).toUpperCase() + k.slice(1); };
  const swN = (q) => { const s = uid(q) + q; return /standby/.test(s) ? 'Lucht blijven meten als hij uit is' : /child/.test(s) ? 'Kinderslot' : /display|led/.test(s) ? 'Lampjes aan' : kort(q); }, fout = l.find((q) => /error/.test(uid(q)) && dom(q) === 'sensor' && !['no_error', '0', 'unknown', 'none', ''].includes(S[q].state)), FT = { motor_error: 'Er is iets met de motor', pre_filter_clean: 'Maak het voorfilter schoon', filter_replace: 'Vervang het filter' };
  const links = `<section class="card"><div class="vach">${luchtBeeld(a)}</div><div class="sb"><div><h2>${esc(luchtZin(a))}</h2>${o ? `<p class="mu">Fijnstof ${nl(a.pm, 0)} µg/m³${a.los ? ', gemeten door ' + esc(name(a.los)) : ''}</p>` : ''}</div>${o ? `<span class="luchtq"><i style="background:${o[1]}"></i>${o[0]}</span>` : ''}${a.er ? sw(a.aan, 'toggle', i, 'Luchtreiniger aan of uit') : ''}</div>${fout ? warn([FT[S[fout].state] || 'Kijk even op de luchtreiniger, er is een melding']) : ''}${a.er ? luchtStanden(a) : ''}${pv && a.er ? `<div class="sb"><input type="range" id="lsnel" min="1" max="100" value="${at(i).percentage || 1}" aria-label="Snelheid" data-r="lsnel" data-v="${esc(i)}"><span class="val">${at(i).percentage || 0}%</span></div>` : ''}</section>`;
  const rechts = buitenKaart() + (f.length ? `<section class="card" style="gap:0"><h2 style="padding-bottom:6px">Filter</h2>${f.map((q) => `<div class="vacd"><div style="flex:1;min-width:0"><b style="font-weight:500">${q.t}</b><p class="mu">${esc(q.over != null ? uurTekst(q.over) : q.proc + '% over')}</p>${q.proc != null ? `<div class="kbalk" style="height:6px;margin-top:8px"><span style="width:${q.proc}%"></span></div>` : ''}</div>${q.kn ? `<button class="pill" aria-label="${q.t} is gedaan" ${act('luchtfilter', q.kn + '|' + q.w)}>Gedaan</button>` : ''}</div>`).join('')}</section>` : '')
    + (sel.length || num.length || sws.length ? `<section class="card"><h2>Instellingen</h2>${sel.map((q) => { const k = Object.keys(LUCHTSEL).find((x) => uid(q).includes(x) || ((E[q] || {}).translation_key || '').includes(x)); return `<label class="field">${esc(k ? LUCHTSEL[k] : kort(q))}<select id="ls-${esc(q)}" data-c="vsel" data-v="${esc(q)}">${at(q).options.map((x) => `<option value="${esc(x)}" ${x === S[q].state ? 'selected' : ''}>${esc(luchtOpt(x))}</option>`).join('')}</select></label>`; }).join('')}${sws.map((q) => `<div class="sb"><b style="font-weight:500">${esc(swN(q))}</b>${sw(on(q), 'toggle', q, swN(q))}</div>`).join('')}${num.map((q) => `<div><b style="font-weight:500">Volume van de piepjes</b><div class="sb"><input type="range" id="lvol" min="${at(q).min ?? 0}" max="${at(q).max ?? 100}" step="${at(q).step || 1}" value="${parseFloat(S[q].state) || 0}" aria-label="Volume van de piepjes" data-r="vvol" data-v="${esc(q)}"><span class="val">${nl(parseFloat(S[q].state) || 0, 0)}</span></div></div>`).join('')}</section>` : '');
  return back('thuis', 'Thuis') + head('Luchtreiniger') + `<div class="grid ${rechts ? 'g2' : ''} top"><div class="col">${links}</div>${rechts ? `<div class="col">${rechts}</div>` : ''}</div>`;
};
function luchtTile(w, h) {
  const a = luchtNu(); if (!a) return ''; const o = a.pm != null ? pmOordeel(a.pm) : null;
  return `<section class="card" style="justify-content:space-between"><button class="vact" aria-label="Luchtreiniger, meer opties" ${act('tab', 'lucht')}>${h >= 230 ? `<span class="vach">${luchtBeeld(a, true)}</span>` : ''}<span><h2>Luchtreiniger</h2><span class="mu">${esc(luchtZin(a))}</span></span></button><div class="sb">${o ? `<span class="luchtq"><i style="background:${o[1]}"></i>${o[0]}</span>` : '<span></span>'}${a.er ? sw(a.aan, 'toggle', a.i, 'Luchtreiniger aan of uit') : ''}</div></section>`;
}
ACT.luchtstand = async (m) => { const a = luchtNu(); if (!a || !a.er) return; try { if (!a.aan) await call('call_service', { domain: 'fan', service: 'turn_on', target: { entity_id: a.i } }); await call('call_service', { domain: 'fan', service: 'set_preset_mode', target: { entity_id: a.i }, service_data: { preset_mode: m } }); } catch (e) { toast(e.message); } };
ACT.luchtfilter = (v) => { const [i, w] = split(v); if (S[i] && confirm(`Heb je het filter ${w}? De teller begint dan opnieuw.`)) { svc('button', 'press', i); toast('Teller is opnieuw begonnen'); } };
function luchtZeg(t) {
  if (!/lucht ?reiniger|luchtfilter|luchtkwaliteit|fijnstof|air ?purifier/.test(t)) return null; const a = luchtNu(); if (!a) return 'Er staat nog geen luchtreiniger in Home Assistant'; if (!a.er) return 'De luchtreiniger is niet bereikbaar';
  const m = a.modes.find((x) => new RegExp('\\b' + flat(luchtN(x)) + '|\\b' + flat(x) + '\\b').test(t)); if (m) { ACT.luchtstand(m); return 'Luchtreiniger op ' + luchtN(m).toLowerCase(); }
  if (/\buit\b|stop/.test(t)) { svc('fan', 'turn_off', a.i); return 'Luchtreiniger gaat uit'; } if (/\baan\b|start/.test(t)) { svc('fan', 'turn_on', a.i); return 'Luchtreiniger gaat aan'; }
  return a.pm != null ? `De lucht is ${pmOordeel(a.pm)[0].toLowerCase()}, ${nl(a.pm, 0)} microgram fijnstof` : /kwaliteit|fijnstof/.test(t) && ui.buiten ? `Binnen wordt het niet gemeten. Buiten is de lucht ${buitenO(ui.buiten.european_aqi)[0].toLowerCase()}` : 'Luchtreiniger: ' + luchtZin(a).toLowerCase();
}
