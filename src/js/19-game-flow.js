//# 19-game-flow.js - placePiece, afterMove, game over, over screen, start/reset, session restore
function placePiece(i, gx, gy) {
  takeSnap(); runTick();
  const p = tray[i]; tray[i] = null;
  const now = performance.now(), fresh = new Set(), fillBefore = fillRatio();
  let lines = 0, parts, total, cleared = false, cx = 0, cy = 0, perfect = false, hold = false;
  const takeNumber = (x, y) => { if (!nums[y][x]) return 0; const v = nums[y][x]; prog.stats.bonus++; G.nums++; nums[y][x] = 0; return v; };

  if (p.bomb) {
    let n = 0, numSum = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = gx + dx, y = gy + dy;
      if (x >= 0 && y >= 0 && x < N && y < N && grid[y][x]) {
        n++; clears.push({ x, y, color: grid[y][x], t0: now + (Math.abs(dx) + Math.abs(dy)) * 40 }); grid[y][x] = 0; sp[y][x] = 0; numSum += takeNumber(x, y);
      }
    }
    burst(gx, gy, '#ffffff', 14); burst(gx, gy, '#e8604c', 10);
    prog.stats.bombs++; movesSinceClear = 0; noteMove(true); cleared = true; vibrate([40, 30, 80]); shakeBoard(); sfx.bomb(); famBomb(gx, gy);
    parts = [{ label: 'Bomb blast (' + n + ' cells)', v: n * SC.BOMB_CELL }];
    if (numSum) parts.push({ label: 'Number bonus', v: numSum * SC.NUM });
    if (n && grid.every(r => r.every(v => !v))) { parts.push({ label: 'Perfect clear', v: SC.BOARD }); G.sweeps++; perfect = true; }
    total = parts.reduce((a, q) => a + q.v, 0);
    floatText('BLAST', (gx + 0.5) * view.cell, (gy + 0.5) * view.cell, '#e8604c', 24);
  } else {
    p.cells.forEach(([x, y], i2) => {
      grid[gy + y][gx + x] = p.color; pops[(gy + y) * N + gx + x] = now;
      nums[gy + y][gx + x] = i2 === p.numI ? p.numV : 0; sp[gy + y][gx + x] = i2 === p.spI ? p.spK : 0; fresh.add((gy + y) * N + gx + x);
    });
    if (isBombKind(p.spK)) sfx.fuse(p.spK);
    placeFx(p, gx, gy);
    const rows = [], cols = [], doomed = new Map();
    for (let y = 0; y < N; y++) if (grid[y].every(Boolean)) rows.push(y);
    for (let x = 0; x < N; x++) if (grid.every(r => r[x])) cols.push(x);
    lines = rows.length + cols.length;
    const addCell = (x, y, d) => { const k = y * N + x; if (!doomed.has(k) || doomed.get(k) > d) doomed.set(k, d); };
    rows.forEach(y => { for (let x = 0; x < N; x++) addCell(x, y, x * 22); });
    cols.forEach(x => { for (let y = 0; y < N; y++) addCell(x, y, y * 22); });
    const plan = lines ? specialPlan((x, y) => !!grid[y][x], (x, y) => sp[y][x], rows, cols) : { extra: new Set(), acts: [] };
    plan.acts.forEach(a => { plan.extra.forEach(k => {                         // bomb: its 3 x 3 area; Lightning: every block on the board
      const ex = k % N, ey = (k / N) | 0, reach = bombReach(a.k, a.x, a.y, ex, ey);
      if (a.k === 2) addCell(ex, ey, 60 + Math.round(Math.hypot(ex - a.x, ey - a.y) * 35)); else if (reach >= 0) addCell(ex, ey, 60 + reach * 35);
    }); });
    const bombs = plan.acts.filter(a => isBombKind(a.k)), lights = plan.acts.filter(a => a.k === 2); hold = lights.length > 0; plan.acts.forEach(a => { G.kinds = (G.kinds | 0) | (1 << a.k); G.specials = (G.specials | 0) + 1; if (a.k === 2) G.nl = (G.nl | 0) + 1; else G.nb = (G.nb | 0) + 1; });
    let numSum = 0, filled = 0, sx = 0, sy = 0;
    doomed.forEach((d, k) => { numSum += nums[(k / N) | 0][k % N]; sx += (k % N) + 0.5; sy += ((k / N) | 0) + 0.5; });
    if (doomed.size) { cx = sx / doomed.size * view.cell; cy = sy / doomed.size * view.cell; }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (grid[y][x]) filled++;
    const sc = scoreMove({ cells: p.cells.length, rows: rows.length, cols: cols.length, combo, numbers: numSum, board: lines > 0 && filled === doomed.size && !lights.length, bombs: bombs.length, bombPts: bombs.reduce((t, a) => t + SPECIAL.pts[a.k], 0), lights: lights.length });
    parts = sc.parts; total = sc.total;
    if (lines) {
      cleared = true; prog.stats.lines += lines; gameLines += lines; movesSinceClear = 0; noteMove(true);
      if (!hold) { rows.forEach(y => waves.push({ k: 'r', i: y, t0: now + 60 })); cols.forEach(x => waves.push({ k: 'c', i: x, t0: now + 60 })); }
      doomed.forEach((d, k) => {
        const x = k % N, y = (k / N) | 0;
        clears.push({ x, y, color: sp[y][x] ? SPR[sp[y][x]] : grid[y][x], t0: hold ? 1e15 : now + 60 + d }); grid[y][x] = 0; sp[y][x] = 0; takeNumber(x, y);
      });
      if (!calm() && settings.fx > 0) {                       // neighbours of the cleared cells ripple outward as if the board settles
        const ks = [...doomed.keys()];
        for (let yy = 0; yy < N; yy++) for (let xx = 0; xx < N; xx++) if (grid[yy][xx]) {
          let dm = 9; for (const k of ks) { const d = Math.max(Math.abs(xx - k % N), Math.abs(yy - ((k / N) | 0))); if (d < dm) dm = d; }
          if (dm <= 2) ripT[yy * N + xx] = now + 140 + dm * 55 + (hold ? 1500 : 0);
        }
      }
      combo = sc.combo; G.missed = 0; gameBestCombo = Math.max(gameBestCombo, combo);
      if (combo > prog.stats.bestCombo) prog.stats.bestCombo = combo;
      if (!mp.match && !G.shield && (combo === 4 || combo === 8 || combo === 12 || combo === 16)) { G.shield = 1; floatText('Shield ready', cx, cy + view.cell * 2.3, '#7be3ff', 20); }
      if (parts.some(q => q.label === 'Perfect clear')) { G.sweeps++; perfect = true; }
      if (combo > 1) comboFx(cx, cy + view.cell * 1.15);
      vibrate(lines >= 3 ? [30, 20, 60, 20, 90] : lines > 1 ? [30, 20, 60] : 40); if (!hold) { sfx.clear(lines); catVoice(lines, cx, cy); famClear(cx, cy, lines, [...doomed.keys()].map(k => [k % N, (k / N) | 0])); }
      if (lines > 1 && !hold) shakeBoard();
      if (!hold && !calm()) {                                  // impact flash grows with the number of lines; multi-line clears add a ring
        flashes.push({ t0: performance.now(), dur: 240 + lines * 50, x: cx, y: cy, r: view.cell * (2.2 + lines * 1.3), rgb: '255,235,170' });
        if (lines > 1) ringFx(cx, cy, view.cell * (2.4 + lines * 0.9), curFx().c ? curFx().c[0] : '#f2b441');
      }
      bombs.forEach(a => bombBlockFx(a.x, a.y, a.k));
      if (hold) { cineStart(lights, [...doomed.keys()].map(k => [k % N, (k / N) | 0]), now); cineAt(cine.T.strike + 80, () => floatText('+' + SPECIAL.lightPts, (lights[0].x + 0.5) * view.cell, (lights[0].y + 0.5) * view.cell + view.cell * 1.2, '#9ff0ff', 30), true); }
      if (lines >= 3 && !calm() && !hold) { view.board.classList.remove('flash'); void view.board.offsetWidth; view.board.classList.add('flash'); }
      for (let b = 0; b < lines - 1; b++) burst(Math.random() * N, Math.random() * N, p.color, 6);
    } else {
      const mx = (gx + p.w / 2) * view.cell, my = (gy + p.h / 2) * view.cell - view.cell;
      // Block Blast style grace: a streak survives two placements without a clear and only ends on the third.
      if (combo > 0 && ++G.missed < 3) { if (combo >= 2) floatText('Streak holds - ' + (3 - G.missed) + ' left', mx, my, '#d6dde8', 17); }
      else if (!mp.match && combo >= 2 && G.shield > 0) {      // the shield absorbs the move that would have ended the streak
        G.shield--; G.saves++; G.missed = 2; floatText('Streak saved!', mx, my, '#7be3ff', 26); ringFx(mx, my + view.cell, view.cell * 3.2, '#7be3ff'); toast('Streak saved by your shield');
      } else { if (combo >= 4) floatText('Streak ended', mx, my, '#b9c0cc', 18); combo = 0; G.missed = 0; }
      movesSinceClear++; noteMove(false); vibrate(15); sfx.place();
    }
  }
  // feedback like Block Blast: a big number and a praise word where lines cleared, a small number for quiet moves.
  // The itemised breakdown is kept for a tap on the SCORE box, so nothing covers the board.
  lastMove = { parts, total };
  if (perfect) perfectFx();
  scoreMilestoneFx();
  { const cp = parts.find(q => /^Combo/.test(q.label)); if (cp && cp.v >= 50 && lines && !hold) floatText('+' + cp.v + ' combo bonus', cx, cy + view.cell * 1.05, '#ffd36a', 16); }   // base and bonus shown apart
  if (lines) {
    const say = () => {
      floatText('+' + total, cx, cy, '#f2b441', 30 + Math.min(lines, 4) * 6);
      if (!hold) floatText(['', 'Good!', 'Great!', 'Excellent!', 'Amazing!', 'Unbelievable!'][Math.min(lines, 5)], cx, cy - view.cell * 1.15, '#ffffff', 24 + Math.min(lines, 4) * 3);   // the Lightning scene has its own headline
    };
    if (hold) cineAt(cine.T.strike + 120, say, true); else say();      // during the Lightning scene the numbers wait for the strike
  } else floatText('+' + total, (gx + p.w / 2) * view.cell, (gy + p.h / 2) * view.cell, total >= 100 ? '#f2b441' : '#ffffff', total >= 100 ? 24 : 18);
  if (total >= 150 && !calm()) { const e = $('score').parentNode; e.classList.remove('pulse'); void e.offsetWidth; e.classList.add('pulse'); }
  tickNumbers(fresh);
  score += total;
  if (!mp.match) {                                         // solo and versus keep separate records
    if (score > prog.stats.bestScore) prog.stats.bestScore = score;
    if (score > best) { best = score; Store.touch(); }
  }
  // Time attack: track lines cleared
  if (attackModeActive && lines > 0) {
    attackLines += lines;
    attackCombo = sc.combo;
    if (attackCombo > attackBestCombo) attackBestCombo = attackCombo;
    $('count').textContent = Math.max(0, 180 - Math.floor((performance.now() - attackStartTime) / 1000));
    // Check if time is up after this move
    if (attackTimeRemaining <= 0) {
      endTimeAttack();
    }
  }
  notePerf(cleared, fillBefore);
  syncOccupancy(); trackGame(p, lines); checkUnlocks(); kick(260);
  if (mp.match) { netPlaced(p, gx, gy); updateOpp(); checkMatch(); }
  afterMove();
  if (!mp.match) Store.touch();
}
function afterMove() {
  let refilled = false;
  if (tray.every(p => !p)) {
    trayRound++;
    tray = nextSet;
    // the tray is exactly the set shown in NEXT: it was dealt by the full fair dealer, so it is never swapped
    nextSet = dealSet(true, trayRound + 1); refilled = true;
    if (!tray.some(canFitAnywhere)) { tray[1] = makeBomb(); pace.near++; toast('Rescue bomb dealt'); }
  }
  refreshTray(); drawNext(); updateHud();
  if (refilled) animateTrayIn();
  renderPw(); scheduleDeadCheck();
}
let msScore = 0;                                                       // highest score milestone already shown this run
const SCORE_MILESTONES = [5000, 10000, 25000, 50000, 100000, 250000, 500000];

