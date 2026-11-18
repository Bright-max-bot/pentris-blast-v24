//# 09-board-dealer.js - Board logic on row bitmasks and the fair block dealer (applies special blocks to dealt sets)
/* ==========================================================================
   Board logic on row bitmasks + block dealer
   ========================================================================== */
let grid, nums, sp;                       // grid: colour per cell (0 = empty), nums: number bonus per cell
const occ = new Array(N).fill(0);     // occupancy mask per row, mirrors `grid`

function newBoard() {
  grid = Array.from({ length: N }, () => Array(N).fill(0));
  nums = Array.from({ length: N }, () => Array(N).fill(0));
  sp = Array.from({ length: N }, () => Array(N).fill(0));
  syncOccupancy();
}
let hasSpecial = false;
function syncOccupancy() {
  hasSpecial = !!sp && sp.some(r => r.some(Boolean));
  for (let y = 0; y < N; y++) { let m = 0; for (let x = 0; x < N; x++) if (grid[y][x]) m |= 1 << x; occ[y] = m; }
}
function rowMasks(p) {
  if (p.rows) return p.rows;
  const r = new Array(p.h).fill(0);
  p.cells.forEach(([x, y]) => { r[y] |= 1 << x; });
  return (p.rows = r);
}
function fitsOn(p, gx, gy, masks) {
  if (gx < 0 || gy < 0 || gx + p.w > N || gy + p.h > N) return false;
  const r = rowMasks(p);
  for (let i = 0; i < r.length; i++) if ((r[i] << gx) & masks[gy + i]) return false;
  return true;
}
function fits(p, gx, gy) {
  if (p.bomb) return gx >= 0 && gy >= 0 && gx < N && gy < N;
  return fitsOn(p, gx, gy, occ);
}
function canFitAnywhere(p) {
  if (p.bomb) return true;
  for (let y = 0; y <= N - p.h; y++) for (let x = 0; x <= N - p.w; x++) if (fitsOn(p, x, y, occ)) return true;
  return false;
}
/** Places a piece on a copy of the masks and applies line clears. */
function simulate(masks, p, gx, gy) {
  const g = masks.slice(), r = rowMasks(p);
  for (let i = 0; i < r.length; i++) g[gy + i] |= r[i] << gx;
  let cols = FULL, cleared = 0;
  for (let y = 0; y < N; y++) cols &= g[y];
  for (let y = 0; y < N; y++) if (g[y] === FULL) { cleared++; g[y] = 0; }
  if (cols) { cleared += popcount(cols); for (let y = 0; y < N; y++) g[y] &= ~cols; }
  return { masks: g, cleared };
}
/** Rows and columns that would complete if the piece were dropped here. */
function linesIf(p, gx, gy) {
  const g = occ.slice(), r = rowMasks(p);
  for (let i = 0; i < r.length; i++) g[gy + i] |= r[i] << gx;
  let cols = FULL; const rows = [], colsList = [];
  for (let y = 0; y < N; y++) { cols &= g[y]; if (g[y] === FULL) rows.push(y); }
  for (let x = 0; x < N; x++) if ((cols >> x) & 1) colsList.push(x);
  return { fr: rows, fc: colsList };
}
/** Depth-first search: can every piece be placed one after another, in any order? */
function solve(pieces, masks, budget) {
  if (!pieces.length) return true;
  for (let k = 0; k < pieces.length; k++) {
    if (pieces.findIndex(q => q.sid === pieces[k].sid) !== k) continue;   // identical shape already tried
    const p = pieces[k], rest = pieces.filter((_, j) => j !== k);
    for (let gy = 0; gy <= N - p.h; gy++) for (let gx = 0; gx <= N - p.w; gx++) {
      if (--budget.n < 0) return false;
      if (fitsOn(p, gx, gy, masks) && solve(rest, simulate(masks, p, gx, gy).masks, budget)) return true;
    }
  }
  return false;
}
const isSolvable = set => solve(set.filter(p => !p.bomb), occ.slice(), { n: CFG.SOLVER_BUDGET });
const isDealable = set => set.some(p => p.bomb) || isSolvable(set);
function canClearNow(set) {
  return set.some(p => {
    if (p.bomb) return false;
    for (let y = 0; y <= N - p.h; y++) for (let x = 0; x <= N - p.w; x++)
      if (fitsOn(p, x, y, occ) && simulate(occ, p, x, y).cleared > 0) return true;
    return false;
  });
}
const fillRatio = () => occ.reduce((a, m) => a + popcount(m), 0) / (N * N);

