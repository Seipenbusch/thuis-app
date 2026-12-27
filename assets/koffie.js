/* ---------- koffiepagina: kiezen, kopje controleren, zetten ---------- */
/* Per drankje: beker (klein, kop, glas) en de lagen van onder naar boven in delen van de inhoud. */
const BREW = {
  espresso: ['klein', [['k', .55], ['c', .1]], 'Kort en krachtig'], ristretto: ['klein', [['k', .38], ['c', .1]], 'Nog korter dan espresso'], espresso_doppio: ['klein', [['k', .78], ['c', .1]], 'Twee keer espresso'], doppio: ['klein', [['k', .78], ['c', .1]], 'Twee keer espresso'],
  espresso_macchiato: ['klein', [['k', .5], ['s', .28]], 'Espresso met wat schuim'], coffee: ['kop', [['k', .72], ['c', .05]], 'Gewone zwarte koffie'], caffe_crema: ['kop', [['k', .7], ['c', .1]], 'Zacht, met een cremalaag'], caffe_grande: ['kop', [['k', .82], ['c', .05]], 'Grote zwarte koffie'], x_l_coffee: ['mok', [['k', .84], ['c', .04]], 'Extra grote kop'], americano: ['mok', [['k', .8], ['c', .04]], 'Espresso met heet water'],
  cappuccino: ['kop', [['l', .5], ['s', .36]], 'Espresso, melk en veel schuim'], latte_macchiato: ['glas', [['m', .42], ['l', .22], ['s', .24]], 'Laagjes melk, espresso en schuim'], caffe_latte: ['glas', [['l', .74], ['s', .12]], 'Veel melk, weinig schuim'], flat_white: ['kop', [['l', .76], ['s', .1]], 'Sterk, met fijn schuim'], cortado: ['klein', [['l', .72], ['s', .08]], 'Espresso met evenveel melk'], cafe_cortado: ['klein', [['l', .72], ['s', .08]], 'Espresso met evenveel melk'], cafe_au_lait: ['kop', [['l', .82]], 'Koffie met warme melk'], cafe_con_leche: ['kop', [['l', .82]], 'Koffie met warme melk'],
  milk_froth: ['kop', [['m', .3], ['s', .52]], 'Alleen warm melkschuim'], warm_milk: ['kop', [['m', .8]], 'Alleen warme melk'], hot_water: ['glas', [['w', .8]], 'Voor thee'],
};
const bkey = (o) => String(o).replace(/^.*_program_(beverage|coffee_world)_/, ''), brewOf = (o) => BREW[bkey(o)] || ['kop', [['k', .72], ['c', .05]], ''], milky = (o) => brewOf(o)[1].some(([x]) => 'lms'.includes(x));
/* De plaatjes zijn eigen 3D-renders. Tijdens het zetten vult het lege kopje zich. */
const SAME = { doppio: 'espresso_doppio', cafe_cortado: 'cortado', cafe_con_leche: 'cafe_au_lait' };
function cupArt(o, part = 1) {
  const k = bkey(o), n = BREW[k] ? SAME[k] || k : 'coffee', v = brewOf(o)[0], p = Math.max(0, Math.min(1, part)), pic1 = (f, st = '') => `<img alt="" src="koffie/${f}.webp" ${st}>`;
  return `<span class="kpic" aria-hidden="true">${p < 1 ? pic1('leeg_' + v) : ''}${p > 0 ? pic1(n, p < 1 ? `style="${v === 'kop' || v === 'mok' ? `opacity:${p.toFixed(2)}` : `clip-path:inset(${(88 - p * 80).toFixed(0)}% 0 0 0)`}"` : '') : ''}</span>`;
}

