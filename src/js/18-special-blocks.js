//# 18-special-blocks.js - Special blocks: Bomb and Lightning rules, drawing, bomb blast, Lightning scene
/* ==========================================================================
   Special blocks (2.8.1): rare Bomb Blocks and Lightning Blocks
   A special is one cell of a normal piece. It lives in the parallel grid `sp` (0 none, 1 bomb, 2 lightning); the colour grid is unchanged,
   so every older system (lines, saves, undo, the friend's shadow board) keeps working. It activates only when a line it sits in clears.
   ========================================================================== */
const SPECIAL = { bomb: 0.006, light: 0.018, maxPerGame: 7, minGap: 2, bombPts: 500, crossPts: 750, megaPts: 1200, lightPts: 1000 };   // chance per dealt piece; tune here
const spawn = { n: 0, last: -9 };
/** Marks at most one cell of a freshly dealt set. Uses the dealer's own generator, so a versus match deals both players the same specials. */
function applySpecials(set, idx) {
  let hit = -1, kind = 0, cell = 0;
  set.forEach((p, i) => {
    const r = rnd(), c = rnd();                                        // always two draws per piece, so the sequence never depends on game state
    const k = r < SPECIAL.bomb ? (r < SPECIAL.bomb * 0.62 ? 1 : r < SPECIAL.bomb * 0.91 ? 3 : 4) : r < SPECIAL.bomb + SPECIAL.light ? 2 : 0;
    if (k && hit < 0 && !p.bomb) { hit = i; kind = k; cell = c; }
  });
  if (hit >= 0 && spawn.n < SPECIAL.maxPerGame && idx - spawn.last >= SPECIAL.minGap) {
    const p = set[hit]; p.spI = Math.floor(cell * p.cells.length) % p.cells.length; p.spK = kind; spawn.n++; spawn.last = idx;
  }
}
/**
 * Pure: which cells go when the lines in rows/cols clear. occAt/spAt read the board; nothing is modified.
 * A special inside a cleared line activates exactly once: Standard Bomb = 3 x 3, Lightning = entire board, Cross Bomb = row + column, Mega Bomb = 5 x 5.
 * Specials swept up by another special's area are destroyed but do not chain, so the outcome is always the same.
 */
function specialPlan(occAt, spAt, rows, cols) {
  const base = new Set(), extra = new Set(), acts = [], effects = [];
  rows.forEach(y => { for (let x = 0; x < N; x++) base.add(y * N + x); });
  cols.forEach(x => { for (let y = 0; y < N; y++) base.add(y * N + x); });
  [...base].sort((a, b) => a - b).forEach(k => {
    const x = k % N, y = (k / N) | 0, v = spAt(x, y); if (!v) return;
    const act = { x, y, k: v }, cells = new Set(); acts.push(act);
    const add = (xx, yy) => { const id = yy * N + xx; if (xx >= 0 && yy >= 0 && xx < N && yy < N && occAt(xx, yy) && !base.has(id)) { extra.add(id); cells.add(id); } };
    if (v === 1) { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) add(x + dx, y + dy); }
    else if (v === 2) { for (let yy = 0; yy < N; yy++) for (let xx = 0; xx < N; xx++) add(xx, yy); }
    else if (v === 3) { for (let xx = 0; xx < N; xx++) add(xx, y); for (let yy = 0; yy < N; yy++) add(x, yy); }
    else if (v === 4) { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) add(x + dx, y + dy); }
    effects.push({ act, cells });
  });
  return { base, extra, acts, effects };
}
function specialSprite(kind) { return kind === 1 ? 'sb' : kind === 2 ? 'sl' : kind === 3 ? 'scb' : kind === 4 ? 'smb' : 'sb'; }

