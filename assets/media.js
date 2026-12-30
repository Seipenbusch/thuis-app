/* ---------- media in drie tabbladen: film, muziek en gamen ---------- */
const mediaTabs = () => [(getTv() || plexHas()) && ['film', 'Film'], getSpot() && ['muziek', 'Muziek'], getXbox() && ['gamen', 'Gamen']].filter(Boolean);
/* Zonder keuze opent het tabblad van wat er nu speelt. */
function mediaTab() { const l = mediaTabs().map(([k]) => k), x = getXbox(), s = getSpot(), w = ui.mtab || (plexNow().length ? 'film' : x && playerOn(x) ? 'gamen' : s && S[s].state === 'playing' ? 'muziek' : load('mtab', '')); return l.includes(w) ? w : l[0]; }
ACT.mtab = (k) => { ui.mtab = k; save('mtab', k); if (ui.tab !== 'media') ACT.tab('media'); else { render(); const m = $('main'); if (m) m.scrollTop = 0; extras(); } };
const goMedia = (k) => ACT.mtab(k);
const wallOf = (title, l, i, cls) => (l && l.length ? `<section class="col"><h2>${esc(title)}</h2><div class="wall ${cls}">${l.map((g) => `<button class="th ${cls === 'sqs' ? 'sq' : ''}" ${act('start', JSON.stringify([i, g.media_content_type, g.media_content_id]))}><span class="art" style="display:block">${img(g.thumbnail)}</span><b>${esc(g.title)}</b>${g.sub ? `<span class="mu">${esc(g.sub)}</span>` : ''}</button>`).join('')}</div></section>` : '');
const more1 = (k, l, n) => (ui['all_' + k] ? l : l.slice(0, n)), moreBtn = (k, l, n) => (l.length > n ? `<button class="pill" style="align-self:center" ${act('mmeer', k)}>${ui['all_' + k] ? 'Toon minder' : 'Toon alle ' + l.length}</button>` : '');
ACT.mmeer = (k) => { ui['all_' + k] = !ui['all_' + k]; render(); };
ACT.tvopen = () => { ui.tvopen = !ui.tvopen; render(); };
const MTAB = {
  film() {
    const t = getTv(); return (t ? `<div class="row" data-k="af">${pill('Tv kijken', playerOn(t), 'activity', 'Film')}${plexHas() ? pill('Tv-apps', ui.tvopen, 'tvopen') : ''}</div>${tvCard(t, ui.tvopen || !tvApps().length || !plexHas() ? (wide() ? 12 : 8) : 0, true)}${hsKaart(t)}${wakeHelp()}` : '') + (plexHas() ? '<h2 style="font-size:22px;margin-top:6px">Plex</h2>' + plexPage() : '');
  },
  muziek() {
    const s = getSpot(), rec = ui.recent || [], l = myLists(); return `<div class="row" data-k="am">${pill('Muziek', S[s].state === 'playing', 'activity', 'Muziek')}${lights().some(canColor) ? pill('Lampen kleuren mee', cfg.sync.on, 'sync') : ''}${sleepPill()}</div>` + musicFull(s) + spotSearch()
      + (ui.found ? '' : wallOf('Laatst afgespeeld', more1('rec', rec, wide() ? 8 : 6), s, 'sqs') + moreBtn('rec', rec, wide() ? 8 : 6) + wallOf('Je playlists', more1('lst', l, wide() ? 12 : 8), s, 'sqs') + moreBtn('lst', l, wide() ? 12 : 8) + (maOn() ? wallOf('Radio', ui.radio, s, 'sqs') + (!l.length ? `<p class="mu">${ui.maerr ? 'Music Assistant antwoordt niet. ' + esc(ui.maerr) : 'Nog geen playlists. Controleer in Music Assistant of Spotify is toegevoegd en gesynchroniseerd.'}</p>` : '') : '')) + (sp && !maOn() ? `<button class="pill ghost" style="align-self:flex-start" ${act('splogout')}>Spotify-zoeken afmelden</button>` : '');
  },
  gamen() {
    const x = getXbox(), t = getTv(), l = ui.games || []; return `<div class="row" data-k="ag">${pill('Gamen', playerOn(x), 'activity', 'Gamen')}${lights().some(canColor) ? pill('Lampen kleuren mee', cfg.sync.on, 'sync') : ''}</div>` + hero(x, true) + (t && playerOn(t) ? `<section class="card"><div class="sb"><h2>Volume van de tv</h2></div>${volRow(t, 'vol')}</section>${hsKaart(t)}` : '')
      + (l.length ? wallOf('Je games', more1('gam', l, wide() ? 12 : 8), x, 'gm') + moreBtn('gam', l, wide() ? 12 : 8) : `<p class="mu">${playerOn(x) ? 'Je games worden geladen' : 'Zet de Xbox aan om je games te zien.'}</p>`);
  },
};
function mediaPage() {
  const l = mediaTabs(), k = mediaTab(); if (!l.length) return head('Media') + '<section class="card"><h2>Nog niets gekoppeld</h2><p class="mu">Koppel je tv, Xbox, Spotify of Plex in Home Assistant. Ze verschijnen hier vanzelf.</p></section>';
  return head('Media') + (l.length > 1 ? `<div class="mtabs" role="tablist">${l.map(([q, t]) => `<button role="tab" aria-selected="${q === k}" ${act('mtab', q)}>${t}</button>`).join('')}</div>` : '') + `<div class="col" style="gap:18px" data-k="mt-${k}">${MTAB[k]()}</div>`;
}
/* Oude routes, zoals een tegel of spraak, komen op het juiste tabblad uit. */
PAGES.zoek = () => { ui.tab = 'media'; ui.mtab = 'muziek'; return mediaPage(); };
PAGES.plex = () => { ui.tab = 'media'; ui.mtab = 'film'; return mediaPage(); };