/* ---------- toestand van het apparaat ---------- */
function brewer() {
  const c = coffee(); if (!c) return null; const dev = E[c.any].device_id, root = uid(c.any).split('-BSH.')[0].split('-ConsumerProducts.')[0], own = Object.keys(S).filter((i) => plat(i) === 'home_connect' && (uid(i).startsWith(root) || (dev && E[i].device_id === dev))), find1 = (d, re) => own.find((i) => dom(i) === d && re.test(uid(i)));
  if (c.options.length) { const s = JSON.stringify(c.options); if (s !== brewer.s) { brewer.s = s; save('drankjes', c.options); } } else c.options = load('drankjes', []);
  const st = c.state && S[c.state] ? S[c.state].state : '';
  return { ...c, dev, own, st, off: [c.power, c.selected, c.active].filter(Boolean).every((i) => !live(i)), on: c.power ? on(c.power) : true, busy: /^(run|delayed_?start|pause)$/.test(st), prog: find1('sensor', /ProgramProgress$/), remote: find1('binary_sensor', /RemoteControlStartAllowed$/), stop: c.stop || find1('button', /StopProgram$/),
    alarm: [[/WaterTankEmpty$/, 'Vul het waterreservoir'], [/BeanContainerEmpty$/, 'Vul de bonen bij'], [/DripTrayFull$/, 'Leeg de lekbak']].filter(([re]) => { const i = find1('sensor', re); return i && S[i].state === 'present'; }).map(([, t]) => t) };
}
const brewLine = (b) => (b.off ? 'Niet bereikbaar. Zet het apparaat zelf aan.' : !b.on ? 'Stand-by' : OPS[b.st] || 'Aan');

