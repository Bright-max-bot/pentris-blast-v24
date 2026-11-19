//# 24-net-events.js - Reliable gameplay events (seq/ack), friend shadow board, connection quality
/* ---------- reliable gameplay events: sequence numbers, acks, de-duplication ---------- */
function sendRaw(m) { if (!chOpen() || net.hole) return false; try { net.ch.send(JSON.stringify(m)); proto.sent++; return true; } catch (e) { return false; } }
/** Sequenced event: kept in the outbox until the friend acknowledges it, so it survives a dropped link. */
function sendEv(m) {
  m.q = ++proto.tx; m.a = proto.rx; proto.out.push({ m, t: performance.now() });
  if (proto.out.length > NET.OUTBOX_MAX) { proto.out.shift(); proto.gap = true; }
  sendRaw(m);
}
function resendFrom(f) { const now = performance.now(); proto.out.forEach(e => { if (e.m.q >= f) { e.m.a = proto.rx; sendRaw(e.m); e.t = now; } }); }
function flushOutbox() {
  if (proto.gap && mp.match) { proto.gap = false; sendSnapshot(); }
  resendFrom(1); sendRaw({ t: 'ack', a: proto.rx });
}
const ackTo = a => { while (proto.out.length && proto.out[0].m.q <= a) proto.out.shift(); };
function scheduleAck() { if (!proto.ackT) proto.ackT = setTimeout(() => { proto.ackT = 0; sendRaw({ t: 'ack', a: proto.rx }); }, NET.ACK_MS); }
function onWire(raw) {
  if (net.hole) return;                                                      // test hook: simulates a dead link
  let m; try { m = JSON.parse(raw); } catch (e) { return; }
  if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
  net.lastRx = performance.now(); if (net.state === 'reconnecting') linkUp();
  if (Number.isInteger(m.a)) ackTo(m.a);
  switch (m.t) {
    case 'pi': sendRaw({ t: 'po', n: m.n }); return;
    case 'po': gotPong(m.n); return;
    case 'ack': return;
    case 'nk': resendFrom(m.f | 0); return;
    case 'rq': if (mp.match) sendSnapshot(); return;
    case 'bye': onLinkLost(true); return;
  }
  if (!Number.isInteger(m.q) || m.q < 1) return;
  if (m.q <= proto.rx) { proto.dup++; scheduleAck(); return; }                // duplicate or already applied
  if (m.q > proto.rx + 1) {                                                   // gap: hold it back and ask for the missing ones
    if (proto.buf.size < 200) proto.buf.set(m.q, m);
    if (net.lastRx - proto.nackAt > 1500) { proto.nackAt = net.lastRx; sendRaw({ t: 'nk', f: proto.rx + 1, a: proto.rx }); }
    return;
  }
  proto.rx = m.q; deliver(m);
  while (proto.buf.has(proto.rx + 1)) { const n = proto.buf.get(proto.rx + 1); proto.buf.delete(proto.rx + 1); proto.rx++; deliver(n); }
  proto.buf.forEach((_, q) => { if (q <= proto.rx) proto.buf.delete(q); });
  scheduleAck();
}
const clampN = (v, max) => Math.max(0, Math.min(max, Number.isFinite(+v) ? Math.floor(+v) : 0));
function deliver(m) {
  switch (m.t) {
    case 'hi': mp.oppName = String(m.n || 'Friend').slice(0, 14); renderReady(); break;
    case 'go': if (net.open && Number.isFinite(m.seed) && !(mp.match && !mp.ended)) startMatch(m.seed >>> 0); break;
    case 'p': case 'b': case 'pb': case 'pr': case 'pu': if (mp.match) oppEvent(m); break;
    case 'sn': if (mp.match) oppSnapshot(m); break;
    case 'ov':
      if (!mp.match) break;
      mp.opp.over = true; mp.opp.final = mp.opp.score = clampN(m.s, 1e7);
      updateOpp(); checkMatch(); break;
    case 'rm':
      mp.rm.opp = true;
      if (mp.ended) $('oNote').textContent = mp.oppName + ' wants a rematch.';
      if (!$('spec').hidden) updateSpec();
      maybeRematch(); break;
  }
}

