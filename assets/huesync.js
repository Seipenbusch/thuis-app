'use strict';
/* Hue Sync op de Samsung-tv. De Hue Bridge meldt of er wordt meegekleurd; starten en stoppen gaat met scènes uit SmartThings, want de tv-app heeft zelf geen knop voor buiten. */
const HSAPP = 'kupCeIdDkX.HueSync';
const hsIds = () => Object.keys(S).filter((i) => dom(i) === 'binary_sensor' && plat(i) === 'hue' && at(i).device_class === 'running');
const hsAan = () => hsIds().some(on);
const hsScene = (uit) => Object.keys(S).find((i) => dom(i) === 'scene' && plat(i) === 'smartthings' && /hue ?sync/.test(flat(name(i))) && uit === /\b(uit|stop|stoppen|off)\b/.test(name(i).toLowerCase())) || '';
let hsT = null;
function hsKaart(t) {
  if (!hsIds().length && !hsScene(false)) return ''; const a = hsAan(), o = playerOn(t), weet = hsIds().some(live), aan = hsScene(false), uit = hsScene(true); if (!o && !a) return '';
  const zin = ui.hsw ? (ui.hsw === 'aan' ? 'Starten' : 'Stoppen') : ui.hsf ? 'Starten lukte niet. Open Hue Sync op de tv en start het daar.' : a ? 'Je lampen kleuren mee met het beeld' : weet ? 'Uit' : 'Stand niet bekend';
  const kn = [...(!a && aan ? [`<button class="pill ${ui.hsf ? '' : 'main'}" ${act('hs', 'aan')} ${ui.hsw ? 'disabled' : ''}>Start</button>`] : []), ...((a || !weet) && uit ? [`<button class="pill" ${act('hs', 'uit')} ${ui.hsw ? 'disabled' : ''}>Stop</button>`] : []), ...((!a && (!aan || ui.hsf)) || (a && !uit) ? [`<button class="pill" ${act('hsopen')}>Open op de tv</button>`] : [])];
  return `<section class="card"><div><h2>Hue Sync</h2><p class="mu" role="status">${zin}</p></div><div class="fill">${kn.join('')}</div>${!aan || !uit ? `<button class="pill ghost" ${act('sheet', 'hs')}>Starten en stoppen vanuit de app</button>` : ''}</section>`;
}
SHEETS.hs = () => top2('Hue Sync') + `<p>Samsung laat alleen SmartThings Hue Sync bedienen. Met twee scènes daar krijg je hier een start- en stopknop.</p><ol style="margin:0;padding-left:20px;display:grid;gap:8px"><li>Zet je tv aan en start Hue Sync op de tv.</li><li>Maak in de SmartThings-app een scène met de naam <b>Hue Sync aan</b>. Kies bij de actie je tv en daar het starten van Hue Sync.</li><li>Maak een tweede scène met de naam <b>Hue Sync uit</b>, met stoppen als actie.</li><li>Laad in Home Assistant de koppeling SmartThings opnieuw. De knoppen verschijnen vanzelf.</li></ol><p class="mu">${[['Hue Sync aan', hsScene(false)], ['Hue Sync uit', hsScene(true)]].map(([n, i]) => n + ': ' + (i ? 'gevonden' : 'nog niet gevonden')).join('<br>')}</p>`;
/* Een scène zegt niet of het gelukt is, dus kijken we daarna naar de Hue Bridge. */
ACT.hs = async (v) => {
  const i = hsScene(v === 'uit'); if (!i || ui.hsw) return; clearTimeout(hsT); ui.hsf = false; ui.hsw = v; render(); await svc('scene', 'turn_on', i);
  for (let n = 0; n < 12 && hsIds().some(live) && hsAan() !== (v === 'aan'); n++) await nap(1000);
  const goed = !hsIds().some(live) || hsAan() === (v === 'aan'); ui.hsw = ''; if (!goed) { if (v === 'aan') { ui.hsf = true; hsT = setTimeout(() => { ui.hsf = false; render(); }, 60000); } else toast('Hue Sync loopt nog. Stop het op de tv.'); } render();
};
ACT.hsopen = async () => { const t = getTv(); if (!t) return; ui.hsf = false; render(); await svc('media_player', 'play_media', t, { media_content_type: 'app', media_content_id: HSAPP }); };
