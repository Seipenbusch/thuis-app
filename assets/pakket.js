'use strict';
/* Pakketten van PostNL, DHL, DPD en andere bezorgers, via hun koppelingen in Home Assistant. Die gebruiken allemaal dezelfde opbouw. */
const pakSens = (re) => Object.keys(S).filter((i) => dom(i) === 'sensor' && Array.isArray(at(i).parcels) && re.test(uid(i)) && !(E[i] && E[i].disabled_by));
const pakIn = () => pakSens(/(^|_)incoming(_parcels)?$/), pakKlaar = () => pakSens(/(^|_)delivered(_parcels)?$/).filter((i) => !/outgoing/.test(uid(i)));
/* Hetzelfde pakket kan via twee koppelingen binnenkomen. */
const pakUniek = (l) => { const g = new Set(); return l.filter((p) => p && p.barcode && !g.has(p.barcode) && g.add(p.barcode)); };
const pakD = (v) => { const d = v ? new Date(v) : null; return d && !isNaN(d) ? d : null; };
const pakVan = (p) => plain(p.contents || p.sender || '') || 'Pakket', pakVandaag = (p) => { const d = pakD(p.planned_from) || pakD(p.planned_to); return p.status === 'out_for_delivery' || !!(d && sameDay(d, new Date())); };
function pakketten() {
  const r = (p) => (pakVandaag(p) && p.status !== 'at_pickup_point' ? 0 : p.status === 'at_pickup_point' ? 1 : p.planned_from ? 2 : p.status === 'registered' ? 4 : 3);
  return pakUniek(pakIn().flatMap((i) => at(i).parcels)).filter((p) => !p.delivered && p.status !== 'delivered').sort((a, b) => r(a) - r(b) || (+pakD(a.planned_from) || 9e15) - (+pakD(b.planned_from) || 9e15));
}
const bezorgd = (uur) => pakUniek(pakKlaar().flatMap((i) => at(i).parcels)).filter((p) => { const d = pakD(p.delivered_at); return d && Date.now() - d < uur * 36e5; }).sort((a, b) => new Date(b.delivered_at) - new Date(a.delivered_at));
/* Dag en tijdvak. Een tijdvak van bijna een hele dag zegt niets, dan alleen de dag. */
function pakWanneer(p, en) {
  const a = pakD(p.planned_from), b = pakD(p.planned_to), d = a || b; if (p.status === 'at_pickup_point' || !d) return ''; const n = new Date(), t = (x, y) => (en ? y : x), dag = sameDay(d, n) ? t('Vandaag', 'Today') : sameDay(d, day0(-1)) ? t('Morgen', 'Tomorrow') : d.toLocaleDateString(en ? 'en-GB' : 'nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });
  const vak = a && b && sameDay(a, b) && b - a > 0 && b - a <= 6 * 36e5; return dag.charAt(0).toUpperCase() + dag.slice(1) + (vak ? `${t(' tussen ', ' between ')}${clock(a)}${t(' en ', ' and ')}${clock(b)}` : '');
}
const PAKST = { registered: 'Aangemeld, nog niet bij de bezorger', in_transit: 'Onderweg', out_for_delivery: 'Bij de bezorger', at_pickup_point: 'Ligt klaar', returning: 'Gaat terug naar de afzender', problem: 'Vertraging of een probleem' };
const pakStand = (p) => (p.status === 'at_pickup_point' && p.pickup_point ? 'Ligt klaar bij ' + p.pickup_point : PAKST[p.status] || 'Onderweg');
const pakRij = (p, big) => `<div class="pak" data-k="pak-${esc(p.barcode)}"><i class="${pakVandaag(p) ? 'nu' : p.status === 'at_pickup_point' ? 'klaar' : ''}"></i><div class="cut"><b>${esc(pakVan(p))}</b><span class="mu">${esc(big ? pakWanneer(p) || pakStand(p) : pakWanneer(p).replace(/ tussen (.*) en /, ' $1 – ') || pakStand(p))}</span>${big ? `<span class="mu">${esc([pakWanneer(p) ? pakStand(p) : '', p.carrier, p.receiver ? 'voor ' + p.receiver : ''].filter(Boolean).join(', '))}</span><span class="mu">${esc(p.barcode)}</span>` : ''}</div>${big ? '' : `<span class="mu">${esc(p.carrier || '')}</span>`}</div>`;
function pakTile(w, h) {
  const aan = pakIn().length, l = aan ? pakketten() : []; return `<button class="card" style="gap:6px;text-align:left" ${act('tab', 'pakket')}><h2>Pakketten</h2>${l.length ? `<div style="width:100%">${l.slice(0, Math.max(1, Math.floor((h - 58) / 56))).map((p) => pakRij(p)).join('')}</div>` : `<span class="mu">${aan ? 'Er is niets onderweg' : 'Tik om PostNL, DHL of een andere bezorger te koppelen'}</span>`}</button>`;
}
PAGES.pakket = () => {
  const aan = pakIn(), l = pakketten(), k = bezorgd(72), stuk = aan.filter((i) => !live(i));
  return back('thuis', 'Thuis') + head('Pakketten') + (aan.length ? `<section class="card" style="gap:0;padding-block:10px">${l.length ? l.map((p) => pakRij(p, true)).join('') : '<p class="mu" style="padding:8px 0">Er is niets onderweg.</p>'}</section>` + (stuk.length ? '<p class="mu">Een van de bezorgers geeft nu niets door. Kijk in Home Assistant of je opnieuw moet inloggen.</p>' : '')
    + (k.length ? `<section class="card" style="gap:0;padding-block:12px"><h2 style="padding-bottom:4px">Bezorgd</h2>${k.map((p) => `<div class="pak"><i></i><div class="cut"><b>${esc(pakVan(p))}</b><span class="mu">${esc(new Date(p.delivered_at).toLocaleString('nl-NL', { weekday: 'long', hour: '2-digit', minute: '2-digit' }))}</span></div><span class="mu">${esc(p.carrier || '')}</span></div>`).join('')}</section>` : '')
    + '<p class="mu">Nog een bezorger toevoegen doe je in Home Assistant.</p>'
    : `<section class="card"><h2>Bezorgers koppelen</h2><p>Dit gaat via gratis koppelingen van andere makers in Home Assistant.</p><ol class="stap"><li>Open Home Assistant en ga naar Instellingen, Marketplace. Die zit erin vanaf versie 2026.11. Op een oudere versie heet dit HACS en installeer je dat eerst.</li><li>Zoek PostNL en installeer de koppeling van ha-parcel-integrations. Doe hetzelfde voor DHL NL en DPD, als je die gebruikt.</li><li>Start Home Assistant opnieuw op.</li><li>Ga naar Instellingen, Apparaten en diensten, Integratie toevoegen. Kies de bezorger en log in met je eigen account.</li></ol><p class="mu">Daarna verschijnen je pakketten hier vanzelf.</p></section>`);
};
/* Op het thuisscherm: komt er vandaag iets, of is er net iets bezorgd? Wegtikken geldt tot er iets verandert. */
const pakSleutel = (p, s) => p.barcode + s;
function pakMeld() {
  if (ui.tab !== 'thuis') return ''; const weg = load('pakweg', []), l = [...pakketten().filter(pakVandaag).filter((p) => p.status !== 'at_pickup_point').map((p) => [pakSleutel(p, 'v'), p, pakWanneer(p) || 'Vandaag']), ...bezorgd(3).map((p) => [pakSleutel(p, 'b'), p, 'Bezorgd om ' + clock(new Date(p.delivered_at))])].filter(([k]) => !weg.includes(k)); if (!l.length) return '';
  return `<div class="banner soft" data-k="pakmeld"><button style="text-align:left;flex:1" ${act('tab', 'pakket')}>${l.slice(0, 3).map(([, p, t]) => `<b>${esc(pakVan(p))}</b>${p.carrier ? ' via ' + esc(p.carrier) : ''}. ${esc(t)}`).join('<br>')}${l.length > 3 ? '<br>En nog ' + (l.length - 3) : ''}</button><button class="pill" ${act('pakweg', l.map(([k]) => k).join('|'))}>Oké</button></div>`;
}
ACT.pakweg = (v) => { save('pakweg', [...load('pakweg', []), ...v.split('|')].slice(-60)); render(); };
/* Deze koppelingen maken ook een agenda. Die hoort niet tussen je eigen afspraken. */
const pakAgenda = (i) => { const c = E[i] && E[i].config_entry_id; return !!c && Object.keys(S).some((q) => E[q] && E[q].config_entry_id === c && /(^|_)incoming(_parcels)?$/.test(uid(q))); };
function zegPak() {
  if (!pakIn().length) { setTimeout(() => { closeSheet(); ACT.tab('pakket'); }, 700); return 'Er is nog geen bezorger gekoppeld'; } const l = pakketten(), n = l.filter(pakVandaag).filter((p) => p.status !== 'at_pickup_point'), k = l.filter((p) => p.status === 'at_pickup_point');
  setTimeout(() => { closeSheet(); ACT.tab('pakket'); }, 1500); return n.length ? `${pakWanneer(n[0]) || 'Vandaag'} komt ${pakVan(n[0])}${n.length > 1 ? ', en nog ' + (n.length - 1) : ''}` : k.length ? `${pakVan(k[0])} ligt klaar${k[0].pickup_point ? ' bij ' + k[0].pickup_point : ''}` : l.length ? `Vandaag niets, wel ${l.length === 1 ? 'één pakket' : l.length + ' pakketten'} onderweg` : 'Er is niets onderweg';
}

/* ---------- adres zoeken voor de reistijd ---------- */
/* Waze in Home Assistant raadt zelf bij een adres en mist er veel. Met een punt op de kaart gaat het altijd goed. */
function geohash(h) { const A = '0123456789bcdefghjkmnpqrstuvwxyz', r = [[-90, 90], [-180, 180]]; let e = 1; for (const c of h) { const n = A.indexOf(c); if (n < 0) return null; for (let b = 4; b >= 0; b--) { const q = r[e], m = (q[0] + q[1]) / 2; q[n >> b & 1 ? 0 : 1] = m; e ^= 1; } } return r.map((q) => (q[0] + q[1]) / 2); }
const punt = (a, b) => (Math.abs(a) <= 90 && Math.abs(b) <= 180 ? Number(a).toFixed(6) + ',' + Number(b).toFixed(6) : '');
function plekUitTekst(t) {
  const h = t.match(/waze\.com\/ul\/h([0-9b-hjkmnp-z]{7,12})(?![0-9a-z])/i); if (h) { const g = geohash(h[1].toLowerCase()); return g ? punt(g[0], g[1]) : ''; }
  const m = t.match(/(-?\d{1,2}\.\d{3,})\s*(?:,|%2C)\s*(-?\d{1,3}\.\d{3,})/i); return m ? punt(+m[1], +m[2]) : '';
}
async function zoekPlek(t) {
  const u = plekUitTekst(t); if (u) return [{ n: 'Plek uit je link', p: u }]; if (!N || !N.web) return []; const q = encodeURIComponent(t.slice(0, 120)).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase()), J = async (a) => { const r = await web(a, '', ''); if (r.c !== 200) throw new Error('Zoeken lukt nu niet'); return JSON.parse(r.t); };
  const [a, b] = await Promise.allSettled([J('https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?rows=4&q=' + q), J('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=nl&q=' + q)]); if (a.status === 'rejected' && b.status === 'rejected') throw new Error('Adressen zoeken lukt nu niet. Is er internet?');
  const l = []; for (const d of (a.value && a.value.response && a.value.response.docs) || []) { const m = String(d.centroide_ll).match(/POINT\s*\((-?[\d.]+) (-?[\d.]+)\)/); if (m && /^(adres|weg|postcode|woonplaats)$/.test(d.type)) l.push({ n: d.weergavenaam, p: punt(+m[2], +m[1]), s: /\d/.test(t) && d.type !== 'adres' ? 2 : 0 }); }
  for (const d of Array.isArray(b.value) ? b.value : []) { const bedrijf = d.name && !/^(place|highway|boundary)$/.test(d.category || ''); l.push({ n: String(d.display_name).split(', ').slice(0, 5).join(', '), p: punt(+d.lat, +d.lon), s: bedrijf && !/\d/.test(t) ? -1 : 1 }); }
  const ver = (x, y) => { const [c, d] = x.p.split(','), [e, f] = y.p.split(','); return Math.abs(c - e) < 0.0006 && Math.abs(d - f) < 0.0009; }; return l.filter((x) => x.p).sort((x, y) => x.s - y.s).filter((x, i, z) => !z.slice(0, i).some((y) => ver(x, y))).slice(0, 6);
}
async function maakReis(n, doel) {
  const j = (r) => (typeof r === 'string' ? JSON.parse(r) : r), f = j(await rest('POST', '/api/config/config_entries/flow', { handler: 'waze_travel_time' })), r = j(await rest('POST', '/api/config/config_entries/flow/' + f.flow_id, { name: n, origin: 'zone.home', destination: doel, region: 'eu' }));
  if (r.type !== 'create_entry') { rest('DELETE', '/api/config/config_entries/flow/' + f.flow_id).catch(() => 0); throw new Error(/^-?\d+\.\d+,/.test(doel) ? 'Waze geeft nu geen route naar deze plek. Probeer het zo nog eens.' : 'Dit adres is niet gevonden. Plak een link uit Waze, via Delen.'); } ui.reisin = ui.reisl = null; if ($('#r-n')) $('#r-n').value = $('#r-a').value = ''; toast(n + ' is toegevoegd');
}
ACT.reiskies = async (i) => { const q = (ui.reisl || [])[+i], n = ui.reisin && ui.reisin[0]; if (!q || !n || ui.tripping) return; ui.tripping = true; render(); try { await maakReis(n, q.p); } catch (e) { toast(e.message); } ui.tripping = false; render(); };
const reisKeuze = () => (ui.reisl && ui.reisl.length ? `<div data-k="reisl"><b style="font-weight:500">Welke is het?</b>${ui.reisl.map((q, i) => `<button class="link" ${act('reiskies', i)} ${ui.tripping ? 'disabled' : ''}><span>${esc(q.n)}</span></button>`).join('')}<p class="mu">Zoeken via PDOK en © OpenStreetMap</p></div>` : '');