/* ---------- dealer: player-aware, fairness-first block generation ---------- */
let movesSinceClear = 0;    // how long the player has gone without clearing a line
let recentClears = [];      // 1/0 per recent move: did it clear anything? (skill estimate)
let trayRound = 0;          // index of the current tray; seeds the dealer in versus matches
let recentFam = [];         // shape families dealt lately, so awkward blocks are not repeated
let dealAvg = 0;            // moving average of one deal in ms; the dealer trims its search on slow phones
/** Live read of how the player is doing. Everything here moves in small, rate-limited steps. */
const pace = { D: 0.06, assist: 0, perf: 0.5, fails: 0, near: 0 };
const lerp = (a, b, t) => a + (b - a) * t;
const stepTo = (cur, target, max) => cur + Math.max(-max, Math.min(max, target - cur));
const profileOf = d => PROFILES.find(q => d < q.hi) || PROFILES[PROFILES.length - 1];

/** Remembers whether recent moves cleared lines; this is the dealer's estimate of player skill. */
function noteMove(cleared) { recentClears.push(cleared ? 1 : 0); if (recentClears.length > 10) recentClears.shift(); }

/** The band of difficulty the current game may use. Versus is fixed so both players face the same rules. */
function levelBounds() {
  if (mp.match) return [0.35, 0.35];
  const sel = PROFILES.find(q => q.id === settings.diff);
  if (sel) return [sel.lo, sel.hi];
  const g = prog.stats.sGames;                                   // the first games are always forgiving
  return [0, g < 3 ? 0.18 : g < 6 ? 0.3 : g < 10 ? 0.45 : 1];
}
/** Where the dealer starts: a chosen profile's middle, else the player's long-term rating. */
function anchorLevel() {
  if (mp.match) return 0.35;
  const sel = PROFILES.find(q => q.id === settings.diff);
  return sel ? (sel.lo + sel.hi) / 2 : prog.skill.r;
}
function resetPace() {
  const [lo, hi] = levelBounds();
  pace.D = Math.max(lo, Math.min(hi, anchorLevel())); pace.assist = 0; pace.perf = 0.5; pace.fails = 0; pace.near = 0; recentFam = [];
}
/** Called once per real deal: folds board pressure and recent play into smoothed assist and difficulty. */
function updatePace(fill, roomy) {
  const [lo, hi] = levelBounds();
  const dry = Math.min(movesSinceClear, 6) / 6;
  const raw = clamp01(0.40 * clamp01((fill - 0.42) / 0.33) + 0.20 * clamp01((3 - roomy) / 3) + 0.15 * dry + 0.10 * clamp01(pace.fails / 4) + 0.15 * clamp01(pace.near / 2));
  pace.assist = clamp01(stepTo(pace.assist, raw * (combo >= 3 ? 0.6 : 1), 0.12));   // a hot streak needs less help
  pace.fails *= 0.5; pace.near = Math.max(0, pace.near - 0.5);
  const adj = Math.max(-0.12, Math.min(0.12, (pace.perf - 0.45) * 0.5));              // thriving: harder, struggling: easier
  pace.D = stepTo(pace.D, Math.max(lo, Math.min(hi, anchorLevel() + adj)), 0.03);      // never more than 0.03 per deal
}
/** Called after every move with what just happened. */
function notePerf(cleared, fill) {
  pace.perf += ((cleared ? 0.55 : 0) + 0.45 * (1 - clamp01((fill - 0.2) / 0.6)) - pace.perf) * 0.15;
  pace.fails = Math.max(0, pace.fails - 1);
}
/** Long-term rating, moved a little after every finished solo game (auto difficulty only). */
const parScore = r => 250 + 3500 * r * r;
function updateRating() {
  if (mp.match || settings.diff !== 'auto') return;
  const r0 = prog.skill.r, ratio = score / parScore(r0);
  let d = 0;
  if (ratio > 1.1) d = Math.min(0.04, (ratio - 1.1) * 0.05);
  else if (ratio < 0.75) d = -Math.min(0.03, (0.75 - ratio) * 0.06);
  if (G.moves < 12) d -= 0.015;                                  // lost very quickly: ease off
  prog.skill.r = Math.max(0, Math.min(1, r0 + d));
}
const diffName = () => (settings.diff === 'auto' ? profileOf(Math.min(prog.skill.r, levelBounds()[1])).name + ' (auto)' : PROFILES.find(q => q.id === settings.diff).name);

