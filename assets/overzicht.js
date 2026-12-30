'use strict';
/* Overzicht op tv: een kort filmpje per moment van de dag, met stem. De app tekent het zelf, zet het om naar mp4
   en geeft het in het eigen netwerk aan de tv, via Google Cast of DLNA. */
const MOM0 = [
  { id: 'ochtend', n: 'Goedemorgen', van: '05:00', kl: 'zee', blk: ['weer', 'agenda', 'reis', 'pakket', 'stroom'] },
  { id: 'middag', n: 'Goedemiddag', van: '12:00', kl: 'blauw', blk: ['weer', 'agenda', 'stroom', 'lijst'] },
  { id: 'werk', n: 'Welkom thuis', van: '16:30', kl: 'avond', blk: ['agenda', 'weer', 'kijken', 'lijst', 'huis'] },
  { id: 'nacht', n: 'Slaap lekker', van: '21:30', kl: 'nacht', blk: ['agenda', 'weer', 'aan', 'stroom'] }
];
const TVBLK = { weer: 'Weer', agenda: 'Agenda', reis: 'Reistijd', pakket: 'Pakketten', stroom: 'Goedkope stroom', lijst: 'Boodschappen', kijken: 'Verder kijken', huis: 'In huis', aan: 'Wat nog aanstaat' };
const TVKL = {
  zee: { n: 'Zeegroen', g: ['#167a72', '#0c3a40', '#07191c'], a: '79,211,174', b: '28,127,150', ac: '#7ff0cc', land: ['#0f5a58', '#0a2b2f'], zon: 'op' },
  blauw: { n: 'Blauw', g: ['#2a7fb0', '#123f63', '#081d30'], a: '127,208,245', b: '29,154,140', ac: '#9fe3ff', land: ['#1b6474', '#0c3042'], zon: 'hoog' },
  avond: { n: 'Zonsondergang', g: ['#c4574f', '#6b2a5c', '#24102f'], a: '255,171,107', b: '122,63,196', ac: '#ffcf9a', land: ['#5d2450', '#260f33'], zon: 'onder' },
  nacht: { n: 'Nacht', g: ['#232a58', '#12162f', '#080a18'], a: '76,86,168', b: '42,47,106', ac: '#b9c2ff', land: ['#1a2046', '#0a0d20'], zon: 'maan' }
};
const tvMom = () => (Array.isArray(cfg.mom) && cfg.mom.length ? cfg.mom : MOM0);
const tvOpt = () => ({ vorm: 'lus', duur: 60, stem: true, blijf: 1, uit: true, ochtend: false, mz: true, mzn: 'Coffee Table Jazz', mzs: true, ...(cfg.tvo || {}) });
const isLus = () => tvOpt().vorm !== 'los'; /* alles in één scherm, doorlopend en zonder stem */
const putMom = (id, o) => { setCfg('mom', tvMom().map((m) => (m.id === id ? { ...m, ...o } : m))); render(); };
/* Het moment dat bij de tijd past; na middernacht hoort nog bij de avond ervoor. */
function momNu(d = new Date()) { const l = [...tvMom()].sort((a, b) => a.van.localeCompare(b.van)), t = clock(d); return [...l].reverse().find((m) => m.van <= t) || l[l.length - 1]; }
/* Waar het heen kan: spelers via Google Cast of DLNA. Gewone speakers vallen af. */
const tvDoelen = () => ids('media_player').filter((i) => ['cast', 'dlna_dmr'].includes(plat(i)) && at(i).device_class !== 'speaker');
const tvDoel = () => (S[cfg.tvdoel] ? cfg.tvdoel : tvDoelen().find((i) => plat(i) === 'cast' && at(i).device_class === 'tv') || tvDoelen().find((i) => plat(i) === 'cast') || tvDoelen()[0] || '');

