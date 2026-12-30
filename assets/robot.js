'use strict';
/* Robotstofzuiger: werkt met elke stofzuiger die in Home Assistant staat. */
const VAC = { START: 8192, PAUSE: 4, STOP: 8, HOME: 16, FAN: 32, FIND: 512 };
const getVac = () => (S[cfg.vacuum] ? cfg.vacuum : ids('vacuum').find(live) || ids('vacuum')[0] || '');
const VACSTATE = { cleaning: 'Is aan het stofzuigen', docked: 'Staat in het station', idle: 'Staat stil', paused: 'Gepauzeerd', returning: 'Gaat terug naar het station', error: 'Heeft hulp nodig' };
const FANS = { quiet: 'Stil', silent: 'Stil', gentle: 'Zacht', low: 'Laag', normal: 'Normaal', standard: 'Normaal', middle: 'Normaal', medium: 'Normaal', strong: 'Sterk', high: 'Hoog', turbo: 'Turbo', max: 'Maximaal', closed: 'Uit', off: 'Uit', auto: 'Automatisch' };
const fanName = (f) => FANS[String(f).toLowerCase()] || String(f)[0].toUpperCase() + String(f).slice(1).replace(/_/g, ' ');
function vacBattery(v) {
  const d = E[v] && E[v].device_id, s = d && ids('sensor').find((i) => E[i] && E[i].device_id === d && at(i).device_class === 'battery' && live(i)), n = s ? Number(S[s].state) : at(v).battery_level; return n == null || isNaN(n) ? null : Math.round(n);
}
function vacCard(hoog) {
  const v = getVac(); if (!v) return ''; const st = S[v].state, a = at(v), b = vacBattery(v), busy = st === 'cleaning', b2 = (t, k, main) => `<button class="pill ${main ? 'main' : ''}" style="flex:1" ${act('vac', k)}>${t}</button>`, l = a.fan_speed_list || [];
  if (!live(v)) return `<section class="card"><div><h2>${esc(name(v))}</h2><p class="mu">Niet bereikbaar</p></div></section>`;
  const go = busy ? (can(v, VAC.PAUSE) ? b2('Pauze', 'pause') : can(v, VAC.STOP) ? b2('Stop', 'stop') : '') : can(v, VAC.START) ? b2(st === 'paused' ? 'Ga verder' : 'Stofzuigen', 'start', true) : '';
  const back2 = can(v, VAC.HOME) && !['docked', 'returning'].includes(st) ? b2('Naar station', 'return_to_base') : '', find = st === 'error' && can(v, VAC.FIND) ? b2('Laat piepen', 'locate') : '';
  return `<section class="card" style="justify-content:space-between"><button class="vact" aria-label="${esc(name(v))}, meer opties" ${act('tab', 'stof')}>${hoog ? `<span class="vach">${vacBeeld(st, true)}</span>` : ''}<span class="sb"><span><h2>${esc(name(v))}</h2><span class="mu">${esc(VACSTATE[st] || st)}</span></span>${b != null ? `<span class="mu" aria-label="Batterij ${b} procent" style="font-weight:500;${b < 20 ? 'color:var(--ink)' : ''}">${b}%</span>` : ''}</span></button>${can(v, VAC.FAN) && l.length > 1 && hoog !== 1 ? `<select class="pill" style="width:100%;border:0;font-family:inherit;color:inherit" aria-label="Zuigkracht" data-c="fan">${l.map((f) => `<option value="${esc(f)}" ${f === a.fan_speed ? 'selected' : ''}>Zuigkracht: ${esc(fanName(f))}</option>`).join('')}</select>` : ''}<div style="display:flex;gap:8px;flex-wrap:wrap">${go}${back2}${find}</div></section>`;
}
ACT.vac = (k) => { const v = getVac(); if (v) svc('vacuum', k, v); };
document.addEventListener('change', (e) => { if (e.target.dataset.c === 'fan') { svc('vacuum', 'set_fan_speed', getVac(), { fan_speed: e.target.value }); e.target.blur(); } });
ACT.awayvac = () => { cfg.awayVac = !cfg.awayVac; save('cfg', cfg); render(); };
/* Bij vertrek: alleen als de robot klaarstaat, anders zou hij halverwege een ronde opnieuw beginnen. */
const vacReady = () => { const v = getVac(); return v && live(v) && can(v, VAC.START) && ['docked', 'idle', 'paused'].includes(S[v].state) ? v : ''; };
const vacAway = () => { const v = getVac(); return v && live(v) && can(v, VAC.START) ? `<div class="sb"><div><b style="font-weight:500">Stofzuigen zodra ik weg ben</b><p class="mu">${esc(VACSTATE[S[v].state] || '')}</p></div>${sw(cfg.awayVac, 'awayvac', '', 'Stofzuigen zodra ik weg ben')}</div>` : ''; };
function vacSay(t) {
  const v = getVac(); if (!/stofzuig/.test(t)) return null; if (!v) return 'Er staat nog geen robotstofzuiger in Home Assistant'; if (!live(v)) return name(v) + ' is niet bereikbaar';
  const [k, bit, a] = /station|terug|naar huis|\bbasis\b/.test(t) ? ['return_to_base', VAC.HOME, 'Robot gaat terug naar het station'] : /pauz|\bstop|\buit\b/.test(t) ? (can(v, VAC.PAUSE) ? ['pause', VAC.PAUSE, 'Robot is gepauzeerd'] : ['stop', VAC.STOP, 'Robot is gestopt']) : /waar|zoek/.test(t) ? ['locate', VAC.FIND, 'Robot laat zich horen'] : ['start', VAC.START, 'Robot gaat stofzuigen'];
  if (!can(v, bit)) return 'Dat kan deze robot niet via Home Assistant'; svc('vacuum', k, v); return a;
}