/* ---------- the friend's board is a shadow rebuilt from events; it never touches your own board ---------- */
const EMPTY_ROWS = Array(N).fill('.'.repeat(N));
function hashRows(rows) { let h = 2166136261; const t = rows.join(''); for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
const boardRows = () => grid.map(row => row.map(c => c ? String.fromCharCode(48 + Math.max(0, PALETTE.indexOf(c))) : '.').join(''));
const cellsOk = (a, max) => Array.isArray(a) && a.length <= max && a.every(i => Number.isInteger(i) && i >= 0 && i < N * N);
function netEv(t, cells, k, q) {
  if (!mp.match) return;
  const m = { t, s: score, o: combo, h: hashRows(boardRows()) }; if (cells) m.c = cells; if (k !== undefined) m.k = k; if (q && q.length) { m.sx = q; m.sxv = 3; }
  sendEv(m);
}
function netPlaced(p, gx, gy) {
  if (p.bomb) netEv('b', [gy * N + gx]);
  else netEv('p', p.cells.map(([x, y]) => (gy + y) * N + gx + x), Math.max(0, PALETTE.indexOf(p.color)), p.spI >= 0 ? [((gy + p.cells[p.spI][1]) * N + gx + p.cells[p.spI][0]) * 8 + p.spK] : null);
}
function sendSnapshot() { if (mp.match) { const m = { t: 'sn', r: boardRows(), s: score, o: combo }, q = spList(); if (q.length) { m.sx = q; m.sxv = 3; } sendEv(m); } }
function requestSnap() { const now = performance.now(); if (now - proto.rqAt > 3000) { proto.rqAt = now; sendRaw({ t: 'rq' }); } }
let specFxId = 0;
function oppEvent(m) {
  const o = mp.opp, cells = Array.isArray(m.c) ? m.c : [];
  if (!cellsOk(cells, m.t === 'pr' ? 16 : 12)) { requestSnap(); return; }
  let g = (o.rows || EMPTY_ROWS).map(r => r.split('')), ok = true, acts = [];
  if (m.sx !== undefined && !qOk(m.sx, m.sxv)) { requestSnap(); return; }
  const sps = o.sp || (o.sp = {});
  const gone = [], at = i => [i / N | 0, i % N], wipe = (y, x) => { if (y >= 0 && x >= 0 && y < N && x < N) { if (g[y][x] !== '.') gone.push([y * N + x, g[y][x]]); g[y][x] = '.'; delete sps[y * N + x]; } };
  if (m.t === 'p') {
    const k = Number(m.k); if (!(k >= 0 && k < PALETTE.length)) ok = false;
    o.prev = o.rows; o.prevSp = Object.assign({}, sps); cells.forEach(i => { const [y, x] = at(i); if (g[y][x] !== '.') ok = false; g[y][x] = String.fromCharCode(48 + (k | 0)); });
    (m.sx || []).forEach(v => { const bits = m.sxv === 3 ? 3 : 2, mask = (1 << bits) - 1, i = v >> bits; if (cells.includes(i)) sps[i] = v & mask; });
    const rows = [], cols = [];
    for (let y = 0; y < N; y++) if (g[y].every(c => c !== '.')) rows.push(y);
    for (let x = 0; x < N; x++) if (g.every(r => r[x] !== '.')) cols.push(x);
    const plan = (rows.length || cols.length) ? specialPlan((x, y) => g[y][x] !== '.', (x, y) => sps[y * N + x] | 0, rows, cols) : { extra: new Set(), acts: [] };
    acts = plan.acts;
    rows.forEach(y => { for (let x = 0; x < N; x++) wipe(y, x); }); cols.forEach(x => { for (let y = 0; y < N; y++) wipe(y, x); });
    plan.extra.forEach(k2 => wipe((k2 / N) | 0, k2 % N));
  } else if (m.t === 'b' || m.t === 'pb') {
    if (m.t === 'b') o.prev = o.rows; else o.prev = null;
    const [cy, cx] = at(cells[0] | 0); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) wipe(cy + dy, cx + dx);
  } else if (m.t === 'pr') { o.prev = null; cells.forEach(i => { const [y, x] = at(i); wipe(y, x); }); }
  else if (m.t === 'pu') { if (o.prev) { g = o.prev.map(r => r.split('')); o.sp = o.prevSp || {}; } else ok = false; o.prev = null; }
  o.rows = g.map(r => r.join('')); o.score = clampN(m.s, 1e7); o.combo = clampN(m.o, 100);
  o.fx = { id: ++specFxId, placed: m.t === 'p' ? cells.slice() : [], gone };
  if (!ok || hashRows(o.rows) !== m.h) requestSnap();                       // shadow disagrees with the sender: ask for a snapshot
  updateOpp(); drawOpp(); if (acts.length) oppSpecialFx(acts);
}
function oppSnapshot(m) {
  if (!Array.isArray(m.r) || m.r.length !== N || !m.r.every(r => typeof r === 'string' && r.length === N && /^[.0-9:;<=>?@A-Za-z]*$/.test(r))) return;
  mp.opp.sp = {}; if (qOk(m.sx || [], m.sxv)) (m.sx || []).forEach(v => { const bits = m.sxv === 3 ? 3 : 2, mask = (1 << bits) - 1; mp.opp.sp[v >> bits] = v & mask; });
  mp.opp.rows = m.r.slice(); mp.opp.prev = null; mp.opp.score = clampN(m.s, 1e7); mp.opp.combo = clampN(m.o, 100); updateOpp(); drawOpp();
}

