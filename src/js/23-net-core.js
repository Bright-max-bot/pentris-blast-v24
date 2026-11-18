//# 23-net-core.js - Versus core: pairing codes, TURN credentials, WebRTC connection, link state, ICE restart
/* ==========================================================================
   Versus: peer-to-peer over WebRTC. Phones pair by exchanging two short codes,
   so no server is involved. Both players receive the same seeded block stream.
   ========================================================================== */
const PALETTE = [...new Set(SHAPES.map(sh => sh.color))];
const mp = {
  match: false, ended: false, result: null, role: null, seed: 0, oppName: 'Friend',
  me: { over: false, final: 0 }, opp: { score: 0, combo: 0, rows: null, over: false, final: 0, sp: {} }, rm: { me: false, opp: false }
};
const net = { pc: null, ch: null, open: false, lostTimer: 0, state: 'idle', rtt: 0, samples: [], pings: new Map(), pingId: 0, route: '', gen: 0, code: null, es: null, downAt: 0, lastRx: 0, hole: false };
const NET = { GRACE_MS: 60000, PING_MS: 2000, RTO_MS: 2500, ACK_MS: 400, RESTART_MS: 8000, DEAD_MS: 12000, OUTBOX_MAX: 400 };
const proto = { tx: 0, rx: 0, out: [], buf: new Map(), ackT: 0, nackAt: 0, rqAt: 0, dup: 0, sent: 0, gap: false };
let vsView = 'choose', cdToken = 0, connTimer = 0;
const playerName = () => (settings.name || '').trim().slice(0, 14) || 'Player';

/* ---------- pairing codes ---------- */
const b64u = {
  enc(bytes) { let t = ''; bytes.forEach(b => { t += String.fromCharCode(b); }); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
  dec(str) {
    str = str.replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '=';
    const bin = atob(str), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
};
async function pipeBytes(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}
async function packCode(obj) {
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  if (typeof CompressionStream === 'function') return 'PB1.' + b64u.enc(await pipeBytes(raw, new CompressionStream('deflate-raw')));
  return 'PB0.' + b64u.enc(raw);
}
async function unpackCode(text) {
  const t = String(text).replace(/\s+/g, ''), dot = t.indexOf('.');
  const tag = t.slice(0, dot), bytes = b64u.dec(t.slice(dot + 1));
  let raw;
  if (tag === 'PB1') raw = await pipeBytes(bytes, new DecompressionStream('deflate-raw'));
  else if (tag === 'PB0') raw = bytes;
  else throw new Error('unknown code');
  const msg = JSON.parse(new TextDecoder().decode(raw));
  if (typeof msg.s !== 'string' || (msg.t !== 'o' && msg.t !== 'a')) throw new Error('bad code');
  return msg;
}

/* ---------- connection ---------- */
function iceDone(pc, timeoutMs = 3000) {
  return new Promise(resolve => {
    if (pc.iceGatheringState === 'complete') return resolve();
    const finish = () => { clearTimeout(timer); pc.removeEventListener('icegatheringstatechange', check); resolve(); };
    const check = () => { if (pc.iceGatheringState === 'complete') finish(); };
    const timer = setTimeout(finish, timeoutMs);
    pc.addEventListener('icegatheringstatechange', check);
  });
}
/**
 * Temporary Metered TURN credentials come from POST /api/turn on this deployment. The Metered secret key
 * never reaches the browser. Direct P2P is always tried first; TURN is added to the ICE configuration so the
 * browser falls back to it automatically. Google STUN stays in the list as a fallback.
 */
const TURN_CACHE_KEY = 'pb_metered_ice_v2';
const ICE_URL_RE = /^(stun|turn|turns):[A-Za-z0-9.\-\[\]:]+(\?transport=(udp|tcp))?$/i;
const STUN_SERVERS = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
let turnIceServers = [], turnFetchPromise = null, turnStatus = 'loading', turnExpiresAt = 0, turnNote = '', turnRetryAt = 0, turnRefreshTimer = 0, turnTest = '';
/** Accepts only well-formed ICE servers and rebuilds clean objects from them; throws if there is no usable TURN entry. */
function validateIceServers(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.iceServers)) throw new Error('Unexpected response from the relay service');
  const out = [];
  data.iceServers.slice(0, 6).forEach(sv => {
    if (!sv || typeof sv !== 'object') return;
    const urls = (Array.isArray(sv.urls) ? sv.urls : [sv.urls]).filter(u => typeof u === 'string' && u.length < 200 && ICE_URL_RE.test(u)).slice(0, 8);
    if (!urls.length) return;
    if (urls.some(u => /^turns?:/i.test(u))) {
      if (typeof sv.username !== 'string' || typeof sv.credential !== 'string' || !sv.username || !sv.credential || sv.username.length > 256 || sv.credential.length > 512) return;
      out.push({ urls, username: sv.username, credential: sv.credential });
    } else out.push({ urls });
  });
  if (!out.some(sv => sv.username)) throw new Error('The relay service returned no TURN credentials');
  const ttl = Number.isFinite(+data.expiryInSeconds) && +data.expiryInSeconds > 0 ? Math.min(+data.expiryInSeconds, 172800) : 3600;
  return { servers: out, ttl };
}
function renderTurnStatus() {
  const el = $('turnStatus'), dot = $('turnDot'); if (!el || !dot) return;
  let msg;
  if (turnTest) msg = turnTest;
  else if (turnStatus === 'ready') { const h = Math.max(0, (turnExpiresAt - Date.now()) / 3600000); msg = 'Credentials ready (renewed in ' + (h >= 1 ? Math.floor(h) + ' h' : Math.max(1, Math.round(h * 60)) + ' min') + ')'; }
  else if (turnStatus === 'error') msg = 'Relay unavailable: ' + turnNote + '. Direct P2P is still attempted.';
  else msg = 'Requesting temporary relay credentials...';
  el.textContent = msg; dot.dataset.s = turnStatus;
}
/**
 * Returns usable relay ICE servers (possibly none). mode: undefined = use what is valid, 'refresh' = fetch again
 * (credentials expiring or rejected), 'user' = explicit check. Always POST; failures never throw and never block the game.
 */