const spList = () => { const q = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (sp[y][x]) q.push((y * N + x) * 8 + sp[y][x]); return q; };
const qOk = (q, version) => { const bits = version === 3 ? 3 : 2, mask = (1 << bits) - 1, maxKind = version === 3 ? 4 : 2; return Array.isArray(q) && q.length <= N * N && q.every(v => Number.isInteger(v) && v >= 0 && v < N * N * (1 << bits) && (v & mask) >= 1 && (v & mask) <= maxKind); };

/* ---------- drawing ---------- */
function paintSpecial(g, s, kind) {
  const bomb = kind !== 'sl', cross = kind === 'scb', mega = kind === 'smb', R = s * 0.16;
  roundRect(g, 1, 1, s - 2, s - 2, R);
  const bg = g.createRadialGradient(s * 0.5, s * 0.5, s * 0.05, s * 0.5, s * 0.5, s * 0.75);
  if (kind === 'sb') { bg.addColorStop(0, '#ffb45c'); bg.addColorStop(0.55, '#c94a16'); bg.addColorStop(1, '#3a0f05'); }
  else if (cross) { bg.addColorStop(0, '#fff0a0'); bg.addColorStop(0.55, '#d66a20'); bg.addColorStop(1, '#54200a'); }
  else if (mega) { bg.addColorStop(0, '#f6b6ff'); bg.addColorStop(0.5, '#8b36c9'); bg.addColorStop(1, '#210b45'); }
  else { bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.35, '#6fe3ff'); bg.addColorStop(1, '#0a2a70'); }
  g.fillStyle = bg; g.fill(); g.lineWidth = Math.max(1.6, s * 0.06); g.strokeStyle = kind === 'sl' ? '#9ff0ff' : cross ? '#ffe28a' : mega ? '#f6c7ff' : '#ffb26a'; g.stroke();
  if (kind === 'sl') {
    g.beginPath(); [[0.58, 0.1], [0.28, 0.54], [0.47, 0.54], [0.38, 0.92], [0.74, 0.4], [0.54, 0.4], [0.66, 0.1]].forEach((p, i) => i ? g.lineTo(s * p[0], s * p[1]) : g.moveTo(s * p[0], s * p[1])); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.lineJoin = 'round'; g.lineWidth = Math.max(1.2, s * 0.045); g.strokeStyle = '#1f9fe0'; g.stroke();
  } else if (cross) {
    g.fillStyle = '#fff2b0'; g.fillRect(s * 0.39, s * 0.18, s * 0.22, s * 0.64); g.fillRect(s * 0.18, s * 0.39, s * 0.64, s * 0.22);
    g.strokeStyle = '#6b260d'; g.lineWidth = Math.max(1, s * 0.035); g.strokeRect(s * 0.39, s * 0.18, s * 0.22, s * 0.64); g.strokeRect(s * 0.18, s * 0.39, s * 0.64, s * 0.22);
  } else if (mega) {
    g.fillStyle = '#fff'; g.beginPath(); g.arc(s * 0.5, s * 0.54, s * 0.23, 0, 7); g.fill();
    g.strokeStyle = '#f7caff'; g.lineWidth = Math.max(1.5, s * 0.055); g.beginPath(); g.arc(s * 0.5, s * 0.54, s * 0.34, 0, 7); g.stroke();
    g.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; g.beginPath(); g.arc(s * (0.5 + Math.cos(a) * 0.39), s * (0.54 + Math.sin(a) * 0.39), s * 0.045, 0, 7); g.fill(); }
  } else {
    g.fillStyle = '#130806'; g.beginPath(); g.arc(s * 0.48, s * 0.58, s * 0.25, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.arc(s * 0.4, s * 0.5, s * 0.06, 0, 7); g.fill();
    g.strokeStyle = '#e8c88a'; g.lineWidth = Math.max(1.5, s * 0.055); g.lineCap = 'round'; g.beginPath(); g.moveTo(s * 0.6, s * 0.4); g.quadraticCurveTo(s * 0.68, s * 0.3, s * 0.76, s * 0.3); g.stroke();
    g.fillStyle = '#fff3b0'; g.beginPath(); g.arc(s * 0.78, s * 0.29, s * 0.07, 0, 7); g.fill();
  }
 }

