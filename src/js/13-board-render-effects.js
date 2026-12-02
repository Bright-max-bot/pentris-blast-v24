//# 13-board-render-effects.js - perfect/combo effects, drawBoard, frame loop, particles, floating texts, toast
function perfectFx() {
  const S = view.size, c = S / 2;
  floatText('PERFECT CLEAR', c, S * 0.3, '#ffd36a', 34); floatText('+' + SC.BOARD, c, S * 0.3 + view.cell * 1.4, '#ffffff', 30);
  if (calm()) return;
  ringFx(c, c, S * 0.55, '#ffd36a'); ringFx(c, c, S * 0.36, '#ffffff', true);
  for (let k = 0; k < 14; k++) burst(Math.random() * N, Math.random() * N, '#ffd36a', 3);
  view.board.classList.remove('flash'); void view.board.offsetWidth; view.board.classList.add('flash');
  famClear(c, c, 7, [], true); sfx.perfect(); vibrate([40, 30, 80, 30, 120]);
}
const MILESTONES = { 3: 'GREAT', 5: 'AMAZING', 8: 'INCREDIBLE', 10: 'ON FIRE', 12: 'UNSTOPPABLE', 16: 'GODLIKE', 20: 'LEGENDARY' };
/** Announces the combo; milestones get extra particles, a board flash and a louder chime. */
let msFired = 0;                                                       // highest milestone already celebrated in the current streak
/** Announces the combo (presentation only, the combo value is untouched). x2 pops, x3 and x5 get bigger words, x8 a double ring, x10+ a short celebration.
 *  Each milestone fires once per streak; particles, flashes and shake follow the Effects setting (fx 0 low / 1 normal / 2 high). */
function comboFx(cx, cy) {
  if (combo < msFired) msFired = 0;
  const hue = STREAK_TIERS[streakTier(combo)].col, fx = settings.fx, big = combo >= 10 ? 3 : combo >= 5 ? 2 : combo >= 3 ? 1 : 0;
  floatText('Streak x' + combo, cx, cy, hue, 22 + big * 3);
  const m = MILESTONES[combo];
  if (!m || combo <= msFired) return;
  msFired = combo;
  floatText(m, view.size / 2, view.size / 2 - view.cell * 2.2, '#ffffff', 30 + big * 3);
  sfx.combo(combo); vibrate([20, 30, 20, 30, 60]);
  if (calm()) return;
  const mid = view.size / 2, n = Math.round((combo >= 8 ? 6 : 3) * FX_MUL[fx]);
  for (let i = 0; i < n; i++) burst(Math.random() * N, Math.random() * N, hue, 6);
  if (combo >= 5) ringFx(mid, mid, view.size * 0.6, hue);
  if (combo >= 8 && fx > 0) ringFx(mid, mid, view.size * 0.38, '#ffffff', true);
  if (fx > 0 || combo >= 5) { view.board.classList.remove('flash'); void view.board.offsetWidth; view.board.classList.add('flash'); }
  if (combo >= 8 && fx === 2) shakeBoard();
}
function animateTrayIn() {
  view.slots.forEach(s => { s.classList.remove('enter'); void s.offsetWidth; s.classList.add('enter'); });
  setTimeout(() => view.slots.forEach(s => s.classList.remove('enter')), 400);
}
const calm = () => settings.calm || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
/** A tiny sideways nudge and a soft tone when a piece is dropped where it does not fit. */
function nudgeBoard() { sfx.nope(); if (calm()) return; view.board.classList.remove('nudge'); void view.board.offsetWidth; view.board.classList.add('nudge'); }
function shakeBoard() {
  if (calm() || !settings.shake) return; view.board.classList.remove('shake'); void view.board.offsetWidth; view.board.classList.add('shake'); }