async function getTurnServers(mode) {
  const now = Date.now(), valid = turnIceServers.length > 0 && turnExpiresAt > now + 60000;
  if (valid && !mode) return turnIceServers;
  if (turnFetchPromise) return turnFetchPromise;
  if (mode !== 'user' && turnRetryAt > now) return valid ? turnIceServers : [];
  turnFetchPromise = (async () => {
    await Promise.resolve();                 // let turnFetchPromise be assigned before the cached path can finish and clear it
    try {
      if (!mode) {
        try {
          const cached = JSON.parse(sessionStorage.getItem(TURN_CACHE_KEY) || 'null');
          if (cached && cached.until > Date.now() + 60000) { const v = validateIceServers({ iceServers: cached.servers, expiryInSeconds: 1 }); turnIceServers = v.servers; turnExpiresAt = cached.until; turnStatus = 'ready'; scheduleTurnRefresh(); renderTurnStatus(); return turnIceServers; }
        } catch (e) { /* no usable cached credentials: ask the server */ }
      }
      const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 8000);
      let res;
      try { res = await fetch('/api/turn', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: '{}', cache: 'no-store', credentials: 'same-origin', signal: ctl.signal }); }
      finally { clearTimeout(tm); }
      let data = null; try { data = await res.json(); } catch (e) { /* not JSON */ }
      if (!res.ok) {
        const ra = +res.headers.get('Retry-After'); turnRetryAt = Date.now() + (ra > 0 ? Math.min(ra, 120) * 1000 : 15000);
        throw new Error(data && typeof data.error === 'string' ? data.error.slice(0, 160) : 'The relay service answered HTTP ' + res.status);
      }
      const v = validateIceServers(data);
      turnIceServers = v.servers; turnExpiresAt = Date.now() + Math.max(60000, v.ttl * 1000 - 120000); turnStatus = 'ready'; turnNote = '';
      try { sessionStorage.setItem(TURN_CACHE_KEY, JSON.stringify({ servers: turnIceServers, until: turnExpiresAt })); } catch (e) { /* cache is optional */ }
      scheduleTurnRefresh(); renderTurnStatus(); return turnIceServers;
    } catch (e) {
      turnRetryAt = Math.max(turnRetryAt, Date.now() + 15000);
      turnNote = e && e.name === 'AbortError' ? 'the relay service did not answer' : String((e && e.message) || 'service unreachable').replace(/\.$/, '');
      if (turnIceServers.length && turnExpiresAt > Date.now() + 60000) return turnIceServers;   // keep credentials that are still valid
      turnIceServers = []; turnExpiresAt = 0; turnStatus = 'error'; renderTurnStatus(); return [];
    } finally { turnFetchPromise = null; }
  })();
  return turnFetchPromise;
}
/** Fetches fresh credentials shortly before the current ones expire. */
function scheduleTurnRefresh() {
  clearTimeout(turnRefreshTimer);
  if (!turnExpiresAt) return;
  turnRefreshTimer = setTimeout(() => { getTurnServers('refresh').catch(() => {}); }, Math.min(2147000000, Math.max(30000, turnExpiresAt - Date.now() - 60000)));
}
function iceConfig(relays) {
  relays = relays || [];
  const hasRelay = relays.some(sv => sv.username);
  return { iceServers: STUN_SERVERS.concat(relays), iceTransportPolicy: settings.relay && hasRelay ? 'relay' : 'all' };
}
/** Brings a live connection up to date with the newest credentials (used before an ICE restart and after a rejection). */
async function refreshRelayFor(pc, mode) {
  if (!pc || pc.connectionState === 'closed') return;
  const before = turnIceServers, relays = await getTurnServers(mode);
  if (relays !== before || mode) { try { pc.setConfiguration(iceConfig(relays)); } catch (e) { /* configuration cannot change in this state */ } }
}
/** Real end-to-end check: asks the TURN server for a relay address, which only succeeds with valid credentials. */
function testRelay(servers) {
  return new Promise(resolve => {
    const t0 = performance.now(); let pc, done = false, code = 0;
    const fin = (ok, why) => { if (done) return; done = true; clearTimeout(tm); try { pc.close(); } catch (e) { /* closed */ } resolve({ ok, ms: performance.now() - t0, why }); };
    const tm = setTimeout(() => fin(false, code ? 'server error ' + code : 'timed out'), 8000);
    try {
      pc = new RTCPeerConnection({ iceServers: servers, iceTransportPolicy: 'relay' }); pc.createDataChannel('t');
      pc.onicecandidate = e => { if (e.candidate && e.candidate.type === 'relay') fin(true, ''); else if (!e.candidate) fin(false, code ? 'server error ' + code : 'no relay candidate'); };
      pc.onicecandidateerror = e => { code = e.errorCode || code; };
      pc.createOffer().then(o => pc.setLocalDescription(o)).catch(() => fin(false, 'browser error'));
    } catch (e) { fin(false, 'browser error'); }
  });
}
function warmTurnCredentials() { getTurnServers().catch(() => {}); }
const chOpen = () => !!net.ch && net.ch.readyState === 'open';
function resetProto() { clearTimeout(proto.ackT); Object.assign(proto, { tx: 0, rx: 0, out: [], buf: new Map(), ackT: 0, nackAt: 0, rqAt: 0, dup: 0, sent: 0, gap: false }); }
function stopTimers() { ['lostTimer', 'graceTimer', 'restartTimer', 'pingT', 'rtoT', 'routeT'].forEach(k => { clearTimeout(net[k]); clearInterval(net[k]); net[k] = 0; }); }
function closeNet() {
  stopTimers(); if (net.es) { net.es.close(); net.es = null; }
  const { pc, ch } = net; net.pc = net.ch = null; net.open = false; net.state = 'idle'; net.code = null; net.route = ''; net.rtt = 0; net.samples = []; net.pings.clear();
  if (ch) { ch.onopen = ch.onclose = ch.onmessage = null; try { ch.close(); } catch (e) { /* already closed */ } }
  if (pc) { pc.onconnectionstatechange = pc.ondatachannel = null; try { pc.close(); } catch (e) { /* already closed */ } }
}
async function newPeer() {
  closeNet(); resetProto(); net.gen = 0;
  const relays = await getTurnServers();
  if (settings.relay && !relays.length) toast('Relay unavailable. Trying a direct connection');
  const pc = new RTCPeerConnection(iceConfig(relays));
  net.pc = pc; renderNet();
  pc.onicecandidateerror = e => {                               // 401 / 438: the relay rejected our credentials, so ask for fresh ones
    if (net.pc === pc && (e.errorCode === 401 || e.errorCode === 438) && /^turns?:/i.test(e.url || '')) refreshRelayFor(pc, 'refresh').catch(() => {});
  };
  pc.onconnectionstatechange = () => {
    if (net.pc !== pc) return;
    const st = pc.connectionState;
    if (st === 'connected') { clearTimeout(net.lostTimer); if (net.state === 'reconnecting') pingTick(); } else if (st === 'disconnected') linkDown(false); else if (st === 'failed') linkDown(true);
  };
  return pc;
}
function bindChannel(ch) {
  net.ch = ch;
  ch.onopen = () => {
    net.open = true; net.state = 'open'; net.lastRx = performance.now(); clearTimeout(connTimer); sigClose();
    sendEv({ t: 'hi', n: playerName() }); showVsView('ready'); startTimers(); probeRoute(); sessionWatch(); renderNet();
  };
  ch.onclose = () => linkDown(true);
  ch.onmessage = e => onWire(e.data);
}