/* ---------- wat er te vertellen is ---------- */
const TEL = ['nul', 'één', 'twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht', 'negen', 'tien', 'elf', 'twaalf'];
const tel = (n) => TEL[n] || String(n);
function uurTaal(d) {
  const h = d.getHours(), m = d.getMinutes(), u = (x) => (x % 12 === 1 ? 'één' : tel(x % 12 || 12)), v = (x) => ({ 15: 'kwart' }[x] || (x <= 12 ? tel(x) : String(x)));
  return m === 0 ? u(h) + ' uur' : m === 30 ? 'half ' + u(h + 1) : m <= 15 ? v(m) + ' over ' + u(h) : m < 30 ? v(30 - m) + ' voor half ' + u(h + 1) : m < 45 ? v(m - 30) + ' over half ' + u(h + 1) : v(60 - m) + ' voor ' + u(h + 1);
}
const graden = (v) => { const r = Math.round(v); return (r < 0 ? 'min ' : '') + tel(Math.abs(r)) + (Math.abs(r) === 1 ? ' graad' : ' graden'); };
/* Taal van het filmpje: beeld en stem samen. Namen uit je agenda en van apparaten blijven zoals ze zijn. */
const enTaal = () => tvOpt().taal === 'en', V = (n, e) => (enTaal() ? e : n);
const TELE = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], telE = (n) => TELE[n] || String(n), telV = (n) => (enTaal() ? telE(n) : tel(n));
function uurE(d) { const h = d.getHours(), m = d.getMinutes(), u = (x) => (x % 24 === 0 ? 'midnight' : telE(x % 12 || 12)), v = (x) => (x === 15 ? 'quarter' : x <= 12 ? telE(x) : String(x)); return m === 0 ? (h === 0 ? 'midnight' : h === 12 ? 'noon' : u(h) + ' o\u2019clock') : m === 30 ? 'half past ' + u(h) : m < 30 ? v(m) + ' past ' + u(h) : v(60 - m) + ' to ' + u(h + 1); }
const uurV = (d) => (enTaal() ? uurE(d) : uurTaal(d));
const gradenV = (v) => { if (!enTaal()) return graden(v); const q = Math.round(v); return (q < 0 ? 'minus ' : '') + telE(Math.abs(q)) + (Math.abs(q) === 1 ? ' degree' : ' degrees'); };
const WXE = { Helder: 'Clear', Zonnig: 'Sunny', 'Half bewolkt': 'Partly cloudy', Bewolkt: 'Cloudy', Mist: 'Fog', Regen: 'Rain', 'Zware regen': 'Heavy rain', 'Natte sneeuw': 'Sleet', Sneeuw: 'Snow', Hagel: 'Hail', Onweer: 'Thunderstorms', 'Onweer en regen': 'Thunder and rain', Winderig: 'Windy', 'Bewolkt en winderig': 'Cloudy and windy', 'Extreem weer': 'Extreme weather' };
const MOME = { Goedemorgen: 'Good morning', Goedemiddag: 'Good afternoon', 'Welkom thuis': 'Welcome home', 'Slaap lekker': 'Good night', Goedenavond: 'Good evening', Goedenacht: 'Good night', Weekend: 'Happy weekend' };
/* Vaste woorden van de app zelf, voor de lijstjes met apparaten. */
const woord = (t) => (!enTaal() ? t : ({ Televisie: 'Television', Koffieapparaat: 'Coffee machine', Aan: 'On', Speelt: 'Playing', 'Staat open': 'Open' }[t] || String(t).replace(/^(\d+) lamp$/, '$1 light').replace(/^(\d+) lampen$/, '$1 lights')));
const duurV = (t) => (enTaal() ? String(t).replace(/ uur/, ' hr').replace(/ u( |$)/, ' hr$1') : t);
const opsom = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + V(' en ', ' and ') + l[l.length - 1]);
const natW = (c) => /rain|pour|snow|hail|lightning/.test(c || '');
const TVB = {
  weer(m, nu, later) {
    const w = getWeather(); if (!w || !live(w)) return null; const dag = days().find((x) => sameDay(new Date(x.datetime), later ? day0(-1) : day0()));
    const uren = later ? ((ui.fc && ui.fc.hourly) || []).filter((x) => { const d = new Date(x.datetime); return sameDay(d, day0(-1)) && d.getHours() >= 8 && d.getHours() <= 22; }) : hours(), u = [];
    for (let i = 0; i < uren.length && u.length < 6; i += uren.length >= 11 ? 2 : 1) { const d = new Date(uren[i].datetime); u.push({ u: clock(d), c: night(uren[i].condition, d), t: uren[i].temperature, d }); }
    if (later && !dag && !u.length) return null; const t = later ? (dag ? dag.temperature : Math.max(...u.map((x) => x.t))) : at(w).temperature, c = later ? (dag ? dag.condition : u[0].c) : night(S[w].state, nu); if (t == null) return null;
    const nat = u.find((x) => natW(x.c)), nuNat = !later && natW(S[w].state), sneeuw = nat && /snow/.test(nat.c), droog = u.find((x) => !natW(x.c));
    const zin = nuNat ? (droog && u.length ? V(`Het ${/snow/.test(S[w].state) ? 'sneeuwt' : 'regent'} nu, vanaf ${uurV(droog.d)} wordt het droger.`, `It is ${/snow/.test(S[w].state) ? 'snowing' : 'raining'} now and should ease off from ${uurV(droog.d)}.`) : V('Neem een paraplu mee.', 'Take an umbrella with you.')) : nat ? V(`Vanaf ${uurV(nat.d)} kans op ${sneeuw ? 'sneeuw' : 'regen'}.`, `There is a chance of ${sneeuw ? 'snow' : 'rain'} from ${uurV(nat.d)}.`) : u.length ? V('Het blijft droog.', 'It will stay dry.') : '';
    const sub = dag ? deg(dag.temperature) + (dag.templow != null ? ' / ' + deg(dag.templow) : '') + (later ? V(' morgen', ' tomorrow') : V(' vandaag', ' today')) : '';
    return { s: 'weer', kop: later ? V('Weer morgen', 'Weather tomorrow') : V('Weer', 'Weather'), t: Math.round(t), c, txt: V(wxText(c), WXE[wxText(c)] || wxText(c)), sub, u, zeg: (later ? V(`Morgen wordt het ${gradenV(t)}. `, `Tomorrow it will be ${gradenV(t)}. `) : V(`Het is ${gradenV(t)}. `, `It is ${gradenV(t)} outside. `)) + zin, min: 5.6 };
  },
  agenda(m, nu, later) {
    if (!ui.events) return null; const d = later ? day0(-1) : day0(), h = nu.getHours(), l = eventsOn(d).filter((e) => later || e.all || e.e > nu || +e.s > +nu).sort((a, b) => b.all - a.all || a.s - b.s);
    const kop = later ? V('Morgen', 'Tomorrow') : h >= 16 ? V('Vanavond', 'This evening') : h >= 11 ? V('Rest van je dag', 'Rest of your day') : V('Vandaag', 'Today'), w = later ? V('morgen', 'tomorrow') : h >= 16 ? V('vanavond', 'this evening') : V('vandaag', 'today'), e = l.find((x) => !x.all && x.s >= d), rest = !later && h >= 11;
    const zeg = enTaal() ? (!l.length ? `You have no ${rest ? 'more ' : ''}appointments ${w}.` : l.length === 1 ? `You have one appointment ${w}: ${l[0].t}${e ? ' at ' + uurV(e.s) : ''}.` : `You have ${telE(l.length)} appointments ${w}${e ? ', the first at ' + uurV(e.s) : ''}.`)
      : !l.length ? `Je hebt ${w} geen afspraken${rest ? ' meer' : ''}.` : l.length === 1 ? `Je hebt ${w} één afspraak: ${l[0].t}${e ? ' om ' + uurV(e.s) : ''}.` : `Je hebt ${w} ${tel(l.length)} afspraken${e ? ', de eerste om ' + uurV(e.s) : ''}.`;
    return { s: 'agenda', kop, aantal: l.length, l: l.slice(0, 5).map((x) => [x.all || x.s < d ? V('Hele dag', 'All day') : clock(x.s), x.t, x.where || (x.all ? '' : duurV(duurT(x)))]), meer: Math.max(0, l.length - 5), zeg, min: 3.4 + Math.min(5, l.length) * 0.75 };
  },
  reis(m, nu) {
    const i = trips().find((q) => trip(q)), t = i && trip(i); if (!t) return null; const n = enTaal() && /^(het )?werk$/i.test(name(i)) ? 'work' : name(i);
    return { s: 'reis', kop: V('Naar ', 'To ') + n, m: t.m, van: clock(nu), tot: t.eta, late: t.late, zeg: enTaal() ? `The drive to ${n} takes ${tripTime(t.m).replace(/ u( |$)/, t.m < 120 ? ' hour$1' : ' hours$1').replace(/ min$/, t.m === 1 ? ' minute' : ' minutes')}, ${t.late ? 'with a delay of ' + t.late + ' minutes' : 'without delays'}.` : `Naar ${n} is het ${tripTime(t.m).replace(/ u( |$)/, ' uur$1').replace(/ min$/, t.m === 1 ? ' minuut' : ' minuten')}, ${t.late ? 'met ' + t.late + ' minuten vertraging' : 'zonder vertraging'}.`, min: 4.4 };
  },
  stroom() {
    const q = priceNow(); if (!q || q.k === 'voorbij') return null; const l = dayPrices(q.k === 'morgen' ? -1 : 0), a = new Date(q.b.s), z = new Date(q.b.e); if (!l.length) return null;
    return { s: 'stroom', kop: q.k === 'morgen' ? V('Goedkope stroom morgen', 'Cheapest power tomorrow') : V('Goedkope stroom', 'Cheapest power'), groot: q.k === 'nu' ? V('Tot ', 'Until ') + clock(z) : clock(a) + ' – ' + clock(z), l: l.map((x) => [x[1], x[0] >= q.b.s && x[0] < q.b.e]), sub: V('ongeveer ', 'about ') + cent(q.b.p) + V(' per kWh', 's per kWh'), zeg: enTaal() ? (q.k === 'nu' ? `Electricity is at its cheapest now, until ${uurV(z)}.` : `Electricity is cheapest ${q.k === 'morgen' ? 'tomorrow ' : ''}from ${uurV(a).replace(/ o.clock$/, '')} to ${uurV(z)}.`) : q.k === 'nu' ? `Stroom is nu het goedkoopst, tot ${uurTaal(z)}.` : `Stroom is ${q.k === 'morgen' ? 'morgen ' : ''}het goedkoopst van ${uurTaal(a).replace(/ uur$/, '')} tot ${uurTaal(z)}.`, min: 4.6 };
  },
  lijst() {
    const l = (ui.items || []).filter((x) => x.status !== 'completed').map((x) => x.summary); if (!l.length) return null;
    return { s: 'lijst', kop: V('Boodschappen', 'Shopping list'), aantal: l.length, l: l.slice(0, 5), meer: Math.max(0, l.length - 5), zeg: enTaal() ? (l.length <= 3 ? `On the shopping list: ${opsom(l)}.` : `There are ${telE(l.length)} items on the shopping list.`) : l.length === 1 ? `Op de boodschappenlijst staat alleen ${l[0]}.` : l.length <= 3 ? `Op de boodschappenlijst staan ${opsom(l)}.` : `Er staan ${tel(l.length)} dingen op de boodschappenlijst.`, min: 4.4 };
  },
  kijken() {
    const r = (ui.plex || []).find((x) => x.title === 'Verder kijken'), l = r ? (r.items || r.l || []).slice(0, 3).map((x) => x.title) : []; if (!l.length) return null;
    return { s: 'kijken', kop: V('Verder kijken', 'Continue watching'), l, zeg: V(`Je kunt verder kijken met ${l[0]}.`, `You can continue watching ${l[0]}.`), min: 4.4 };
  },
  pakket() {
    const l = pakketten().filter((p) => pakVandaag(p) || p.status === 'at_pickup_point'); if (!l.length) return null; const n = l.filter((p) => p.status !== 'at_pickup_point'), t = (p) => (p.status === 'at_pickup_point' ? V('Ligt klaar', 'Ready to collect') : (pakWanneer(p, enTaal()).match(/\d\d:\d\d/g) || [V('Vandaag', 'Today')]).join(' – ')), a = n[0], u = a && pakD(a.planned_from);
    return { s: 'rijen', kop: V('Pakketten', 'Parcels'), l: l.slice(0, 4).map((p) => [pakVan(p), t(p)]), zeg: a ? (enTaal() ? `${n.length === 1 ? 'One parcel is' : telE(n.length) + ' parcels are'} coming today${/ between /.test(pakWanneer(a, true)) ? ', from ' + uurV(u) : ''}.` : `Vandaag ${n.length === 1 ? 'komt er één pakket' : 'komen er ' + tel(n.length) + ' pakketten'}${/ tussen /.test(pakWanneer(a)) ? ', vanaf ' + uurV(u) : ''}.`) : enTaal() ? 'A parcel is ready to be collected.' : 'Er ligt een pakket klaar om op te halen.', min: 4 };
  },
  huis() {
    const n = lights().filter(on).length, c = getClimate(), v = getVac(), o = openings(), l = [[V('Lampen', 'Lights'), n ? n + V(' aan', ' on') : V('Alles uit', 'All off')]];
    if (c && live(c) && at(c).current_temperature != null) l.push([V('Binnen', 'Indoors'), (enTaal() ? String(at(c).current_temperature) : nl(at(c).current_temperature)) + '°']); if (v && live(v)) l.push([V('Stofzuiger', 'Vacuum'), (enTaal() ? { docked: 'Docked', cleaning: 'Cleaning', returning: 'Returning', error: 'Needs help', paused: 'Paused' } : { docked: 'In het station', cleaning: 'Aan het zuigen', returning: 'Gaat terug', error: 'Heeft hulp nodig', paused: 'Gepauzeerd' })[S[v].state] || V('Klaar', 'Ready')]);
    if (o.length) l.push([V('Nog open', 'Still open'), o.map(name).join(', ')]); else if (openers().length) l.push([V('Deuren en ramen', 'Doors and windows'), V('Dicht', 'Closed')]);
    return { s: 'rijen', kop: V('In huis', 'At home'), l: l.slice(0, 5), zeg: enTaal() ? (o.length ? `Still open: ${opsom(o.map(name))}.` : v && S[v].state === 'error' ? 'The vacuum cleaner needs help.' : n ? `There ${n === 1 ? 'is one light' : 'are ' + telE(n) + ' lights'} on in the house.` : 'All is well in the house.') : o.length ? `Er staat nog iets open: ${opsom(o.map(name))}.` : v && S[v].state === 'error' ? 'De stofzuiger heeft hulp nodig.' : n ? `In huis ${n === 1 ? 'is er één lamp' : 'zijn er ' + tel(n) + ' lampen'} aan.` : 'In huis is alles in orde.', min: 4.2 };
  },
  aan() {
    const l = stillOn().filter((q) => !q.keep), o = openings();
    return { s: 'rijen', kop: V('Nog aan', 'Still on'), l: [...l.map((q) => [woord(q.t), woord(q.d.replace(/ aan$/, ''))]), ...o.map((i) => [name(i), V('Staat open', 'Open')])].slice(0, 5), leeg: V('Alles staat uit', 'Everything is off'), zeg: enTaal() ? (l.length || o.length ? `${l.length ? 'Still on: ' + opsom(l.slice(0, 3).map((q) => woord(q.t))) + '.' : ''}${o.length ? ' Still open: ' + opsom(o.map(name)) + '.' : ''}`.trim() : 'Everything is switched off.') : l.length || o.length ? `${l.length ? 'Er staat nog iets aan: ' + opsom(l.slice(0, 3).map((q) => q.t)) + '.' : ''}${o.length ? ' Er staat nog iets open: ' + opsom(o.map(name)) + '.' : ''}`.trim() : 'Alles staat uit.', min: 4 };
  }
};
const openers = () => ids('binary_sensor').filter((i) => live(i) && ['door', 'window', 'opening', 'garage_door'].includes(at(i).device_class));
const duurT = (e) => { const m = Math.round((e.e - e.s) / 6e4); return m > 0 && m < 600 ? mins(m).replace(/^(\d+) min$/, (a, b) => (b >= 60 ? Math.floor(b / 60) + ' u ' + (b % 60) + ' min' : a)) : ''; };
/* Alle schermen van een moment op een rij. In de nacht gaan agenda en weer over morgen, behalve na middernacht. */
const rang = (n) => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
function verhaal(m, nu = new Date()) {
  const later = m.kl === 'nacht' && nu.getHours() >= 17, d = nu.toLocaleDateString(V('nl-NL', 'en-GB'), { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', ''), kop = enTaal() ? MOME[m.n] || m.n : m.n;
  const midden = m.blk.map((k) => { try { return TVB[k] && TVB[k](m, nu, later); } catch (e) { console.warn(k, e.message); return null; } }).filter(Boolean);
  const dag = m.kl === 'nacht' ? V('Welterusten!', 'Sleep well!') : m.kl === 'avond' ? V('Een fijne avond!', 'Have a lovely evening!') : m.kl === 'blauw' ? V('Een fijne middag!', 'Have a lovely afternoon!') : V('Fijne dag!', 'Have a lovely day!');
  return [{ s: 'begin', kop, sub: d[0].toUpperCase() + d.slice(1), zeg: V(`${kop}. Het is ${d}.`, `${kop}. It is ${nu.toLocaleDateString('en-GB', { weekday: 'long' })} the ${rang(nu.getDate())} of ${nu.toLocaleDateString('en-GB', { month: 'long' })}.`), min: 3.6 }, ...midden, { s: 'slot', kop, sub: dag, tegels: midden, zeg: dag, min: 3 }];
}
/* Duur per scherm volgt de stem. */
function tijdlijn(l, geluid) { let t = 0; return l.map((x, i) => { const g = geluid && geluid[i], d = Math.max(x.min, g ? g.duration + 1.1 : 0), q = { ...x, a: t, d }; t += d; return q; }); }

/* ---------- tekenen ---------- */
const kl01 = (x) => Math.max(0, Math.min(1, x)), uitl = (x) => 1 - Math.pow(1 - kl01(x), 3), inuit = (x) => { x = kl01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const icoP = {};
async function icoon(c) {
  if (icoP[c]) return icoP[c]; const kleur = { sun: '#ffc046', moon: '#dfe4ff', cloud: '#c3ccd1', ac: '#7cc4ff', mu: '#c3ccd1' };
  const s = wxIcon(c, 400).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace(/var\(--(\w+)\)/g, (_, k) => kleur[k] || '#fff'), im = new Image(); im.src = 'data:image/svg+xml,' + encodeURIComponent(s); await im.decode(); return (icoP[c] = im);
}
/* Maakt een tekenaar voor één filmpje. teken(ctx, t) tekent altijd in 1920 bij 1080. */
async function maker(tl, m, start) {
  const K = TVKL[m.kl] || TVKL.zee, F = 'Geist, system-ui, sans-serif'; await Promise.all(['500 40px Geist', '600 40px Geist', '400 40px Geist'].map((f) => document.fonts.load(f).catch(() => 0)));
  const I = {}; for (const x of tl) if (x.s === 'weer') for (const c of [x.c, ...x.u.map((q) => q.c)]) I[c] = await icoon(c);
  const bg = document.createElement('canvas'); bg.width = 480; bg.height = 270; const bc = bg.getContext('2d'), slot = tl[tl.length - 1]; let c;
  const T = (s, x, y, z, o = {}) => {
    c.font = `${o.w || 400} ${z}px ${F}`; c.textAlign = o.al || 'left'; c.fillStyle = o.k || '#fff'; if ('letterSpacing' in c) c.letterSpacing = (o.w >= 500 && z > 54 ? -0.035 * z : 0) + 'px'; s = String(s);
    if (o.max && c.measureText(s).width > o.max) { while (s.length > 1 && c.measureText(s + '…').width > o.max) s = s.slice(0, -1); s = s.trimEnd() + '…'; }
    c.fillText(s, x, y); return c.measureText(s).width;
  };
  const met = (p, dx, dy, f) => { if (p <= 0) return; c.save(); c.globalAlpha *= p; c.translate((1 - p) * dx, (1 - p) * dy); f(); c.restore(); };
  const lijn = (x, y, w) => { c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(x, y, w, 2); }, rond = (x, y, w, h, r) => { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); };
  const Z = '#c9dcdc', MU = 'rgba(255,255,255,.74)';
  const onder = (s, x) => met(uitl((s - 0.5) / 0.7), 0, 40, () => { c.font = `400 38px ${F}`; if ('letterSpacing' in c) c.letterSpacing = '0px'; const w = x.zeg.split(' '), r = ['']; for (const q of w) { if (c.measureText(r[r.length - 1] + ' ' + q).width > 1640) r.push(''); r[r.length - 1] = (r[r.length - 1] + ' ' + q).trim(); } r.slice(0, 2).forEach((q, i) => T(q, 960, 1000 - (Math.min(2, r.length) - 1 - i) * 50, 38, { al: 'center', k: '#eaf5f3' })); });
  function achter(t, w) {
    const q = (f) => t * (w || f);
    let g = bc.createLinearGradient(0, 0, 400, 270); K.g.forEach((k, i) => g.addColorStop([0, 0.55, 1][i], k)); bc.fillStyle = g; bc.fillRect(0, 0, 480, 270);
    for (const [k, x, y, r, a] of [[K.a, 62 + 22 * Math.sin(q(0.32)), -8 + 17 * Math.cos(q(0.27)), 188, 0.6], [K.b, 462 + 27 * Math.cos(q(0.25)), 262 + 22 * Math.sin(q(0.3)), 212, 0.66]]) { g = bc.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${k},${a})`); g.addColorStop(1, `rgba(${k},0)`); bc.fillStyle = g; bc.fillRect(0, 0, 480, 270); }
    c.imageSmoothingQuality = 'high'; c.drawImage(bg, 0, 0, 1920, 1080);
  }
  const balken = (l, x, y, w, h, p, licht) => { const lo = Math.min(0, ...l.map((q) => q[0])), hi = Math.max(0.01, ...l.map((q) => q[0])), b = w / l.length; l.forEach(([v, aan], i) => { const H = Math.max(6, h * (0.08 + 0.92 * (v - lo) / (hi - lo)) * p(i)); c.fillStyle = 'rgba(255,255,255,.27)'; rond(x + i * b, y - H, b * 0.72, H, Math.min(b * 0.2, H / 2)); c.fill(); if (aan && licht > 0) { c.save(); c.globalAlpha *= licht; c.fillStyle = K.ac; c.fill(); c.restore(); } }); };
  const P = {
    begin(x, s) {
      const p = uitl(s / 2.6), y = { op: 1020 - 430 * p, hoog: 700 - 420 * p, onder: 420 + 230 * p, maan: 760 - 440 * p }[K.zon], R = K.zon === 'maan' ? 170 : K.zon === 'hoog' ? 210 : 280, cx = 960;
      if (K.zon === 'maan') for (let i = 0; i < 46; i++) { const a = (Math.sin(i * 91.7) + 1) / 2, b = (Math.sin(i * 47.3 + 1) + 1) / 2; c.fillStyle = `rgba(255,255,255,${(0.35 + 0.35 * Math.sin(s * 1.6 + i)) * uitl(s)})`; c.beginPath(); c.arc(a * 1920, b * 600, 1.5 + (i % 3), 0, 7); c.fill(); }
      const h = c.createRadialGradient(cx, y, R * 0.7, cx, y, R * 2.2); h.addColorStop(0, K.zon === 'maan' ? 'rgba(200,210,255,.28)' : 'rgba(255,214,130,.45)'); h.addColorStop(1, 'rgba(255,214,130,0)'); c.fillStyle = h; c.fillRect(0, 0, 1920, 1080);
      const g = c.createRadialGradient(cx, y, 0, cx, y, R); (K.zon === 'maan' ? ['#ffffff', '#e4e8ff', '#c3caf5'] : K.zon === 'onder' ? ['#ffe9b8', '#ffb35c', '#ff8050'] : ['#fff2c9', '#ffcf6b', '#ffb347']).forEach((k, i) => g.addColorStop([0, 0.62, 1][i], k)); c.fillStyle = g; c.beginPath(); c.arc(cx, y, R, 0, 7); c.fill();
      const l = c.createLinearGradient(0, 660, 0, 1080); K.land.forEach((k, i) => l.addColorStop(i, k)); c.fillStyle = l; c.beginPath(); c.moveTo(0, 690); c.bezierCurveTo(480, 640, 900, 640, 1250, 668); c.bezierCurveTo(1550, 692, 1750, 680, 1920, 655); c.lineTo(1920, 1080); c.lineTo(0, 1080); c.fill();
      met(uitl((s - 0.7) / 0.7), 0, 45, () => T(x.kop, 960, 850, 170, { w: 600, al: 'center', max: 1700 })); met(uitl((s - 1.2) / 0.7), 0, 45, () => T(x.sub, 960, 935, 46, { al: 'center', k: '#e6f1ef' }));
    },
    weer(x, s) {
      const heeft = x.u.length > 2, y0 = heeft ? 0 : 210, p = uitl(s / 0.6); c.save(); c.globalAlpha *= p; c.drawImage(I[x.c], 230 - 60 * (1 - uitl(s / 1.2)) + 10 * Math.sin(s * 1.2), 110 + y0, 340, 340); c.restore();
      let w = 0; met(uitl((s - 0.3) / 0.7), 0, 45, () => { w = T(x.t + '°', 660, 385 + y0, 280, { w: 500 }); }); met(uitl((s - 0.6) / 0.7), 0, 45, () => { T(x.txt, 1190, 270 + y0, 60, { max: 600 }); T(x.sub, 1190, 352 + y0, 52, { k: Z }); });
      if (heeft) {
        const lo = Math.min(...x.u.map((q) => q.t)), hi = Math.max(...x.u.map((q) => q.t)), X = (i) => 260 + (i * 1400) / (x.u.length - 1), Y = (v) => 790 - (hi === lo ? 60 : (140 * (v - lo)) / (hi - lo)), f = inuit((s - 1.1) / 1.9) * (x.u.length - 1);
        c.strokeStyle = K.ac; c.lineWidth = 8; c.lineCap = c.lineJoin = 'round'; if (f > 0) { c.beginPath(); x.u.forEach((q, i) => { if (i === 0) c.moveTo(X(0), Y(q.t)); else if (i <= f) c.lineTo(X(i), Y(q.t)); else if (i - 1 < f) { const r = f - i + 1, v = x.u[i - 1]; c.lineTo(X(i - 1) + (X(i) - X(i - 1)) * r, Y(v.t) + (Y(q.t) - Y(v.t)) * r); } }); c.stroke(); }
        x.u.forEach((q, i) => met(uitl((s - 1.3 - i * 0.25) / 0.7), 0, 40, () => { c.drawImage(I[q.c], X(i) - 38, Y(q.t) - 150, 76, 76); T(Math.round(q.t) + '°', X(i) + 6, Y(q.t) - 28, 44, { w: 600, al: 'center' }); T(q.u, X(i), 872, 36, { al: 'center', k: Z }); }));
      }
      onder(s, x);
    },
    agenda(x, s) {
      met(uitl((s - 0.1) / 0.7), 0, 45, () => { T(x.kop, 150, 380, 42, { w: 600, k: K.ac, max: 480 }); T(x.aantal, 142, 650, 300, { w: 600 }); T(x.aantal === 1 ? V('afspraak', 'appointment') : V('afspraken', 'appointments'), 150, 735, 60); });
      const h = 118, y = 500 - (x.l.length * h) / 2; if (!x.l.length) met(uitl((s - 0.6) / 0.7), 90, 0, () => T(V('Niets gepland', 'Nothing planned'), 760, 560, 72, { w: 500 }));
      x.l.forEach(([u, n, w], i) => met(uitl((s - 0.5 - i * 0.7) / 0.7), 90, 0, () => { if (i) lijn(700, y + i * h, 1070); const Y = y + i * h + 76; T(u, 700, Y, u.length > 5 ? 38 : 50, { w: 600, k: i ? '#fff' : K.ac }); c.font = `400 36px ${F}`; if ('letterSpacing' in c) c.letterSpacing = '0px'; const b = w ? Math.min(330, c.measureText(w).width) : 0; T(n, 900, Y, 50, { w: 500, max: 870 - b - (b ? 30 : 0) }); if (w) T(w, 1770, Y, 36, { al: 'right', k: Z, max: 330 }); }));
      if (x.meer) met(uitl((s - 3.6) / 0.7), 90, 0, () => T(V('En nog ', 'And ') + x.meer + V('', ' more'), 900, y + x.l.length * h + 50, 36, { k: Z })); onder(s, x);
    },
    reis(x, s) {
      const p = inuit((s - 0.5) / 1.9), B = (t) => { const q = 1 - t, a = [330, 700, 1000, 1590], b = [740, 560, 860, 700], z = (v) => q * q * q * v[0] + 3 * q * q * t * v[1] + 3 * q * t * t * v[2] + t * t * t * v[3]; return [z(a), z(b)]; };
      met(uitl((s - 0.1) / 0.7), 0, 45, () => { T(x.kop, 960, 230, 42, { w: 600, k: K.ac, al: 'center', max: 1500 }); T(duurV(tripTime(Math.max(1, Math.round(x.m * inuit((s - 0.2) / 1.6))))), 960, 480, 230, { w: 500, al: 'center' }); });
      c.lineCap = 'round'; c.lineWidth = 16; for (const [e, k] of [[1, 'rgba(255,255,255,.22)'], [p, x.late ? '#ffb070' : K.ac]]) { c.strokeStyle = k; c.beginPath(); c.moveTo(...B(0)); for (let i = 1; i <= 60; i++) c.lineTo(...B((e * i) / 60)); c.stroke(); }
      const stip = ([a, b], r, k, rand) => { c.beginPath(); c.arc(a, b, r, 0, 7); c.fillStyle = k; c.fill(); if (rand) { c.lineWidth = 10; c.strokeStyle = K.g[1]; c.stroke(); } }; stip(B(0), 24, '#fff'); stip(B(1), 24, '#fff'); stip(B(p), 30, x.late ? '#ffb070' : K.ac, true);
      met(uitl((s - 0.5) / 0.7), 0, 30, () => T(x.van, 330, 830, 40, { al: 'center' })); met(uitl((s - 1.7) / 0.7), 0, 30, () => T(x.tot, 1590, 790, 40, { al: 'center' })); onder(s, x);
    },
    stroom(x, s) { met(uitl((s - 0.1) / 0.7), 0, 45, () => { T(x.kop, 150, 180, 42, { w: 600, k: K.ac }); const w = T(x.groot, 146, 375, 180, { w: 500, max: 1300 }); T(x.sub, 166 + w, 372, 40, { k: Z }); }); balken(x.l, 150, 870, 1632, 400, (i) => uitl((s - 0.3 - i * 0.04) / 0.8), kl01((s - 1.7) / 0.5)); onder(s, x); },
    lijst(x, s) {
      met(uitl((s - 0.1) / 0.7), 0, 45, () => { T(x.kop, 150, 380, 42, { w: 600, k: K.ac }); T(x.aantal, 142, 650, 300, { w: 600 }); T(V('op de lijst', 'on the list'), 150, 735, 60); }); const h = 112, y = 500 - (x.l.length * h) / 2;
      x.l.forEach((n, i) => met(uitl((s - 0.4 - i * 0.35) / 0.7), 90, 0, () => { const Y = y + i * h; c.strokeStyle = MU; c.lineWidth = 5; rond(860, Y + 36, 46, 46, 13); c.stroke(); T(n, 945, Y + 78, 54, { w: 500, max: 820 }); })); if (x.meer) met(uitl((s - 2.4) / 0.7), 90, 0, () => T(V('En nog ', 'And ') + x.meer + V('', ' more'), 945, y + x.l.length * h + 50, 36, { k: Z })); onder(s, x);
    },
    kijken(x, s) {
      met(uitl((s - 0.1) / 0.7), 0, 45, () => T(x.kop, 150, 190, 42, { w: 600, k: K.ac })); const w = x.l.length === 1 ? 900 : (1620 - (x.l.length - 1) * 40) / x.l.length;
      x.l.forEach((n, i) => met(uitl((s - 0.3 - i * 0.25) / 0.8), 90, 0, () => { const X = 150 + i * (w + 40), g = c.createLinearGradient(X, 260, X + w, 800); g.addColorStop(0, `rgba(${K.a},.75)`); g.addColorStop(1, `rgba(${K.b},.55)`); c.fillStyle = g; rond(X, 260, w, 500, 36); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(X + w / 2 - 30, 458); c.lineTo(X + w / 2 + 48, 505); c.lineTo(X + w / 2 - 30, 552); c.fill(); T(n, X + 4, 830, 46, { w: 500, max: w - 8 }); })); onder(s, x);
    },
    rijen(x, s) { const y = 500 - (x.l.length * 118) / 2; met(uitl((s - 0.1) / 0.7), 0, 45, () => T(x.kop, 260, x.l.length ? y - 20 : 400, 42, { w: 600, k: K.ac })); if (!x.l.length) met(uitl((s - 0.4) / 0.7), 90, 0, () => T(x.leeg || '', 254, 540, 120, { w: 500 })); x.l.forEach(([a, b], i) => met(uitl((s - 0.35 - i * 0.35) / 0.7), 90, 0, () => { if (i) lijn(260, y + i * 118, 1400); T(a, 260, y + i * 118 + 78, 54, { w: 500, max: 760 }); T(b, 1660, y + i * 118 + 78, 44, { al: 'right', k: Z, max: 600 }); })); onder(s, x); },
    slot(x, s, t) {
      const nu = new Date(+start + t * 1000); met(uitl(s / 0.7), 0, 30, () => { T(x.kop, 84, 146, 84, { w: 600, max: 1250 }); T(x.sub, 86, 206, 32, { k: '#dcefeb' }); T(clock(nu), 1838, 206, 120, { w: 500, al: 'right' }); });
      vakken(x.tegels).forEach(([q, X, Y, W, H], i) => met(uitl((s - 0.15 - i * 0.12) / 0.8), 0, 60, () => { c.fillStyle = 'rgba(4,16,24,.46)'; rond(X, Y, W, H, 36); c.fill(); c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 1.5; c.stroke(); c.save(); c.clip(); T(q.kop, X + 36, Y + 62, 28, { w: 600, k: K.ac, max: W - 72 }); tegel(q, X + 36, Y + 84, W - 72, H - 114); c.restore(); }));
    }
  };
  /* Verdeling van het slotscherm: de agenda hoog in het midden, de rest eromheen. */
  function vakken(l) {
    const x0 = 84, y0 = 262, W = 1752, H = 748, g = 28, uit = [], ag = l.find((q) => q.s === 'agenda'), r = l.filter((q) => q !== ag).slice(0, ag ? 4 : 6), rest = (k, X, B) => { const h = (H - g * (k.length - 1)) / k.length; k.forEach((q, i) => uit.push([q, X, y0 + i * (h + g), B, h])); };
    const kol = ag ? (r.length > 1 ? [r.filter((_, i) => i % 2 === 0), [ag], r.filter((_, i) => i % 2 === 1)] : r.length ? [r, [ag]] : [[ag]]) : r.length > 3 ? [0, 1, 2].map((n) => r.filter((_, i) => i % 3 === n)) : r.map((q) => [q]); if (!kol.length) return uit;
    const B = (W - g * (kol.length - 1)) / kol.length; kol.forEach((k, i) => rest(k, x0 + i * (B + g), B)); return uit;
  }
  let fs = null; /* tellen sinds deze tegel aan de beurt is */
  const golf = (i, stap, d) => (fs == null ? 0 : Math.sin(Math.PI * kl01((fs - 0.2 - i * stap) / d)));
  function tegel(q, X, Y, W, H) {
    const rij = (l, hoog) => l.slice(0, Math.max(1, Math.floor(H / hoog)));
    if (q.s === 'weer') { const Y0 = Y + Math.min(90, Math.max(0, H - 270)); c.drawImage(I[q.c], X - 6, Y - 4, 112, 112); T(q.t + '°', X + 122, Y + 88, 92, { w: 500 }); T(q.txt, X + 270, Y + 46, 29, { max: W - 270 }); T(q.sub, X + 270, Y + 86, 26, { k: Z, max: W - 270 }); if (H > 400 && q.u.length > 1) { /* hoge tegel: de temperatuur als lijn */
        const lo = Math.min(...q.u.map((u) => u.t)), hi = Math.max(...q.u.map((u) => u.t)), amp = Math.min(90, H - 346), y2 = Y + (174 + H) / 2 + amp / 2 + 20, pt = q.u.map((u, i) => [X + (W * (i + 0.5)) / q.u.length, y2 - ((u.t - lo) / Math.max(4, hi - lo)) * amp]);
        c.strokeStyle = K.ac; c.lineWidth = 5; c.lineJoin = c.lineCap = 'round'; c.beginPath(); pt.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke();
        q.u.forEach((u, i) => { const [x, y0] = pt[i], y = y0 - 9 * golf(i, 0.14, 0.6); c.drawImage(I[u.c], x - 25, y - 122, 50, 50); T(Math.round(u.t) + '°', x + 3, y - 36, 28, { w: 600, al: 'center' }); T(u.u, x, Y + H - 4, 24, { al: 'center', k: Z }); });
      } else if (H > 220) q.u.forEach((u, i) => { const x = X + (W * (i + 0.5)) / q.u.length, Y = Y0 - 9 * golf(i, 0.14, 0.6); T(u.u, x, Y + 160, 24, { al: 'center', k: Z }); c.drawImage(I[u.c], x - 25, Y + 172, 50, 50); T(Math.round(u.t) + '°', x + 3, Y + 256, 28, { w: 600, al: 'center' }); }); }
    else if (q.s === 'agenda') { if (!q.l.length) T(V('Niets gepland', 'Nothing planned'), X, Y + 60, 44, { w: 500 }); rij(q.l, 116).forEach(([u, n, w], i) => { const y = Y + i * 116; if (i) lijn(X, y - 6, W); c.save(); c.translate(12 * golf(i, 0.55, 0.9), 0); T(u, X, y + 46, u.length > 5 ? 24 : 33, { w: 600, k: i ? '#fff' : K.ac }); T(n, X + 122, y + 46, 33, { w: 500, max: W - 122 }); if (w) T(w, X + 122, y + 84, 25, { k: Z, max: W - 122 }); c.restore(); }); if (q.meer && H > q.l.length * 116 + 34) T(V('En nog ', 'And ') + q.meer + V('', ' more'), X + 122, Y + q.l.length * 116 + 30, 25, { k: Z }); }
    else if (q.s === 'reis') { T(duurV(tripTime(q.m)), X, Y + 66, 66, { w: 500 }); T(q.late ? q.late + V(' min vertraging', ' min delay') : V('Geen vertraging', 'No delays'), X, Y + 116, 27, { k: Z, max: W }); T(V('Nu weg, aankomst ', 'Leave now, arrive ') + q.tot, X, Y + 154, 27, { k: Z, max: W }); if (H > 270) { const y = Y + Math.min(H - 40, 300), p = fs == null ? 1 : inuit((fs - 0.2) / 2.2), b = (u) => [X + 14 + (W - 28) * u, y - 34 * Math.sin(u * Math.PI * 2)], k = q.late ? '#ffb070' : K.ac; c.lineCap = 'round'; c.lineWidth = 9; for (const [e, kk] of [[1, 'rgba(255,255,255,.22)'], [p, k]]) { c.strokeStyle = kk; c.beginPath(); c.moveTo(...b(0)); for (let i = 1; i <= 40; i++) c.lineTo(...b((e * i) / 40)); c.stroke(); } for (const [u, z, kk] of [[0, 11, '#fff'], [1, 11, '#fff'], [p, 15, k]]) { c.beginPath(); c.arc(...b(u), z, 0, 7); c.fillStyle = kk; c.fill(); } } }
    else if (q.s === 'stroom') { T(q.groot, X, Y + 62, 60, { w: 500, max: W }); T(q.sub, X, Y + 108, 26, { k: Z, max: W }); if (H > 210) balken(q.l, X, Y + H - 4, W + 6, Math.min(400, H - 140), (i) => 1 - 0.6 * golf(i, 0.04, 0.9), 1); }
    else if (q.s === 'lijst' || q.s === 'kijken') { const l = rij(q.l, 66); if (q.meer && H > l.length * 66 + 34) T(V('En nog ', 'And ') + q.meer + V('', ' more'), X + 52, Y + l.length * 66 + 34, 25, { k: Z }); l.forEach((n, i) => { const y = Y + i * 66 - 7 * golf(i, 0.16, 0.6); if (q.s === 'lijst') { c.strokeStyle = MU; c.lineWidth = 3; rond(X, y + 14, 32, 32, 9); c.stroke(); } T(n, X + (q.s === 'lijst' ? 52 : 0), y + 41, 31, { max: W - 52 }); }); }
    else { const Y1 = Y; if (!q.l.length) T(q.leeg || '', X, Y + 52, 40, { w: 500, max: W }); rij(q.l, 62).forEach(([a, b], i) => { const Y = Y1 - 7 * golf(i, 0.16, 0.6); T(a, X, Y + i * 62 + 40, 30, { w: 500, max: W * 0.5 }); T(b, X + W, Y + i * 62 + 40, 28, { al: 'right', k: Z, max: W * 0.46 }); }); }
  }
  const eind = slot.a + slot.d;
  /* ---- doorlopende vorm: alle tegels in beeld, om de beurt opgelicht. Begin en eind van de lus zijn precies gelijk. */
  const alleT = slot.tegels, IN = 3, BEURT = 4.2, L = Math.max(12, 1.6 + alleT.length * BEURT + 3.8), beurt = (i) => 1.6 + i * BEURT;
  const wens = (q) => 114 + ({ weer: q.u && q.u.length ? 262 : 110, agenda: Math.max(1, (q.l || []).length) * 116, reis: 175, stroom: 240, lijst: (q.l || []).length * 66 + (q.meer ? 40 : 0), kijken: (q.l || []).length * 66 }[q.s] || Math.max(1, (q.l || []).length) * 62);
  const plek = (() => {
    const som = (z) => z.reduce((a, q) => a + wens(q), 0), deel = (n) => { const k = Array.from({ length: n }, () => []), ag = alleT.find((q) => q.s === 'agenda'); if (ag) k[n === 3 ? 1 : 0].push(ag);
      for (const q of alleT) { if (q === ag) continue; let b = 0; for (let i = 1; i < n; i++) if (som(k[i]) < som(k[b])) b = i; k[b].push(q); } return k; };
    let n = Math.min(2, alleT.length), k = deel(Math.max(1, n)); if (alleT.length > 2 && k.some((z) => 734 - 28 * (z.length - 1) < 0.84 * som(z))) { n = 3; k = deel(3); } /* twee brede kolommen als het past, anders drie */
    const uit = new Map(), g = 28, B = (1752 - g * (n - 1)) / n; k.forEach((z, i) => { let y = 262; const vrij = 734 - g * (z.length - 1), t = som(z); for (const q of z) { const h = (vrij * wens(q)) / t; uit.set(q, [84 + i * (B + g), y, B, h]); y += h + g; } }); return uit;
  })();
  function lus(t) {
    const s = t - IN, z = s < 0 ? s : s % L; achter(s, (2 * Math.PI) / L); met(uitl((t - 0.1) / 0.8), 0, 50, () => T(slot.kop, 84, 146, 84, { w: 600, max: 1100 })); met(uitl((t - 0.4) / 0.8), 0, 50, () => T(tl[0].sub, 1836, 146, 44, { al: 'right', w: 500, k: '#eaf5f3', max: 620 }));
    /* één regel die meeloopt met de tegels */
    const regel = (x, p) => met(p, 0, 14, () => T(x, 86, 212, 36, { k: '#dcefeb', max: 1750 })), rust = s < 0 ? uitl((t - 0.7) / 0.7) : z < 1.6 ? 1 - kl01((z - 1.25) / 0.3) : z > L - 1.1 ? uitl((z - L + 1.1) / 0.6) : 0; if (rust > 0) regel(slot.sub, rust);
    alleT.forEach((q, i) => { const a = beurt(i), p = z < 0 ? 0 : uitl((z - a) / 0.45) * (1 - kl01((z - a - BEURT + 0.3) / 0.25)); if (p > 0 && z < a + BEURT) regel(q.zeg, p); });
    const aan = z < 0 || !alleT.length ? 0 : kl01((z - beurt(0) + 0.1) / 0.5) * (1 - kl01((z - beurt(alleT.length)) / 0.6));
    alleT.forEach((q, i) => {
      const [X, Y, W, H] = plek.get(q), a = beurt(i), f = z < 0 ? 0 : inuit((z - a + 0.1) / 0.5) * (1 - inuit((z - a - BEURT + 0.1) / 0.5)), k = Math.max(0.7, Math.min(W / 560, 1.35, H / wens(q)));
      met(uitl((t - 0.8 - i * 0.16) / 0.9), 0, 70, () => {
        c.globalAlpha *= 1 - 0.45 * aan * (1 - f); c.translate(X + W / 2, Y + H / 2); c.scale(1 + 0.025 * f, 1 + 0.025 * f); c.translate(-W / 2, -H / 2); c.fillStyle = 'rgba(4,16,24,.46)'; rond(0, 0, W, H, 36); c.fill(); c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 1.5; c.stroke(); if (f > 0) { c.save(); c.globalAlpha *= 0.7 * f; c.strokeStyle = K.ac; c.lineWidth = 3; c.stroke(); c.restore(); }
        c.save(); c.clip(); c.scale(k, k); fs = z >= a && z < a + BEURT ? z - a : null; T(q.kop, 36, 62, 28, { w: 600, k: K.ac, max: W / k - 72 }); tegel(q, 36, 84, W / k - 72, H / k - 114); fs = null; c.restore();
      });
    });
  }
  const zetop = (ctx) => { c = ctx; c.save(); c.setTransform(ctx.canvas.width / 1920, 0, 0, ctx.canvas.height / 1080, 0, 0); c.globalAlpha = 1; c.textBaseline = 'alphabetic'; };
  if (isLus()) return { lus: true, IN, L: Math.round(L * 30) / 30, eind: IN + L, stil: IN, teken(ctx, t) { zetop(ctx); lus(t); c.restore(); } };
  return { eind, stil: slot.a + 2.2, teken(ctx, t) {
    c = ctx; c.save(); c.setTransform(ctx.canvas.width / 1920, 0, 0, ctx.canvas.height / 1080, 0, 0); c.globalAlpha = 1; c.textBaseline = 'alphabetic'; achter(t); const x = tl.find((q) => t < q.a + q.d) || slot, s = t - x.a, weg = x === slot ? 0 : inuit((s - x.d + 0.45) / 0.45);
    if (weg) { c.globalAlpha = 1 - weg; c.translate(960, 540); c.scale(1 + 0.04 * weg, 1 + 0.04 * weg); c.translate(-960, -540); } P[x.s](x, s, t); c.restore();
  } };
}

/* ---------- stem ---------- */
const zegW = {}, zinW = {}; let zegN = 1;
window.onZeg = (id, i, g) => { const p = zegW[id]; if (p) p(i, g); };
window.onZin = (id, g) => { const p = zinW[id]; delete zinW[id]; if (p) p(g); };
window.onStemmen = (l) => { ui.stemmen = l; soon(); };
const haalZin = (u) => new Promise((ok) => { const id = String(zegN++); zinW[id] = ok; N.zin(id, u); setTimeout(() => window.onZin(id, ''), 30000); });
/* Welke stemmen er zijn: die van dit toestel en die van spraakdiensten in Home Assistant. */
let stemT = 0;
async function loadStem() {
  if (Date.now() - stemT < 60000) return; stemT = Date.now(); if (N && N.zeg) N.zeg('lijst', JSON.stringify({ zinnen: [] }));
  const r = await call('tts/engine/list', { language: V('nl', 'en') }).catch(() => null), l = []; for (const p of (r && r.providers) || []) { const t = p.supported_languages || []; const zoek = enTaal() ? [/^en[-_]gb$/i, /^en$/i, /^en/i] : [/^nl[-_]nl$/i, /^nl$/i, /^nl/i], taal = zoek.map((q) => t.find((x) => q.test(x))).find(Boolean); if (!taal || p.deprecated) continue; const v = await call('tts/engine/voices', { engine_id: p.engine_id, language: taal }).catch(() => null); l.push({ id: p.engine_id, taal, n: S[p.engine_id] ? name(p.engine_id) : p.name || p.engine_id, v: ((v && v.voices) || []).map((x) => [x.voice_id, x.name]) }); }
  ui.haspraak = l; render();
}
/* De butler spreekt met u. Alleen het begin van een zin verandert, zodat namen in je agenda heel blijven. */
function butler(z, x, aan) {
  if (enTaal()) {
    aan = { meneer: 'sir', mevrouw: 'madam' }[aan.toLowerCase()] || aan; const a = aan ? ', ' + aan : ''; if (x.s === 'begin') return `${x.kop}${a}. ${z.replace(/^.*?\. /, '')}`;
    if (x.s === 'slot') return { 'Sleep well!': `That will be all${a}. I wish you a restful night.`, 'Have a lovely evening!': `That will be all${a}. Do enjoy your evening.`, 'Have a lovely afternoon!': `That will be all${a}. Do enjoy your afternoon.` }[z] || `That will be all${a}. I wish you a splendid day.`;
    return z.replace(/Take an umbrella with you\.$/, 'Might I suggest an umbrella.').replace(/^You can continue watching /, 'Should you wish, you may continue watching ').replace(/^All is well in the house\.$/, 'All is in order in the house.').replace(/^There are (\S+) items on the shopping list\.$/, 'The shopping list currently holds $1 items.').replace(/, without delays\.$/, '. The roads are clear.');
  }
  const a = aan ? ', ' + aan : ''; if (x.s === 'begin') { const d = z.replace(/^.*?\. /, ''); return `${x.kop}${a}. ${d}`; }
  if (x.s === 'slot') return { 'Welterusten!': `Ik wens u een goede nachtrust${a}.`, 'Een fijne avond!': `Dat was alles${a}. Ik wens u een aangename avond.`, 'Een fijne middag!': `Dat was alles${a}. Ik wens u een aangename middag.` }[z] || `Dat was alles${a}. Ik wens u een voorspoedige dag.`;
  return z.replace(/^Het is (.*?gra(?:den|ad))\./, 'Buiten is het $1.').replace(/Neem een paraplu mee\.$/, 'Een paraplu lijkt mij verstandig.').replace(/^Je hebt /, 'U heeft ').replace(/^Je kunt /, 'Desgewenst kunt u ').replace(/^Alles staat uit\.$/, 'Alle apparaten staan uit.').replace(/^In huis is alles in orde\.$/, 'In huis is alles naar behoren.');
}
const stijl = (l) => { const o = tvOpt(); return o.stijl === 'butler' ? l.map((x) => ({ ...x, zeg: butler(x.zeg, x, (o.aan || '').trim()) })) : l; };
/* Spreekt de zinnen in met de gekozen stem. Lukt Home Assistant niet, dan neemt het toestel het over. */
async function spreek(l, o = tvOpt()) {
  if (!N || !N.zeg || !window.OfflineAudioContext) return null; let ruw = []; ui.stemfout = '';
  if (o.bron) {
    if (!ui.haspraak) { stemT = 0; await loadStem(); } const e = (ui.haspraak || []).find((x) => x.id === o.bron);
    if (e && N.zin) for (let i = 0; i < l.length; i++) try {
      const q = [['message', l[i]], ['language', e.taal], ...(o.stemh && e.v.some((v) => v[0] === o.stemh) ? [['tts_options', JSON.stringify({ voice: o.stemh })]] : [])].map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&'), r = await call('media_source/resolve_media', { media_content_id: `media-source://tts/${e.id}?${q}` });
      ruw[i] = await haalZin(/^https?:/.test(r.url) ? r.url : url + r.url); if (!ruw[i]) throw new Error('De spraakdienst gaf geen geluid terug');
    } catch (x) { ui.stemfout = x.message; ruw = []; break; } else ui.stemfout = 'De gekozen stem is niet gevonden in Home Assistant';
  }
  if (!ruw.some(Boolean)) { const id = String(zegN++); ruw = []; await new Promise((ok) => { const t = setTimeout(ok, 45000); zegW[id] = (i, g) => { if (i < 0) { clearTimeout(t); ok(); } else ruw[i] = g; }; N.zeg(id, JSON.stringify({ zinnen: l, stem: (o.taal === 'en' ? o.stemae : o.stema) || '', taal: o.taal === 'en' ? 'en-GB' : 'nl-NL', tempo: +o.tempo || 1, hoogte: +o.hoogte || 1 })); }); delete zegW[id]; }
  if (!ruw.some(Boolean)) return null; const ac = new OfflineAudioContext(1, 1, 48000), uit = [];
  for (let i = 0; i < l.length; i++) { try { const b = ruw[i] ? await ac.decodeAudioData(Uint8Array.from(atob(ruw[i]), (q) => q.charCodeAt(0)).buffer) : null; uit[i] = b && (await klankkleur(b, o.galm)); } catch { uit[i] = null; } } return uit.some(Boolean) ? uit : null;
}
/* Maakt de stem gelijkmatig van sterkte en, als je dat wilt, met een lichte galm alsof hij in de kamer staat. */
async function klankkleur(b, galm) {
  const n = b.length + (galm ? 14400 : 0), ac = new OfflineAudioContext(1, n, 48000), s = ac.createBufferSource(), f = (type, hz, g, q) => { const x = ac.createBiquadFilter(); x.type = type; x.frequency.value = hz; if (g != null) x.gain.value = g; if (q) x.Q.value = q; return x; }; s.buffer = b; let e = f('highpass', 70); s.connect(e);
  if (galm) { const w = f('lowshelf', 190, 2.5), p = f('peaking', 3200, 2.5, 0.9), k = ac.createDynamicsCompressor(); k.threshold.value = -22; k.ratio.value = 2.5; e.connect(w); w.connect(p); p.connect(k); const im = ac.createBuffer(1, 14400, 48000), d = im.getChannelData(0); let r = 7; for (let i = 480; i < d.length; i++) { r = (r * 16807) % 2147483647; d[i] = (r / 1073741823.5 - 1) * Math.pow(1 - i / d.length, 3); } const c = ac.createConvolver(), m = ac.createGain(); m.gain.value = 0.16; c.buffer = im; k.connect(c); c.connect(m); m.connect(ac.destination); e = k; }
  e.connect(ac.destination); s.start(); const u = await ac.startRendering(), d = u.getChannelData(0); let top = 0; for (const v of d) if (Math.abs(v) > top) top = Math.abs(v); if (top > 0.001) { const g = Math.min(6, 0.8 / top); for (let i = 0; i < d.length; i++) d[i] *= g; } return u;
}
/* Eén proefzin met de stem zoals hij nu staat ingesteld. */
let proefAc = null;
ACT.stemproef = async () => {
  if (ui.proef) return; ui.proef = true; render(); try { const o = tvOpt(), z = o.taal === 'en' ? (o.stijl === 'butler' ? butler('Good morning. It is five degrees outside. You have four appointments today, the first at half past nine.', { s: 'begin', kop: 'Good morning' }, (o.aan || '').trim()) : 'Good morning. It is five degrees outside. You have four appointments today, the first at half past nine.') : o.stijl === 'butler' ? `Goedemorgen${o.aan ? ', ' + o.aan : ''}. Buiten is het vijf graden. U heeft vandaag vier afspraken, de eerste om half tien.` : 'Goedemorgen. Het is vijf graden. Je hebt vandaag vier afspraken, de eerste om half tien.', g = await spreek([z], o); if (!g) throw new Error('Deze stem geeft geen geluid'); if (proefAc) proefAc.close(); const ac = (proefAc = new AudioContext()), s = ac.createBufferSource(); s.buffer = g[0]; s.connect(ac.destination); s.start(); if (ui.stemfout) toast(ui.stemfout + '. Je hoort de stem van dit toestel.'); } catch (e) { toast(e.message); } ui.proef = false; render();
};
function stemKaart() {
  const o = tvOpt(), op = (v, n, c) => `<option value="${esc(v)}" ${String(v) === String(c ?? '') ? 'selected' : ''}>${esc(n)}</option>`, fld = (t, h) => `<label class="field">${t}${h}</label>`, sel = (k, h) => `<select id="mo-${k}" data-mo="o:${k}">${h}</select>`, H = ui.haspraak || [], e = H.find((x) => x.id === o.bron);
  const A = [...(ui.stemmen || [])].filter((v) => !v.weg && (v.taal || 'nl') === (o.taal === 'en' ? 'en' : 'nl')).sort((a, b) => (b.land === 'GB') - (a.land === 'GB') || b.q - a.q || a.n.localeCompare(b.n)); const tl = {}, vn = (v) => { const s = { BE: 'Vlaamse stem', GB: 'Britse stem', US: 'Amerikaanse stem', AU: 'Australische stem', IN: 'Indiase stem' }[v.land] || 'Stem'; tl[s] = (tl[s] || 0) + 1; return s + ' ' + tl[s] + (v.net ? ', via internet' : ''); };
  return `<section class="card"><div class="sb"><h2>Stem</h2>${sw(o.stem, 'tvo', 'stem', 'Voorlezen')}</div>${!o.stem ? '' : `${fld('Taal van het overzicht', sel('taal', op('nl', 'Nederlands', o.taal || 'nl') + op('en', 'Engels', o.taal)))}${fld('Stem van', sel('bron', op('', 'Dit toestel', o.bron) + H.map((x) => op(x.id, x.n, o.bron)).join('') + (o.bron && !e ? op(o.bron, 'Niet gevonden: ' + o.bron, o.bron) : '')))}
${e ? (e.v.length ? fld('Welke stem', sel('stemh', op('', 'Standaard', o.stemh) + e.v.map(([v, n]) => op(v, n, o.stemh)).join(''))) : '') : (A.length ? fld('Welke stem', sel(o.taal === 'en' ? 'stemae' : 'stema', op('', 'Standaard', o.taal === 'en' ? o.stemae : o.stema) + A.map((v) => op(v.n, vn(v), o.taal === 'en' ? o.stemae : o.stema)).join(''))) : '') + `<div class="prset" style="grid-template-columns:repeat(2,minmax(0,1fr))">${fld('Tempo', sel('tempo', [[0.85, 'Rustig'], [0.93, 'Iets rustiger'], [1, 'Normaal'], [1.1, 'Vlot']].map(([v, n]) => op(v, n, o.tempo || 1)).join('')))}${fld('Klank', sel('hoogte', [[0.8, 'Diep'], [0.9, 'Lager'], [1, 'Normaal'], [1.1, 'Hoger']].map(([v, n]) => op(v, n, o.hoogte || 1)).join('')))}</div>`}
${fld('Manier van praten', sel('stijl', op('', 'Gewoon', o.stijl) + op('butler', 'Butler', o.stijl)))}${o.stijl === 'butler' ? fld('Spreekt je aan met', `<input id="mo-aan" data-mo="o:aan" maxlength="24" value="${esc(o.aan || '')}" placeholder="Bijvoorbeeld meneer, mevrouw of je naam" autocomplete="off">`) : ''}<div class="sb"><div><b style="font-weight:500">Ruimtelijk geluid</b><p class="mu">Een vollere stem met lichte galm</p></div>${sw(o.galm, 'tvo', 'galm', 'Ruimtelijk geluid')}</div><button class="pill" ${act('stemproef')} ${ui.proef ? 'disabled' : ''}>${ui.proef ? 'Stem ophalen' : 'Luister'}</button>
<p class="mu">${e ? 'De gesproken zinnen, ook over je agenda, gaan naar deze spraakdienst.' : 'Stemmen via internet klinken vaak beter, maar sturen de zinnen naar de maker van de spraak-app.'}</p>`}</section>`;
}
/* Alle zinnen op hun plek in één spoor, mono op 48 kHz. */
function spoor(tl, g, sec) { const p = new Float32Array(Math.ceil(sec * 48000)); tl.forEach((x, i) => { if (!g[i]) return; const d = g[i].getChannelData(0), v = Math.round((x.a + 0.45) * 48000); for (let k = 0; k < d.length && v + k < p.length; k++) p[v + k] = Math.max(-1, Math.min(1, p[v + k] + d[k])); }); return p; }

/* ---------- mp4 ---------- */
const beU = (...a) => { const b = new Uint8Array(a.length * 4), v = new DataView(b.buffer); a.forEach((x, i) => v.setUint32(i * 4, x >>> 0)); return b; };
const beL = (kop, l) => { const b = new Uint8Array((kop.length + l.length) * 4), v = new DataView(b.buffer); kop.forEach((x, i) => v.setUint32(i * 4, x >>> 0)); for (let i = 0; i < l.length; i++) v.setUint32((kop.length + i) * 4, l[i] >>> 0); return b; };
const plak = (l) => { const u = new Uint8Array(l.reduce((a, x) => a + x.length, 0)); let o = 0; for (const x of l) { u.set(x, o); o += x.length; } return u; };
const doos = (n, ...l) => { const d = plak(l); return plak([beU(d.length + 8), Uint8Array.from(n, (q) => q.charCodeAt(0)), d]); };
const h16 = (...a) => Uint8Array.from(a.flatMap((x) => [(x >> 8) & 255, x & 255]));
/* Eén mp4 met de inhoudsopgave vooraan, zodat de tv meteen kan beginnen. Stukken: {d: bytes, t: µs, k: sleutelbeeld}. */
function mp4(v, a, totaal, kopAlleen) {
  const M = [1, 0, 0, 0, 1, 0, 0, 0, 1].map((x, i) => (i === 8 ? 0x40000000 : x * 0x10000)), sec = Math.round(totaal * 1000), sporen = [], run = (l) => { const r = []; for (const x of l) if (r.length && r[r.length - 1][1] === x) r[r.length - 1][0]++; else r.push([1, x]); return r; };
  const spoorM = (id, q, vid) => {
    const T0 = vid ? 90000 : 48000, tt = q.l.map((x) => Math.round((x.t * T0) / 1e6)), du = tt.map((x, i) => Math.max(1, (i + 1 < tt.length ? tt[i + 1] : vid ? Math.round(totaal * T0) : x + (q.soort === 'opus' ? 960 : 1024)) - x)), som = du.reduce((x, y) => x + y, 0), groep = []; let g = null;
    q.l.forEach((x, i) => { const s = Math.floor(x.t / 1e6); if (!g || g.s !== s) groep.push((g = { s, l: [], z: 0 })); g.l.push(x.d); g.z += x.d.length; }); sporen.push(groep); groep.id = id;
    const st = run(du), sc = []; groep.forEach((x, i) => { if (!sc.length || sc[sc.length - 1][1] !== x.l.length) sc.push([i + 1, x.l.length, 1]); });
    const sd = vid ? doos('avc1', new Uint8Array(6), h16(1), new Uint8Array(16), h16(q.w, q.h), beU(0x480000, 0x480000, 0), h16(1), new Uint8Array(32), h16(24, 0xffff), doos('avcC', q.c))
      : q.soort === 'opus' ? doos('Opus', new Uint8Array(6), h16(1), new Uint8Array(8), h16(1, 16), new Uint8Array(4), beU(48000 << 16 >>> 0), doos('dOps', Uint8Array.from([0, 1, 1, 56]), beU(48000), new Uint8Array(3)))
      : doos('mp4a', new Uint8Array(6), h16(1), new Uint8Array(8), h16(1, 16), new Uint8Array(4), beU(48000 * 65536), doos('esds', new Uint8Array(4), Uint8Array.from([3, 23 + q.c.length, 0, 1, 0, 4, 15 + q.c.length, 0x40, 0x15, 0, 0, 0, 0, 1, 0xf4, 0, 0, 1, 0xf4, 0, 5, q.c.length, ...q.c, 6, 1, 2]).map((x, i) => x)));
    const co = new Uint8Array(8 + groep.length * 4), stbl = doos('stbl', doos('stsd', beU(0, 1), sd), doos('stts', beL([0, st.length], st.flat())), ...(vid ? [doos('stss', ((k) => beL([0, k.length], k))(q.l.flatMap((x, i) => (x.k ? [i + 1] : []))))] : []), doos('stsc', beL([0, sc.length], sc.flat())), doos('stsz', beL([0, 0, q.l.length], q.l.map((x) => x.d.length))), doos('stco', co));
    return doos('trak', doos('tkhd', beU(3, 0, 0, id, 0, sec, 0, 0), h16(0, 0, vid ? 0 : 0x100, 0), beU(...M), beU(vid ? q.w << 16 : 0, vid ? q.h << 16 : 0)),
      doos('mdia', doos('mdhd', beU(0, 0, 0, T0, som), h16(0x55c4, 0)), doos('hdlr', beU(0, 0), Uint8Array.from(vid ? 'vide' : 'soun', (x) => x.charCodeAt(0)), new Uint8Array(13)),
        doos('minf', vid ? doos('vmhd', beU(1, 0, 0)) : doos('smhd', beU(0, 0)), doos('dinf', doos('dref', beU(0, 1), doos('url ', beU(1)))), stbl)));
  };
  const maakMoov = () => { sporen.length = 0; return doos('moov', doos('mvhd', beU(0, 0, 0, 1000, sec, 0x10000), h16(0x100, 0), beU(0, 0), beU(...M), new Uint8Array(24), beU(3)), spoorM(1, v, true), ...(a ? [spoorM(2, a, false)] : [])); };
  const ftyp = doos('ftyp', Uint8Array.from('isom', (x) => x.charCodeAt(0)), beU(512), Uint8Array.from('isomiso2avc1mp41', (x) => x.charCodeAt(0))), moov = maakMoov(), alle = [], plekken = sporen.map((g) => g.map(() => 0));
  sporen.forEach((g, n) => g.forEach((x, i) => alle.push({ s: x.s, n, i, x }))); alle.sort((p, q) => p.s - q.s || p.n - q.n); let o = ftyp.length + moov.length + 8; const inh = []; for (const q of alle) { plekken[q.n][q.i] = o; o += q.x.z; if (!kopAlleen) inh.push(...q.x.l); }
  /* de plekken achteraf invullen in stco */
  const dv = new DataView(moov.buffer); let n = 0; for (let i = 0; i + 4 < moov.length && n < plekken.length; i++) if (moov[i] === 115 && moov[i + 1] === 116 && moov[i + 2] === 99 && moov[i + 3] === 111 && dv.getUint32(i - 4) === 16 + plekken[n].length * 4) { dv.setUint32(i + 8, plekken[n].length); plekken[n].forEach((p, k) => dv.setUint32(i + 12 + k * 4, p)); n++; }
  return plak([ftyp, moov, beU(o - ftyp.length - moov.length), Uint8Array.from('mdat', (x) => x.charCodeAt(0)), ...inh]);
}

/* ---------- omzetten ---------- */
let filmRun = 0;
const adem = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
async function zoekCodec(w, h) { for (const codec of w > 1300 ? ['avc1.640028', 'avc1.4d0028', 'avc1.42e028'] : ['avc1.64001f', 'avc1.4d001f', 'avc1.42e01f']) { const k = { codec, width: w, height: h, bitrate: (w > 1300 ? 6e6 : 3.5e6) * (isLus() ? 0.75 : 1), framerate: 30, avc: { format: 'avc' } }; try { if ((await VideoEncoder.isConfigSupported(k)).supported) return k; } catch { /* volgende */ } } return null; }
async function filmMaken(mk, tl, geluid, blijf, stand) {
  const run = ++filmRun, weg = () => { if (run !== filmRun) throw new Error('Gestopt'); }, totaal = mk.eind + blijf * 60;
  if (!window.VideoEncoder) throw new Error('geen-video');
  const beeld = async (w, h, proef) => {
    const k = await zoekCodec(w, h); if (!k) return null; const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d', { alpha: false }), l = []; let c = null, fout = null;
    const en = new VideoEncoder({ output: (q, m) => { const d = new Uint8Array(q.byteLength); q.copyTo(d); l.push({ d, t: q.timestamp, k: q.type === 'key' }); if (m && m.decoderConfig && m.decoderConfig.description && !c) { const s = m.decoderConfig.description; c = s.buffer ? new Uint8Array(s.buffer, s.byteOffset, s.byteLength).slice() : new Uint8Array(s).slice(); } }, error: (e) => { fout = e; } });
    en.configure(k); const kop = mk.lus ? mk.IN * 30 : 0, n1 = mk.lus ? kop + Math.round(mk.L * 30) : Math.ceil(Math.min(mk.stil, mk.eind) * 30), stil = n1 / 30, n2 = mk.lus ? 0 : Math.max(0, Math.floor(totaal - stil)), t0 = performance.now();
    try {
      for (let i = 0; i < n1 + n2; i++) {
        const t = i < n1 ? i / 30 : stil + (i - n1); mk.teken(cx, t); const f = new VideoFrame(cv, { timestamp: Math.round(t * 1e6), duration: i < n1 ? 33333 : 1e6 }); en.encode(f, { keyFrame: (mk.lus && i >= kop ? (i - kop) % 60 : i % 60) === 0 || (i >= n1 && (i - n1) % 5 === 0) }); f.close();
        for (let z = 0; en.encodeQueueSize > 6 && !fout; z++) { await (z < 50 ? adem() : nap(4)); if (z > 4000) throw new Error('Het omzetten loopt vast'); } if (i % 4 === 0) { await adem(); weg(); if (fout) throw fout; } if (i % 15 === 0) stand(i / (n1 + n2));
        if (proef && i === 45 && performance.now() - t0 > 3600) { en.close(); return 'traag'; }
      }
      await en.flush(); if (fout) throw fout; if (!c || !l.length) throw new Error('De tablet geeft geen bruikbaar beeld'); return { l, c, w, h };
    } finally { if (en.state !== 'closed') en.close(); }
  };
  let v = await beeld(1920, 1080, true).catch((e) => { if (e.message === 'Gestopt') throw e; return null; }); weg(); if (!v || v === 'traag') v = await beeld(1280, 720); if (!v) throw new Error('geen-video');
  if (mk.lus) { /* het deel na de opening herhalen: de gegevens gaan maar één keer naar de tv-server, de inhoudsopgave telt ze vaker */
    const kn = mk.IN * 30, kop = v.l.slice(0, kn), l = v.l.slice(kn), z = l.reduce((x, q) => x + q.d.length, 0); if (kop.length !== kn || !l.length || !l[0].k) throw new Error('Het omzetten ging niet goed'); const keer = Math.max(1, Math.min(Math.ceil((blijf * 60) / mk.L), Math.floor(1.9e9 / z))), al = [...kop];
    for (let i = 0; i < keer; i++) for (const q of l) al.push({ d: q.d, k: q.k, t: q.t + i * mk.L * 1e6 }); const tot = mk.IN + keer * mk.L; return { data: plak([mp4({ ...v, l: al }, null, tot, true), ...kop.map((q) => q.d)]), herhaal: plak(l.map((q) => q.d)), keer, totaal: tot };
  }
  let a = null; if (geluid && window.AudioEncoder) a = await klank(spoor(tl, geluid, totaal)).catch(() => null); weg(); return { v, a, data: mp4(v, a, totaal), totaal };
}
async function klank(p) {
  for (const [codec, soort] of [['mp4a.40.2', 'aac'], ['opus', 'opus']]) {
    const k = { codec, sampleRate: 48000, numberOfChannels: 1, bitrate: 96000 }; try { if (!(await AudioEncoder.isConfigSupported(k)).supported) continue; } catch { continue; }
    const l = []; let c = null, fout = null; const en = new AudioEncoder({ output: (q, m) => { const d = new Uint8Array(q.byteLength); q.copyTo(d); l.push({ d, t: q.timestamp }); const s = m && m.decoderConfig && m.decoderConfig.description; if (s && !c) c = s.buffer ? new Uint8Array(s.buffer, s.byteOffset, s.byteLength).slice() : new Uint8Array(s).slice(); }, error: (e) => { fout = e; } });
    try { en.configure(k); for (let i = 0; i < p.length; i += 48000) { const s = p.slice(i, i + 48000), f = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: s.length, numberOfChannels: 1, timestamp: Math.round((i / 48000) * 1e6), data: s }); en.encode(f); f.close(); while (en.encodeQueueSize > 8 && !fout) await adem(); } await en.flush(); if (fout) throw fout; if (l.length) { const t0 = l[0].t; l.forEach((x) => { x.t = Math.max(0, x.t - t0); }); return { l, soort, c: c || Uint8Array.from([0x11, 0x88]) }; } } catch { /* volgende */ } finally { if (en.state !== 'closed') en.close(); }
  }
  return null;
}
const naarB64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
function filmAdres(data, soort, lusdeel, keer, min) {
  const doe = (w, x) => { const r = N.film(w, x || ''); if (/^FOUT/.test(r)) throw new Error(r.slice(5)); return r; }; doe('begin'); for (const [w, x] of [['deel', data], ['lus', lusdeel || new Uint8Array(0)]]) for (let i = 0; i < x.length; i += 600000) doe(w, naarB64(x.subarray(i, i + 600000)));
  let huis = ''; try { huis = new URL(url).hostname; } catch { /* zoekt zelf */ } return doe('klaar', [soort, huis, keer || 0, Math.ceil(min || 25)].join('|'));
}

