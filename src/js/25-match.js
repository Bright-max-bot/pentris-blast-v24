//# 25-match.js - Match flow, spectator, opponent panel, versus dialog
/* ---------- match flow ---------- */
function startMatch(seed) {
  mp.match = true; mp.ended = false; mp.result = null; mp.seed = seed;
  mp.me = { over: false, final: 0 }; mp.opp = { score: 0, combo: 0, rows: null, over: false, final: 0, gone: false, sp: {} }; mp.rm = { me: false, opp: false };
  closeModal('versus'); $('menu').hidden = true; $('over').hidden = true; hideSpectate();
  state = 'count'; resetBoardState(); updateOpp(); drawOpp();
  const token = ++cdToken;
  const box = $('count'), num = $('countN'); box.hidden = false;
  let n = 3;
  const tick = () => {
    if (token !== cdToken) return;
    if (n > 0) { num.textContent = n--; setTimeout(tick, 750); }
    else { num.textContent = 'GO'; setTimeout(() => { if (token !== cdToken) return; box.hidden = true; state = 'play'; startMusic(); }, 450); }
  };
  tick();
}
/** The result is decided identically on both phones once both players are out of moves. */
function checkMatch() {
  if (!mp.match || mp.ended) return;
  const me = mp.me, op = mp.opp;
  // Each player keeps playing until they have no moves left; only then is the winner decided.
  if (me.over && op.over) endMatch(me.final > op.final ? 'win' : me.final < op.final ? 'lose' : 'draw');
}
function endMatch(result) {
  if (mp.ended) return;
  mp.ended = true; mp.result = result;
  if (state === 'play' || state === 'count') { state = 'over'; stopMusic(); combo = 0; updateHud(); countGame(); }
  const st = prog.stats;
  if (result === 'win') { st.wins++; st.mMargin = Math.max(st.mMargin, mp.me.final - mp.opp.final); addXp(40); }
  else if (result === 'lose') st.losses++; else if (result === 'draw') st.draws++; else st.disc++;
  checkUnlocks(); Store.touch(true);
  if (result === 'win') { sfx.clear(4); vibrate([30, 20, 60]); } else sfx.over();
  renderOver();
}
function maybeRematch() {
  if (mp.rm.me && mp.rm.opp && mp.role === 'host') {
    const seed = (Math.random() * 4294967296) >>> 0;
    sendEv({ t: 'go', seed }); startMatch(seed);
  }
}
function leaveMatch() {
  sendRaw({ t: 'bye' }); cdToken++; $('count').hidden = true;
  mp.match = false; mp.ended = false;
  setTimeout(closeNet, 150);
  stopMusic(); state = 'menu'; $('over').hidden = true; hideSpectate(); layout(); showMenu();
}
let leaveArmed = false, leaveTimer;
function confirmLeave() {
  if (!leaveArmed) { leaveArmed = true; toast('Tap again to leave the match'); leaveTimer = setTimeout(() => { leaveArmed = false; }, 2000); }
  else { clearTimeout(leaveTimer); leaveArmed = false; leaveMatch(); }
}