/** Representative shapes used to measure how roomy a board still is. */
const PROBES = [[2, 2], [3, 2], [2, 3], [3, 3], [5, 1], [1, 5]].map(([w, h]) =>
  makePiece(SHAPES.find(sh => sh.cells.length === w * h && Math.max(...sh.cells.map(c => c[0])) === w - 1 && Math.max(...sh.cells.map(c => c[1])) === h - 1)));
function roominess(m) {
  let ok = 0;
  for (const p of PROBES) {
    let fit = false;
    for (let y = 0; y <= N - p.h && !fit; y++) for (let x = 0; x <= N - p.w; x++) if (fitsOn(p, x, y, m)) { fit = true; break; }
    if (fit) ok++;
  }
  return ok;
}
/** Board health, lower is better: sealed pockets, ragged rows, near-complete rows and total fill. */
function boardCost(m) {
  let filled = 0, pockets = 0, transitions = 0, nearFull = 0;
  for (let y = 0; y < N; y++) {
    const row = m[y], n = popcount(row);
    filled += n; if (n >= 6) nearFull++;
    const up = y > 0 ? m[y - 1] : FULL, down = y < N - 1 ? m[y + 1] : FULL;
    const leftBlocked = ((row << 1) | 1) & FULL, rightBlocked = (row >> 1) | (1 << (N - 1));
    pockets += popcount(~row & FULL & leftBlocked & rightBlocked & up & down);
    transitions += popcount((row ^ (row >> 1)) & (FULL >> 1));
  }
  return pockets * 5 + transitions * 0.35 + filled * 0.5 - nearFull * 0.5;
}
const SEEN = new Uint8Array(N * N), STK = new Uint8Array(N * N);
/** Fragmentation: empty cells stuck in pockets of one or two cells, which nothing but a dot or a domino can use. */
function deadCells(m) {
  SEEN.fill(0); let dead = 0;
  for (let s0 = 0; s0 < N * N; s0++) {
    if (SEEN[s0] || (m[(s0 / N) | 0] >> (s0 % N)) & 1) continue;
    let sp = 0, size = 0; STK[sp++] = s0; SEEN[s0] = 1;
    while (sp) {
      const c = STK[--sp], cy = (c / N) | 0, cx = c % N; size++;
      if (cx > 0 && !SEEN[c - 1] && !((m[cy] >> (cx - 1)) & 1)) { SEEN[c - 1] = 1; STK[sp++] = c - 1; }
      if (cx < N - 1 && !SEEN[c + 1] && !((m[cy] >> (cx + 1)) & 1)) { SEEN[c + 1] = 1; STK[sp++] = c + 1; }
      if (cy > 0 && !SEEN[c - N] && !((m[cy - 1] >> cx) & 1)) { SEEN[c - N] = 1; STK[sp++] = c - N; }
      if (cy < N - 1 && !SEEN[c + N] && !((m[cy + 1] >> cx) & 1)) { SEEN[c + N] = 1; STK[sp++] = c + N; }
    }
    if (size <= 2) dead += size;
  }
  return dead;
}
function placements(p, masks) {
  let n = 0;
  for (let y = 0; y <= N - p.h; y++) for (let x = 0; x <= N - p.w; x++) if (fitsOn(p, x, y, masks)) n++;
  return n;
}
/**
 * Bounded look-ahead over one set: tries every piece order and keeps the best few placements per piece
 * (beam search). Reports how flexible the set is on this board and how good the best resulting board is.
 */
