'use strict';
/* Zuinig met de accu: rustiger bijwerken, gedimd rustscherm en daarna het scherm echt uit. */
let accu = null, schermUit = false, accuR = load('accuR', []);
const zOpt = () => cfg.zuinig || 'auto', uitMin = () => (cfg.uitna == null || cfg.uitna === '' ? 5 : +cfg.uitna);
/* Iets bezig wat het scherm of de verbinding nodig heeft? Dan blijft het scherm aan. */
const bezigNu = () => !!(timers.length || ui.tvaan || (ui.tvb && ui.tvb.stap !== 'klaar') || (ui.kop && ui.kop.step === 'zet') || (ui.spoel && ui.spoel.step === 'bezig') || ui.sheet || ui.updating);
const tellSch = () => { if (N && N.zuinig) N.zuinig(zn, !!schermUit, !!cfg.opslot); };
function accuKijk() {
  const eerst = accu && accu.p + '|' + accu.laadt;
  if (N && N.accu) { try { accu = JSON.parse(N.accu()); } catch { accu = null; } if (accu && !(accu.p >= 0)) accu = null; }
  const was = zn; zn = !!N && (zOpt() === 'aan' || (zOpt() === 'auto' && !!accu && !accu.laadt));
  if (accu) { /* bijhouden hoe snel hij leegloopt sinds hij van de lader is */
    const l = accuR[accuR.length - 1]; if (accu.laadt) { if (accuR.length) save('accuR', accuR = []); } else if (!l || l.p !== accu.p) { accuR = [...(l && accu.p > l.p ? [] : accuR), { t: Date.now(), p: accu.p }].slice(-101); save('accuR', accuR); }
  }
  if (was !== zn) { tellSch(); if (resting) restDraw(); if (ui.tab === 'meer') render(); }
  if (eerst !== (accu && accu.p + '|' + accu.laadt) && ui.tab === 'thuis') soon();
}
/* Procent per uur, pas na een half uur en een paar procent: eerder zegt het niets. */
function accuTempo() { if (accuR.length < 3) return 0; const a = accuR[1], b = accuR[accuR.length - 1], u = (b.t - a.t) / 36e5; return u < 0.5 ? 0 : (a.p - b.p) / u; }
function zetScherm(uit) { if (schermUit === uit) return; schermUit = uit; tellSch(); }
setInterval(() => {
  accuKijk(); const m = uitMin(); if (!cfg.awake || !resting || !zn || !m || document.hidden) { if (schermUit && !document.hidden) zetScherm(false); return; }
  if (bezigNu()) { restT = Date.now(); return zetScherm(false); } if (Date.now() - restT > m * 60000) zetScherm(true);
}, 5000);
/* Scherm weer aan: meteen de app, niet eerst de klok. */
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (schermUit) { zetScherm(false); restOff(); } touched = Date.now(); accuKijk(); });
/* Batterij in de kop van het thuisscherm. Alleen op de tablet: op een telefoon is er geen plek naast de knoppen. */
const kopKan = () => innerWidth >= 600, kopAan = () => kopKan() && cfg.accukop !== false;
function accuKop() {
  if (!accu || !kopAan()) return ''; const { p, laadt } = accu, leeg = p <= 20 && !laadt;
  return `<button class="accu ${leeg ? 'leeg' : ''}" aria-label="Batterij ${p}%${laadt ? ', aan de lader' : ''}" ${act('accunaar')}><svg viewBox="0 0 30 16" width="30" height="16" aria-hidden="true"><rect x="1" y="1" width="25" height="14" rx="4" fill="none" stroke="currentColor" stroke-width="1.6" opacity=".55"/><rect x="28" y="5.5" width="2" height="5" rx="1" fill="currentColor" opacity=".55"/><rect class="vul" x="3.5" y="3.5" width="${(20 * Math.max(5, p) / 100).toFixed(1)}" height="9" rx="2"/>${laadt ? '<path class="flits" d="M15 1.5L8.8 9h4L11.6 14.5 18 7h-4z"/>' : ''}</svg><span>${p}%</span></button>`;
}
ACT.accunaar = () => { ACT.tab('meer'); setTimeout(() => { const e = $('#c-zuinig'); if (e) e.closest('section').scrollIntoView({ block: 'start' }); }, 60); };
ACT.accukop = () => { setCfg('accukop', cfg.accukop === false); render(); };
function accuKaart(fld) {
  if (!N || !N.accu) return ''; const t = accuTempo(), o = (l, c) => l.map(([v, n]) => `<option value="${v}" ${String(v) === String(c) ? 'selected' : ''}>${n}</option>`).join('');
  return `<section class="card"><div><h2>Accu</h2><p class="mu">${accu ? `${accu.p}%, ${accu.laadt ? 'aan de lader' : 'op accu'}` : 'Onbekend'}${t > 0 ? `. Gebruikt ongeveer ${nl(t, 1)}% per uur` : ''}</p></div>${fld('Zuinig met de accu', `<select id="c-zuinig" data-c="cfg" data-v="zuinig">${o([['auto', 'Automatisch, zonder lader'], ['aan', 'Altijd'], ['uit', 'Nooit']], zOpt())}</select>`)}
${zOpt() === 'uit' ? '' : `${cfg.awake ? fld('Scherm helemaal uit', `<select id="c-uitna" data-c="cfg" data-v="uitna">${o([[1, '1 minuut na het rustscherm'], [5, '5 minuten na het rustscherm'], [15, '15 minuten na het rustscherm'], [30, '30 minuten na het rustscherm'], [0, 'Nooit']], uitMin())}</select>`) : ''}<p class="mu">Het rustscherm komt dan al na een minuut, gedimd en zonder camera.${cfg.awake && uitMin() ? ' Staat het scherm helemaal uit, dan zie je de deurbel en andere meldingen van de app niet.' : ''}</p>${cfg.awake && uitMin() && !restMin() ? '<p class="mu">Het scherm gaat alleen uit als je bij Scherm ook het rustscherm gebruikt.</p>' : ''}`}
${kopKan() ? `<div class="sb"><b style="font-weight:500">Batterij op het thuisscherm</b>${sw(kopAan(), 'accukop', '', 'Batterij op het thuisscherm')}</div>` : ''}
<div class="sb"><div><b style="font-weight:500">Boven het vergrendelscherm</b><p class="mu">Scherm aan en je ziet meteen deze app. Iedereen bij de tablet kan hem dan bedienen.</p></div>${sw(cfg.opslot, 'opslot', '', 'Boven het vergrendelscherm')}</div></section>`;
}
ACT.opslot = () => { setCfg('opslot', !cfg.opslot); tellSch(); render(); };
accuKijk(); tellSch();