/* ---------- spectator: after you are out, watch your friend's board live while they finish ---------- */
const spec = { parts: [], pops: new Float32Array(N * N), clr: [], raf: 0, last: 0, seen: 0, rows: null, W: 0 };
function showSpectate() {
  $('over').hidden = true;
  if ($('spec').hidden) { spec.seen = mp.opp.fx ? mp.opp.fx.id : 0; spec.parts = []; spec.clr = []; spec.pops.fill(0); spec.rows = mp.opp.rows ? mp.opp.rows.slice() : null; }
  $('spec').hidden = false; updateSpec(); kickSpec();
}
function hideSpectate() { if (spec.raf) { cancelAnimationFrame(spec.raf); spec.raf = 0; } $('spec').hidden = true; }
function updateSpec() {
  if ($('spec').hidden) return;
  const op = mp.opp, d = mp.me.final - op.score, n = mp.oppName;
  $('specOppL').textContent = n; $('specOpp').textContent = op.score; $('specMe').textContent = mp.me.final;
  $('specDiff').textContent = d > 0 ? 'You lead by ' + d : d < 0 ? n + ' leads by ' + (-d) : 'Level';
  $('specNet').textContent = netInfo().text;
  $('specNote').textContent = net.state === 'reconnecting' ? 'The connection to ' + n + ' was interrupted. Waiting for it to come back...'
    : mp.rm.me ? 'Rematch queued. It starts as soon as ' + n + ' is done and agrees.'
    : mp.rm.opp ? n + ' wants a rematch. Tap Play again to queue yours.'
    : 'You are out. Watching ' + n + ' play. Queue a rematch while you wait.';
  const b = $('specRematch'); b.disabled = mp.rm.me; b.querySelector('span').textContent = mp.rm.me ? 'Rematch queued' : 'Play again';
  const st = streakTier(op.combo), chip = $('specChip');
  chip.hidden = st === 0; if (st) { chip.textContent = STREAK_TIERS[st].name + ' x' + op.combo; chip.style.setProperty('--sc', STREAK_TIERS[st].col); }
}
function specBoardRows() { return mp.opp.rows || EMPTY_ROWS; }
function kickSpec() { if (!spec.raf && !$('spec').hidden) { spec.last = 0; spec.raf = requestAnimationFrame(specStep); } }
function specStep(t) {
  spec.raf = 0; if ($('spec').hidden) return;
  const dt = Math.min(50, t - (spec.last || t)); spec.last = t; const f = dt / 16.67;
  const cv = $('specCv'), W = cv.clientWidth; if (!W) { spec.raf = requestAnimationFrame(specStep); return; }
  const s = W / N, rows = specBoardRows(), fx = mp.opp.fx;
  if (fx && fx.id !== spec.seen) {                                           // a new move from the friend: animate it
    spec.seen = fx.id;
    fx.placed.forEach(i => { spec.pops[i] = 1; if (Math.random() < 0.6) burst(i % N, (i / N) | 0, PALETTE[(rows[(i / N) | 0][i % N].charCodeAt(0) - 48)] || '#fff', 1, true, spec.parts, s); });
    fx.gone.forEach(([i, ch]) => { spec.clr.push({ i, col: PALETTE[ch.charCodeAt(0) - 48] || '#888', life: 1 }); burst(i % N, (i / N) | 0, PALETTE[ch.charCodeAt(0) - 48] || '#fff', 2, false, spec.parts, s); });
    if (fx.gone.length >= 6) ringFx(W / 2, W / 2, W * 0.45, curFx().c ? curFx().c[0] : '#ffd36a', false, spec.parts);
  }
  const { c } = fitCanvas(cv);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const ch = rows[y][x], i = y * N + x;
    if (ch === '.') { c.fillStyle = '#1c2129'; roundRect(c, x * s + 1, y * s + 1, s - 2, s - 2, s * 0.18); c.fill(); continue; }
    const pp = spec.pops[i]; if (pp > 0) spec.pops[i] = Math.max(0, pp - dt / 280);
    drawBlock(c, x * s, y * s, s, PALETTE[ch.charCodeAt(0) - 48] || '#888', 1, 1 + 0.28 * Math.sin(pp * Math.PI) - (pp > 0 ? 0 : 0));
  }
  spec.clr.forEach(g => { g.life -= dt / 320; if (g.life > 0) drawBlock(c, (g.i % N) * s, ((g.i / N) | 0) * s, s, g.col, g.life, g.life); });
  spec.clr = spec.clr.filter(g => g.life > 0);
  if (spec.parts.length) {
    spec.parts.forEach(p => { p.x += p.vx * f; p.y += p.vy * f; p.vy += s * 0.012 * f * (p.g === undefined ? 1 : p.g); p.r += (p.vr || 0) * f; p.life -= dt / 1000 * (p.d || 1.8); });
    spec.parts = spec.parts.filter(p => p.life > 0); spec.parts.forEach(p => drawParticle(c, p)); c.globalAlpha = 1;
  }
  const busy = spec.parts.length || spec.clr.length || spec.pops.some(v => v > 0);
  if (busy) spec.raf = requestAnimationFrame(specStep);
}

