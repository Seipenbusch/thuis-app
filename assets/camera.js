'use strict';
/* Camera's: overzicht met stilstaande beelden, een tegel per camera en live beeld op het hele scherm.
   Overzicht en tegels halen af en toe een foto op; pas na een tik loopt er een stroom. Dat spaart de camera en de tablet. */
const CAMI = 'M3 7.500a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM16 10.500l5-3v9l-5-3z', SNDI = ['M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5', 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11'];
const cams = () => ids('camera');
const camUrl = (c, kind) => url + '/api/' + kind + '/' + c + '?token=' + encodeURIComponent(at(c).access_token || '');
const camPic = {}; /* per camera: laatst gelukte foto, tijd, tijd van de laatste poging, fout */
const camShot = (c) => camPic[c] || (camPic[c] = { src: '', ok: 0, t: 0, bad: false, busy: false });
function camNote(c) { const p = camShot(c), h = p.ok ? clock(new Date(p.ok)) : ''; return !live(c) ? 'Niet bereikbaar' : p.bad ? (h ? 'Geen nieuw beeld sinds ' + h : 'Geen beeld') : h ? 'Bijgewerkt om ' + h : 'Beeld ophalen'; }
const camBox = (c, every, cls) => { const p = camShot(c); return `<button class="camb ${cls || ''}" data-cam="${esc(c)}" data-every="${every}" aria-label="${esc(name(c))} live bekijken" ${act('camopen', c)}>${p.src ? `<img alt="" src="${esc(p.src)}">` : `<span class="camleeg">${svg(CAMI, 34)}</span>`}<span class="camt"><b>${esc(name(c))}</b><span>${esc(camNote(c))}</span></span></button>`; };
const camTile = (c) => camBox(c, 60, 'vol');
function camGrab(c) {
  const p = camShot(c); if (p.busy || !at(c).access_token) return; p.busy = true; p.t = Date.now();
  const im = new Image(), u = camUrl(c, 'camera_proxy') + '&t=' + p.t, done = (ok) => { if (!p.busy || im.klaar) return; im.klaar = true; clearTimeout(t); p.busy = false; p.bad = !ok; if (ok) { p.src = u; p.ok = Date.now(); } else im.src = ''; soon(); }, t = setTimeout(() => done(false), 25000);
  im.onload = () => done(im.naturalWidth > 1); im.onerror = () => done(false); im.src = u;
}
PAGES.cameras = () => {
  const l = cams();
  return back('thuis', 'Thuis') + head('Camera’s') + (l.length ? `<div class="camg ${l.length === 1 ? 'een' : ''}">${l.map((c) => camBox(c, 10)).join('')}</div><p class="mu">Tik op een camera voor live beeld. Met Tegels aanpassen op je thuisscherm zet je hem daar ook neer.</p>` : '<section class="card"><h2>Geen camera gevonden</h2><p class="mu">Kijk in Home Assistant bij Instellingen, Apparaten en diensten of je camera er een camera-entiteit heeft en of die is ingeschakeld.</p></section>');
};
UP.cameras = 'thuis';

/* ---------- live ---------- */
let camL = null; /* de stroom van nu */
SHEETS.cam = () => {
  const c = ui.cam, l = cams(), v = camL || {}, p = camShot(c), n = l.length > 1;
  return `<div class="camv">${p.src ? `<img data-k="stil" class="camstil" alt="" src="${esc(p.src)}">` : ''}${v.how === 'mjpeg' ? `<img data-k="mj" class="camlive" data-live alt="Live beeld van ${esc(name(c))}" src="${esc(v.src)}">` : ''}${v.how === 'rtc' ? `<video data-k="vid" id="camvid" class="camlive ${v.on ? '' : 'weg'}" autoplay playsinline muted></video>` : ''}</div>
<div class="camtop"><span><b>${esc(name(c))}</b><span class="camst">${v.on ? '<i></i>Live' : v.fout ? 'Geen live beeld' : 'Verbinden'}</span></span>${v.on && v.how === 'rtc' && v.snd ? `<button class="rnd" aria-label="${v.loud ? 'Geluid uit' : 'Geluid aan'}" aria-pressed="${!!v.loud}" ${act('camsnd')}>${svg(SNDI[v.loud ? 1 : 0], 22)}</button>` : ''}<button class="rnd" aria-label="Sluiten" ${act('close')}>${svg(XI.close, 22)}</button></div>
${v.fout ? `<div class="camfout"><p>${esc(v.fout)}</p><button class="pill" ${act('camopen', c)}>Opnieuw</button></div>` : ''}${n ? `<button class="rnd camn l" aria-label="Vorige camera" ${act('camstep', -1)}>${svg(XI.left, 24)}</button><button class="rnd camn r" aria-label="Volgende camera" ${act('camstep', 1)}>${svg(XI.right, 24)}</button>` : ''}`;
};
function camStop() {
  const v = camL; camL = null; if (!v) return; clearTimeout(v.t);
  const e = document.querySelector('img.camlive'); if (e) e.src = ''; /* anders loopt een MJPEG-stroom op de achtergrond door */
  if (v.woke) fetchDone(call('call_service', { domain: 'eufy_security', service: 'stop_p2p_livestream', target: { entity_id: v.c } }));
  camHang(v);
}
const fetchDone = (p) => p.catch(() => {});
function camHang(v) { if (v.pc) { v.pc.onconnectionstatechange = v.pc.ontrack = v.pc.onicecandidate = null; v.pc.close(); v.pc = null; } if (v.sub) { delete subs[v.sub]; if (v.sock === ws) fetchDone(call('unsubscribe_events', { subscription: v.sub })); v.sub = 0; } }
async function camStart(c) {
  camStop(); if (!S[c]) return closeSheet(); const v = camL = { c, how: '', on: false, fout: '' }; touched = Date.now(); render();
  if (!live(c)) { v.fout = 'De camera is niet bereikbaar in Home Assistant.'; return render(); }
  /* Via de onofficiële Eufy-koppeling slaapt de camera tot je hem wekt. */
  if (plat(c) === 'eufy_security' && S[c].state !== 'streaming') {
    v.woke = true; const w = await call('call_service', { domain: 'eufy_security', service: 'start_p2p_livestream', target: { entity_id: c } }).catch(() => null); if (camL !== v) { if (w && !(camL && camL.c === c)) fetchDone(call('call_service', { domain: 'eufy_security', service: 'stop_p2p_livestream', target: { entity_id: c } })); return; }
  }
  const cap = await call('camera/capabilities', { entity_id: c }).catch(() => null); if (camL !== v) return;
  if (cap && (cap.frontend_stream_types || []).includes('web_rtc') && window.RTCPeerConnection) { try { await camRtc(v); return; } catch (e) { if (camL !== v) return; camHang(v); } }
  v.on = false; v.how = 'mjpeg'; v.src = camUrl(c, 'camera_proxy_stream') + '&t=' + Date.now(); v.t = setTimeout(() => camFail(v), 25000); render();
}
function camFail(v) { if (camL !== v || v.on) return; clearTimeout(v.t); v.how = ''; v.fout = 'Home Assistant krijgt nu geen beeld van deze camera. Werkt hij op batterijen, dan slaapt hij misschien.'; render(); }
/* Rechtstreeks via WebRTC: vloeiend en met weinig vertraging. Lukt dat niet binnen twaalf tellen, dan volgt de gewone stroom. */
function camRtc(v) {
  return new Promise((ok, no) => {
    const stuk = (m) => no(new Error(m)); v.t = setTimeout(() => stuk('te traag'), 12000);
    (async () => {
      const conf = await call('camera/webrtc/get_client_config', { entity_id: v.c }).catch(() => ({})); if (camL !== v) return;
      const pc = v.pc = new RTCPeerConnection(conf.configuration || {}); v.how = 'rtc'; let sess = '', mine = [], theirs = [];
      if (conf.dataChannel) pc.createDataChannel(conf.dataChannel);
      pc.addTransceiver('audio', { direction: 'recvonly' }); pc.addTransceiver('video', { direction: 'recvonly' }); const str = new MediaStream();
      const send = (x) => fetchDone(call('camera/webrtc/candidate', { entity_id: v.c, session_id: sess, candidate: x.toJSON() }));
      pc.onicecandidate = (e) => { if (e.candidate && e.candidate.candidate) sess ? send(e.candidate) : mine.push(e.candidate); };
      pc.ontrack = (e) => { str.addTrack(e.track); if (e.track.kind === 'audio') { v.snd = !e.track.muted; e.track.onunmute = () => { v.snd = true; soon(); }; } };
      pc.onconnectionstatechange = () => { if (camL !== v || pc !== v.pc || pc.connectionState !== 'failed') return; if (v.on) camStart(v.c); else stuk('geen verbinding'); };
      render(); const el = $('#camvid'); if (!el) return stuk('geen video'); el.srcObject = str; el.muted = true; el.onplaying = () => { if (camL !== v || v.on) return; clearTimeout(v.t); v.on = true; render(); ok(); }; fetchDone(el.play());
      const of = await pc.createOffer(); await pc.setLocalDescription(of); if (camL !== v) return;
      const id = seq; v.sub = id; v.sock = ws;
      subs[id] = async (m) => {
        if (camL !== v || pc !== v.pc) return;
        if (m.type === 'session') { sess = m.session_id; mine.splice(0).forEach(send); }
        else if (m.type === 'answer') { try { await pc.setRemoteDescription({ type: 'answer', sdp: m.answer }); for (const x of theirs.splice(0)) await fetchDone(pc.addIceCandidate(x)); } catch (e) { stuk(e.message); } }
        else if (m.type === 'candidate') { const x = typeof m.candidate === 'string' ? { candidate: m.candidate, sdpMid: '0' } : m.candidate; pc.remoteDescription ? fetchDone(pc.addIceCandidate(x)) : theirs.push(x); }
        else if (m.type === 'error') stuk(m.message);
      };
      await call('camera/webrtc/offer', { entity_id: v.c, offer: of.sdp });
    })().catch(no);
  }).finally(() => clearTimeout(v.t));
}
document.addEventListener('load', (e) => { if (e.target.matches && e.target.matches('img[data-live]') && camL && camL.how === 'mjpeg' && !camL.on) { clearTimeout(camL.t); camL.on = true; render(); } }, true);
document.addEventListener('error', (e) => { if (e.target.matches && e.target.matches('img[data-live]') && camL && camL.how === 'mjpeg' && e.target.getAttribute('src')) { camL.on = false; camFail(camL); } }, true);
ACT.camopen = (c) => { if (ui.grid) return; ui.cam = c; ui.sheet = 'cam'; camStart(c); };
ACT.camstep = (d) => { const l = cams(), i = l.indexOf(ui.cam); if (l.length) ACT.camopen(l[(i + +d + l.length) % l.length]); };
ACT.camsnd = () => { const e = $('#camvid'); if (!e || !camL) return; camL.loud = e.muted; e.muted = !e.muted; render(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) camStop(); else if (ui.sheet === 'cam') camStart(ui.cam); });
setInterval(() => {
  if (camL && ui.sheet !== 'cam') camStop();
  if (ui.sheet === 'cam' && Date.now() - touched > 300000) { closeSheet(); camStop(); toast('Live beeld gestopt na vijf minuten'); }
  if (!online || !ready || document.hidden || resting || ui.sheet === 'cam') return;
  for (const e of document.querySelectorAll('[data-cam]')) { const c = e.dataset.cam, p = camShot(c); if (live(c) && Date.now() - p.t > (p.bad ? 60 : +e.dataset.every * (zn && Date.now() - touched > 15000 ? 6 : 1)) * 1000) camGrab(c); }
}, 1000);
/* Spraak: laat de camera zien */
function sayCam(t) {
  const l = cams(); if (!l.length || !/\b(camera|cameras|camerabeeld|camera s)\b/.test(t) || /\b(uit|lamp|licht)\b/.test(t)) return null;
  const c = l.find((i) => t.includes(flat(name(i)))) || (l.length === 1 ? l[0] : ''); setTimeout(() => { if (c) ACT.camopen(c); else { closeSheet(); ACT.tab('cameras'); } }, 700); return c ? 'Hier is ' + name(c) : 'Hier zijn je camera’s';
}