/* ---------- tonen ---------- */
const tvBezig = () => { const t = getTv(), d = tvDoel(), x = getXbox(); return (d && ['playing', 'buffering', 'paused'].includes(S[d].state)) || (x && playerOn(x) && t && playerOn(t)); };
const verser = async () => { await Promise.race([Promise.all([loadAgenda(true), loadPrices(), loadBase()]).catch(() => 0), nap(6000)]); };
/* Maakt het filmpje en zet het klaar voor de tv. */
async function filmKlaar(m, minuten, zet) {
  await verser(); const o = tvOpt(), l = stijl(verhaal(m)), g = !isLus() && o.stem ? await spreek(l.map((x) => x.zeg)) : null; zet({ stil: !isLus() && o.stem && !g }); const tl = tijdlijn(l, g), mk = await maker(tl, m, new Date()); let f, soort = 'video/mp4';
  try { f = await filmMaken(mk, tl, g, isLus() ? minuten : +o.blijf, (p) => zet({ p })); }
  catch (e) { if (e.message !== 'geen-video') throw e; /* oude tablet: dan een stilstaand beeld */ const cv = document.createElement('canvas'); cv.width = 1920; cv.height = 1080; mk.teken(cv.getContext('2d'), mk.stil); f = { data: new Uint8Array(await (await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.92))).arrayBuffer()), totaal: isLus() ? minuten * 60 : 20 + o.blijf * 60 }; soort = 'image/jpeg'; zet({ plaat: true }); }
  return { u: filmAdres(f.data, soort, f.herhaal, f.keer, f.totaal / 60), soort, duur: f.totaal };
}
async function naarTv(d, f, titel) {
  const voor = S[d].last_changed; await call('call_service', { domain: 'media_player', service: 'play_media', target: { entity_id: d }, service_data: { media_content_id: f.u, media_content_type: f.soort, extra: { title: titel, metadata: { metadataType: 0, title: titel } } } });
  if (f.soort !== 'video/mp4') return; let ok = false; for (let i = 0; i < 50 && !ok; i++) { ok = ['playing', 'buffering'].includes(S[d].state) && (S[d].last_changed !== voor || i > 6); if (!ok) await nap(500); } if (!ok) throw new Error('De tv heeft het filmpje gekregen, maar speelt het niet af');
}
/* Staat ons filmpje nog op de tv? Niet elke speler noemt het adres. */
const onsBeeld = (a) => S[a.d] && live(a.d) && String(at(a.d).media_content_id || a.u) === a.u;
async function toonTv(id, vanzelf) {
  const m = tvMom().find((x) => x.id === id) || momNu(), d = tvDoel(), t = getTv(), oud = ui.tvaan; if (ui.tvb && ui.tvb.stap !== 'klaar') return toast('Het overzicht wordt al gemaakt');
  if (!N || !N.film) return toast('Dit kan alleen in de Android-app'); if (!d) { ACT.tab('tvdag'); return toast('Kies eerst op welk scherm het moet komen'); }
  const was = oud ? oud.was : t && playerOn(t); if (vanzelf && (playerOn(t || '') || tvBezig())) return; if (!vanzelf && !oud && tvBezig() && !confirm('Er speelt al iets op je tv. Toch het overzicht tonen?')) return;
  const b = ui.tvb = { stap: 'maken', p: 0, id: m.id }, zet = (o) => { if (ui.tvb === b) { Object.assign(b, o); soon(); } }; render(); let wek = null;
  try {
    if (t && !playerOn(t)) wek = Promise.resolve(wakeTv(t)).catch(() => 0); const o = tvOpt(), f = await filmKlaar(m, +o.duur, zet); zet({ stap: 'sturen' }); if (wek) await wek; for (let i = 0; i < 45 && !live(d); i++) await nap(1000); if (!live(d)) throw new Error(name(d) + ' is niet bereikbaar. Staat de tv aan?');
    await naarTv(d, f, m.n); ui.tvaan = { id: m.id, d, t, was, u: f.u, tot: Date.now() + (isLus() ? o.duur * 60 : f.duur + 4) * 1000, vers: Date.now() + Math.min(1800, f.duur - 40) * 1000, lus: isLus(), spk: oud ? oud.spk : '', weg: 0 }; zet({ stap: 'klaar', fout: '', om: Date.now() }); toast(m.n + ' staat op ' + name(d));
    if (isLus() && o.mz && !ui.tvaan.spk) muziekAan(ui.tvaan, vanzelf);
  } catch (e) { zet({ stap: 'klaar', fout: e.message }); if (e.message !== 'Gestopt') toast(e.message); }
}
/* Klaar: tv terug zoals hij was en de muziek stil, als de app die zelf startte. */
function tvEinde(zelf) {
  const a = ui.tvaan; if (!a) return; ui.tvaan = null; if (N && N.film) N.film('stop', ''); if (zelf || onsBeeld(a)) { if (tvOpt().uit && a.t && !a.was && playerOn(a.t) && !(getXbox() && playerOn(getXbox()))) svc('media_player', 'turn_off', a.t); else if (onsBeeld(a) && can(a.d, 4096)) svc('media_player', 'media_stop', a.d); }
  if (a.spk && S[a.spk] && S[a.spk].state === 'playing') svc('media_player', 'media_pause', a.spk); render();
}
/* Elke paar tellen kijken: is de tijd om, is er iets anders op de tv gezet, of is het tijd voor verse gegevens? */
async function tvWacht() {
  const a = ui.tvaan; if (!a || !online || (ui.tvb && ui.tvb.stap !== 'klaar')) return; if (Date.now() > a.tot) return tvEinde(false);
  const weg = !onsBeeld(a) || ['off', 'idle', 'standby', 'unavailable'].includes(S[a.d].state); a.weg = weg ? a.weg + 1 : 0; if (a.weg > 4) { ui.tvaan = null; if (N && N.film) N.film('stop', ''); return render(); } /* iemand koos zelf iets anders: afblijven */
  const rest = (a.tot - Date.now()) / 6e4; if (!a.lus || weg || Date.now() < a.vers || rest < 2) return; const b = ui.tvb = { stap: 'maken', p: 0, id: a.id, vers: true }, zet = (o) => Object.assign(b, o);
  try { const f = await filmKlaar(tvMom().find((x) => x.id === a.id) || momNu(), rest, zet); if (ui.tvaan === a && onsBeeld(a)) { await naarTv(a.d, f, name(a.d)); a.u = f.u; } a.vers = Date.now() + Math.min(1800, f.duur - 40) * 1000; } catch (e) { console.warn('verversen', e.message); a.vers = Date.now() + 3e5; } b.stap = 'klaar'; render();
}
setInterval(tvWacht, 3000);
ACT.tvtoon = (id) => toonTv(id); ACT.tvstop = () => { filmRun++; }; ACT.tvweg = () => { tvEinde(true); toast('Overzicht gestopt'); };