/** Animated part of a special on the board: a pulsing glow, a fuse spark or small electric arcs. Static when motion is reduced. */
function specialAnim(c, x, y, s, t, k) {
  const cx = (x + 0.5) * s, cy = (y + 0.5) * s, still = calm() || settings.fx === 0, ph = t / 260 + (x * 7 + y * 3);
  const a = still ? 0.3 : 0.28 + 0.2 * Math.sin(ph);
  c.save(); c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(cx, cy, s * 0.1, cx, cy, s * 0.95); g.addColorStop(0, k === 2 ? 'rgba(120,225,255,' + a + ')' : k === 4 ? 'rgba(205,120,255,' + a + ')' : 'rgba(255,140,50,' + a + ')' ); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(cx - s, cy - s, s * 2, s * 2); c.restore();
  if (still) return;
  if (k !== 2) {                                                       // bomb fuse / variant pulse
    const f = 0.5 + 0.5 * Math.sin(t / 55 + x); c.fillStyle = 'rgba(255,240,170,' + (0.5 + 0.5 * f) + ')'; c.beginPath(); c.arc(x * s + s * 0.78, y * s + s * 0.29, s * (0.07 + 0.05 * f), 0, 7); c.fill();
  } else {                                                             // two flickering arcs, re-rolled every ~90 ms
    const seed = Math.floor(t / 90) + x * 13 + y * 29; c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = 'rgba(210,248,255,.85)'; c.lineWidth = Math.max(1, s * 0.04);
    for (let i = 0; i < 2; i++) {
      let r = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453; r -= Math.floor(r); const ang = r * 6.283, len = s * (0.35 + 0.15 * r);
      c.beginPath(); c.moveTo(cx, cy); for (let j = 1; j <= 3; j++) { const aa = ang + Math.sin(seed + j * 3 + i) * 0.7; c.lineTo(cx + Math.cos(aa) * len * j / 3, cy + Math.sin(aa) * len * j / 3); } c.stroke();
    }
    c.restore();
  }
}

/* ---------- Bomb Block explosion ---------- */
const flashes = [];                                                    // short radial flashes {t0, dur, x, y, r, rgb}
function bombBlockFx(x, y, kind) {
  const s = view.cell, px = (x + 0.5) * s, py = (y + 0.5) * s;
  const pts = kind === 3 ? SPECIAL.crossPts : kind === 4 ? SPECIAL.megaPts : SPECIAL.bombPts;
  floatText((kind === 3 ? 'CROSS BLAST' : kind === 4 ? 'MEGA BOOM' : 'BOOM!') + '  +' + pts, px, py - s * 0.9, kind === 4 ? '#dba2ff' : '#ffb15c', 26);
  if (kind === 3) sfx.crossBomb(); else if (kind === 4) sfx.megaBomb(); else sfx.blast(); shakeBoard(); vibrate([50, 30, 90]);
  if (calm()) return;
  flashes.push({ t0: performance.now(), dur: 380, x: px, y: py, r: s * 4.2, rgb: '255,150,60' });
  ringFx(px, py, s * (kind === 4 ? 5.2 : kind === 3 ? 4.4 : 3.6), kind === 4 ? '#c88cff' : kind === 3 ? '#ffe28a' : '#ff8a3d'); if (settings.fx > 0) ringFx(px, py, s * 2.2, '#ffd36a');
  if (particles.length > CFG.MAX_PARTICLES) return;
  const nD = Math.round(16 * FX_MUL[settings.fx]), nS = Math.round(7 * FX_MUL[settings.fx]), cols = ['#ff8a3d', '#ffd36a', '#e8604c', '#ffffff'];
  for (let i = 0; i < nD; i++) { const a = Math.random() * 6.283, v = s * (0.1 + Math.random() * 0.22); particles.push({ x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v - s * 0.06, g: 1, d: 1.5, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, life: 1, color: cols[i % 4], sz: s * (0.1 + Math.random() * 0.12), k: i % 3 ? 'sq' : 'streak', R: 0 }); }
  for (let i = 0; i < nS; i++) { const a = Math.random() * 6.283, v = s * (0.03 + Math.random() * 0.07); particles.push({ x: px + Math.cos(a) * s * 0.3, y: py + Math.sin(a) * s * 0.3, vx: Math.cos(a) * v, vy: Math.sin(a) * v - s * 0.03, g: -0.12, d: 0.8, r: 0, vr: 0, life: 1, color: '#6d6672', sz: s * (0.35 + Math.random() * 0.3), k: 'dot', R: 0 }); }
}