function analyzeSet(set) {
  const pieces = set.filter(p => !p.bomb), mob = pieces.map(p => placements(p, occ));
  let cost = Infinity, cleared = 0, room = 0, clearNow = false;
  const walk = (rest, masks, done, depth) => {
    if (!rest.length) {
      const rm = roominess(masks), c = boardCost(masks) + deadCells(masks) * 2.2 - done * 6 + (PROBES.length - rm) * 3;
      if (c < cost) { cost = c; room = rm; }
      if (done > cleared) cleared = done;
      return;
    }
    for (let k = 0; k < rest.length; k++) {
      if (rest.findIndex(q => q.sid === rest[k].sid) !== k) continue;
      const p = rest[k], others = rest.filter((_, j) => j !== k), options = [];
      for (let gy = 0; gy <= N - p.h; gy++) for (let gx = 0; gx <= N - p.w; gx++) {
        if (!fitsOn(p, gx, gy, masks)) continue;
        const sim = simulate(masks, p, gx, gy);
        if (depth === 0 && sim.cleared > 0) clearNow = true;
        options.push({ masks: sim.masks, cleared: sim.cleared, cost: boardCost(sim.masks) - sim.cleared * 6 });
      }
      options.sort((a, b) => a.cost - b.cost);
      for (let i = 0; i < Math.min(CFG.BEAM, options.length); i++) walk(others, options[i].masks, done + options[i].cleared, depth + 1);
    }
  };
  walk(pieces, occ.slice(), 0, 0);
  let big = 0, tough = 0;
  pieces.forEach(p => { const sh = SHAPES[p.sid]; if (sh.n >= 6) big++; tough += sh.tough; });
  return { set, mob, minMob: mob.length ? Math.min(...mob) : 99, cost: isFinite(cost) ? cost : 99, cleared, room, clearNow, big, tough: pieces.length ? tough / pieces.length : 0 };
}
/** 0..1: how comfortable a set is to play on this board (flexibility, board after the best plan, clear chances). */
function playability(c, lo, span) {
  const costN = 1 - clamp01((c.cost - lo) / span), clearN = clamp01(c.cleared / 2) * 0.7 + (c.clearNow ? 0.3 : 0);
  return 0.28 * clamp01(c.minMob / 8) + 0.27 * costN + 0.20 * clearN + 0.15 * (c.room / PROBES.length) + 0.10 * (1 - c.tough);
}
/** Hard fairness rules. `lvl` relaxes them step by step on very crowded boards; level 3 only demands solvability. */
function passes(c, lvl, D, fill) {
  if (lvl >= 3) return true;
  const floor = fill > 0.55 ? 1 : Math.max(1, Math.round(lerp(6, 2, D)) - lvl * 2);
  const bigCap = (fill < 0.35 ? (D < 0.4 ? 2 : 3) : fill < 0.5 ? (D < 0.4 ? 1 : 2) : (D < 0.6 ? 0 : 1)) + lvl;
  if (c.minMob < (lvl >= 2 ? 1 : floor)) return false;
  return lvl >= 2 || c.big <= bigCap;
}
/** Sampling weight of a shape for the current difficulty and board; small blocks dominate at low D, variety at high D. */
function shapeWeight(sh, D, fill, set) {
  const t = sh.tough, f = 1 - D;
  let w = sh.weight * (1 + f * (2.2 * (1 - t) - 0.7 * t)) * (1 + D * 0.5 * t);
  if (sh.n <= 3) w *= 1 - 0.75 * clamp01((D - 0.45) / 0.55);              // experts rarely get trivial blocks
  w *= 1 - clamp01((fill - 0.45) / 0.3) * t * (0.6 - 0.3 * D);             // fewer big blocks on crowded boards
  for (const f2 of recentFam) if (f2 === sh.fam) w *= 0.45;                // do not repeat what was just dealt
  if (set.some(q => !q.bomb && SHAPES[q.sid].fam === sh.fam)) w *= 0.3;    // or repeat inside one set
  // the solid boxes (2x2, 3x2, 3x3) are the signature blocks: every level keeps seeing them unless the board is nearly full
  if (sh.solid && fill < 0.6) w = Math.max(w, sh.weight * (sh.n >= 9 ? 10 : 3));
  return Math.max(w, 0.01);
}
function pickShape(fill, set, D) {
  let total = 0; const ws = SHAPES.map(sh => { const w = shapeWeight(sh, D, fill, set); total += w; return w; });
  let r = rnd() * total;
  for (let i = 0; i < SHAPES.length; i++) { r -= ws[i]; if (r <= 0) return SHAPES[i]; }
  return SHAPES[0];
}
/** Shapes that would complete a row or column somewhere on the current board. */
function findClearers(D) {
  const out = [], maxT = lerp(0.7, 1, D);
  for (const sh of SHAPES) {
    if (sh.tough > maxT) continue;
    const pr = sh.probe || (sh.probe = { cells: sh.cells, w: Math.max(...sh.cells.map(c => c[0])) + 1, h: Math.max(...sh.cells.map(c => c[1])) + 1 });
    let hit = false;
    for (let y = 0; y <= N - pr.h && !hit; y++) for (let x = 0; x <= N - pr.w; x++) if (fitsOn(pr, x, y, occ) && simulate(occ, pr, x, y).cleared > 0) { hit = true; break; }
    if (hit) out.push(sh);
  }
  return out;
}
/** Generates several candidate sets, discards unfair ones, and picks the one closest to the comfort target. */
function dealFair(fill) {
  const D = pace.D, assist = pace.assist;
  let attempts = Math.min(dealAvg > 35 ? 3 : dealAvg > 18 ? 5 : 99, Math.round(lerp(10, 8, D)) + (assist > 0.4 ? 4 : 0));
  if (fill < 0.2) attempts = Math.min(attempts, 4);
  const clearers = fill > 0.25 ? findClearers(D) : [], helpP = clearers.length ? clamp01(0.5 * (1 - D) + 0.7 * assist) : 0;
  const cands = [];
  for (let t = 0; t < attempts; t++) {
    const cand = [], inject = helpP > 0 && rnd() < helpP;
    if (inject) cand.push(makePiece(clearers[rnd() * clearers.length | 0]));
    while (cand.length < 3) cand.push(makePiece(pickShape(fill, cand, D)));
    if (inject) { const j = rnd() * 3 | 0, tmp = cand[0]; cand[0] = cand[j]; cand[j] = tmp; }
    if (isSolvable(cand)) cands.push(analyzeSet(cand));
  }
  if (!cands.length) {                                             // crowded board: fall back to the smallest blocks
    const small = SHAPES.filter(sh => sh.n <= 3);
    for (let t = 0; t < 30; t++) {
      const cand = [0, 1, 2].map(() => makePiece(small[rnd() * small.length | 0]));
      if (isSolvable(cand)) return cand;
    }
    return [0, 1, 2].map(() => makePiece(small[rnd() * small.length | 0]));
  }
  let lo = Infinity, hiC = -Infinity;
  cands.forEach(c => { lo = Math.min(lo, c.cost); hiC = Math.max(hiC, c.cost); });
  const span = Math.max(hiC - lo, 1);
  cands.forEach(c => { c.P = playability(c, lo, span); });
  let pool = cands;
  for (let lvl = 0; lvl <= 3; lvl++) { pool = cands.filter(c => passes(c, lvl, D, fill)); if (pool.length) break; }
  const T = clamp01(lerp(0.85, 0.45, D) + assist * 0.3 * (1 - 0.5 * D));      // comfort target; closer to 1 means gentler
  const ws = pool.map(c => 0.02 + Math.exp(-Math.pow((c.P - T) / 0.13, 2)));  // soft pick keeps variety and randomness
  let r = rnd() * ws.reduce((a, b) => a + b, 0), pick = pool[pool.length - 1];
  for (let i = 0; i < pool.length; i++) { r -= ws[i]; if (r <= 0) { pick = pool[i]; break; } }
  if (pick.minMob <= 1 || fill > 0.8) pace.near++;
  return pick.set;
}
/** Cheap check that a pre-dealt (NEXT) set is still fair on the board as it is now. */
function quickVet(set) {
  const ps = set.filter(p => !p.bomb);
  if (!ps.length) return true;
  if (!isSolvable(set)) return false;
  let big = 0, minMob = 99;
  ps.forEach(p => { minMob = Math.min(minMob, placements(p, occ)); if (SHAPES[p.sid].n >= 6) big++; });
  return passes({ minMob, big }, 1, pace.D, fillRatio());
}
/**
 * Deals three blocks. With `preview` the set is a quick, difficulty-weighted guess (used for NEXT);
 * otherwise the board is analysed and the fairest of several candidate sets is chosen.
 * `round` seeds the generator in versus matches so both players draw from the same stream.
 */
function dealSet(preview, round) {
  rnd = mp.match && round !== undefined ? seedFor(mp.seed, round * 2 + (preview ? 1 : 0)) : Math.random;
  const t0 = performance.now(), fill = fillRatio();
  let set;
  if (preview && mp.match) {          // versus: both players must see identical, board-independent pieces
    set = [];
    for (let i = 0; i < 3; i++) set.push(makePiece(pickShape(fill, set, pace.D)));
  } else {
    updatePace(fill, roominess(occ));
    set = dealFair(fill);
    set.forEach(p => { if (!p.bomb) recentFam.push(SHAPES[p.sid].fam); });
    while (recentFam.length > 6) recentFam.shift();
  }
  if (rnd() < lerp(0.07, 0.04, pace.D)) set[rnd() * 3 | 0] = makeBomb();
  applySpecials(set, round !== undefined ? round : 0);
  rnd = Math.random;
  if (!preview || !mp.match) dealAvg = dealAvg ? dealAvg * 0.7 + (performance.now() - t0) * 0.3 : performance.now() - t0;
  return set;
}