/* ---------- link state: connected, reconnecting, lost ---------- */
/** Called only when a frame actually arrives, so a path that merely looks connected is never trusted. */
function linkUp() {
  clearTimeout(net.lostTimer);
  if (net.state !== 'reconnecting' || !chOpen()) return;
  clearTimeout(net.graceTimer); clearInterval(net.restartTimer); net.state = 'open'; net.lastRx = performance.now();
  toast('Reconnected'); flushOutbox(); probeRoute(); renderNet(); if (mp.me.over && !mp.ended) renderOver();
}
function linkDown(failed) {
  if (!net.pc) return;
  if (!net.open) { if (failed) onLinkLost(); return; }                 // pairing never completed
  if (mp.match && !mp.ended) { enterReconnecting(failed); return; }
  if (failed) onLinkLost(); else { clearTimeout(net.lostTimer); net.lostTimer = setTimeout(onLinkLost, 6000); }
}
/** A network interruption is not a game over: both boards keep running while the link is repaired. */
function enterReconnecting(failed) {
  if (net.state !== 'reconnecting') {
    net.state = 'reconnecting'; net.downAt = performance.now();
    clearTimeout(net.graceTimer); net.graceTimer = setTimeout(() => onLinkLost(false), NET.GRACE_MS);
    toast('Connection interrupted. Keep playing'); if (mp.me.over && !mp.ended) renderOver();
  }
  if (failed && net.pc) refreshRelayFor(net.pc, 'refresh').catch(() => {});
  if (mp.role === 'host' && net.code) { clearInterval(net.restartTimer); net.restartTimer = setInterval(restartIce, NET.RESTART_MS); if (failed) restartIce(); }
  updateOpp(); renderNet();
}
/** Genuine loss: the friend left, or the link stayed down past the grace period. */
function onLinkLost(deliberate) {
  if (!net.pc && !net.ch) return;
  closeNet(); net.state = 'lost';
  if (mp.match) {
    if (!mp.ended) { mp.opp.gone = true; updateOpp(); if (mp.me.over) endMatch('left'); else toast(mp.oppName + ' disconnected. Keep playing'); }
  } else if ($('versus').classList.contains('open')) { showVsView('choose'); toast('Connection lost'); }
  renderNet();
}