// Time attack mode state
let attackModeActive = false;
let attackStartTime = 0;
let attackLines = 0;
let attackBestCombo = 0;
let attackCombo = 0;
let attackPerfectClears = 0;
let attackTimeRemaining = 180; // 3 minutes in seconds
/** A small one-off note when the score passes a round number. */
function scoreMilestoneFx() {
  let m = 0; for (const v of SCORE_MILESTONES) if (score >= v && v > msScore) m = v;
  if (!m) return; msScore = m;
  if (state === 'play') floatText(m.toLocaleString('en-US') + ' points', view.size / 2, view.cell * 0.9, '#9ff0ff', 20);
}
/* ---------- 2.9.1 personal records (solo only) ---------- */
let runLast = 0, lastRun = null;
/** Adds the active play time since the last tick to G.ms. A gap is capped at 60 s, so leaving the game open on the board does not inflate survival time. */
function runTick() { const n = performance.now(); if (runLast) G.ms = (G.ms | 0) + Math.min(60000, Math.max(0, n - runLast)); runLast = n; }
/** Called once per finished solo game (from countGame, which is guarded by gameCounted). Compares the run with the saved records, saves them and builds the summary for the game-over card. */
function finishRecords() {
  runTick();
  const r = prog.rec, prev = bestAtStart, secs = Math.round((G.ms | 0) / 1000);
  const vals = { combo: gameBestCombo, lines: gameLines, bombs: G.nb | 0, lights: G.nl | 0, time: secs };
  const run = { score, prev, secs, combo: vals.combo, lines: vals.lines, bombs: vals.bombs, lights: vals.lights, newBest: score > 0 && score > prev, first: prev === 0, broken: [], diff: score - prev, pct: null };
  if (run.newBest) {
    if (prev > 0) run.pct = Math.round((score - prev) / prev * 1000) / 10;
    if (r.score < score) r.score = score;
    if (!r.hist.length || r.hist[0].s !== score) { r.hist.unshift({ t: Date.now(), s: score, p: prev }); r.hist.length = Math.min(r.hist.length, 10); }
  }
  Object.keys(vals).forEach(k => { const v = vals[k], p0 = r[k]; if (v > p0 && v > 0) { run.broken.push({ k, v, p: p0 }); r[k] = v; } });
  if (score > best) best = score;                          // normally already true (placePiece keeps it live); this covers any other scoring path
  lastRun = run; Store.touch(true);
}
/** Records a finished game exactly once (guarded by gameCounted), however it ended. */
function countGame() {
  if (gameCounted) return;
  gameCounted = true;
  const st = prog.stats; st.games++; st.longest = Math.max(st.longest, G.moves);
  if (mp.match) { st.mGames++; st.mBest = Math.max(st.mBest, score); }
  else { st.sGames++; st.sN++; st.sScore += score; prog.hist.push(score); if (prog.hist.length > 12) prog.hist.shift(); finishRecords(); }
  updateRating();
  addXp(10 + (score / 10 | 0) + gameLines * 2);
  checkUnlocks();
}
function levelInfo(xp) { let lv = 1, need = 100; while (xp >= need) { xp -= need; lv++; need = 100 + (lv - 1) * 40; } return { lv, cur: xp, need }; }
function addXp(n) {
  const before = levelInfo(prog.xp).lv; prog.xp += n; const after = levelInfo(prog.xp).lv;
  if (after > before) toast('Level up. You are level ' + after);
  Store.touch(true);                                     // a finished game is saved at once
}
function gameOver() {
  if (state !== 'play') return;
  cineStop(true);
  aim = null; snap = null; renderPw();
  state = 'over'; stopMusic(); combo = 0; updateHud(); reviveCapture(); countGame(); Store.touch(true);
  sfx.over(); vibrate([100, 50, 200]);
  if (mp.match) {
    mp.me.over = true; mp.me.final = score;
    sendEv({ t: 'ov', s: score }); updateOpp(); checkMatch();
    if (!mp.ended && mp.opp.gone && !mp.opp.over) endMatch('left');
    if (!mp.ended) renderOver();
    return;
  }
  renderOver();
}
/** Fills and shows the end-of-game card for solo games and versus matches. */
let ovRaf = 0;
/** Game over score counts up (about 0.7 s, ease-out). Skipped for reduced motion and tiny scores. */
function countUp(el, to) {
  cancelAnimationFrame(ovRaf);
  if (calm() || to < 30) { el.textContent = to; return; }
  const t0 = performance.now(), step = n => { const u = Math.min(1, (n - t0) / 700), e = 1 - Math.pow(1 - u, 3); el.textContent = Math.round(to * e); if (u < 1) ovRaf = requestAnimationFrame(step); };
  el.textContent = 0; ovRaf = requestAnimationFrame(step);
}
function renderOver() {
  if (mp.match && !mp.ended && mp.me.over) { showSpectate(); return; }
  hideSpectate();
  const solo = !mp.match; adUi();
  const card = $('over').querySelector('.over-card');
  countUp($('oScore'), score); $('oBest').textContent = best; $('oLines').textContent = gameLines; $('oCombo').textContent = gameBestCombo;
  const run = solo && lastRun && lastRun.score === score ? lastRun : null, fmt = v => Number(v).toLocaleString('en-US');
  $('oNew').hidden = !(solo && score > bestAtStart && score > 0);
  $('oPb').hidden = !(run && run.newBest);
  if (run && run.newBest) {
    $('oPbUp').textContent = run.first ? 'First record set' : '\u25b2 +' + fmt(run.diff);
    $('oPbPrev').textContent = run.first ? '-' : fmt(run.prev); $('oPbPct').textContent = run.pct === null ? '-' : '+' + run.pct + '%';
    if (!calm()) { const b = $('oPb'); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
    sfx.pb();
  }
  ['oPrevRow', 'oSoloRows', 'oBombRow', 'oLightRow'].forEach(id => { $(id).hidden = !solo; });
  if (solo) {
    $('oPrev').textContent = bestAtStart > 0 ? fmt(bestAtStart) + (run && !run.newBest && score < bestAtStart ? '  (\u2212' + fmt(bestAtStart - score) + ')' : '') : '-';
    const secs = run ? run.secs : Math.round((G.ms | 0) / 1000); $('oTime').textContent = Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0');
    $('oBombs').textContent = G.nb | 0; $('oLights').textContent = G.nl | 0;
  }
  const bro = run ? run.broken.map(b => ({ combo: 'Best combo x' + b.v, lines: b.v + ' lines in a run', bombs: b.v + ' bomb blocks', lights: b.v + ' lightning blocks', time: 'Longest run ' + Math.floor(b.v / 60) + ':' + String(b.v % 60).padStart(2, '0') }[b.k])) : [];
  $('oBroken').hidden = !bro.length; $('oBroken').textContent = bro.length ? 'New records: ' + bro.join(' \u00b7 ') : '';
  $('oDiffRow').hidden = !solo; $('oDiff').textContent = profileOf(pace.D).name;
  $('oOppRow').hidden = solo; $('againBtn').hidden = !solo;
  $('oNote').hidden = solo;
  card.classList.toggle('win', !solo && mp.result === 'win');
  const rematch = $('rematchBtn');
  rematch.hidden = solo || !mp.ended || mp.result === 'left';
  rematch.disabled = mp.rm.me; rematch.querySelector('span').textContent = mp.rm.me ? 'Waiting for friend' : 'Rematch';
  if (solo) { $('oTitle').textContent = 'Game over'; }
  else {
    $('oOppLabel').textContent = mp.oppName; $('oOpp').textContent = mp.opp.score;
    if (!mp.ended) {
      $('oTitle').textContent = 'Out of moves';
      $('oNote').textContent = net.state === 'reconnecting' ? 'The connection to ' + mp.oppName + ' was interrupted. Waiting for it to come back...'
        : 'Waiting for ' + mp.oppName + ' to finish. They have ' + mp.opp.score + ' and you scored ' + mp.me.final + '.';
    } else {
      $('oTitle').textContent = { win: 'Victory', lose: 'Defeat', draw: 'Draw', left: 'Friend left' }[mp.result];
      $('oNote').textContent = { win: 'You finished ahead of ' + mp.oppName + '.', lose: mp.oppName + ' finished ahead.', draw: 'Both players finished level.', left: mp.oppName + ' disconnected before finishing. Your final score is ' + mp.me.final + '.' }[mp.result];
    }
  }
  $('over').hidden = false;
}
function resetBoardState() {
  newBoard();
  score = 0; shown = 0; combo = 0; gameLines = 0; gameBestCombo = 0; bestAtStart = best;
  adCancel(); reviveSnap = null; msScore = 0; msFired = 0; pbOn = false; $('pbTag').hidden = true; gameCounted = false; lastRun = null; movesSinceClear = 0; trayRound = 0; recentClears = []; G = newG(); spawn.n = 0; spawn.last = -9; cineStop(false); flashes.length = 0;
  pw = Object.assign({}, PW_LIMITS[mp.match ? 'versus' : 'solo']); snap = null; aim = null; clearTimeout(overTimer); renderPw();
  particles = []; fxAnims = []; texts = []; clears = []; bd = null; pops.fill(0); ripT.fill(0); lastTier = 0;
  $('score').textContent = 0; resetPace();
  tray = dealSet(false, 0); nextSet = dealSet(true, 1);
  layout(); updateHud(); animateTrayIn(); kick();

  // Time attack specific reset
  if (attackModeActive) {
    attackLines = 0;
    attackCombo = 0;
    attackBestCombo = 0;
    attackPerfectClears = 0;
    attackStartTime = performance.now();
    $('count').textContent = '180';
  }
}
function startGame() {
  resetBoardState(); state = 'play'; runLast = performance.now();
  $('menu').hidden = true; $('over').hidden = true;
  initAudio(); startMusic(); Store.touch(true);
}
function restoreSession(saved) {
  const sv = validateSession(saved); if (!sv) return false;
  grid = sv.grid.map(r => r.slice()); nums = sv.nums.map(r => r.slice());
  sp = Array.isArray(sv.sp) && sv.sp.length === N && sv.sp.every(r => Array.isArray(r) && r.length === N && r.every(v => v === 0 || SP_INFO[v] !== undefined)) ? sv.sp.map(r => r.slice()) : Array.from({ length: N }, () => Array(N).fill(0));
  spawn.n = nn(sv.spawn && sv.spawn.n); spawn.last = sv.spawn && Number.isFinite(+sv.spawn.last) ? +sv.spawn.last : -9; cineStop(false);
  syncOccupancy();
  tray = sv.tray; nextSet = sv.nextSet; score = nn(sv.score); shown = score; combo = nn(sv.combo);
  gameLines = nn(sv.gameLines); gameBestCombo = nn(sv.gameBestCombo); bestAtStart = nn(sv.bestAtStart);
  G = Object.assign(newG(), sv.G || {}); pw = Object.assign({}, PW_LIMITS.solo, sv.pw || {});
  trayRound = nn(sv.trayRound); movesSinceClear = nn(sv.movesSinceClear); recentClears = Array.isArray(sv.recentClears) ? sv.recentClears.slice(-10) : [];
  gameCounted = false; lastRun = null; runLast = performance.now(); mp.match = false; pbSync(true); msScore = SCORE_MILESTONES.filter(v => v <= score).pop() || 0; msFired = 0; mp.ended = false; mp.me.over = false; mp.opp.over = false;
  resetPace(); if (sv.pace && typeof sv.pace === 'object') { const f = v => (Number.isFinite(+v) ? Math.max(0, Math.min(1, +v)) : null); const D2 = f(sv.pace.D), a2 = f(sv.pace.assist), p2 = f(sv.pace.perf); if (D2 !== null) pace.D = D2; if (a2 !== null) pace.assist = a2; if (p2 !== null) pace.perf = p2; }
  state = 'play'; $('menu').hidden = true; $('over').hidden = true; $('score').textContent = score;
  refreshTray(); drawNext(); renderPw(); layout(); updateHud(); kick();
  initAudio(); startMusic(); toast('Previous game restored'); Store.touch(true); return true;
}