/* ---------- muziek erbij ---------- */
const lijstLink = (t) => { const m = String(t).match(/(?:open\.spotify\.com\/(?:intl-\w+\/)?playlist\/|spotify:playlist:)(\w+)/); return m ? 'spotify:playlist:' + m[1] : ''; };
/* Zoekt de afspeellijst: eerst een link, dan je eigen lijsten, dan de zoekfunctie. */
async function zoekLijst(naam) {
  const link = lijstLink(naam); if (link) return [{ title: 'Afspeellijst via link', media_content_type: 'playlist', media_content_id: link, sub: '' }]; const w = flat(naam), eigen = (ui.lists || []).filter((x) => flat(x.title) === w); let l = []; try { l = (await musSearch(naam)).playlists || []; } catch (e) { if (!eigen.length) throw e; }
  const id = new Set(), al = [...eigen, ...l].filter((x) => x.media_content_id && !id.has(x.media_content_id) && id.add(x.media_content_id)); return al.sort((a, b) => (flat(b.title) === w) - (flat(a.title) === w)).slice(0, 6);
}
const mzSpk = () => { const o = tvOpt(); return maOn() ? (maList().includes(o.mzspk) && o.mzspk) || getSpot() : getSpot(); };
async function muziekAan(a, vanzelf) {
  const o = tvOpt(), i = mzSpk(); try {
    if (!i || !live(i)) throw new Error('De speaker is niet bereikbaar'); if (vanzelf && S[i].state === 'playing') return; const g = o.mzid ? { title: o.mzt, media_content_id: o.mzid, media_content_type: 'playlist' } : (await zoekLijst(o.mzn))[0]; if (!g) throw new Error(`Afspeellijst ${o.mzn} niet gevonden`);
    if (can(i, 32768)) await call('call_service', { domain: 'media_player', service: 'shuffle_set', target: { entity_id: i }, service_data: { shuffle: !!o.mzs } }).catch(() => 0);
    if (isMa(i)) { const u = maUri(g.media_content_id, 'playlist'); if (!u) throw new Error('Deze lijst werkt niet op deze speaker'); await call('call_service', { domain: 'music_assistant', service: 'play_media', service_data: u, target: { entity_id: i } }); } else await call('call_service', { domain: 'media_player', service: 'play_media', service_data: { media_content_type: 'playlist', media_content_id: g.media_content_id }, target: { entity_id: i } });
    if (ui.tvaan === a || ui.tvaan) ui.tvaan.spk = i; ui.mzfout = ''; if (!o.mzid && flat(g.title) !== flat(o.mzn)) toast(`${o.mzn} niet gevonden, nu speelt ${g.title}`);
  } catch (e) { ui.mzfout = e.message; toast('Muziek lukt niet: ' + e.message); } render();
}
ACT.mzzoek = async () => { const n = tvOpt().mzn; ui.mzl = null; ui.mzbezig = true; render(); try { ui.mzl = await zoekLijst(n); ui.mzfout = ''; } catch (e) { ui.mzl = []; ui.mzfout = e.message; } ui.mzbezig = false; render(); };
ACT.mzkies = (n) => { const g = (ui.mzl || [])[+n]; if (g) { setCfg('tvo', { ...tvOpt(), mzid: g.media_content_id, mzt: g.title }); render(); } };
function muziekKaart() {
  const o = tvOpt(), fld = (t, h) => `<label class="field">${t}${h}</label>`, l = ui.mzl;
  return `<section class="card"><div class="sb"><h2>Muziek</h2>${sw(o.mz, 'tvo', 'mz', 'Muziek erbij')}</div>${!o.mz ? '' : `${fld('Afspeellijst', `<input id="mo-mzn" data-mo="o:mzn" maxlength="200" value="${esc(o.mzn)}" placeholder="Naam of Spotify-link" autocomplete="off">`)}<div class="fill"><button class="pill" ${act('mzzoek')} ${ui.mzbezig ? 'disabled' : ''}>${ui.mzbezig ? 'Zoeken' : 'Zoek afspeellijst'}</button></div>${l ? (l.length ? `<div>${l.map((g, n) => `<button class="link" ${act('mzkies', n)}><span><b>${esc(g.title)}</b><span class="mu">${o.mzid === g.media_content_id ? 'Gekozen' : esc(g.sub || 'Playlist')}</span></span></button>`).join('')}</div>` : '<p class="mu">Niet gevonden. Open de lijst in Spotify, kies Delen en Link kopiëren, en plak de link hierboven.</p>') : o.mzid ? `<p class="mu">Gekozen: ${esc(o.mzt)}</p>` : ''}${ui.mzfout ? `<p class="mu">${esc(ui.mzfout)}</p>` : ''}
${maOn() ? fld('Speaker', `<select id="mo-mzspk" data-mo="o:mzspk"><option value="">Automatisch${mzSpk() ? ': ' + esc(name(mzSpk())) : ''}</option>${maList().map((i) => `<option value="${i}" ${o.mzspk === i ? 'selected' : ''}>${esc(name(i))}</option>`).join('')}</select>`) : ''}<div class="sb"><b style="font-weight:500">Willekeurige volgorde</b>${sw(o.mzs, 'tvo', 'mzs', 'Willekeurige volgorde')}</div>`}</section>`;
}

