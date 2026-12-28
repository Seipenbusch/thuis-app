'use strict';
/* Thema's: kleuren, achtergrond, glas en opbouw. Geldt per toestel; eigen thema's zijn op al je toestellen te kiezen. */
const LOOK0 = { bg: 'effen', base: '', acc: '', glas: false, door: 50, dim: 20, rond: 1, nav: 'zij', maat: 1, dial: false };
const ZEE = 168; /* de kleur van het app-icoon */
const THEMES = {
  strak: ['Strak', 'Effen en rustig', {}, 'auto', {}],
  rook: ['Rookglas', 'Donker glas met zeegroen licht', { bg: 'gloed', acc: ZEE, glas: true, dim: 10, rond: 2, nav: 'onder', dial: true }, 'donker', { ruimte: 1 }],
  avond: ['Avondkamer', 'Paars glas in een schemerkamer', { bg: 'kamer', base: 268, glas: true, dim: 10, rond: 2, nav: 'zweef' }, 'donker', {}],
  muziek: ['Muziek', 'Kleurt mee met je nummer of game', { bg: 'muziek', acc: '', glas: true, dim: 40, rond: 2, nav: 'onder' }, 'donker', { klok: 1 }],
  lucht: ['Lucht', 'Het weer van nu als achtergrond', { bg: 'weer', glas: true, dim: 0, rond: 2, nav: 'onder' }, 'auto', {}]
};
const BGS = { effen: 'Effen', kamer: 'Schemerkamer', gloed: 'Kamer met lamp', muziek: 'Muziek of game', weer: 'Het weer', foto: 'Eigen foto' };
/* Rookglas was oranje. Wie dat gebruikte, gaat één keer mee naar zeegroen; daarna blijft je eigen keuze staan. */
if (!cfg.zee) { cfg.zee = true; if (cfg.look && cfg.look.bg === 'gloed' && +cfg.look.acc === 26) cfg.look = { ...cfg.look, acc: ZEE }; save('cfg', cfg); }
const cool = (h) => h !== '' && +h > 70 && +h < 330; /* koele lamp: dan ook geen bruine muur en tegels */
const look = () => ({ ...LOOK0, ...(cfg.look || {}) });
const ALWAYSDARK = ['kamer', 'gloed', 'muziek'];

/* ---------- kleuren ---------- */
function hsl(h, s, l) { const a = (s * Math.min(l, 100 - l)) / 10000, f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }; return [f(0), f(8), f(4)]; }
const hex = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/* Zoekt bij een kleurtoon een tint die leesbaar blijft, licht of donker. */
function accent(h, dark) { const sat = !dark ? 78 : h >= 155 && h <= 180 ? 58 : 95; /* zeegroen zoals het icoon, geen felle mint */ let l = dark ? 60 : 46, c = hsl(h, sat, l); const to = dark ? [32, 26, 30] : [240, 240, 238]; while (contrast(c, to) < (dark ? 5.5 : 4.6) && l > 12 && l < 90) c = hsl(h, sat, (l += dark ? 2 : -2)); return c; }
const VARS = ['bg', 'sf', 'sf2', 'ink', 'mu', 'ln', 'off', 'ac', 'ac2', 'on', 'onf', 'knob', 'r', 'rp', 'z', 'dim'];
function lookVars(k, dark) {
  const v = { r: [6, 20, 28, 36][k.rond] + 'px', rp: [6, 12, 24, 24][k.rond] + 'px', z: k.maat }, scene = k.bg !== 'effen', base = k.base === '' ? null : +k.base;
  if (scene) {
    const a = dark ? 0.8 - 0.0046 * k.door : 0.88 - 0.0045 * k.door, op = k.glas ? a : Math.max(a, 0.66), g = dark ? (k.bg === 'gloed' ? (cool(k.acc) ? hsl(+k.acc, 28, 9) : [27, 23, 21]) : hsl(base == null ? 280 : base, 32, 11)) : [255, 255, 255];
    Object.assign(v, { sf: `rgba(${g},${op.toFixed(2)})`, bg: dark ? hex(hsl(base == null ? 280 : base, k.bg === 'gloed' ? 0 : 20, 10)) : '#ffffff', dim: dark ? `rgba(10,6,12,${(k.bg === 'foto' ? Math.max(40, k.dim) : k.bg === 'muziek' ? Math.max(25, k.dim) : k.dim) / 100})` : `rgba(255,255,255,${(k.bg === 'foto' ? Math.max(40, k.dim) : k.dim) / 100})` },
      dark ? { sf2: 'rgba(255,255,255,.14)', ink: '#ffffff', mu: '#dad3da', ln: 'rgba(255,255,255,.16)', off: 'rgba(255,255,255,.3)', knob: '#ffffff' } : { sf2: 'rgba(255,255,255,.6)', ink: '#10202e', mu: '#33475a', ln: 'rgba(16,32,46,.16)', off: 'rgba(16,32,46,.34)', knob: '#ffffff' });
  } else if (base != null) Object.assign(v, dark ? { bg: hex(hsl(base, 24, 8)), sf: hex(hsl(base, 22, 13)), sf2: hex(hsl(base, 20, 20)), ln: hex(hsl(base, 18, 23)), mu: hex(hsl(base, 14, 72)) } : { bg: hex(hsl(base, 45, 98)), sf: hex(hsl(base, 38, 93)), sf2: hex(hsl(base, 34, 86)), ln: hex(hsl(base, 28, 82)), mu: hex(hsl(base, 18, 34)), ink: hex(hsl(base, 40, 11)) });
  if (k.acc !== '') { const c = accent(+k.acc, dark); Object.assign(v, { on: hex(c), ac: hex(c), ac2: `rgba(${c},.42)`, onf: contrast(c, [255, 255, 255]) > contrast(c, [22, 16, 14]) ? '#ffffff' : '#16100e', knob: v.knob }); }
  return v;
}

