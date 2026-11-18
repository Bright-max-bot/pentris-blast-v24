//# 20-powerups.js - Power-ups (own board only): undo, shuffle, rescue, bomb
/* ==========================================================================
   Power-ups: limited uses per game, always confined to the player's own board
   ========================================================================== */
const PW_LIMITS = { solo: { bomb: 2, undo: 3, shuffle: 2, rescue: 1 }, versus: { bomb: 1, undo: 1, shuffle: 0, rescue: 1 } };
const PW_BTN = { bomb: 'pwBomb', undo: 'pwUndo', shuffle: 'pwShuffle', rescue: 'pwRescue' };
const RESCUE_CELLS = 6, STAT_KEYS = ['lines', 'bonus', 'bombs', 'bestCombo', 'bestScore', 'blocks'];
let pw = Object.assign({}, PW_LIMITS.solo), aim = null, snap = null, overTimer = 0;
function renderPw() {
  Object.keys(PW_BTN).forEach(k => {
    const b = $(PW_BTN[k]); b.querySelector('b').textContent = pw[k];
    b.classList.toggle('off', pw[k] <= 0 || (k === 'undo' && !snap)); b.classList.toggle('armed', k === 'bomb' && !!aim);
  });
}
function gate(k) {                                   // shared checks; never fires during a drag or outside play
  if (state !== 'play' || drag || cine.block) return false;
  if (pw[k] <= 0) { toast(k === 'shuffle' && mp.match ? 'Shuffle is off in versus' : 'No uses left'); return false; }
  return true;
}
function spend(k) {
  pw[k]--; prog.stats.pw[k]++; checkUnlocks(); renderPw(); syncAfterPw();
}
function syncAfterPw() {
  syncOccupancy(); refreshTray(); updateHud(); kick(260); Store.touch();
  if (mp.match) updateOpp();
  scheduleDeadCheck();
}
function scheduleDeadCheck() {
  clearTimeout(overTimer);
  if (state === 'play' && !tray.some(p => p && canFitAnywhere(p))) overTimer = setTimeout(() => { if (state === 'play' && !tray.some(p => p && canFitAnywhere(p))) gameOver(); }, 700);
}
function addScore(v) {
  score += v; if (score > prog.stats.bestScore) prog.stats.bestScore = score;
  if (score > best) { best = score; Store.touch(); }
}
function takeSnap() {
  snap = { sp: sp.map(r => r.slice()), spw: { n: spawn.n, last: spawn.last }, grid: grid.map(r => r.slice()), nums: nums.map(r => r.slice()), tray: tray.slice(), next: nextSet, score, combo, gl: gameLines, gc: gameBestCombo,
           G: Object.assign({}, G), msc: movesSinceClear, round: trayRound, rc: recentClears.slice(), best, st: STAT_KEYS.map(k => prog.stats[k]) };
}
/* Undo: one step back, and only while the move is the latest one. Statistics roll back with it. */
function undoMove() {
  if (!gate('undo')) return;
  if (!snap) { toast('Nothing to undo'); return; }
  const o = snap; snap = null; clearTimeout(overTimer);
  grid = o.grid; nums = o.nums; sp = o.sp; spawn.n = o.spw.n; spawn.last = o.spw.last; cineStop(true); tray = o.tray; nextSet = o.next; score = o.score; combo = o.combo; gameLines = o.gl; gameBestCombo = o.gc; G = o.G;
  movesSinceClear = o.msc; trayRound = o.round; recentClears = o.rc; best = o.best; Store.touch();
  STAT_KEYS.forEach((k, i) => { prog.stats[k] = o.st[i]; });
  clears = []; particles = []; fxAnims = []; texts = []; bd = null; pops.fill(0); ripT.fill(0); lastTier = 0;
  netEv('pu'); drawNext(); toast('Move undone'); sfx.pick(); vibrate(20);
  pw.undo--; prog.stats.pw.undo++; saveProgress(); renderPw(); syncAfterPw();
}
/* Shuffle: replaces the blocks still in the tray with a freshly vetted, solvable set. */
function shuffleTray() {
  if (!gate('shuffle') || !tray.some(Boolean)) return;
  const fresh = dealSet(false, trayRound);
  tray = tray.map((p, i) => p ? fresh[i] : null); snap = null;
  animateTrayIn(); toast('Blocks shuffled'); sfx.pick(); vibrate(20); spend('shuffle');
}
/* Board rescue: removes the few cells that hurt the board most (pockets, ragged edges). Needs a crowded board. */
function rescueBoard() {
  if (!gate('rescue')) return;
  if (fillRatio() < 0.5) { toast('Board is not in danger yet'); return; }
  const m = occ.slice(), now = performance.now(), gone = []; let n = 0;
  for (let k = 0; k < RESCUE_CELLS; k++) {
    let bc = Infinity, bx = -1, by = -1;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (!(m[y] >> x & 1)) continue;
      m[y] ^= 1 << x; const c = boardCost(m); m[y] ^= 1 << x;
      if (c < bc) { bc = c; bx = x; by = y; }
    }
    if (bx < 0) break;
    m[by] ^= 1 << bx; clears.push({ x: bx, y: by, color: grid[by][bx], t0: now + k * 55 }); grid[by][bx] = 0; nums[by][bx] = 0; sp[by][bx] = 0; n++; gone.push(by * N + bx);
  }
  netEv('pr', gone);
  burst(N / 2 - 0.5, N / 2 - 0.5, '#3fb59a', 12); snap = null;
  floatText('RESCUE  -' + n, view.size / 2, view.size / 2, '#3fb59a', 28); toast('Board rescue'); sfx.clear(3); vibrate([30, 30, 60]);
  spend('rescue');
}
/* Bomb clear: arm, aim on the board (the 3 x 3 area is previewed), then tap the preview to detonate. */
function cancelAim() { if (aim) { aim = null; renderPw(); kick(); } }
function armBomb() {
  if (aim) { cancelAim(); return; }
  if (!gate('bomb')) return;
  aim = { gx: -9, gy: -9, set: false, confirm: false }; renderPw(); toast('Aim on the board, tap the preview to fire'); kick();
}
function detonate(gx, gy) {
  const now = performance.now(); let n = 0, bonus = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = gx + dx, y = gy + dy;
    if (x < 0 || y < 0 || x >= N || y >= N || !grid[y][x]) continue;
    n++; clears.push({ x, y, color: grid[y][x], t0: now + (Math.abs(dx) + Math.abs(dy)) * 40 }); grid[y][x] = 0; sp[y][x] = 0;
    if (nums[y][x]) { bonus += nums[y][x] * 10; prog.stats.bonus++; G.nums++; nums[y][x] = 0; }
  }
  if (!n) { toast('Nothing to clear there'); aim.set = false; kick(); return; }
  aim = null; snap = null; G.bombs++; prog.stats.bombs++;
  addScore(n * 5 + bonus); netEv('pb', [gy * N + gx]);
  burst(gx, gy, '#ffffff', 14); burst(gx, gy, '#e8604c', 10); shakeBoard(); sfx.bomb(); famBomb(gx, gy); vibrate([40, 30, 80]);
  floatText('BOMB CLEAR', (gx + 0.5) * view.cell, (gy + 0.5) * view.cell, '#e8604c', 24);
  spend('bomb');
}
const aimCell = e => {
  const r = view.board.getBoundingClientRect(), lift = e.pointerType === 'touch' ? view.cell * 1.3 : 0;   // keep the preview clear of the finger
  return [Math.max(0, Math.min(N - 1, Math.floor((e.clientX - r.left) / view.cell))), Math.max(0, Math.min(N - 1, Math.floor((e.clientY - lift - r.top) / view.cell)))];
};
const aimTo = e => { const [x, y] = aimCell(e); if (x !== aim.gx || y !== aim.gy) { aim.gx = x; aim.gy = y; kick(); } };
view.board.addEventListener('pointerdown', e => {
  if (!aim || state !== 'play' || cine.block) return;
  e.preventDefault(); try { view.board.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  const [x, y] = aimCell(e);
  aim.confirm = aim.set && Math.abs(x - aim.gx) <= 1 && Math.abs(y - aim.gy) <= 1;   // tapping the preview arms the detonation
  if (!aim.confirm) { aim.set = false; aimTo(e); }
});
view.board.addEventListener('pointermove', e => {
  if (!aim || state !== 'play') return;
  if (aim.confirm) { const [x, y] = aimCell(e); if (Math.abs(x - aim.gx) > 1 || Math.abs(y - aim.gy) > 1) { aim.confirm = false; aim.set = false; } else return; }
  if (e.buttons || !aim.set) aimTo(e);
});
view.board.addEventListener('pointerup', e => {
  if (!aim || state !== 'play') return;
  if (aim.confirm) { aim.confirm = false; detonate(aim.gx, aim.gy); }
  else if (aim.gx >= 0) { aim.set = true; toast('Tap the preview to detonate'); kick(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') cancelAim(); });
$('pwBomb').onclick = armBomb; $('pwUndo').onclick = undoMove; $('pwShuffle').onclick = shuffleTray; $('pwRescue').onclick = rescueBoard;