/* ---------- ICE restart over the pairing channel (6-digit matches) ---------- */
async function restartIce() {
  const pc = net.pc; if (!pc || !net.code || (pc.signalingState !== 'stable' && pc.signalingState !== 'have-local-offer')) return;
  try {
    const g = ++net.gen;
    await refreshRelayFor(pc);
    await pc.setLocalDescription(await pc.createOffer({ iceRestart: true })); await iceDone(pc, 8000);
    await sigPublish(net.code, 'R|' + await packCode({ t: 'o', s: pc.localDescription.sdp, g }));
  } catch (e) { /* offline: the next attempt retries */ }
}
function sessionWatch() {
  if (!net.code || net.es) return;
  const es = new EventSource(SIGNAL.base + '/' + topicFor(net.code) + '/sse?since=2m'), seen = new Set(); net.es = es;
  es.onmessage = async e => {
    try {
      const d = JSON.parse(e.data); if (d.event !== 'message' || seen.has(d.id)) return; seen.add(d.id);
      const text = String(d.message || ''), kind = text.charAt(0), pc = net.pc; if ((kind !== 'R' && kind !== 'X') || !pc) return;
      const msg = await unpackCode(text.slice(2)), g = msg.g | 0;
      if (kind === 'R' && mp.role === 'guest' && g > net.gen) {
        net.gen = g; await refreshRelayFor(pc); await pc.setRemoteDescription({ type: 'offer', sdp: msg.s }); await pc.setLocalDescription(await pc.createAnswer()); await iceDone(pc, 8000);
        await sigPublish(net.code, 'X|' + await packCode({ t: 'a', s: pc.localDescription.sdp, g }));
        if (pc.connectionState === 'connected') pingTick();
      } else if (kind === 'X' && mp.role === 'host' && g === net.gen && pc.signalingState === 'have-local-offer') {
        await pc.setRemoteDescription({ type: 'answer', sdp: msg.s }); if (pc.connectionState === 'connected') pingTick();
      }
    } catch (err) { /* ignore malformed or stale signalling */ }
  };
}