/* ---------- achtergronden ---------- */
const at0 = (n) => Math.round(n * 10) / 10;
const leaf = (l, a, c) => `<path transform="rotate(${a})" d="M0 0C${at0(l * 0.28)} ${at0(-l * 0.3)} ${at0(l * 0.24)} ${at0(-l * 0.75)} 0 ${-l}C${at0(-l * 0.24)} ${at0(-l * 0.75)} ${at0(-l * 0.28)} ${at0(-l * 0.3)} 0 0z" fill="${c}"/>`;
const frame = (w, h, inner) => `<svg aria-hidden="true" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${inner}</svg>`;
function roomScene(w, h, b) {
  const c = (s, l, d = 0) => hex(hsl((b + d + 360) % 360, s, l)), s = h / 800, lx = w > 600 ? 250 : 90, plant = [[250, -48], [230, 40], [300, -18], [290, 16], [190, -74], [190, 70]].map(([l, a], i) => leaf(l, a, ['#20443f', '#1d3b3a', '#2b5a4d', '#2f6452', '#1b3634', '#1a3433'][i])).join('');
  return frame(w, h, `<defs><linearGradient id="wand" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c(50, 18)}"/><stop offset=".55" stop-color="${c(47, 38)}"/><stop offset="1" stop-color="${c(52, 20)}"/></linearGradient><radialGradient id="gloed"><stop offset="0" stop-color="#ffb26b" stop-opacity=".95"/><stop offset=".35" stop-color="#e8697f" stop-opacity=".5"/><stop offset="1" stop-color="#e8697f" stop-opacity="0"/></radialGradient><radialGradient id="koel"><stop offset="0" stop-color="${c(95, 80)}" stop-opacity=".8"/><stop offset="1" stop-color="${c(82, 65)}" stop-opacity="0"/></radialGradient></defs>
<rect width="${w}" height="${h}" fill="url(#wand)"/><ellipse cx="${w * 0.78}" cy="${h * 0.16}" rx="${w * 0.5}" ry="${h * 0.5}" fill="url(#koel)"/><rect y="${h * 0.84}" width="${w}" height="${h * 0.16}" fill="${c(35, 13, 40)}"/><ellipse cx="${lx}" cy="${h * 0.52}" rx="${330 * s}" ry="${360 * s}" fill="url(#gloed)"/>
<path d="M${lx} ${h * 0.44}V${h * 0.9}M${lx - 34} ${h * 0.9}h68" stroke="#1c0f22" stroke-width="7" stroke-linecap="round"/><path d="M${lx - 46} ${h * 0.46}l18 ${-h * 0.11}h56l18 ${h * 0.11}z" fill="#ffd9a3"/><rect x="${w * 0.3}" y="${h * 0.72}" width="${w * 0.42}" height="${h * 0.2}" rx="34" fill="${c(53, 15)}"/><rect x="${w * 0.27}" y="${h * 0.78}" width="${w * 0.48}" height="${h * 0.13}" rx="30" fill="${c(49, 19)}"/><g transform="translate(${w > 600 ? w - 150 * s : w - 70} ${h * 0.82}) scale(${s})">${plant}<path d="M-54 -8h108l-14 100h-80z" fill="#c98256"/></g>`);
}
function lampScene(w, h, lx, ly, acc) {
  const k = w > 600 ? 1 : 0.8, f = h * 0.86, H = acc === '' ? 32 : +acc, c = (s, l) => hex(hsl(H, s, l)), X = (d) => at0(lx + d * k), Y = (d) => at0(ly + d * k);
  const dir = lx > w * 0.6 ? -1 : 1, fr = dir > 0 ? X(190) : X(-380);
  const things = (a, b, l, p) => `<g transform="translate(${lx} 0) scale(${dir} 1)"><path d="M${150 * k} ${f - 150 * k}c0 ${-46 * k} ${30 * k} ${-66 * k} ${74 * k} ${-66 * k}h${170 * k}c${44 * k} 0 ${66 * k} ${24 * k} ${66 * k} ${66 * k}v${110 * k}h${-300 * k}z" fill="${a}"/><rect x="${110 * k}" y="${f - 96 * k}" width="${400 * k}" height="${92 * k}" rx="${34 * k}" fill="${b}"/><g transform="translate(${-150 * k} ${f - 60 * k}) scale(${k * 0.62})">${[[230, -46], [220, 40], [290, -14], [270, 16], [170, -76], [170, 72]].map(([q, r]) => leaf(q, r, l)).join('')}<path d="M-46 -6h92l-12 90h-68z" fill="${p}"/></g></g>`;
  const lamp = (a) => `<path d="M${lx} 0V${Y(-70)}" stroke="#0b0a0a" stroke-width="3"/><path d="M${X(-22)} ${Y(-72)}h${44 * k}l${74 * k} ${78 * k}c0 ${8 * k} ${-4 * k} ${12 * k} ${-12 * k} ${12 * k}H${X(-84)}c${-8 * k} 0 ${-12 * k} ${-4 * k} ${-12 * k} ${-12 * k}z" fill="${a}"/>`;
  return `<div>${frame(w, h, `<defs><linearGradient id="muur" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${cool(acc) ? c(20, 14) : '#262220'}"/><stop offset="1" stop-color="${cool(acc) ? c(26, 6) : '#100e0e'}"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#muur)"/><rect y="${f}" width="${w}" height="${h - f}" fill="#0c0a0a"/><rect x="${fr}" y="${Y(-150)}" width="${190 * k}" height="${240 * k}" rx="4" fill="none" stroke="#3a3431" stroke-width="7"/>${things('#1d1a19', '#24201e', '#1a201c', '#2a2421')}${lamp('#171413')}`)}</div><div id="gl">${frame(w, h, `<defs><radialGradient id="warm"><stop offset="0" stop-color="${c(100, 70)}" stop-opacity=".95"/><stop offset=".3" stop-color="${c(86, 53)}" stop-opacity=".5"/><stop offset="1" stop-color="${c(88, 40)}" stop-opacity="0"/></radialGradient><linearGradient id="bundel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c(100, 83)}" stop-opacity=".5"/><stop offset="1" stop-color="${c(100, 63)}" stop-opacity="0"/></linearGradient></defs><ellipse cx="${lx}" cy="${Y(60)}" rx="${620 * k}" ry="${520 * k}" fill="url(#warm)"/><rect x="${fr}" y="${Y(-150)}" width="${190 * k}" height="${240 * k}" rx="4" fill="${c(60, 22)}" stroke="${c(55, 34)}" stroke-width="7"/>${things(c(59, 30), c(55, 37), '#4b4a26', c(50, 47))}<path d="M${X(-84)} ${Y(18)}h${168 * k}L${X(250)} ${f}H${X(-250)}z" fill="url(#bundel)"/>${lamp(c(45, 16))}<ellipse cx="${lx}" cy="${Y(18)}" rx="${84 * k}" ry="${9 * k}" fill="${cool(acc) ? c(100, 93) : '#fff0d6'}"/>`)}</div>`;
}
function waveScene(w, h, b) {
  const c = (d, s, l) => hex(hsl((b + d + 720) % 360, s, l)), wave = (y, d, q) => `<path d="M0 ${h * y}C${w * 0.25} ${h * (y - d)} ${w * 0.45} ${h * (y + d)} ${w * 0.7} ${h * (y - 0.02)}S${w} ${h * (y - d)} ${w} ${h * (y - d)}V${h}H0z" fill="${q}"/>`;
  return frame(w, h, `<rect width="${w}" height="${h}" fill="${c(60, 45, 30)}"/>${wave(0.3, 0.08, c(25, 60, 42))}${wave(0.48, 0.09, c(0, 60, 40))}${wave(0.64, 0.07, c(-25, 55, 32))}${wave(0.8, 0.08, c(-50, 50, 22))}`);
}
const SKY = { zon: ['#5fa8e6', '#b9dcf5', '#ffe9c9', 2, 1], half: ['#6aa9de', '#bcd9ee', '#f6e8d2', 4, 1], wolk: ['#9db4c6', '#c8d5df', '#e3e6e6', 6, 0], regen: ['#8599a9', '#b1c0cb', '#cfd6d9', 6, 0], sneeuw: ['#a9bccb', '#d5e0e8', '#eef2f4', 5, 0], mist: ['#b6c1c9', '#d3dade', '#e6e8e8', 3, 0] };
const NIGHT = { zon: ['#0c1533', '#24305f', '#4a4674', 0, 1], half: ['#0f1834', '#29335c', '#464768', 3, 1], wolk: ['#151b2c', '#2a3247', '#3d4456', 6, 0], regen: ['#111827', '#243042', '#354253', 6, 0], sneeuw: ['#1a2338', '#344059', '#5a657b', 5, 0], mist: ['#1b2230', '#343d4c', '#4c5563', 3, 0] };
const skyKind = (s) => (/snow|hail/.test(s) ? 'sneeuw' : /rain|pour|light/.test(s) ? 'regen' : /fog/.test(s) ? 'mist' : /partly/.test(s) ? 'half' : /cloud|wind|except/.test(s) ? 'wolk' : 'zon');
function skyScene(w, h, kind, dark) {
  const [a, b, c, n, clear] = (dark ? NIGHT : SKY)[kind], k = w > 600 ? 1 : 0.62, spots = [[0.72, 0.29, 1.15], [0.33, 0.5, 0.9], [0.95, 0.5, 1.2], [0.05, 0.3, 0.8], [0.5, 0.14, 1.1], [0.18, 0.12, 1]], cl = dark ? '#8d97b3' : kind === 'regen' ? '#dfe5e9' : '#fff', hill = dark ? ['#26384a', '#192836'] : kind === 'sneeuw' ? ['#e4ecf1', '#f7fafb'] : kind === 'regen' || kind === 'wolk' ? ['#86a593', '#64877a'] : ['#8fbf9a', '#5f9f7d'];
  const cloud = ([x, y, s], i) => `<g transform="translate(${w * x} ${h * y}) scale(${s * k})" opacity="${(dark ? 0.24 : 0.85) - (i % 3) * 0.08}"><path d="M-150 34a34 34 0 0 1 20-58 48 48 0 0 1 78-42 64 64 0 0 1 116 18 42 42 0 0 1 62 24 30 30 0 0 1 10 58z" fill="${cl}"/></g>`;
  let r = ''; const rnd = (i, m) => { const q = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return (q - Math.floor(q)) * m; };
  if (dark && clear) for (let i = 1; i < 60; i++) r += `<circle cx="${at0(rnd(i, w))}" cy="${at0(rnd(i + 97, h * 0.62))}" r="${i % 5 ? 1 : 1.8}" fill="#fff" opacity="${0.35 + (i % 4) * 0.15}"/>`;
  let fall = ''; if (kind === 'regen') { for (let i = 1; i < 90; i++) { const x = at0(rnd(i, w)), y = at0(rnd(i + 53, h)); fall += `M${x} ${y}l-7 24`; } fall = `<path d="${fall}" stroke="${dark ? '#9fc0e6' : '#f4f8fb'}" stroke-width="1.6" stroke-linecap="round" opacity=".5"/>`; }
  if (kind === 'sneeuw') for (let i = 1; i < 80; i++) fall += `<circle cx="${at0(rnd(i, w))}" cy="${at0(rnd(i + 53, h))}" r="${1.5 + (i % 3)}" fill="#fff" opacity=".8"/>`;
  const sun = !clear ? '' : dark ? `<circle cx="${w * 0.56}" cy="${h * 0.2}" r="${46 * k}" fill="#eceefb"/><circle cx="${w * 0.56 + 18 * k}" cy="${h * 0.2 - 12 * k}" r="${40 * k}" fill="${a}"/>` : `<circle cx="${w * 0.56}" cy="${h * 0.2}" r="${300 * k}" fill="url(#zonlicht)"/><circle cx="${w * 0.56}" cy="${h * 0.2}" r="${58 * k}" fill="#fff6d6"/>`;
  return frame(w, h, `<defs><linearGradient id="dag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".6" stop-color="${b}"/><stop offset=".78" stop-color="${c}"/></linearGradient><radialGradient id="zonlicht"><stop offset="0" stop-color="#fffbe8"/><stop offset=".22" stop-color="#fff0b8" stop-opacity=".9"/><stop offset="1" stop-color="#fff0b8" stop-opacity="0"/></radialGradient></defs><rect width="${w}" height="${h}" fill="url(#dag)"/>${r}${sun}${spots.slice(0, n).map(cloud).join('')}<path d="M0 ${h * 0.76}C${w * 0.2} ${h * 0.7} ${w * 0.4} ${h * 0.79} ${w * 0.6} ${h * 0.745}S${w * 0.9} ${h * 0.7} ${w} ${h * 0.74}V${h}H0z" fill="${hill[0]}"/><path d="M0 ${h * 0.84}C${w * 0.3} ${h * 0.79} ${w * 0.5} ${h * 0.88} ${w * 0.75} ${h * 0.83}S${w} ${h * 0.82} ${w} ${h * 0.82}V${h}H0z" fill="${hill[1]}"/>${fall}`);
}