/* ---------- opponent panel ---------- */
function updateOpp() {
  $('oName').textContent = mp.oppName; $('oSc').textContent = mp.opp.score;
  const diff = score - mp.opp.score;
  $('oState').textContent = mp.opp.gone && !mp.opp.over ? 'Disconnected' : net.state === 'reconnecting' && !mp.opp.over ? 'Connection interrupted'
    : mp.opp.over
    ? (score > mp.opp.final ? mp.oppName + ' is out. You are ahead' : mp.oppName + ' is out. Beat ' + mp.opp.final)
    : diff > 0 ? 'You lead by ' + diff : diff < 0 ? mp.oppName + ' leads by ' + (-diff) : 'Level';
  if (!$('spec').hidden) updateSpec();
}
function drawOpp() {
  if (!$('spec').hidden) kickSpec();
  const cv = $('oppCv'); if (!cv.clientWidth) return;
  const { c, w } = fitCanvas(cv), s = w / N, rows = mp.opp.rows;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const ch = rows ? rows[y][x] : '.';
    c.fillStyle = ch === '.' ? '#1c2129' : (PALETTE[ch.charCodeAt(0) - 48] || '#888');
    c.fillRect(x * s + 0.6, y * s + 0.6, s - 1.2, s - 1.2);
    const k = ch === '.' ? 0 : (mp.opp.sp || {})[y * N + x];
    if (k) { c.fillStyle = k === 2 ? '#9ff0ff' : k === 3 ? '#ffe28a' : k === 4 ? '#dba2ff' : '#ff7a2e'; c.beginPath(); c.arc((x + 0.5) * s, (y + 0.5) * s, s * 0.22, 0, 7); c.fill(); }
  }
}
/** The friend's special block went off: a quick matching flash on their board (the result itself is already in their shadow board). */
let oppZapT = 0;
function oppSpecialFx(acts) {
  const cv = $('oppCv'), cls = acts.some(a => a.k === 2) ? 'zapL' : 'zapB';
  cv.classList.add(cls); clearTimeout(oppZapT); oppZapT = setTimeout(() => cv.classList.remove('zapL', 'zapB'), 450);
  const kinds = acts.map(a => a.k); const detail = kinds.includes(2) ? ' used a Lightning Block' : kinds.includes(4) ? ' detonated a Mega Bomb' : kinds.includes(3) ? ' triggered a Cross Bomb' : ' detonated a Bomb Block'; toast(mp.oppName + detail);
}

/* ---------- versus dialog ---------- */
function showVsView(v) {
  vsView = v;
  document.querySelectorAll('.vs-view').forEach(el => { el.hidden = el.dataset.view !== v; });
  if (v === 'ready') renderReady();
}
function renderReady() {
  $('readyName').textContent = mp.oppName; renderNet();
  const host = mp.role === 'host';
  $('vsStart').hidden = !host; $('readyWait').hidden = host;
}
function vsStatus(id, msg, isError) { const el = $(id); el.textContent = msg || ''; el.classList.toggle('err', !!isError); }
async function vsHostLong() {
  initAudio(); mp.role = 'host'; $('hostCode').value = ''; $('hostReply').value = '';
  showVsView('host'); vsStatus('hostStatus', 'Creating your code...');
  try {
    const pc = await newPeer();
    bindChannel(pc.createDataChannel('pb', { ordered: true }));
    await pc.setLocalDescription(await pc.createOffer());
    await iceDone(pc, 8000);
    $('hostCode').value = await packCode({ t: 'o', s: pc.localDescription.sdp });
    vsStatus('hostStatus', 'Ready. Send the code, then paste the reply.');
  } catch (e) { vsStatus('hostStatus', 'This browser cannot create a match code.', true); }
}
async function vsHostConnect() {
  try {
    const msg = await unpackCode($('hostReply').value);
    if (msg.t !== 'a' || !net.pc) throw new Error('wrong code');
    await net.pc.setRemoteDescription({ type: 'answer', sdp: msg.s });
    vsStatus('hostStatus', 'Connecting...');
  } catch (e) { vsStatus('hostStatus', 'That reply code is not valid. Ask your friend to send it again.', true); }
}
async function vsJoinCreate() {
  initAudio(); mp.role = 'guest'; $('joinReply').value = '';
  vsStatus('joinStatus', 'Creating your reply...');
  try {
    const msg = await unpackCode($('joinCode').value);
    if (msg.t !== 'o') throw new Error('wrong code');
    const pc = await newPeer();
    pc.ondatachannel = e => bindChannel(e.channel);
    await pc.setRemoteDescription({ type: 'offer', sdp: msg.s });
    await pc.setLocalDescription(await pc.createAnswer());
    await iceDone(pc, 8000);
    $('joinReply').value = await packCode({ t: 'a', s: pc.localDescription.sdp });
    vsStatus('joinStatus', 'Send this reply to the host and keep this screen open.');
  } catch (e) { vsStatus('joinStatus', 'That code is not valid. Ask the host to send it again.', true); }
}