function drawBoard(t) {
  const c = bctx, s = view.cell, size = view.size;
  c.clearRect(0, 0, size, size);
  const fam = famOf(), idle = IDLE_FAMS.has(fam) && settings.fx > 0 && state === 'play' && !calm(), breathe = (fam === 'soft' || fam === 'cat') && settings.fx > 0 && state === 'play' && !calm(), ic = idle ? (curFx().c || ['#fff'])[0] : '#fff';
  const pl = 0.5 + 0.5 * Math.sin(t / 110), hr = drag && drag.valid && !drag.p.bomb ? drag.fr : null, hc = hr ? drag.fc : null;
  if (view.bg) c.drawImage(view.bg, 0, 0, size, size);
  if (drag && drag.valid) {
    if (!drag.p.bomb) {
      c.fillStyle = 'rgba(255,236,170,' + (0.1 + 0.1 * pl) + ')'; c.strokeStyle = 'rgba(255,214,102,' + (0.65 + 0.3 * pl) + ')'; c.lineWidth = 2.5;
      drag.fr.forEach(y => { c.fillRect(0, y * s, size, s); c.strokeRect(1, y * s + 1, size - 2, s - 2); });
      drag.fc.forEach(x => { c.fillRect(x * s, 0, s, size); c.strokeRect(x * s + 1, 1, s - 2, size - 2); });
    } else {
      c.fillStyle = 'rgba(232,96,76,.28)';
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = drag.gx + dx, y = drag.gy + dy;
        if (x >= 0 && y >= 0 && x < N && y < N) c.fillRect(x * s, y * s, s, s);
      }
    }
  }
  if (aim && aim.gx >= 0) {
    c.fillStyle = aim.set ? 'rgba(232,96,76,.42)' : 'rgba(232,96,76,.22)'; c.strokeStyle = 'rgba(232,96,76,.95)'; c.lineWidth = 2;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = aim.gx + dx, y = aim.gy + dy;
      if (x >= 0 && y >= 0 && x < N && y < N) { c.fillRect(x * s, y * s, s, s); if (grid[y][x]) c.strokeRect(x * s + 2, y * s + 2, s - 4, s - 4); }
    }
  }
  const LP = LAND[fam] || LAND.classic;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const col = grid[y][x]; if (!col) continue;
    let sc = 1, glow = 0, sqx = 1, sqy = 1; const pt = pops[y * N + x];
    if (pt) {
      const u = (t - pt) / LP.d;
      if (u < 1) {                                       // land: squash flat, rebound taller, settle (damped oscillation, anchored at the cell's bottom edge)
        const e = Math.max(u, 0), k = calm() ? 0.25 : settings.fx === 0 ? 0.6 : 1, w = Math.exp(-3.4 * e) * Math.cos(e * Math.PI * (2 + LP.b)) * LP.a * k;
        sqx = 1 + 0.11 * w; sqy = 1 - 0.15 * w; sc = 1 + 0.10 * LP.a * k * (1 - e) * (1 - e); glow = 0.5 * (1 - e) * (1 - e);
      } else pops[y * N + x] = 0;
    }
    const rt = ripT[y * N + x];
    if (rt) { const u = (t - rt) / 280; if (u >= 1) ripT[y * N + x] = 0; else if (u > 0) sc *= 1 + 0.07 * Math.sin(u * Math.PI); }
    const sk = sp[y][x], squash = sqx !== 1 || sqy !== 1;
    if (squash) { c.save(); c.translate((x + 0.5) * s, (y + 1) * s); c.scale(sqx, sqy); c.translate(-(x + 0.5) * s, -(y + 1) * s); }
    drawBlock(c, x * s, y * s, s, sk ? SPR[sk] : col, 1, breathe ? sc * (1 + 0.014 * Math.sin(t / 650 + CELL_H[y * N + x] * 6.28)) : sc);
    if (sk) specialAnim(c, x, y, s, t, sk); else if (idle) idleCell(c, fam, x, y, s, t, CELL_H[y * N + x], ic);
    if (glow > 0.01) { c.globalAlpha = glow; c.fillStyle = '#fff'; roundRect(c, x * s + 1.5, y * s + 1.5, s - 3, s - 3, s * 0.2); c.fill(); c.globalAlpha = 1; }
    if (hr && (hr.includes(y) || hc.includes(x))) { c.fillStyle = 'rgba(255,240,180,' + (0.2 + 0.2 * pl) + ')'; roundRect(c, x * s + 1.5, y * s + 1.5, s - 3, s - 3, s * 0.2); c.fill(); }
    if (nums[y][x]) drawBadge(c, x * s, y * s, s, nums[y][x]);
    if (squash) c.restore();
  }
  if (drag && drag.valid) drag.p.cells.forEach(([x, y], i) => {
    c.globalAlpha = 0.26 + 0.12 * pl; c.fillStyle = drag.p.color; roundRect(c, (drag.gx + x) * s - 2, (drag.gy + y) * s - 2, s + 4, s + 4, s * 0.28); c.fill(); c.globalAlpha = 1;
    drawBlock(c, (drag.gx + x) * s, (drag.gy + y) * s, s, i === drag.p.spI ? SPR[drag.p.spK] : drag.p.color, 0.55);
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1.5; roundRect(c, (drag.gx + x) * s + 1.5, (drag.gy + y) * s + 1.5, s - 3, s - 3, s * 0.18); c.stroke();
    if (i === drag.p.numI) drawBadge(c, (drag.gx + x) * s, (drag.gy + y) * s, s, drag.p.numV, 0.6);
  });
  else if (drag && !drag.p.bomb) {            // invalid drop: show which cells collide or fall outside
    c.fillStyle = 'rgba(232,96,76,.3)'; c.strokeStyle = 'rgba(232,96,76,.9)'; c.lineWidth = 1.5;
    drag.p.cells.forEach(([x, y]) => {
      const gx = drag.gx + x, gy = drag.gy + y;
      if (gx < 0 || gy < 0 || gx >= N || gy >= N) return;
      roundRect(c, gx * s + 1.5, gy * s + 1.5, s - 3, s - 3, s * 0.18); c.fill(); c.stroke();
    });
  }
  const clearCol = curFx().c ? curFx().c[0] : '#fff0b4';
  clears.forEach(it => {
    const u = t - it.t0;
    if (u < 0) {                                          // completed: a soft pulsing glow while it waits its turn to dissolve
      drawBlock(c, it.x * s, it.y * s, s, it.color);
      if (!calm()) { const g = 0.2 + 0.14 * Math.sin(t / 70 + it.x + it.y); c.globalAlpha = g * (it.t0 > 1e12 ? 0.6 : 1); c.fillStyle = clearCol; roundRect(c, it.x * s + 1.5, it.y * s + 1.5, s - 3, s - 3, s * 0.2); c.fill(); c.globalAlpha = 1; }
      return;
    }
    if (!it.burst) { it.burst = true; burst(it.x, it.y, it.color, 4); }
    const k = Math.min(u / 280, 1);
    if (!calm() && settings.fx > 0) { const cx0 = (it.x + 0.5) * s, cy0 = (it.y + 0.5) * s; c.save(); c.translate(cx0, cy0); c.rotate((((it.x * 7 + it.y * 13) % 5) - 2) / 2 * k * 0.6); c.translate(-cx0, -cy0); drawBlock(c, it.x * s, it.y * s, s, it.color, 1 - k * 0.3, Math.max(0, 1 - k * k)); c.restore(); }
    else drawBlock(c, it.x * s, it.y * s, s, it.color, 1 - k * 0.3, Math.max(0, 1 - k * k));
    if (u < 70) { c.globalAlpha = 0.6 * (1 - u / 70); c.fillStyle = '#fff'; roundRect(c, it.x * s + 2, it.y * s + 2, s - 4, s - 4, s * 0.2); c.fill(); c.globalAlpha = 1; }
  });
  clears = clears.filter(it => t - it.t0 < 280);
  if (waves.length) {
    const wc = curFx().c ? curFx().c[0] : '#ffffff', bw = s * 3.2;
    waves.forEach(w => {
      const u = (t - w.t0) / 340; if (u < 0 || u > 1) return;
      const pos = -bw + u * (size + bw * 2), gr = w.k === 'r' ? c.createLinearGradient(pos, 0, pos + bw, 0) : c.createLinearGradient(0, pos, 0, pos + bw);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.4, wc); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(0.6, wc); gr.addColorStop(1, 'rgba(255,255,255,0)');
      c.globalAlpha = 0.7 * (1 - u * 0.6); c.fillStyle = gr;
      if (w.k === 'r') c.fillRect(0, w.i * s, size, s); else c.fillRect(w.i * s, 0, s, size);
    });
    c.globalAlpha = 1; waves = waves.filter(w => t - w.t0 < 340);
  }
  if (fxAnims.length) fxAnims = fxAnims.filter(a => drawSig(c, a, t, particles));
  particles.forEach(p => drawParticle(c, p));
  c.globalAlpha = 1;
  texts.forEach(tx => {
    c.globalAlpha = Math.min(1, tx.life * 1.5);
    c.font = '700 ' + tx.size + 'px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,.65)'; c.strokeText(tx.t, tx.x, tx.y);
    c.fillStyle = tx.color; c.fillText(tx.t, tx.x, tx.y);
  });
  c.globalAlpha = 1;
  if (areaHits.length) drawAreaHits(c, t);
  if (flashes.length) drawFlashes(c, t);
  if (cine.on) drawCine(c, t);
}
let lastT = 0, twT = 0, idleT = 0, spT = 0;
function frame(t) {
  const raw = t - (lastT || t), dt = Math.min(50, raw); lastT = t;
  if (state === 'play' && (particles.length > 6 || fxAnims.length || cine.on)) perfStep(raw, t); else PERF.slow = 0;
  const sdt = cine.on && t < cine.slowUntil ? dt * 0.25 : dt, f = sdt / 16.67;      // brief slow-motion at the lightning strike
  if (cine.on) cineTick(t);
  if (particles.length) {
    particles.forEach(p => { p.x += p.vx * f; p.y += p.vy * f; p.vy += view.cell * 0.012 * f * (p.g === undefined ? 1 : p.g); p.r += (p.vr || 0) * f; p.life -= sdt / 1000 * (p.d || 1.8); });
    let w = 0; for (let i = 0; i < particles.length; i++) { const p = particles[i]; if (p.life > 0) particles[w++] = p; } particles.length = w;       // in place: no new array every frame
  }
  if (texts.length) { texts.forEach(x => { x.y -= dt * 0.03; x.life -= dt / 1000 * 0.9; }); texts = texts.filter(x => x.life > 0); }
  if (drag) {
    drag.sc += (1 - drag.sc) * (1 - Math.exp(-dt / 55));
    drag.el.style.transform = 'translate3d(' + drag.x + 'px,' + drag.y + 'px,0) scale(' + drag.sc + ')';
  }
  if (flyers.length) flyers = flyers.filter(fl => {
    const u = Math.min((t - fl.t0) / fl.dur, 1), e = easeOut(u);
    fl.el.style.transform = 'translate3d(' + (fl.x0 + (fl.x1 - fl.x0) * e) + 'px,' + (fl.y0 + (fl.y1 - fl.y0) * e) + 'px,0) scale(' + (fl.s0 + (fl.s1 - fl.s0) * e) + ')';
    if (u >= 1) { fl.el.remove(); fl.slot.classList.remove('lifted'); fl.slot.flying = false; return false; }
    return true;
  });
  if (shown !== score) {
    shown += (score - shown) * Math.min(1, dt / 110);
    if (Math.abs(score - shown) < 1) shown = score;
    $('score').textContent = Math.round(shown);
  }
  if (state === 'play' && t - twT > 900) { twT = t; const fx = curFx(); if (fx.rar >= 3 && fx.c && !calm() && particles.length < 30) twinkle(fx); }
  if (state === 'play' && t - idleT > 80 && settings.fx > 0 && (IDLE_FAMS.has(famOf()) || famOf() === 'soft' || famOf() === 'cat') && !calm()) { idleT = t; dirty = true; }
  if (state === 'play' && !calm() && settings.fx > 0 && hasSpecial && t - spT > 70) { spT = t; dirty = true; }
  if (grid && (dirty || drag || flashes.length || areaHits.length || cine.on || fxAnims.length || clears.length || waves.length || particles.length || texts.length || t < animUntil)) { drawBoard(t); dirty = false; }
  requestAnimationFrame(frame);
}
function ringFx(px, py, R, color, inward, into) {
  const arr = into || particles;
  if (calm() || arr.length > PERF.cap + 24) return;
  arr.push({ x: px, y: py, vx: 0, vy: 0, g: 0, d: 2.1, r: 0, vr: 0, life: 1, color, sz: 2, k: 'ring', R, inward: !!inward });
}
const FX_BASE = [0.5, 1, 1.6], FX_MUL = FX_BASE.slice();      // particle amount for Low / Normal / High effects (FX_MUL is scaled down by perfStep on slow devices)
function perfSet(l) {
  PERF.lvl = l; PERF.cap = PERF.caps[l]; for (let i = 0; i < 3; i++) FX_MUL[i] = FX_BASE[i] * PERF.mul[l];
  if (particles.length > PERF.cap) particles.length = PERF.cap;
}
/** Called once per frame with the frame time while effects are running. */
function perfStep(dt, t) {
  if (dt > 250) return;
  PERF.ema += (dt - PERF.ema) * 0.1;
  if (PERF.ema > 26) { PERF.slow++; PERF.fast = 0; } else if (PERF.ema < 19) { PERF.fast++; PERF.slow = 0; } else { PERF.slow = 0; PERF.fast = 0; }
  if (t < PERF.hold) return;
  if (PERF.slow > 18 && PERF.lvl < 2) { perfSet(PERF.lvl + 1); PERF.slow = 0; PERF.hold = t + 2500; }
  else if (PERF.fast > 150 && PERF.lvl > PERF.floor) { perfSet(PERF.lvl - 1); PERF.fast = 0; PERF.hold = t + 6000; }
}
PERF.floor = (navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 3) ? 1 : 0;
if (PERF.floor) perfSet(1);
/** A short jagged lightning bolt (pts are relative to x, y). */
function boltParticle(arr, x, y, ang, len, color, sz) {
  const pts = [[0, 0]], seg = 4; let px = 0, py = 0;
  for (let i = 1; i <= seg; i++) { const a = ang + (Math.random() - 0.5) * 1.1, l = len / seg; px += Math.cos(a) * l; py += Math.sin(a) * l; pts.push([px, py]); }
  arr.push({ x, y, vx: 0, vy: 0, g: 0, d: 3.2, r: 0, vr: 0, life: 1, color, sz, k: 'bolt', pts });
}
/** Line-clear and placement particles in the equipped skin's own shapes and colours; Legendary and Mythic skins throw more. */
function burst(x, y, color, n = 6, soft, into, cellPx) {
  const arr = into || particles;
  if (arr.length > PERF.cap || calm()) return;
  n = Math.max(1, Math.round(n * FX_MUL[settings.fx]));
  if (color === 'bomb' || color === 'sb') color = '#e8604c'; else if (color === 'sl') color = '#7be3ff'; else if (color === 'sc') color = '#ffd23a'; else if (color === 'sx') color = '#d36bff'; else if (color === 'sm') color = '#ff4d5e';
  const f = curFx(), cell = cellPx || view.cell, sp = (soft ? 0.12 : 0.2) * f.spd;
  if (f.rar >= 3 && !soft) n = Math.round(n * (f.rar >= 4 ? 1.8 : 1.5));
  for (let i = 0; i < n; i++) {
    if (f.c && Math.random() < 0.18 && (Array.isArray(f.k) ? f.k.includes('bolt') : f.k === 'bolt')) { boltParticle(arr, (x + 0.5) * cell, (y + 0.5) * cell, Math.random() * 6.283, cell * (soft ? 0.7 : 1.3) * (0.6 + Math.random() * 0.8), f.c[(Math.random() * f.c.length) | 0], cell * 0.14); continue; }
    const fx = f.c && Math.random() < 0.78, pk = Array.isArray(f.k) ? f.k[(Math.random() * f.k.length) | 0] : f.k, k = fx && Math.random() < 0.85 ? (pk === 'bolt' ? 'streak' : pk === 'rune' ? 'dot' : pk) : 'sq', rise = f.g < 0;
    arr.push({
      x: (x + 0.5) * cell + (Math.random() - 0.5) * cell * 0.4, y: (y + 0.5) * cell + (Math.random() - 0.5) * cell * 0.4,
      vx: (Math.random() - 0.5) * cell * sp * (k === 'streak' ? 2.4 : 1), vy: rise ? -(0.25 + Math.random() * 0.6) * cell * sp : (Math.random() - 0.8) * cell * sp * (k === 'streak' ? 2 : 1),
      g: k === 'sq' && !fx ? 1 : f.g, d: k === 'star' ? 1.15 : k === 'glyph' ? 1.1 : rise ? 1.3 : 1.8, ch: k === 'glyph' ? f.ch[(Math.random() * f.ch.length) | 0] : '', r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 0.3,
      life: 1, color: fx ? f.c[(Math.random() * f.c.length) | 0] : color, sz: cell * (0.1 + Math.random() * 0.12) * (fx ? f.big : 1), k,
      R: k === 'ring' ? cell * (0.35 + Math.random() * 0.45) : 0, inward: f.inward });
  }
}
/** A small effect where a block lands. Better skins add more of it, Epic and above add a shockwave ring. */
function placeFx(p, gx, gy) {
  if (calm()) return;
  const f = curFx(), chance = f.rar >= 3 ? 0.9 : f.rar >= 1 ? 0.5 : 0.25;
  p.cells.forEach(([x, y]) => { if (Math.random() < chance) burst(gx + x, gy + y, p.color, f.rar >= 2 ? 2 : 1, true); });
  if (f.rar >= 2) ringFx((gx + p.w / 2) * view.cell, (gy + p.h / 2) * view.cell, view.cell * (1.5 + p.w * 0.4), f.c ? f.c[0] : p.color, f.inward);
  famPlace(p.cells.map(([x, y]) => [gx + x, gy + y]));
}
function drawParticle(c, p) {
  c.globalAlpha = Math.max(0, Math.min(1, p.life * (p.k === 'star' ? 1.3 : 1)));
  c.fillStyle = c.strokeStyle = p.color;
  switch (p.k) {
    case 'heart': { const r = p.sz * 1.1; c.save(); c.translate(p.x, p.y); c.rotate(p.r * 0.12); c.beginPath(); c.moveTo(0, r * 0.9); c.bezierCurveTo(-r * 1.6, -r * 0.1, -r * 0.7, -r * 1.2, 0, -r * 0.4); c.bezierCurveTo(r * 0.7, -r * 1.2, r * 1.6, -r * 0.1, 0, r * 0.9); c.fill(); c.restore(); break; }
    case 'paw': { const r = p.sz * 1.2; c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.beginPath(); c.ellipse(0, r * 0.35, r * 0.75, r * 0.6, 0, 0, 6.3); c.fill(); [[-0.85, -0.3], [-0.3, -0.85], [0.3, -0.85], [0.85, -0.3]].forEach(q => { c.beginPath(); c.ellipse(q[0] * r, q[1] * r, r * 0.28, r * 0.36, 0, 0, 6.3); c.fill(); }); c.restore(); break; }
    case 'fish': { const r = p.sz * 1.5; c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.beginPath(); c.ellipse(0, 0, r, r * 0.5, 0, 0, 6.3); c.fill(); c.beginPath(); c.moveTo(r * 0.8, 0); c.lineTo(r * 1.6, -r * 0.55); c.lineTo(r * 1.6, r * 0.55); c.closePath(); c.fill(); c.restore(); break; }
    case 'shades': { c.save(); c.translate(p.x, p.y); c.rotate(p.r * 0.2); catShades(c, p.sz * 4.2, 1); c.restore(); break; }
    case 'crown': { c.save(); c.translate(p.x, p.y); c.rotate(p.r * 0.2); catCrown(c, p.sz * 3.2); c.restore(); break; }
    case 'glyph': c.font = '800 ' + Math.round(p.sz * 3.4) + 'px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.55)'; c.strokeText(p.ch, p.x, p.y); c.fillText(p.ch, p.x, p.y); break;
    case 'bolt': { const a = c.globalAlpha, w = Math.max(1.5, p.sz * 0.5); c.save(); c.translate(p.x, p.y); c.lineJoin = 'round'; c.lineCap = 'round';
      c.beginPath(); p.pts.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.lineWidth = w * 2.6; c.globalAlpha = a * 0.35; c.stroke();
      c.globalAlpha = a; c.lineWidth = w; c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = w * 0.4; c.stroke(); c.restore(); break; }
    case 'rune': { const r = p.sz * 2.4; c.save(); c.translate(p.x, p.y); c.rotate(p.r * 0.35); c.lineWidth = Math.max(1.2, p.sz * 0.28); c.beginPath(); c.arc(0, 0, r, 0, 6.3);
      for (let t = 0; t < 2; t++) for (let i = 0; i < 3; i++) { const a = i * 2.0944 + t * Math.PI, x = Math.cos(a) * r, y = Math.sin(a) * r; if (!i) c.moveTo(x, y); else c.lineTo(x, y); if (i === 2) c.closePath(); } c.stroke(); c.restore(); break; }
    case 'glow': { const r = p.sz * (0.55 + 0.7 * (1 - p.life)), g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); g.addColorStop(0, p.color); g.addColorStop(1, 'rgba(0,0,0,0)'); c.globalCompositeOperation = 'lighter'; c.globalAlpha = p.life * 0.55; c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, r, 0, 6.3); c.fill(); c.globalCompositeOperation = 'source-over'; break; }
    case 'ecl': { const u = 1 - p.life; c.globalAlpha = p.life * 0.85; c.fillStyle = '#04040a'; c.beginPath(); c.arc(p.x, p.y, p.sz * 0.5 * (1 - 0.25 * u), 0, 6.3); c.fill(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = p.life; c.strokeStyle = p.color; c.lineWidth = 2.5 * p.life + 0.5; c.beginPath(); c.arc(p.x, p.y, p.sz * (0.52 + 0.45 * u), 0, 6.3); c.stroke(); c.globalCompositeOperation = 'source-over'; break; }
    case 'glitch': { const w = p.sz, o = Math.sin(p.r * 9) * w * 0.3; c.globalCompositeOperation = 'lighter'; c.fillStyle = p.color; c.fillRect(p.x - w / 2 + o, p.y - w * 0.3, w, w * 0.16); c.fillStyle = '#ff2bd6'; c.fillRect(p.x - w / 2 - o, p.y + w * 0.08, w, w * 0.14); c.fillStyle = '#ffffff'; c.fillRect(p.x - w * 0.2 + o, p.y - w * 0.04, w * 0.4, w * 0.08); c.globalCompositeOperation = 'source-over'; break; }
    case 'flake': { const L = p.sz * (0.3 + 0.5 * (1 - p.life)); c.lineWidth = 1.3; c.lineCap = 'round'; c.beginPath(); for (let i = 0; i < 3; i++) { const a = i * 1.0472 + p.r; c.moveTo(p.x - Math.cos(a) * L, p.y - Math.sin(a) * L); c.lineTo(p.x + Math.cos(a) * L, p.y + Math.sin(a) * L); } c.stroke(); break; }
    case 'glint': { const k = Math.sin((1 - p.life) * Math.PI), L = p.sz * 0.7 * k; c.globalCompositeOperation = 'lighter'; c.globalAlpha = k; c.lineWidth = 1.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(p.x - L, p.y); c.lineTo(p.x + L, p.y); c.moveTo(p.x, p.y - L); c.lineTo(p.x, p.y + L); c.stroke(); c.globalCompositeOperation = 'source-over'; break; }
    case 'dot': c.beginPath(); c.arc(p.x, p.y, p.sz * 0.65, 0, 6.3); c.fill(); break;
    case 'star': { const r = p.sz * 1.7 * (0.55 + 0.45 * Math.abs(Math.sin(p.life * 8 + p.r))); c.beginPath(); for (let i = 0; i < 8; i++) { const a = p.r + i * Math.PI / 4, rr = i % 2 ? r * 0.28 : r; c.lineTo(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr); } c.closePath(); c.fill(); break; }
    case 'shard': c.beginPath(); for (let i = 0; i < 3; i++) { const a = p.r + i * 2.1, rr = p.sz * (i ? 1 : 1.5); c.lineTo(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr); } c.closePath(); c.fill(); break;
    case 'streak': c.lineWidth = Math.max(1.5, p.sz * 0.45); c.lineCap = 'round'; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 3.2, p.y - p.vy * 3.2); c.stroke(); break;
    case 'ring': { const u = 1 - p.life, r = p.R * (p.inward ? p.life : 0.15 + 0.85 * (1 - (1 - u) * (1 - u))); c.lineWidth = 2 + 3 * p.life; c.beginPath(); c.arc(p.x, p.y, Math.max(1, r), 0, 6.3); c.stroke(); break; }
    default: c.fillRect(p.x, p.y, p.sz, p.sz);
  }
}
/** Epic-plus skins twinkle now and then on an occupied cell, so the board feels alive without a constant redraw. */
function twinkle(f) {
  for (let i = 0; i < 12; i++) {
    const x = (Math.random() * N) | 0, y = (Math.random() * N) | 0; if (!grid[y][x]) continue;
    particles.push({ x: (x + 0.2 + Math.random() * 0.6) * view.cell, y: (y + 0.2 + Math.random() * 0.6) * view.cell, vx: 0, vy: 0, g: 0, d: 1.5, r: Math.random() * 6.3, vr: 0, life: 1, color: f.c[(Math.random() * f.c.length) | 0], sz: view.cell * 0.11, k: 'star' });
    return;
  }
}
/** Floating text. A new text that would sit on top of a fresh one is pushed up (or aside), and at most 7 live at once, so nothing piles up on the board. */
const floatText = (t, x, y, color = '#fff', size = 20) => {
  x = Math.max(view.size * 0.2, Math.min(view.size * 0.8, x));
  for (let n = 0; n < 4; n++) { const hit = texts.find(q => q.life > 0.55 && Math.abs(q.y - y) < size * 0.95 && Math.abs(q.x - x) < Math.max(q.t.length, t.length) * size * 0.3); if (!hit) break; y = hit.y - size * 1.05; }
  if (texts.length >= 7) texts.shift();
  texts.push({ t, x, y: Math.max(size, y), life: 1, color, size });
};
let toastTimer;
function toast(msg) {
  const e = $('toast'); e.textContent = msg; e.style.opacity = 1;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { e.style.opacity = 0; }, 1700);
}

