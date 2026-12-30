'use strict';
/* Koffieapparaat: aan en uit, spoelen, reinigen en ontkalken. Alleen wat het apparaat op afstand aanbiedt. */
/* Per programma: naam, uitleg, wat er klaar moet staan, en of het lang duurt. */
const SPOEL = {
  appliance_on_rinsing: ['Spoelen', 'Kort met heet water', 'Zet een leeg kommetje onder de uitloop.'],
  appliance_off_rinsing: ['Spoelen voor uitzetten', 'Zoals bij het uitzetten', 'Zet een leeg kommetje onder de uitloop.'],
  rinse_milk_system: ['Melksysteem spoelen', 'Na drankjes met melk', 'Zet een leeg glas onder de uitloop en haal het melkslangetje uit de melk.'],
  auto_clean: ['Automatisch reinigen', 'Reinigt de binnenkant', 'Zet een grote lege bak onder de uitloop.', 1],
  clean: ['Reinigen', 'Met een reinigingstablet', 'Leg een reinigingstablet klaar en zet een grote lege bak onder de uitloop.', 1],
  auto_descale: ['Automatisch ontkalken', 'Haalt kalk weg', 'Zet een grote lege bak onder de uitloop.', 1],
  descale: ['Ontkalken', 'Met ontkalkingstabletten', 'Leg ontkalkingstabletten klaar en zet een grote lege bak onder de uitloop.', 1],
  calc_n_clean: ['Reinigen en ontkalken', 'Alles in één keer', 'Leg de tabletten uit je handleiding klaar en zet een grote lege bak onder de uitloop.', 1],
};
const skey = (o) => String(o).replace(/^.*_program_cleaning_modes?_/, ''), isSpoel = (o) => /coffee_maker_program_cleaning/.test(o || ''), spoelNaam = (o) => (SPOEL[skey(o)] || ['Onderhoud'])[0];
/* Welke programma's je mag starten. Sommige staan alleen in de lijst met actieve programma's. */
function spoelLijst(b) {
  const l = [...new Set([b.selected, b.active].filter((i) => i && S[i]).flatMap((i) => at(i).options || []))].filter((o) => isSpoel(o) && SPOEL[skey(o)]);
  if (l.length) { const s = JSON.stringify(l); if (s !== spoelLijst.s) { spoelLijst.s = s; save('spoelen', l); } } const v = l.length ? l : load('spoelen', []), r = Object.keys(SPOEL); return v.sort((x, y) => r.indexOf(skey(x)) - r.indexOf(skey(y)));
}
const spoelNu = (b) => { const a = b.active && S[b.active] ? S[b.active].state : ''; return b.busy && isSpoel(a) ? a : ''; };

/* Meldingen over onderhoud. In Home Assistant staan ze standaard uit. */
const ZORG = [['Ontkalken', /Event\.DeviceDescalingBlockage$/, /Event\.DeviceDescalingOverdue$/, /Event\.DeviceShouldBeDescaled$/, /Event\.DescalingIn(\d+)Cups$/], ['Reinigen', null, /Event\.DeviceCleaningOverdue$/, /Event\.DeviceShouldBeCleaned$/, null], ['Reinigen en ontkalken', /Event\.DeviceCalcNCleanBlockage$/, /Event\.DeviceCalcNCleanOverdue$/, /Event\.DeviceShouldBeCalcNCleaned$/, /Event\.CalcNCleanIn(\d+)Cups$/]];
function zorg(b) {
  const l = b.own.filter((i) => dom(i) === 'sensor' && /CoffeeMaker\.Event\./.test(uid(i))), aan = (re) => re && l.some((i) => re.test(uid(i)) && ['present', 'confirmed'].includes(S[i].state));
  return ZORG.map(([t, blok, laat, nu1, kop]) => {
    if (aan(blok)) return { t, s: 'Moet eerst, anders zet het apparaat geen koffie', p: 3 }; if (aan(laat)) return { t, s: 'Had al gemoeten', p: 3 }; if (aan(nu1)) return { t, s: 'Nu nodig', p: 2 };
    const n = kop ? l.filter((i) => S[i].state === 'present' || S[i].state === 'confirmed').map((i) => uid(i).match(kop)).filter(Boolean).map((m) => +m[1]) : []; return n.length ? { t, s: `Over ongeveer ${Math.min(...n)} kopjes`, p: 1 } : null;
  }).filter(Boolean);
}
const zorgUit = (b) => Object.keys(E).filter((i) => plat(i) === 'home_connect' && E[i].disabled_by === 'integration' && b.dev && E[i].device_id === b.dev && /CoffeeMaker\.Event\.(WaterTankEmpty|BeanContainerEmpty|DripTrayFull|Desc|CalcNClean|Device)/.test(uid(i)));
ACT.zorgaan = async () => {
  const b = brewer(), l = b ? zorgUit(b) : []; if (!l.length || ui.zorgb) return; ui.zorgb = true; render();
  try { for (const i of l) await call('config/entity_registry/update', { entity_id: i, disabled_by: null }); toast('Meldingen staan aan. Home Assistant laadt ze in ongeveer een halve minuut'); } catch (e) { toast('Aanzetten lukt niet. ' + (/unauthor/i.test(e.message) ? 'Log in met een beheerder van Home Assistant.' : e.message)); }
  ui.zorgb = false; render();
};