/* ---------- voorbeeld op dit scherm ---------- */
let kijkR = null;
async function kijkDag(id) {
  const m = tvMom().find((x) => x.id === id) || momNu(); ui.sheet = 'dagfilm'; ui.dagid = m.id; ui.dagklaar = false; render(); const r = (kijkR = { ac: null }); await verser(); const o = tvOpt(), l = stijl(verhaal(m)), g = !isLus() && o.stem ? await spreek(l.map((x) => x.zeg)) : null; if (kijkR !== r) return;
  const tl = tijdlijn(l, g), mk = await maker(tl, m, new Date()), cv = $('#dagcv'); if (kijkR !== r || !cv) return; const cx = cv.getContext('2d'), t0 = performance.now(); ui.dagklaar = true; render();
  if (g) { r.ac = new AudioContext(); const p = spoor(tl, g, mk.eind), b = r.ac.createBuffer(1, p.length, 48000), s = r.ac.createBufferSource(); b.copyToChannel(p, 0); s.buffer = b; s.connect(r.ac.destination); s.start(); }
  const stap = () => { if (kijkR !== r) return; if (ui.sheet !== 'dagfilm') return kijkUit(); const t = (performance.now() - t0) / 1000; mk.teken(cx, mk.lus ? t : Math.min(t, mk.eind + 60)); touched = Date.now(); if (t < (mk.lus ? 300 : mk.eind + 20)) requestAnimationFrame(stap); else closeSheet(); }; stap();
}
function kijkUit() { if (kijkR && kijkR.ac) kijkR.ac.close(); kijkR = null; }
setInterval(() => { if (kijkR && ui.sheet !== 'dagfilm') kijkUit(); }, 700);
SHEETS.dagfilm = () => `<canvas id="dagcv" width="1280" height="720"></canvas>${ui.dagklaar ? '' : '<p class="dagw">Overzicht wordt gemaakt</p>'}<button class="rnd dagx" aria-label="Sluiten" ${act('close')}>${svg(XI.close, 22)}</button>`;
ACT.tvkijk = (id) => { kijkDag(id).catch((e) => { closeSheet(); toast(e.message); }); };