/* ---------- toepassen ---------- */
const bgEl = () => $('#bg'); let bgN = 0, bgKey = '', varKey = '', lampPos = null, artPic = { k: '', d: '' };
function lookTheme(k) { const s = S['sun.sun'], h = new Date().getHours(), t = cfg.theme || 'auto'; if (ALWAYSDARK.includes(k.bg)) return 'donker'; return t !== 'auto' ? t : (s ? s.state === 'below_horizon' : h < 7 || h >= 20) ? 'donker' : 'licht'; }
function applyLook() {
  const k = look(), t = lookTheme(k), dark = t === 'donker', v = lookVars(k, dark), root = document.documentElement, key = JSON.stringify([v, t, k.glas, k.bg, k.nav]);
  if (key !== varKey) {
    varKey = key; themed = t; root.dataset.theme = t; root.dataset.nav = k.nav; root.classList.toggle('scene', k.bg !== 'effen'); root.classList.toggle('glas', k.glas && k.bg !== 'effen');
    for (const n of VARS) if (v[n] != null) root.style.setProperty('--' + n, v[n]); else root.style.removeProperty('--' + n);
  }
  drawBg(k, dark);
}
function setBg(key, html, top, low, dark) {
  if (key === bgKey) return; const first = !bgKey; bgKey = key; const e = bgEl(), old = [...e.children], n = document.createElement('div'); n.innerHTML = html.replace(/(id="|url\(#)(wand|gloed|koel|muur|warm|bundel|dag|zonlicht)\b/g, '$1$2' + ++bgN); if (!first) n.className = 'in'; e.appendChild(n); setTimeout(() => old.forEach((o) => o.remove()), first ? 0 : 900);
  if (N && !resting) { N.bars(dark); if (N.tint) N.tint(top, low); }
}
function drawBg(k, dark) {
  const w = innerWidth, h = innerHeight, size = w + 'x' + h, b = k.base === '' ? 268 : +k.base;
  if (k.bg === 'effen') { const c = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(); return setBg('effen' + c, '', full(c), full(c), dark); }
  if (k.bg === 'kamer') return setBg('kamer' + size + b, roomScene(w, h, b), hex(hsl(b, 50, 20)), hex(hsl((b + 40) % 360, 35, 13)), dark);
  if (k.bg === 'gloed') { const p = lampPos || [Math.round(w > 600 ? w * 0.82 : w / 2), Math.round(h * 0.3)]; setBg('gloed' + size + p + k.acc, lampScene(w, h, p[0], p[1], k.acc), '#1a1716', '#0c0a0a', dark); const r = lampRoom(), g = document.querySelectorAll('#gl'), on1 = r && r.lights.some(on); g.forEach((q) => { q.style.opacity = on1 ? 0.25 + (pct(r.lights) || 60) * 0.0075 : 0; }); return; }
  if (k.bg === 'weer') { const s = getWeather(), kind = skyKind(s && live(s) ? S[s].state : 'cloudy'), q = (dark ? NIGHT : SKY)[kind]; return setBg('weer' + size + kind + dark, skyScene(w, h, kind, dark), q[0], dark ? '#192836' : '#5f9f7d', dark); }
  if (k.bg === 'foto') { const f = load('foto', ''); return setBg('foto' + f.length + f.slice(-40) + (f ? '' : size), f ? `<div class="foto" style="background-image:url(${esc(f)})"></div>` : waveScene(w, h, b), dark ? '#141216' : '#e8e8e6', dark ? '#141216' : '#e8e8e6', dark); }
  const m = nowArt(), src = m && m[0] ? m[0] : '', id = src ? m[1] + '|' + src.split('?')[0] + '|' + (src.match(/cache=\w+/) || '') : '';
  if (id !== artPic.k) { artPic = { k: id, d: '' }; if (id) loadArt(src, id); }
  if (id && !artPic.d) { if (!bgKey) setBg('golf', waveScene(w, h, b), '#141018', '#141018', dark); return; }
  setBg('art' + (id || 'golf' + size + b), id ? `<div class="art0" style="background-image:url(${esc(artPic.d)})"></div>` : waveScene(w, h, b), '#17121b', '#141018', dark);
}
const full = (c) => (/^#[0-9a-f]{3}$/i.test(c) ? '#' + [...c.slice(1)].map((x) => x + x).join('') : /^#[0-9a-f]{6}$/i.test(c) ? c : '#111111');
/* Een piepklein plaatje, groot uitgerekt: dat geeft een zachte achtergrond zonder zware filters. */
async function loadArt(src, id) {
  const d = await picData(/^https?:/.test(src) ? src : url + src); if (artPic.k !== id) return; let out = '';
  if (d) { const im = new Image(); im.src = d; try { await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 32, 32); out = c.toDataURL('image/png'); } catch { /* onleesbaar plaatje */ } }
  if (!out) { setTimeout(() => { if (artPic.k === id) artPic = { k: '', d: '' }; }, 60000); return; } artPic.d = out; render();
}
function placeLamp() {
  if (look().bg !== 'gloed' || ui.tab !== 'thuis') return; const e = document.querySelector('[data-k=b-ruimte]'), m = $('main'); if (!e || !m) { if (lampPos) { lampPos = null; drawBg(look(), true); } return; }
  const r = e.getBoundingClientRect(), p = [Math.round((r.left + r.width / 2) / 4) * 4, Math.round(Math.min(innerHeight * 0.5, r.top + m.scrollTop + r.height * 0.3) / 4) * 4]; if (!lampPos || p[0] !== lampPos[0] || p[1] !== lampPos[1]) { lampPos = p; drawBg(look(), true); }
}
addEventListener('resize', () => { if (tok) render(); });

/* ---------- blokken die bij de thema's horen ---------- */
const lampRoom = () => mainRoom() || rooms().find((r) => r.lights.length);
function lampBlock() {
  const r = lampRoom(); if (!r || !r.lights.length) return ''; const o = r.lights.some(on), p = o ? pct(r.lights) || 100 : 0, dim = r.lights.some(canDim);
  return `<section class="space"><div class="card"><div class="sb"><div><h2>${esc(r.name)}</h2><p class="mu">${o ? 'Aan' + (dim ? ', ' + p + '%' : '') : 'Uit'}</p></div>${sw(o, 'room', r.id, r.name + ' aan of uit')}</div>${dim ? `<div class="sb"><button class="rnd" aria-label="Zachter" ${act('fel', '-10')}>−</button><div class="ticks" aria-hidden="true">${Array.from({ length: 24 }, (_, i) => `<i class="${i < p * 0.24 ? 'v' : ''}" style="height:${14 + i}px"></i>`).join('')}</div><button class="rnd" aria-label="Feller" ${act('fel', '10')}>+</button></div>` : ''}</div></section>`;
}
ACT.fel = (d) => { const r = lampRoom(), p = Math.max(1, Math.min(100, Math.round(((r.lights.some(on) ? pct(r.lights) || 60 : 20) + +d) / 10) * 10)); const l = r.lights.filter((i) => live(i) && canDim(i)), a = l.some(on) ? l.filter(on) : l; svc('light', 'turn_on', a, { brightness_pct: p }); };
const clockBlock = () => { const n = new Date(), d = n.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' }); return `<section class="klok"><strong>${clock(n)}</strong><span>${esc(d[0].toUpperCase() + d.slice(1))}</span></section>`; };
function dialCard(i) {
  const a = at(i), t = a.temperature, lo = a.min_temp ?? 5, hi = Math.min(30, a.max_temp ?? 30), f = t == null ? 0 : Math.max(0, Math.min(1, (t - lo) / (hi - lo))), arc = 'M29.300 203A126 126 0 1 1 246.700 203';
  return `<section class="card" style="justify-content:space-between"><div class="sb"><h2>${esc(ids('climate').length > 1 ? name(i) : 'Verwarming')}</h2><span class="mu">${S[i].state === 'off' ? 'Staat uit' : ''}</span></div><div class="dial"><svg aria-hidden="true" viewBox="0 0 276 220" fill="none" stroke-linecap="round"><path d="${arc}" stroke="var(--sf2)" stroke-width="12"/><path d="${arc}" pathLength="100" stroke="var(--on,var(--ink))" stroke-width="12" stroke-dasharray="${at0(f * 100)} 200"/><g transform="rotate(${at0(f * 239 - 119.500)} 138 140)"><circle cx="138" cy="14" r="12" fill="#fff" stroke="rgba(0,0,0,.18)"/><circle cx="138" cy="14" r="5" fill="var(--on,var(--ink))"/></g></svg><div class="dv"><span class="mu">${a.current_temperature != null ? 'Nu ' + nl(a.current_temperature) + '°' : ''}</span><strong>${t == null ? '–' : nl(t) + '°'}</strong></div><div class="db"><button class="rnd" aria-label="Lager" ${act('temp', i + '|-1')} ${t == null ? 'disabled' : ''}>−</button><button class="rnd" aria-label="Hoger" ${act('temp', i + '|1')} ${t == null ? 'disabled' : ''}>+</button></div></div></section>`;
}

/* ---------- instellen ---------- */
const putLook = (o) => { cfg.look = { ...look(), ...o }; save('cfg', cfg); render(); };
function useTheme(l, theme, blocks) { cfg.look = { ...LOOK0, ...l }; if (theme) cfg.theme = theme; if (blocks) cfg.home = layout().map((q) => (['ruimte', 'klok'].includes(q.k) ? { ...q, on: !!blocks[q.k] } : q)).sort((a, b) => (blocks[b.k] ? 1 : 0) - (blocks[a.k] ? 1 : 0)); if (blocks) for (const k of ['ruimte', 'klok']) if (k === 'ruimte' || blocks[k]) gridBlock(k, !!blocks[k]); cfg.looked = true; lampPos = null; save('cfg', cfg); render(); }
ACT.thema = (k) => { const [, , l, t, b] = THEMES[k]; useTheme(l, t, b); };
ACT.lk = (v) => { const [k, x] = split(v); putLook({ [k]: x === '' ? '' : x === 'true' ? true : x === 'false' ? false : isNaN(x) ? x : +x }); if (k === 'bg' && x === 'foto' && !load('foto', '')) ACT.fotokies(); };
ACT.lktheme = (v) => { cfg.theme = v; save('cfg', cfg); render(); };
ACT.lksave = () => { const n = (prompt('Hoe heet je thema?', '') || '').trim().slice(0, 24); if (!n) return; setCfg('looks', [...(cfg.looks || []).filter((q) => q.n !== n), { n, look: look(), theme: cfg.theme }]); toast(n + ' is bewaard'); render(); };
ACT.lkmine = (n) => { const q = (cfg.looks || []).find((x) => x.n === n); if (q) useTheme(q.look, q.theme, null); };
ACT.lkdel = (n) => { if (confirm('Thema ' + n + ' verwijderen?')) { setCfg('looks', cfg.looks.filter((q) => q.n !== n)); render(); } };
ACT.lkoud = () => { cfg.looked = true; save('cfg', cfg); render(); };
ACT.fotokies = () => { if (N && N.photo) N.photo(); else toast('Een foto kiezen kan alleen in de Android-app'); };
window.onPhoto = (d, err) => { if (!d) { if (err) toast(err); if (!load('foto', '')) putLook({ bg: 'effen' }); return; } try { localStorage.setItem('foto', JSON.stringify(d)); } catch { return toast('Deze foto is te groot om te bewaren'); } putLook({ bg: 'foto' }); };
const PREV = { strak: 'linear-gradient(135deg,#fff 50%,#1c1c1b 50%)', rook: 'radial-gradient(circle at 26% 30%,#8af0cf,#14918c 32%,#0e1c1b 74%)', avond: 'radial-gradient(circle at 18% 60%,#e58a6d,#6a3aa3 40%,#2a1745)', muziek: 'linear-gradient(165deg,#0f6d83,#ffc27a 38%,#e2456f 60%,#1f2166)', lucht: 'linear-gradient(#5fa8e6,#b9dcf5 60%,#8fbf9a 62%,#5f9f7d)' };
const HUES = [['Rood', 2], ['Oranje', 26], ['Geel', 46], ['Groen', 145], ['Zeegroen', ZEE], ['Blauw', 212], ['Paars', 268], ['Roze', 330]];
const hueRow = (k, cur, none, tint) => `<div class="sws"><button aria-label="${none}" aria-pressed="${cur === ''}" ${act('lk', k + '|')}><span style="background:linear-gradient(135deg,#fff 50%,#222 50%)"></span></button>${HUES.map(([n, h]) => `<button aria-label="${n}" aria-pressed="${cur === h}" ${act('lk', k + '|' + h)}><span style="background:${tint(h)}"></span></button>`).join('')}</div><label class="field">Of kies zelf een tint<input type="range" class="hue" min="0" max="359" value="${cur === '' ? 0 : cur}" data-look="${k}"></label>`;
const slider = (k, t, lo, hi, v) => `<label class="field">${t}<span class="sb"><input type="range" min="${lo}" max="${hi}" value="${v}" data-look="${k}"><span class="val">${v}%</span></span></label>`;
const choice = (t, k, cur, l) => `<div class="field">${t}<div class="fill">${l.map(([v, n]) => pill(n, cur === v, 'lk', k + '|' + v)).join('')}</div></div>`;
PAGES.thema = () => {
  const k = look(), mine = cfg.looks || [], scene = k.bg !== 'effen';
  return back('meer', 'Instellingen') + head('Thema') + `<section class="card"><div class="themes">${Object.entries(THEMES).map(([i, [n, d, l, t]]) => { const a = JSON.stringify({ ...LOOK0, ...l }) === JSON.stringify(k); return `<button class="tm0" aria-pressed="${a}" ${act('thema', i)}><span class="pv" style="background:${PREV[i]}"><i></i><i></i></span><b>${n}</b><span class="mu">${d}</span></button>`; }).join('')}</div></section>`
    + `<section class="card"><div class="sb"><h2>Mijn thema’s</h2><button class="pill" ${act('lksave')}>Bewaar huidige</button></div>${mine.length ? mine.map((q) => `<div class="sb"><button class="pill" style="flex:1;text-align:left" ${act('lkmine', q.n)}>${esc(q.n)}</button><button class="rnd" aria-label="Verwijder ${esc(q.n)}" ${act('lkdel', q.n)}>×</button></div>`).join('') : '<p class="mu">Pas hieronder aan wat je wilt en bewaar het onder een eigen naam. Je kunt het dan op al je toestellen kiezen.</p>'}</section>`
    + `<div class="grid g2 top"><div class="col"><section class="card"><h2>Kleuren</h2><div class="field">Knoppen en grafieken</div>${hueRow('acc', k.acc, 'Zwart-wit', (h) => hex(accent(h, themed === 'donker')))}${['effen', 'kamer'].includes(k.bg) ? `<div class="field">Achtergrondkleur</div>${hueRow('base', k.base, 'Standaard', (h) => hex(hsl(h, 50, 55)))}` : ''}${ALWAYSDARK.includes(k.bg) ? '<p class="mu">Deze achtergrond is altijd donker, zodat alles leesbaar blijft.</p>' : `<div class="field">Licht of donker<div class="fill">${[['auto', 'Volgt de zon'], ['licht', 'Licht'], ['donker', 'Donker']].map(([v, n]) => pill(n, (cfg.theme || 'auto') === v, 'lktheme', v)).join('')}</div></div>`}</section>
<section class="card"><h2>Indeling</h2><div class="only-wide">${choice('Menu op de tablet', 'nav', k.nav, [['zij', 'Zijbalk'], ['zweef', 'Zwevend links'], ['onder', 'Zwevend onder']])}</div><div class="only-small">${choice('Menu', 'nav', k.nav === 'zij' ? 'zij' : 'onder', [['zij', 'Vast onderaan'], ['onder', 'Zwevend']])}</div>${choice('Hoeken', 'rond', k.rond, [[0, 'Strak'], [1, 'Rond'], [2, 'Ronder'], [3, 'Extra rond']])}${choice('Grootte', 'maat', k.maat, [[0.9, 'Klein'], [1, 'Normaal'], [1.12, 'Groot']])}<div class="sb"><b style="font-weight:500">Ronde thermostaat</b>${sw(k.dial, 'lk', 'dial|' + !k.dial, 'Ronde thermostaat')}</div><button class="pill" ${act('grid')}>Tegels op het thuisscherm</button></section></div>
<div class="col"><section class="card"><h2>Achtergrond</h2><div class="fill">${Object.entries(BGS).map(([v, n]) => pill(n, k.bg === v, 'lk', 'bg|' + v)).join('')}</div>${k.bg === 'foto' ? `<button class="pill" ${act('fotokies')}>Kies een andere foto</button>` : ''}${{ gloed: `<p class="mu">De lamp volgt het licht in ${esc((lampRoom() || { name: 'je kamer' }).name)}. De gloed krijgt de kleur van je knoppen.</p>`, muziek: '<p class="mu">Neemt de kleuren over van je albumhoes of game. Speelt er niets, dan zie je een rustig golfpatroon.</p>', weer: '<p class="mu">Verandert mee met zon, wolken, regen, sneeuw en de nacht.</p>', foto: '<p class="mu">De foto blijft op dit toestel.</p>' }[k.bg] || ''}${scene ? slider('dim', themed === 'donker' ? 'Achtergrond donkerder' : 'Achtergrond lichter', { foto: 40, muziek: 25 }[k.bg] || 0, 80, Math.max(k.dim, { foto: 40, muziek: 25 }[k.bg] || 0)) : ''}</section>
${scene ? `<section class="card"><h2>Glas</h2><div class="sb"><div><b style="font-weight:500">Glaseffect</b><p class="mu">Reageert je toestel traag? Zet dit dan uit.</p></div>${sw(k.glas, 'lk', 'glas|' + !k.glas, 'Glaseffect')}</div>${slider('door', 'Doorzichtigheid', 0, 100, k.door)}</section>` : ''}</div></div>`;
};
document.addEventListener('input', (e) => { const k = e.target.dataset.look; if (!k) return; ui.drag = true; cfg.look = { ...look(), [k]: +e.target.value }; const v = e.target.parentNode.querySelector('.val'); if (v) v.textContent = e.target.value + '%'; if (!applyT) applyT = setTimeout(() => { applyT = 0; applyLook(); }, 60); });
let applyT = 0;
document.addEventListener('change', (e) => { if (!e.target.dataset.look) return; save('cfg', cfg); e.target.blur(); setTimeout(() => { ui.drag = false; render(); }, 100); });
const newLook = () => (cfg.looked || cfg.look ? '' : `<div class="banner soft" style="flex-wrap:wrap"><span style="flex:1 1 220px">Nieuw: kies een thema, zoals glas met een lamp of het weer als achtergrond</span><span style="display:flex;gap:8px"><button class="pill" ${act('lkoud')}>Nee</button><button class="pill main" ${act('tab', 'thema')}>Bekijk</button></span></div>`);