/* ---------- aan, uit en starten ---------- */
ACT.kuit = async () => { const b = brewer(); if (!b || !b.power || b.busy) return; try { await call('call_service', { domain: 'switch', service: 'turn_off', target: { entity_id: b.power } }); toast('Het apparaat gaat uit en spoelt misschien nog even'); } catch (e) { toast(e.message); } };
ACT.spoel = (o) => { const b = brewer(); if (!b) return; const nu1 = spoelNu(b); ui.spoel = nu1 ? { o: nu1, step: 'bezig', ran: true, t0: Date.now() } : { o, step: 'klaar?', asked: Date.now() }; ACT.sheet('spoel'); };
ACT.spoelja = async () => {
  const k = ui.spoel, b = brewer(); if (!k || !b || k.step !== 'klaar?') return; if (Date.now() - k.asked > 120000) { k.asked = Date.now(); k.err = 'Dit staat al even open. Kijk nog één keer of alles klaarstaat.'; return render(); }
  if (b.off || !b.on || b.busy || !b.dev) { k.err = b.busy ? 'Het apparaat is al bezig.' : 'Het apparaat staat niet aan.'; return render(); } k.step = 'bezig'; k.t0 = Date.now(); k.ran = false; k.err = ''; render();
  try { await call('call_service', { domain: 'home_connect', service: 'set_program_and_options', service_data: { device_id: b.dev, affects_to: 'active_program', program: k.o } }); }
  catch (e) { if (ui.spoel === k) { k.step = 'klaar?'; k.asked = Date.now(); k.err = 'Starten lukt niet.' + (b.remote && S[b.remote].state === 'off' ? '' : ' Start het op het apparaat zelf. ' + e.message); } render(); }
};
ACT.spoelstop = async () => { const b = brewer(); if (!b || !b.stop) return; try { await call('call_service', { domain: 'button', service: 'press', target: { entity_id: b.stop } }); if (ui.spoel) ui.spoel.quit = true; } catch (e) { toast(e.message); } render(); };
function followSpoel() {
  const k = ui.spoel; if (!k || k.step !== 'bezig') return; const b = brewer(); if (!b) return; if (b.busy) { k.ran = true; return; } if (/action_?required|error/.test(b.st)) return;
  if (k.ran) { k.step = k.quit ? 'gestopt' : 'af'; if (!k.quit) { beep(2); if (ui.sheet !== 'spoel') { toast(spoelNaam(k.o) + ' is klaar'); ui.spoel = null; } } render(); }
  else if (Date.now() - k.t0 > 25000) { k.step = 'klaar?'; k.asked = Date.now(); k.err = 'Het apparaat is niet begonnen. Kijk of er iets op het scherm van het apparaat staat.'; render(); }
}
setInterval(followSpoel, 1000);