/* ---------- keuzes per drankje ---------- */
const OPTS = [['bean_amount', /Option\.BeanAmount$/, 'Sterkte'], ['fill_quantity', /Option\.FillQuantity$/, 'Hoeveelheid'], ['coffee_temperature', /Option\.CoffeeTemperature$/, 'Temperatuur'], ['hot_water_temperature', /Option\.HotWaterTemperature$/, 'Temperatuur'], ['coffee_milk_ratio', /Option\.CoffeeMilkRatio$/, 'Koffie en melk'], ['multiple_beverages', /Option\.MultipleBeverages$/, 'Twee kopjes']];
const ORDER = ['very_mild', 'mild', 'mild_plus', 'normal', 'normal_plus', 'strong', 'strong_plus', 'very_strong', 'very_strong_plus', 'extra_strong', 'double_shot', 'double_shot_plus', 'double_shot_plus_plus', 'triple_shot', 'triple_shot_plus', 'coffee_ground'], SHOT = { very_mild: 'Heel mild', mild: 'Mild', normal: 'Normaal', strong: 'Sterk', very_strong: 'Heel sterk', extra_strong: 'Extra sterk', double_shot: 'Dubbel', triple_shot: 'Driedubbel', coffee_ground: 'Gemalen koffie', white_tea: 'Witte thee', green_tea: 'Groene thee', black_tea: 'Zwarte thee', max: 'Maximaal' };
const okey = (v) => String(v).replace(/^.*_enum_type_(bean_amount|coffee_temperature|hot_water_temperature|coffee_milk_ratio)_/, ''), olab = (v) => { const k = okey(v), p = (k.match(/(_plus)+$/) || [''])[0]; if (/^\d/.test(k)) return k.replace(/_?percent$/, '% koffie').replace(/_?c$/, '°').replace(/_?f$/, '°F'); const b = k.slice(0, k.length - p.length); return (SHOT[b] || b.replace(/_/g, ' ')) + ' +'.repeat(p.length / 5).replace(/ \+ \+/, ' ++'); };
const orank = (v) => { const k = okey(v), i = ORDER.indexOf(k); return i >= 0 ? i : parseFloat(k) || 99; };
/* Alleen wat het apparaat nu voor dit drankje aanbiedt. */
function choices(b, d) {
  if (!b.selected || S[b.selected].state !== d) return []; const old = (cfg.brews || {})[bkey(d)] || {}, k = ui.kop && ui.kop.d === d ? ui.kop.o : {};
  return OPTS.map(([n, re, t]) => {
    const i = b.own.find((q) => re.test(uid(q)) && live(q) && ['select', 'number', 'switch'].includes(dom(q))); if (!i) return null; const a = at(i), now = k[n] ?? old[n];
    if (dom(i) === 'select') { const l = [...(a.options || [])].sort((x, y) => orank(x) - orank(y)); return l.length > 1 ? { n, t, l, v: l.includes(now) ? now : S[i].state } : null; }
    if (dom(i) === 'number') { const st = Math.max(a.step || 1, 5), v = Number(now ?? S[i].state); return isNaN(v) ? null : { n, t, min: a.min, max: a.max, st, v: Math.max(a.min, Math.min(a.max, v)) }; }
    return { n, t, sw: 1, v: now ?? false };
  }).filter(Boolean);
}
ACT.kof = async (d) => {
  const b = brewer(); if (!b) return; if (b.busy) { ui.kop = ui.kop && ui.kop.step === 'zet' ? ui.kop : { d: b.active && b.options.includes(S[b.active].state) ? S[b.active].state : d, step: 'zet', o: {}, t0: Date.now(), ran: true }; return ACT.sheet('kop'); }
  const k = ui.kop = { d, step: 'kies', o: {}, wait: true }; ACT.sheet('kop');
  if (b.on && !b.off && b.selected && live(b.selected) && S[b.selected].state !== d) { try { await call('call_service', { domain: 'select', service: 'select_option', service_data: { option: d }, target: { entity_id: b.selected } }); } catch { /* dan zonder extra keuzes */ } }
  for (let n = 0; n < 8 && ui.kop === k && !choices(brewer() || b, d).length; n++) await nap(500);
  if (ui.kop === k) { k.wait = false; render(); }
};
ACT.kopset = (v) => { const [n, ...x] = v.split('|'); if (!ui.kop) return; const c = choices(brewer(), ui.kop.d).find((q) => q.n === n); if (!c) return; ui.kop.o[n] = c.sw ? !c.v : c.l ? x[0] : Math.max(c.min, Math.min(c.max, Math.round((c.v + x[0] * c.st - c.min) / c.st) * c.st + c.min)); render(); };
ACT.kopstap = (s) => { const k = ui.kop; if (!k) return; k.step = s; k.asked = Date.now(); k.err = ''; render(); };
ACT.kopaan = async () => { const b = brewer(); if (!b || !b.power) return; try { await call('call_service', { domain: 'switch', service: 'turn_on', target: { entity_id: b.power } }); toast('Het apparaat gaat aan en spoelt misschien eerst'); } catch (e) { toast(e.message); } };
/* Zetten kan alleen hier, na de vraag of er een kopje staat. */
ACT.kopja = async () => {
  const k = ui.kop, b = brewer(); if (!k || !b || k.step !== 'kop') return; if (Date.now() - k.asked > 120000) { k.asked = Date.now(); k.err = 'Dit staat al even open. Kijk nog één keer of het kopje er staat.'; return render(); }
  if (b.off || !b.on || b.busy) { k.err = b.busy ? 'Het apparaat is al bezig.' : 'Het apparaat staat niet aan.'; return render(); }
  const o = {}; for (const c of choices(b, k.d)) o[c.n] = c.v; k.o = o; k.step = 'zet'; k.t0 = Date.now(); k.ran = false; k.err = ''; render();
  const send = {}; for (const n in o) if (o[n] !== false) send['consumer_products_coffee_maker_option_' + n] = n === 'fill_quantity' ? Math.round(o[n]) : o[n];
  try {
    if (b.dev) await call('call_service', { domain: 'home_connect', service: 'set_program_and_options', service_data: { device_id: b.dev, affects_to: 'active_program', program: k.d, ...send } });
    else if (b.active) await call('call_service', { domain: 'select', service: 'select_option', service_data: { option: k.d }, target: { entity_id: b.active } }); else throw new Error('Dit apparaat kan niet op afstand starten');
    if (Object.keys(o).length) setCfg('brews', { ...(cfg.brews || {}), [bkey(k.d)]: o });
  } catch (e) { if (ui.kop === k) { k.step = 'kop'; k.asked = Date.now(); k.err = 'Starten lukt niet. ' + (b.remote && S[b.remote].state === 'off' ? 'Zet op het apparaat Start op afstand aan.' : e.message); } render(); }
};
ACT.kopstop = async () => { const b = brewer(); if (!b || !b.stop) return; try { await call('call_service', { domain: 'button', service: 'press', target: { entity_id: b.stop } }); if (ui.kop) ui.kop.quit = true; } catch (e) { toast(e.message); } render(); };

/* Volgt het zetten: eerst moet het apparaat echt begonnen zijn, daarna is stoppen klaar. */
function followBrew() {
  const k = ui.kop; if (!k || k.step !== 'zet') return; const b = brewer(); if (!b) return; if (b.busy) { k.ran = true; return; }
  if (/action_?required|error/.test(b.st)) return; if (k.ran) { k.step = k.quit ? 'gestopt' : 'klaar'; if (!k.quit) { beep(2); if (ui.sheet !== 'kop') { toast(drink(k.d) + ' is klaar'); ui.kop = null; } } render(); }
  else if (Date.now() - k.t0 > 25000) { k.step = 'kop'; k.asked = 0; k.err = 'Het apparaat is niet begonnen. Kijk of er iets op het scherm van het apparaat staat.'; render(); }
}
setInterval(followBrew, 1000);