/* ---------- measured connection quality ---------- */
function startTimers() {
  stopTimersKeep(); net.pingT = setInterval(pingTick, NET.PING_MS); net.rtoT = setInterval(rtoTick, 1000); net.routeT = setInterval(probeRoute, 6000);
}
const stopTimersKeep = () => { ['pingT', 'rtoT', 'routeT'].forEach(k => { clearInterval(net[k]); net[k] = 0; }); };
function pingTick() {
  const now = performance.now();
  if (net.state === 'open' && now - net.lastRx > NET.DEAD_MS) enterReconnecting(false);       // silence: treat as an interruption, not a defeat
  if (chOpen()) {
    const id = ++net.pingId; net.pings.set(id, now); if (net.pings.size > 8) net.pings.delete(net.pings.keys().next().value);
    sendRaw({ t: 'pi', n: id });
  }
  renderNet();
}
function rtoTick() {
  const now = performance.now();
  if (chOpen()) { let n = 0; proto.out.forEach(e => { if (n < 50 && now - e.t > NET.RTO_MS) { e.m.a = proto.rx; sendRaw(e.m); e.t = now; n++; } }); }
  if (net.state === 'reconnecting') renderNet();
}
function gotPong(id) {
  const t0 = net.pings.get(id); if (t0 === undefined) return;
  net.pings.delete(id); [...net.pings.keys()].forEach(k => { if (k < id) net.pings.delete(k); });
  net.samples.push(performance.now() - t0); if (net.samples.length > 5) net.samples.shift();
  net.rtt = net.samples.reduce((a, b) => a + b, 0) / net.samples.length; renderNet();
}
/** Reads the selected ICE candidate pair to tell a direct path from a TURN relay. */
async function probeRoute() {
  const pc = net.pc; if (!pc || !pc.getStats) return;
  try {
    const st = await pc.getStats(); let pair = null;
    st.forEach(r => { if (r.type === 'transport' && r.selectedCandidatePairId) pair = st.get(r.selectedCandidatePairId); });
    if (!pair) st.forEach(r => { if (r.type === 'candidate-pair' && (r.selected || (r.nominated && r.state === 'succeeded'))) pair = r; });
    if (!pair) return;
    const l = st.get(pair.localCandidateId), r = st.get(pair.remoteCandidateId);
    if (!l || !r) return;                                                   // no verified pair yet: never guess a route
    net.route = l.candidateType === 'relay' || r.candidateType === 'relay' ? 'TURN Relay' : 'Direct P2P'; renderNet();
  } catch (e) { /* stats unavailable */ }
}
function gradeLink() {
  const miss = [...net.pings.values()].filter(t => performance.now() - t > 3500).length;
  if (!net.rtt || miss >= 2) return miss >= 2 ? 'Poor' : 'Checking';
  return net.rtt < 60 ? 'Excellent' : net.rtt < 120 ? 'Good' : net.rtt < 250 ? 'Fair' : 'Poor';
}
function netInfo() {
  if (net.state === 'lost' || (!net.pc && !net.open)) return { q: 'off', text: 'Disconnected' };
  if (net.state === 'reconnecting') return { q: 'reconnect', text: 'Reconnecting ' + Math.round((performance.now() - net.downAt) / 1000) + 's' };
  if (!net.open) return { q: 'connecting', text: 'Connecting' };
  const g = gradeLink();
  return { q: g.toLowerCase(), text: g + (net.rtt ? '  ' + Math.round(net.rtt) + ' ms' : '') + '  ' + (net.route || 'Checking route') };
}
function renderNet() {
  const i = netInfo();
  $('oNet').dataset.q = i.q; $('oNetTxt').textContent = i.text; $('readyNet').dataset.q = i.q; $('readyNetTxt').textContent = i.text;
}