SHEETS.spoel = () => {
  const k = ui.spoel, b = brewer(); if (!k || !b) return ''; const d = SPOEL[skey(k.o)] || ['Onderhoud', '', ''], p = b.prog && live(b.prog) ? Number(S[b.prog].state) : NaN;
  if (k.step === 'klaar?') return top2(d[0]) + `<p style="line-height:1.45">${esc(d[2])}${d[3] ? ' Dit duurt een tijd en je moet er soms iets bij doen. Volg de stappen op het scherm van het apparaat.' : ''}</p>` + warn([...b.alarm, ...(b.remote && S[b.remote].state === 'off' ? ['Zet op het apparaat Start op afstand aan'] : []), ...(k.err ? [k.err] : [])])
    + (b.off ? `<p class="mu">${esc(brewLine(b))}</p>` : !b.on ? `<button class="pill main" ${act('kopaan')}>Zet het apparaat aan</button>` : `<button class="pill main" style="height:56px" ${act('spoelja')}>Alles staat klaar, start</button>`);
  if (k.step === 'bezig') return top2(d[0]) + `<p role="status" style="font-size:17px">${/action_?required|error/.test(b.st) ? 'Kijk even bij het apparaat' : !k.ran ? 'Het apparaat start' : 'Bezig' + (isNaN(p) ? '' : ', ' + nl(p, 0) + '%')}</p>${isNaN(p) ? '' : `<div class="kbalk"><span style="width:${Math.max(0, Math.min(100, p))}%"></span></div>`}` + warn(b.alarm) + (b.stop && k.ran && !d[3] ? `<button class="pill" ${act('spoelstop')}>Stop</button>` : d[3] ? '<p class="mu">Stoppen kan alleen op het apparaat zelf.</p>' : '');
  return top2(k.step === 'af' ? d[0] + ' is klaar' : 'Gestopt') + (k.step === 'af' ? '<p>Leeg de bak en spoel hem om.</p>' : '') + `<button class="pill main" ${act('close')}>Sluiten</button>`;
};
/* Tellers en schakelaars die niet elk apparaat heeft. */
const TELT = [[/BeverageCounterCoffee$/, 'Koffie'], [/BeverageCounterRistrettoEspresso$/, 'Espresso'], [/BeverageCounterCoffeeAndMilk$/, 'Koffie met melk'], [/BeverageCounterHotWaterCups$/, 'Heet water']];
SHEETS.kzorg = () => {
  const b = brewer(); if (!b) return ''; const l = spoelLijst(b), z = zorg(b), u = zorgUit(b), weet = b.own.some((i) => /CoffeeMaker\.Event\.Device/.test(uid(i))), sws = [[/Setting\.CupWarmer$/, 'Kopjeswarmer'], [/Setting\.ChildLock$/, 'Kinderslot']].map(([re, t]) => [b.own.find((i) => dom(i) === 'switch' && re.test(uid(i)) && live(i)), t]).filter(([i]) => i), n = TELT.map(([re, t]) => [b.own.find((i) => dom(i) === 'sensor' && re.test(uid(i)) && !isNaN(parseFloat(S[i].state))), t]).filter(([i]) => i);
  return top2('Onderhoud') + (z.length ? `<div>${z.map((q) => `<div class="sb kz"><b>${esc(q.t)}</b><span class="${q.p > 1 ? '' : 'mu'}">${esc(q.s)}</span></div>`).join('')}</div>` : weet ? '<p class="mu">Reinigen of ontkalken is nu niet nodig.</p>' : '')
    + (l.length ? `<div>${l.map((o) => `<button class="link" ${act('spoel', o)}><span><b>${esc(spoelNaam(o))}</b><span class="mu">${esc(SPOEL[skey(o)][1])}</span></span></button>`).join('')}</div>` : `<p class="mu">${b.on && !b.off ? 'Je apparaat laat spoelen, reinigen en ontkalken niet op afstand starten. Start het op het apparaat zelf, dan zie je hier hoe ver het is.' : 'Zet het apparaat aan. Dan zie je hier wat het op afstand kan.'}</p>`)
    + sws.map(([i, t]) => `<div class="sb"><b style="font-weight:500">${t}</b>${sw(on(i), 'toggle', i, t)}</div>`).join('') + (n.length ? `<p class="mu">Gezet tot nu toe: ${n.map(([i, t]) => esc(t.toLowerCase()) + ' ' + nl(parseFloat(S[i].state), 0)).join(', ')}</p>` : '')
    + (u.length ? `<div class="kwarn" style="border-color:var(--ln)"><p style="font-weight:400">Home Assistant geeft de meldingen over water, bonen, lekbak en ontkalken nog niet door.</p></div><button class="pill" ${act('zorgaan')} ${ui.zorgb ? 'disabled' : ''}>${ui.zorgb ? 'Bezig' : 'Meldingen aanzetten'}</button>` : '');
};
/* Kaart boven het koffiemenu. */
function kofApparaat(b) {
  const z = zorg(b), q = z.sort((x, y) => y.p - x.p)[0], sp = spoelLijst(b).find((o) => skey(o) === 'appliance_on_rinsing') || spoelLijst(b).find((o) => skey(o) === 'appliance_off_rinsing'), nu1 = spoelNu(b);
  return `<section class="card" data-k="kapp"><div><h2>Apparaat</h2><p class="mu">${esc(nu1 ? spoelNaam(nu1) + ', bezig' : brewLine(b))}${q ? '. ' + esc(q.t + ': ' + q.s.charAt(0).toLowerCase() + q.s.slice(1)) : ''}</p></div><div class="fill">${b.power && live(b.power) ? (b.on ? `<button class="pill" ${act('kuit')} ${b.busy ? 'disabled' : ''}>Uitzetten</button>` : `<button class="pill main" ${act('kopaan')}>Aanzetten</button>`) : ''}${nu1 ? `<button class="pill" ${act('spoel', nu1)}>Bekijk</button>` : sp && b.on && !b.off ? `<button class="pill" ${act('spoel', sp)} ${b.busy ? 'disabled' : ''}>Spoelen</button>` : ''}<button class="pill" ${act('sheet', 'kzorg')}>Onderhoud</button></div></section>`;
}