/* ---------- Lightning scene: a short staged sequence (activate, darken and zoom, charge, strike, destroy, recover) ---------- */
const CINE_T = {
  full: { trans: 250, charge: 700, strike: 1450, destroy: 1500, recover: 1950, end: 2350 },
  lite: { trans: 100, charge: 250, strike: 650, destroy: 680, recover: 950, end: 1300 }
};
const cine = { cells: [], step: 42, on: false, mode: 'full', T: CINE_T.full, t0: 0, srcs: [], ev: [], arcs: [], arcT: 0, bolts: [], links: [], slowUntil: 0, block: false, zoom: 1, veil: 0, still: false };
const cineVeil = $('cineVeil');
const clamp01q = v => v < 0 ? 0 : v > 1 ? 1 : v;
const cineAt = (ms, fn, keep) => cine.ev.push({ at: ms, fn, keep: !!keep });
/** lights: [{x,y}], cells: [[x,y]] being destroyed. Called from placePiece after the game state is already final. */
function cineStart(lights, cells, now) {
  if (cine.on) cineStop(true);
  const lite = mp.match || settings.fx === 0 || calm(), T = lite ? CINE_T.lite : CINE_T.full, src = lights[0];
  Object.assign(cine, { on: true, mode: lite ? 'lite' : 'full', T, t0: now, srcs: lights.slice(0, 3), ev: [], arcs: [], arcT: 0, bolts: [], links: [], slowUntil: 0, block: !lite, zoom: 1, veil: 0, still: calm() });
  const sx = src.x, sy = src.y, dist = c => Math.hypot(c[0] - sx, c[1] - sy), step = lite ? 22 : 42;
  cine.cells = cells; cine.step = step;
  clears.forEach(it => { if (it.t0 > 1e12) it.t0 = now + T.destroy + dist([it.x, it.y]) * step; });   // the wipe spreads outward from the Lightning Block
  // electric web: every destroyed block is wired to the nearest block that is closer to the strike, so the current visibly spreads across the whole board
  const sorted = cells.slice().sort((a, b) => dist(a) - dist(b)), cap = lite ? 18 : settings.fx === 2 ? 56 : 40;
  for (let i = 1; i < sorted.length && cine.links.length < cap; i++) {
    let best = 0, bd = 1e9; for (let j = 0; j < i; j++) { const d = Math.hypot(sorted[i][0] - sorted[j][0], sorted[i][1] - sorted[j][1]); if (d < bd) { bd = d; best = j; } }
    const a = sorted[best], b = sorted[i]; cine.links.push([a[0], a[1], b[0], b[1], dist(b) * step]);
  }
  if (!lite && !calm() && settings.fx > 0) for (let band = 0; band < 5; band++) cineAt(T.destroy + band * 2 * step, () => {   // crackling sparks follow the shockwave
    const sz = view.cell; let n = 0;
    cells.forEach(c => { const d = dist(c); if (d >= band * 2 && d < band * 2 + 2 && n < 14 && particles.length < CFG.MAX_PARTICLES) { n++; const ang = Math.random() * 6.283, v = sz * (0.12 + Math.random() * 0.22); particles.push({ x: (c[0] + 0.5) * sz, y: (c[1] + 0.5) * sz, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, g: 0.12, d: 1.3, r: 0, vr: 0, life: 1, color: n % 2 ? '#7be3ff' : '#ffffff', sz: sz * (0.06 + Math.random() * 0.08), k: n % 2 ? 'streak' : 'dot', R: 0 }); } });
  }, false);
  view.board.style.transformOrigin = ((sx + 0.5) / N * 100) + '% ' + ((sy + 0.5) / N * 100) + '%';
  cineAt(T.trans, () => sfx.charge(lite ? 0.45 : 1.0), false);
  cineAt(T.strike, () => cineStrike(), false);
  cineAt(T.destroy + 5 * 2 * step + 60, () => sfx.wipeChime(lite ? 0.5 : 1), false);
  cineAt(T.recover, () => { cine.block = false; }, true);
}
function cineStrike() {
  const s = view.cell, size = view.size, now = performance.now(), T = cine.T;
  cine.slowUntil = cine.mode === 'full' && !calm() ? now + 220 : 0;
  cine.bolts = [];
  const jag = (x0, y0, x1, y1, amp, seg) => {
    const pts = [[x0, y0]], dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    for (let i = 1; i < seg; i++) { const o = (Math.random() - 0.5) * amp; pts.push([x0 + dx * i / seg + nx * o, y0 + dy * i / seg + ny * o]); }
    pts.push([x1, y1]); return pts;
  };
  const lvl = calm() ? 0 : settings.fx;                                // 0 low, 1 normal, 2 high
  cine.srcs.forEach(src => {
    const bx = (src.x + 0.5) * s, by = (src.y + 0.5) * s, seg = lvl === 0 ? 8 : 14;
    [[0, by], [size, by], [bx, 0], [bx, size]].forEach(e => {
      const main = jag(bx, by, e[0], e[1], s * 0.9, seg); cine.bolts.push(main);
      if (lvl > 0) for (let b = 0; b < (lvl === 2 ? 3 : 2); b++) { const p = main[2 + ((Math.random() * (main.length - 4)) | 0)], a = Math.random() * 6.283; cine.bolts.push(jag(p[0], p[1], p[0] + Math.cos(a) * s * 2.2, p[1] + Math.sin(a) * s * 2.2, s * 0.6, 4)); }
    });
    flashes.push({ t0: now, dur: 700, x: bx, y: by, r: size * 0.9, rgb: '170,225,255', ring: true });
    if (lvl > 0 && particles.length < CFG.MAX_PARTICLES) {
      const n = Math.round(22 * FX_MUL[settings.fx]);
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = s * (0.15 + Math.random() * 0.3); particles.push({ x: bx, y: by, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0.15, d: 1.6, r: 0, vr: 0, life: 1, color: i % 3 ? '#7be3ff' : '#ffffff', sz: s * (0.08 + Math.random() * 0.1), k: i % 2 ? 'streak' : 'dot', R: 0 }); }
    }
  });
  const rowsHit = new Set(), colsHit = new Set(); cine.srcs.forEach(q => { rowsHit.add(q.y); colsHit.add(q.x); });
  if (lvl > 0) { rowsHit.forEach(y => waves.push({ k: 'r', i: y, t0: now })); colsHit.forEach(x => waves.push({ k: 'c', i: x, t0: now })); }
  if (lvl > 0) {                                                       // sky bolts: forks from the top edge down onto blocks all over the board
    const pool = cine.cells.slice(), n = Math.min(pool.length, lvl === 2 ? 8 : 5);
    for (let i = 0; i < n; i++) { const c = pool.splice((Math.random() * pool.length) | 0, 1)[0], tx = (c[0] + 0.5) * s, ty = (c[1] + 0.5) * s; cine.bolts.push(jag(tx + (Math.random() - 0.5) * s * 3, 0, tx, ty, s * 0.8, 9)); }
  }
  flashes.push({ t0: now, dur: 300, x: size / 2, y: size / 2, r: size * 1.5, rgb: '190,230,255' });   // the whole board lights up
  sfx.megaStrike(cine.mode === 'lite' ? 0.6 : 1); shakeBoard(); vibrate([60, 30, 120, 40, 200]);
  cineAt(T.destroy + 5 * 2 * cine.step, () => { if (cine.on && !calm()) shakeBoard(); }, false);
  cineAt(T.destroy + 380, () => { if (cine.on) { const q = cine.srcs[0]; flashes.push({ t0: performance.now(), dur: 420, x: (q.x + 0.5) * s, y: (q.y + 0.5) * s, r: size * 0.5, rgb: '150,220,255' }); sfx.zap(); ringFx((q.x + 0.5) * s, (q.y + 0.5) * s, size * 0.5, '#7be3ff'); } }, false);
}
function cineTick(t) {
  const u = Math.max(0, t - cine.t0), T = cine.T;
  for (let i = 0; i < cine.ev.length; i++) if (cine.ev[i].at <= u) { const e = cine.ev.splice(i--, 1)[0]; e.fn(); }
  if (u >= T.end) { cineStop(false); return; }
  const ramp = v => v * v * (3 - 2 * v);
  const vin = ramp(clamp01q((u - T.trans) / (T.charge - T.trans))), vout = 1 - ramp(clamp01q((u - T.recover) / (T.end - T.recover)));
  cine.veil = Math.min(vin, vout);
  const z = cine.mode === 'full' ? 1 + 0.11 * cine.veil : 1;
  if (Math.abs(z - cine.zoom) > 0.002) { cine.zoom = z; view.board.style.transform = z === 1 ? '' : 'scale(' + z.toFixed(3) + ')'; }
  const o = (cine.veil * (cine.mode === 'full' ? 0.55 : 0.3)).toFixed(2); if (cineVeil.dataset.o !== o) { cineVeil.dataset.o = o; cineVeil.style.opacity = o; }
  dirty = true;
}
/** Ends the scene. flush: run the events that carry game feedback (score text, input) instead of dropping them. */
function cineStop(flush) {
  if (!cine.on && !cine.ev.length) return;
  if (flush) cine.ev.forEach(e => { if (e.keep) e.fn(); });
  cine.ev = []; cine.on = false; cine.block = false; cine.bolts = []; cine.arcs = []; cine.links = []; cine.zoom = 1; cine.veil = 0; cine.slowUntil = 0;
  view.board.style.transform = ''; cineVeil.style.opacity = 0; cineVeil.dataset.o = '0';
  const now = performance.now(); clears.forEach(it => { if (it.t0 > 1e12) it.t0 = now; });
  kick(300);
}
function cineArcs(t, ch, s) {
  if (t - cine.arcT < 70) return; cine.arcT = t;
  const src = cine.srcs[0], bx = (src.x + 0.5) * s, by = (src.y + 0.5) * s, lvl = cine.still ? 0 : settings.fx;
  const n = Math.max(2, Math.round((2 + ch * 7) * FX_MUL[lvl])); cine.arcs.length = 0;
  for (let i = 0; i < n; i++) {
    let a = Math.random() * 6.283; const len = s * (0.8 + ch * 2.4) * (0.6 + Math.random() * 0.6), pts = [[bx, by]];
    for (let j = 1; j <= 5; j++) { a += (Math.random() - 0.5) * 0.9; pts.push([bx + Math.cos(a) * len * j / 5, by + Math.sin(a) * len * j / 5]); }
    cine.arcs.push(pts);
    if (lvl > 0 && Math.random() < 0.45) { const p = pts[2 + (Math.random() * 2 | 0)], fa = a + (Math.random() < 0.5 ? 1 : -1) * 0.9; cine.arcs.push([p, [p[0] + Math.cos(fa) * len * 0.35, p[1] + Math.sin(fa) * len * 0.35], [p[0] + Math.cos(fa + 0.5) * len * 0.55, p[1] + Math.sin(fa + 0.5) * len * 0.55]]); }
  }
  if (lvl > 0 && particles.length < CFG.MAX_PARTICLES && ch > 0.15) { const a = Math.random() * 6.283; particles.push({ x: bx + Math.cos(a) * s * 0.4, y: by + Math.sin(a) * s * 0.4, vx: Math.cos(a) * s * 0.05, vy: Math.sin(a) * s * 0.05, g: 0, d: 2.4, r: 0, vr: 0, life: 1, color: '#9ff0ff', sz: s * 0.1, k: 'dot', R: 0 }); }
}
const strokePts = (c, pts) => { c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.stroke(); };
function drawCine(c, t) {
  const s = view.cell, size = view.size, u = Math.max(0, t - cine.t0), T = cine.T, src = cine.srcs[0], bx = (src.x + 0.5) * s, by = (src.y + 0.5) * s, v = cine.veil;
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  if (v > 0.01) {                                                      // darkened surroundings with a clear pool around the Lightning Block, plus a faint blue tint
    const g = c.createRadialGradient(bx, by, s * 1.3, bx, by, size * 0.95); g.addColorStop(0, 'rgba(4,14,40,0)'); g.addColorStop(1, 'rgba(2,8,30,' + (0.7 * v).toFixed(3) + ')');
    c.fillStyle = g; c.fillRect(0, 0, size, size); c.fillStyle = 'rgba(40,140,255,' + (0.1 * v).toFixed(3) + ')'; c.fillRect(0, 0, size, size);
  }
  const ch = clamp01q((u - T.trans) / (T.strike - T.trans));
  if (u < T.strike) {                                                  // activation glow and charging arcs
    const gl = u < T.trans ? clamp01q(u / T.trans) * 0.6 : 0.6 + 0.4 * ch, R = s * (0.9 + ch * 1.9);
    c.globalCompositeOperation = 'lighter'; const g = c.createRadialGradient(bx, by, 0, bx, by, R); g.addColorStop(0, 'rgba(255,255,255,' + gl + ')'); g.addColorStop(0.35, 'rgba(110,225,255,' + gl * 0.6 + ')'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(bx - R, by - R, R * 2, R * 2); c.globalCompositeOperation = 'source-over';
    if (u > T.trans * 0.6) { cineArcs(t, ch, s); c.lineWidth = 3; c.strokeStyle = 'rgba(80,200,255,.35)'; cine.arcs.forEach(p => strokePts(c, p)); c.lineWidth = 1.2; c.strokeStyle = 'rgba(235,252,255,.95)'; cine.arcs.forEach(p => strokePts(c, p)); }
  } else {
    const us = u - T.strike;
    if (us < 520 && cine.bolts.length) {                                // the strike: bright branching bolts along the row and column
      const a = 1 - us / 520, fl = 0.7 + 0.3 * Math.sin(us / 22);
      c.strokeStyle = 'rgba(70,170,255,' + (0.4 * a * fl) + ')'; c.lineWidth = s * 0.55; cine.bolts.forEach(p => strokePts(c, p));
      c.strokeStyle = 'rgba(235,250,255,' + a + ')'; c.lineWidth = Math.max(2, s * 0.14); cine.bolts.forEach(p => strokePts(c, p));
    }
    { const rr = (us - 40) / cine.step;                                  // shockwave front, in step with the blocks being destroyed
      if (rr > 0 && rr < 15) {
        const k2 = rr / 15; c.globalCompositeOperation = 'lighter'; c.strokeStyle = 'rgba(185,236,255,' + (0.85 * (1 - k2)).toFixed(3) + ')'; c.lineWidth = s * (0.25 + 0.7 * (1 - k2));
        c.beginPath(); c.arc(bx, by, rr * s, 0, 6.283); c.stroke(); c.globalCompositeOperation = 'source-over';
      } }
    if (u >= T.destroy && u < T.destroy + 800 && cine.links.length && !cine.still) {   // electricity spreading through the blocks being destroyed
      const a = 1 - (u - T.destroy) / 800; c.strokeStyle = 'rgba(160,235,255,' + (0.9 * a) + ')'; c.lineWidth = Math.max(1.3, s * 0.07);
      cine.links.forEach(l => { if (l[4] > u - T.destroy + 40) return; const x0 = (l[0] + 0.5) * s, y0 = (l[1] + 0.5) * s, x1 = (l[2] + 0.5) * s, y1 = (l[3] + 0.5) * s, mx = (x0 + x1) / 2 + (Math.random() - 0.5) * s * 0.5, my = (y0 + y1) / 2 + (Math.random() - 0.5) * s * 0.5; strokePts(c, [[x0, y0], [mx, my], [x1, y1]]); });
    }
  }
  c.restore();
  // announcement
  const ta = u - (T.strike - 60);
  if (ta > 0) {
    const fade = u > T.recover ? 1 - clamp01q((u - T.recover) / (T.end - T.recover)) : 1, pop = clamp01q(ta / 240), sc = 1 + 0.4 * (1 - pop) * (1 - pop);
    c.save(); c.globalAlpha = clamp01q(ta / 120) * fade; c.translate(size / 2, size * 0.3); c.scale(sc, sc); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    let fs = Math.round(size * 0.1); c.font = 'italic 800 ' + fs + 'px system-ui, sans-serif'; const w = c.measureText('LIGHTNING STRIKE!').width; if (w > size * 0.9) { fs = Math.floor(fs * size * 0.9 / w); c.font = 'italic 800 ' + fs + 'px system-ui, sans-serif'; }
    c.lineWidth = fs * 0.32; c.strokeStyle = 'rgba(20,110,255,.55)'; c.strokeText('LIGHTNING STRIKE!', 0, 0);
    c.lineWidth = fs * 0.14; c.strokeStyle = '#06204f'; c.strokeText('LIGHTNING STRIKE!', 0, 0);
    const g = c.createLinearGradient(0, -fs / 2, 0, fs / 2); g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#a8ecff'); g.addColorStop(1, '#3aa8ff'); c.fillStyle = g; c.fillText('LIGHTNING STRIKE!', 0, 0);
    const sub = Math.max(10, Math.round(fs * 0.42)), sa = clamp01q((ta - 160) / 220); c.globalAlpha = clamp01q(ta / 120) * fade * sa;      // second line: what it did
    c.font = 'italic 800 ' + sub + 'px system-ui, sans-serif'; c.lineWidth = sub * 0.3; c.strokeStyle = '#06204f'; c.strokeText('WHOLE BOARD CLEARED', 0, fs * 0.82); c.fillStyle = '#d8f6ff'; c.fillText('WHOLE BOARD CLEARED', 0, fs * 0.82);
    c.restore();
  }
}
/** Soft radial flashes (bomb blast, lightning impact). Drawn on top of the board, never block input. */
function drawFlashes(c, t) {
  for (let i = flashes.length - 1; i >= 0; i--) {
    const f = flashes[i], u = Math.max(0, (t - f.t0) / f.dur); if (u >= 1) { flashes.splice(i, 1); continue; }
    const a = (1 - u) * (calm() ? 0.25 : settings.fx === 0 ? 0.55 : 0.85), r = f.r * (0.35 + 0.65 * u);
    const g = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, r); g.addColorStop(0, 'rgba(255,255,255,' + a + ')'); g.addColorStop(0.4, 'rgba(' + f.rgb + ',' + a * 0.6 + ')'); g.addColorStop(1, 'rgba(' + f.rgb + ',0)');
    c.fillStyle = g; c.fillRect(f.x - r, f.y - r, r * 2, r * 2);
    if (f.ring && !calm()) { c.strokeStyle = 'rgba(190,235,255,' + (1 - u) * 0.8 + ')'; c.lineWidth = 3 + 5 * (1 - u); c.beginPath(); c.arc(f.x, f.y, Math.max(1, f.r * u), 0, 6.283); c.stroke(); }
  }
}