/* ---------- instellingen ---------- */
const tvAanB = () => (ui.tvaan ? `<div class="banner soft"><span>${esc((tvMom().find((x) => x.id === ui.tvaan.id) || {}).n || 'Overzicht')} staat op ${esc(name(ui.tvaan.d))}, tot ${clock(new Date(ui.tvaan.tot))}</span><button class="pill" ${act('tvweg')}>Stop</button></div>` : '');
const tvStand = () => { const b = ui.tvb; if (!b) return tvAanB(); if (b.vers && b.stap === 'maken') return tvAanB(); if (b.stap === 'maken') return `<div class="banner soft"><span>Filmpje maken, ${Math.round(b.p * 100)}%</span><button class="pill" ${act('tvstop')}>Stop</button></div>`; if (b.stap === 'sturen') return '<div class="banner soft"><span>Naar de tv sturen</span></div>'; return b.fout && b.fout !== 'Gestopt' ? `<div class="banner"><span><b>Het lukte niet</b><br>${esc(b.fout)}</span></div>` : ui.stemfout ? `<div class="banner soft"><span>${esc(ui.stemfout)}. De stem van dit toestel is gebruikt.</span></div>` : b.stil ? `<div class="banner soft"><span>Dit toestel heeft geen ${enTaal() ? 'Engelse' : 'Nederlandse'} stem. Zet die aan bij de instellingen van Android, onder Tekst-naar-spraak.</span></div>` : tvAanB(); };
PAGES.tvdag = () => {
  if (online) loadStem();
  const l = tvDoelen(), d = tvDoel(), o = tvOpt(), nu = momNu(), fld = (t, h) => `<label class="field">${t}${h}</label>`, op = (v, n, c) => `<option value="${esc(v)}" ${String(v) === String(c) ? 'selected' : ''}>${esc(n)}</option>`, cur = tvMom().find((x) => x.id === ui.momid) || nu, vrij = Object.keys(TVBLK).filter((k) => !cur.blk.includes(k));
  return back('meer', 'Instellingen') + head('Overzicht op tv') + tvStand() + `<div class="grid g2 top"><div class="col"><section class="card"><h2>Momenten</h2><div class="fill">${tvMom().map((m) => pill(m.n, m.id === cur.id, 'momkies', m.id)).join('')}<button class="pill ghost" ${act('momnieuw')}>+ Moment</button></div>
${fld('Naam', `<input id="mo-n" data-mo="n" maxlength="24" value="${esc(cur.n)}" autocomplete="off">`)}<div class="prset" style="grid-template-columns:repeat(2,minmax(0,1fr))">${fld('Vanaf', `<input type="time" id="mo-v" data-mo="van" value="${esc(cur.van)}">`)}${fld('Kleur', `<select id="mo-k" data-mo="kl">${Object.entries(TVKL).map(([k, x]) => op(k, x.n, cur.kl)).join('')}</select>`)}</div>
<div class="field">Wat je ziet, in deze volgorde</div><div>${cur.blk.map((k, i) => `<div class="lamp"><b style="font-weight:500">${TVBLK[k] || k}</b><span style="display:flex;gap:8px"><button class="rnd" aria-label="${TVBLK[k]} omhoog" ${act('momop', i)} ${i ? '' : 'disabled'}>${svg(XI.up, 20)}</button><button class="rnd" aria-label="${TVBLK[k]} weghalen" ${act('momuit', k)}>${svg(XI.close, 18)}</button></span></div>`).join('')}</div>${vrij.length ? `<div class="fill">${vrij.map((k) => `<button class="pill ghost" ${act('momin', k)}>+ ${TVBLK[k]}</button>`).join('')}</div>` : ''}
<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="pill main" ${act('tvtoon', cur.id)} ${ui.tvb && ui.tvb.stap !== 'klaar' ? 'disabled' : ''}>Toon op tv</button><button class="pill" ${act('tvkijk', cur.id)}>Bekijk hier</button>${MOM0.some((x) => x.id === cur.id) ? '' : `<button class="pill ghost" ${act('momweg', cur.id)}>Verwijder</button>`}</div><p class="mu">Onderdelen zonder gegevens slaat het filmpje over.</p></section></div>
<div class="col"><section class="card"><h2>Tv</h2>${l.length ? fld('Scherm', `<select id="mo-d" data-c="cfg" data-v="tvdoel">${op('', 'Automatisch' + (d ? ': ' + name(d) : ''), cfg.tvdoel || '')}${l.map((i) => op(i, name(i) + (plat(i) === 'cast' ? ' (Google Cast)' : ' (DLNA)'), cfg.tvdoel)).join('')}</select>`) : '<p class="mu">Home Assistant kent nog geen scherm waar dit naartoe kan. Zet je tv aan en voeg in Home Assistant bij Instellingen, Apparaten en diensten Google Cast toe. Staat je tv daar niet bij, voeg dan DLNA Digital Media Renderer toe.</p>'}
${fld('Vorm', `<select id="mo-vorm" data-mo="o:vorm">${op('lus', 'Alles in één scherm, doorlopend', o.vorm)}${op('los', 'Eén onderwerp per keer, met stem', o.vorm)}</select>`)}${isLus() ? fld('Taal', `<select id="mo-taal" data-mo="o:taal">${op('nl', 'Nederlands', o.taal || 'nl')}${op('en', 'Engels', o.taal)}</select>`) : ''}
${isLus() ? fld('Hoe lang', `<select id="mo-duur" data-mo="o:duur">${[[15, '15 minuten'], [30, 'Half uur'], [60, '1 uur'], [120, '2 uur'], [240, '4 uur']].map(([v, n]) => op(v, n, o.duur)).join('')}</select>`) : fld('Overzicht blijft daarna staan', `<select id="mo-b" data-mo="blijf">${[[0, 'Niet'], [1, '1 minuut'], [3, '3 minuten'], [5, '5 minuten'], [10, '10 minuten']].map(([v, n]) => op(v, n, o.blijf)).join('')}</select>`)}
<div class="sb"><div><b style="font-weight:500">Tv daarna uit</b><p class="mu">Alleen als de app hem zelf aanzette</p></div>${sw(o.uit, 'tvo', 'uit', 'Tv daarna uit')}</div><div class="sb"><div><b style="font-weight:500">Tonen bij Goedemorgen</b><p class="mu">Als je in de app op Goedemorgen tikt en de tv uit staat</p></div>${sw(o.ochtend, 'tvo', 'ochtend', 'Tonen bij Goedemorgen')}</div></section>
${isLus() ? muziekKaart() : stemKaart()}<section class="card"><h2>Goed om te weten</h2><p class="mu">Dit toestel maakt het filmpje en geeft het zelf aan de tv. Laat de app open zolang het op de tv staat en gebruik dezelfde wifi als je tv.${isLus() ? ' Elk half uur komen er verse gegevens in.' : ''} Je afspraken staan leesbaar in beeld voor iedereen in de kamer.</p></section></div></div>`;
};
UP.tvdag = 'meer';
const momCur = () => tvMom().find((x) => x.id === ui.momid) || momNu();
ACT.momkies = (id) => { ui.momid = id; render(); }; ACT.momop = (i) => { const m = momCur(), l = [...m.blk]; i = +i; [l[i - 1], l[i]] = [l[i], l[i - 1]]; ui.momid = m.id; putMom(m.id, { blk: l }); };
ACT.momuit = (k) => { const m = momCur(); ui.momid = m.id; putMom(m.id, { blk: m.blk.filter((x) => x !== k) }); }; ACT.momin = (k) => { const m = momCur(); ui.momid = m.id; putMom(m.id, { blk: [...m.blk, k] }); };
ACT.momnieuw = () => { const n = (prompt('Hoe heet je moment?', 'Weekend') || '').trim().slice(0, 24); if (!n) return; const id = 'm' + Date.now().toString(36); setCfg('mom', [...tvMom(), { id, n, van: clock(new Date()), kl: 'blauw', blk: ['weer', 'agenda'] }]); ui.momid = id; render(); };
ACT.momweg = (id) => { if (confirm('Dit moment verwijderen?')) { setCfg('mom', tvMom().filter((x) => x.id !== id)); ui.momid = ''; render(); } };
ACT.tvo = (k) => { setCfg('tvo', { ...tvOpt(), [k]: !tvOpt()[k] }); render(); };
document.addEventListener('change', (e) => { const k = e.target.dataset && e.target.dataset.mo; if (!k) return; const v = e.target.value.trim(); e.target.blur(); if (k.startsWith('o:')) { const q = k.slice(2); setCfg('tvo', { ...tvOpt(), [q]: ['tempo', 'hoogte', 'duur'].includes(q) ? +v : v, ...(q === 'mzn' ? { mzid: '', mzt: '' } : {}), ...(q === 'bron' ? { stemh: '' } : {}) }); if (q === 'taal') { stemT = 0; ui.haspraak = null; } if (q === 'mzn') ACT.mzzoek(); return render(); } if (k === 'blijf') { setCfg('tvo', { ...tvOpt(), blijf: +v }); return render(); } if (!v) return render(); const m = momCur(); ui.momid = m.id; putMom(m.id, { [k]: v }); });
/* Goedemorgen kan het overzicht meenemen als de tv uit staat. */
const morgenBase = RUN.Goedemorgen;
RUN.Goedemorgen = async () => { if (tvOpt().ochtend && tvDoel()) toonTv('ochtend', true); return morgenBase(); };
function sayDag(t) { if (!/\b(overzicht|dagoverzicht|mijn dag|dag)\b/.test(t) || !/\b(tv|televisie|teevee)\b/.test(t)) return null; if (!tvDoel()) return 'Kies eerst een scherm bij Instellingen, Overzicht op tv'; setTimeout(() => { closeSheet(); toonTv(momNu().id); }, 700); return 'Ik zet het overzicht op je tv'; }