const warn = (l) => (l.length ? `<div class="kwarn">${l.map((t) => `<p>${esc(t)}</p>`).join('')}</div>` : '');
SHEETS.kop = () => {
  const k = ui.kop, b = brewer(); if (!k || !b) return ''; const t = drink(k.d), l = choices(b, k.d), dots = `<div class="kstap" aria-label="Stap ${k.step === 'kies' ? 1 : k.step === 'kop' ? 2 : 3} van 3">${['Kiezen', 'Kopje', 'Zetten'].map((x, i) => `<span class="${i <= (k.step === 'kies' ? 0 : k.step === 'kop' ? 1 : 2) ? 'aan' : ''}">${x}</span>`).join('')}</div>`, two = l.some((c) => c.sw && c.v);
  if (k.step === 'kies') return top2(t) + dots + `<div class="kart">${cupArt(k.d)}</div>` + warn(b.alarm)
    + (b.off ? `<p class="mu">${esc(brewLine(b))}</p>` : !b.on ? `<p class="mu">Het apparaat staat uit. Bij het aanzetten spoelt het vaak even met heet water.</p><button class="pill main" ${act('kopaan')}>Zet het apparaat aan</button>`
      : l.map((c) => (c.l ? `<div class="kopt"><b>${c.t}</b><div class="row">${c.l.map((v) => pill(olab(v), v === c.v, 'kopset', c.n + '|' + v)).join('')}</div></div>` : c.sw ? `<div class="sb"><b style="font-weight:500">${c.t}</b>${sw(c.v, 'kopset', c.n, c.t)}</div>` : `<div class="sb"><b style="font-weight:500">${c.t}</b><span class="sb" style="gap:14px"><button class="rnd" aria-label="Minder" ${act('kopset', c.n + '|-1')} ${c.v <= c.min ? 'disabled' : ''}>−</button><b style="min-width:70px;text-align:center">${nl(c.v, 0)} ml</b><button class="rnd" aria-label="Meer" ${act('kopset', c.n + '|1')} ${c.v >= c.max ? 'disabled' : ''}>+</button></span></div>`)).join('')
        + (k.wait && !l.length ? '<p class="mu">Keuzes worden opgehaald</p>' : '') + `<button class="pill main" ${act('kopstap', 'kop')}>Verder</button>`);
  if (k.step === 'kop') { const ml = l.find((c) => c.n === 'fill_quantity'); return top2(two ? 'Staan er twee lege kopjes?' : brewOf(k.d)[0] === 'glas' ? 'Staat er een leeg glas?' : 'Staat er een leeg kopje?') + dots + `<div class="kart">${cupArt(k.d, 0)}${two ? cupArt(k.d, 0) : ''}</div><p style="text-align:center;line-height:1.45">Zet ${two ? 'twee lege kopjes' : 'een leeg ' + (brewOf(k.d)[0] === 'glas' ? 'hoog glas' : 'kopje')} onder de uitloop${ml ? `, met plaats voor ${nl(ml.v * (two ? 2 : 1), 0)} ml` : ''}.${milky(k.d) ? ' Controleer ook of er melk klaarstaat.' : ''}</p>` + warn([...b.alarm, ...(b.remote && S[b.remote].state === 'off' ? ['Zet op het apparaat Start op afstand aan'] : []), ...(k.err ? [k.err] : [])]) + `<button class="pill main" style="height:56px" ${act('kopja')}>Ja, zet ${esc(t.toLowerCase())}</button><button class="pill" ${act('kopstap', 'kies')}>Terug</button>`; }
  const p = b.prog && live(b.prog) ? Number(S[b.prog].state) / 100 : NaN, ask = /action_?required|error/.test(b.st);
  if (k.step === 'zet') return top2(t) + dots + `<div class="kart bezig">${cupArt(k.d, !k.ran ? 0 : isNaN(p) ? .5 : p)}</div><p role="status" style="text-align:center;font-size:17px">${ask ? 'Kijk even bij het apparaat' : !k.ran ? 'Het apparaat start' : isNaN(p) ? 'Wordt gezet' : 'Wordt gezet, ' + nl(p * 100, 0) + '%'}</p>` + warn(b.alarm) + (b.stop && k.ran ? `<button class="pill" ${act('kopstop')}>Stop</button>` : '');
  return top2(k.step === 'klaar' ? 'Je ' + t.toLowerCase() + ' is klaar' : 'Gestopt') + `<div class="kart">${cupArt(k.d, k.step === 'klaar' ? 1 : .4)}</div>` + `<button class="pill main" ${act('close')}>${k.step === 'klaar' ? 'Lekker' : 'Sluiten'}</button>`;
};

const isFav = (o) => (cfg.kfav || []).includes(bkey(o));
ACT.kfav = (o) => { const k = bkey(o), l = cfg.kfav || []; setCfg('kfav', l.includes(k) ? l.filter((x) => x !== k) : [...l, k]); render(); };
const HARTV = 'M12 20.500C5 15.500 3 12 3 8.800A4.800 4.800 0 0 1 12 6.500a4.800 4.800 0 0 1 9 2.300c0 3.200-2 6.700-9 11.700z';
const drinkCard = (o) => `<div class="card kd" data-k="kd-${esc(o)}"><button class="kgo" ${act('kof', o)}>${cupArt(o)}<b>${esc(drink(o))}</b><span class="mu">${esc(brewOf(o)[2])}</span></button><button class="kheart" aria-pressed="${isFav(o)}" aria-label="${esc(drink(o))} ${isFav(o) ? 'uit' : 'bij'} favorieten" ${act('kfav', o)}>${isFav(o) ? solid(HARTV) : svg(HARTV, 22)}</button></div>`;
PAGES.koffie = () => {
  const b = brewer(); if (!b) return head('Koffie') + '<section class="card"><p class="mu">Er is geen koffieapparaat gevonden in Home Assistant. Voeg het toe met Home Connect.</p></section>'; const cur = b.busy ? (ui.kop && ui.kop.d) || (b.active && S[b.active].state) : '';
  const fav = (cfg.kfav || []).map((k) => b.options.find((o) => bkey(o) === k)).filter(Boolean), rest1 = b.options.filter((o) => !isFav(o)), menu = (l) => `<div class="kmenu">${l.map(drinkCard).join('')}</div>`;
  return head('Koffie', b.power && live(b.power) ? `<span class="hd"><span class="mu">${esc(brewLine(b))}</span>${sw(b.on, 'toggle', b.power, 'Koffieapparaat aan of uit')}</span>` : `<span class="mu">${esc(brewLine(b))}</span>`) + warn(b.off ? [] : b.alarm)
    + (b.busy ? `<section class="card"><div class="sb"><div><h2>${esc(b.options.includes(cur) ? drink(cur) : 'Koffie')}</h2><p class="mu">Wordt gezet</p></div><button class="pill" ${act('kof', b.options.includes(cur) ? cur : b.options[0])}>Bekijk</button></div></section>` : '')
    + (!b.options.length ? '<section class="card"><p class="mu">Zet het apparaat aan. Dan verschijnt hier wat het kan maken.</p></section>' : (fav.length ? `<section class="col" data-k="kf"><h2>Favorieten</h2>${menu(fav)}</section>` : '') + (rest1.length ? `<section class="col" data-k="kr">${fav.length ? '<h2>Alle koffie</h2>' : ''}${menu(rest1)}</section>` : ''));
};
ACT.brew = (v) => ACT.kof(v);
/* Zeg je een drankje, dan opent het menu daarbij. Starten gebeurt nooit met je stem. */
function sayCoffee(t) {
  const b = brewer(); if (!b) return null; const d = [...b.options].sort((x, y) => drink(y).length - drink(x).length).find((o) => !/^(koffie)$/i.test(drink(o)) && t.includes(flat(drink(o)))) || (/\b(kop|kopje|zet|maak|wil)\b.*\bkoffie\b/.test(t) && !/\bkoffie(apparaat|machine)\b/.test(t) && b.options.find((o) => bkey(o) === 'coffee'));
  if (d) { setTimeout(() => ACT.kof(d), 700); return 'Zet een kopje klaar, dan kun je ' + drink(d).toLowerCase() + ' starten'; } setTimeout(() => { closeSheet(); ACT.tab('koffie'); }, 700); return 'Hier is het koffiemenu';
}

start();
