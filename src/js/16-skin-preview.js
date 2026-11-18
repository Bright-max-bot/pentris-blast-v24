//# 16-skin-preview.js - Skin preview stage and demonstration beats
/* ---------- skin preview: a short demonstration of the skin's animations and sounds, only when asked for ---------- */
const pv = { id: null, raf: 0, t0: 0, last: 0, parts: [], anims: [], clr: [], pop: new Float32Array(N * N), rows: [], beat: 0, cell: 0, size: 0, spr: {} };
const PV_COL = ['#e8604c', '#5b8def', '#f2b441', '#3fb59a'];
function pvSprite(id, col, px) {
  const k = id + col + px; if (pv.spr[k]) return pv.spr[k];
  const cv = document.createElement('canvas'); cv.width = cv.height = px; const g = cv.getContext('2d'); g.setTransform(px / 56, 0, 0, px / 56, 0, 0); paintSkin(id, g, 56, col); return (pv.spr[k] = cv);
}
const pvSet = (x, y, ci) => { pv.rows[y][x] = ci; pv.pop[y * N + x] = 1; };
function pvReset() {
  pv.rows = Array.from({ length: N }, () => new Array(N).fill(-1)); pv.parts = []; pv.anims = []; pv.clr = []; pv.pop.fill(0); pv.beat = 0;
  for (let x = 0; x < 6; x++) pv.rows[7][x] = x % 4; [1, 2, 3].forEach(x => { pv.rows[6][x] = (x + 1) % 4; }); pv.rows[5][2] = 2;
}
/** The three beats: place a block and clear a line, clear two lines, set off a bomb. */
const PV_BEATS = [
  [450, () => { pvSet(6, 7, 0); pvSet(7, 7, 0); withSkin(pv.id, () => { famPlace([[6, 7], [7, 7]], pv); sfx.place(); }); }],
  [900, () => pvClear([[0, 7], [1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7], [7, 7]], 1)],
  [2300, () => { for (let x = 0; x < 6; x++) { pv.rows[6][x] = (x + 2) % 4; pv.rows[5][x] = (x + 1) % 4; } }],
  [2700, () => { pvSet(6, 5, 1); pvSet(7, 5, 1); pvSet(6, 6, 1); pvSet(7, 6, 1); withSkin(pv.id, () => { famPlace([[6, 5], [7, 5], [6, 6], [7, 6]], pv); sfx.place(); }); }],
  [3150, () => pvClear([...Array(8).keys()].flatMap(x => [[x, 5], [x, 6]]), 2)],
  [4300, () => { for (let y = 2; y < 5; y++) for (let x = 2; x < 6; x++) pvSet(x, y, (x + y) % 4); }],
  [4800, () => { const cells = []; for (let y = 2; y < 5; y++) for (let x = 3; x < 6; x++) cells.push([x, y]); cells.forEach(([x, y]) => { pv.clr.push({ x, y, col: pv.rows[y][x], t0: performance.now() }); pv.rows[y][x] = -1; });
                 withSkin(pv.id, () => { famBomb(4, 3, pv); sfx.bomb(); burst(4, 3, '#ffffff', 10, false, pv.parts, pv.cell); }); }]
];
function pvClear(cells, lines) {
  const now = performance.now(); let sx = 0, sy = 0, n = 0;
  cells.forEach(([x, y]) => { if (pv.rows[y][x] >= 0) { pv.clr.push({ x, y, col: pv.rows[y][x], t0: now + (x + y) * 14 }); pv.rows[y][x] = -1; sx += x + 0.5; sy += y + 0.5; n++; } });
  if (!n) return;
  withSkin(pv.id, () => { famClear(sx / n * pv.cell, sy / n * pv.cell, lines, cells.filter(([x, y]) => pv.clr.some(q => q.x === x && q.y === y)), false, pv); sfx.clear(lines); });
  pv.clr.forEach(q => withSkin(pv.id, () => burst(q.x, q.y, PV_COL[q.col] || '#fff', 3, false, pv.parts, pv.cell)));
}
function pvStep(t) {
  pv.raf = 0; if (!$('skPreview').classList.contains('open')) return;
  const cv = $('pvCv'), W = cv.clientWidth; if (!W) { pv.raf = requestAnimationFrame(pvStep); return; }
  const dt = Math.min(50, t - (pv.last || t)); pv.last = t; const f = dt / 16.67, el = t - pv.t0;
  pv.size = W; pv.cell = W / N;
  while (pv.beat < PV_BEATS.length && el >= PV_BEATS[pv.beat][0]) PV_BEATS[pv.beat++][1]();
  pv.parts.forEach(p => { p.x += p.vx * f; p.y += p.vy * f; p.vy += pv.cell * 0.012 * f * (p.g === undefined ? 1 : p.g); p.r += (p.vr || 0) * f; p.life -= dt / 1000 * (p.d || 1.8); });
  pv.parts = pv.parts.filter(p => p.life > 0);
  const { c } = fitCanvas(cv), s = pv.cell, px = Math.max(1, Math.round(s * (window.devicePixelRatio || 1)));
  c.clearRect(0, 0, W, W);
  withSkin(pv.id, () => {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      c.fillStyle = '#1a1f27'; roundRect(c, x * s + 1, y * s + 1, s - 2, s - 2, s * 0.16); c.fill();
      const ci = pv.rows[y][x]; if (ci < 0) continue;
      const pp = pv.pop[y * N + x]; if (pp > 0) pv.pop[y * N + x] = Math.max(0, pp - dt / 260);
      const sc = 1 + 0.24 * pp, d = s * sc; c.drawImage(pvSprite(pv.id, PV_COL[ci], px), x * s + (s - d) / 2, y * s + (s - d) / 2, d, d);
    }
    pv.clr.forEach(q => { const u = el === 0 ? 0 : (performance.now() - q.t0) / 280; if (u < 0) { c.drawImage(pvSprite(pv.id, PV_COL[q.col], px), q.x * s, q.y * s, s, s); return; } if (u >= 1) return; const k = Math.min(u, 1), d = s * Math.max(0, 1 - k * k); c.globalAlpha = 1 - k * 0.3; c.drawImage(pvSprite(pv.id, PV_COL[q.col], px), q.x * s + (s - d) / 2, q.y * s + (s - d) / 2, d, d); c.globalAlpha = 1; });
    pv.clr = pv.clr.filter(q => performance.now() - q.t0 < 300);
    if (!calm()) { pv.anims = pv.anims.filter(a => drawSig(c, a, performance.now(), pv.parts)); pv.parts.forEach(p => drawParticle(c, p)); c.globalAlpha = 1; }
  });
  if (el < 6200) pv.raf = requestAnimationFrame(pvStep);
}
function startPreview() { cancelAnimationFrame(pv.raf); pvReset(); pv.t0 = performance.now(); pv.last = 0; pv.raf = requestAnimationFrame(pvStep); }
function pvButtons() {
  const sk = SKINS.find(k => k.id === pv.id), open = !!prog.unlocked[pv.id], on = skin === pv.id, b = $('pvEquip');
  b.disabled = !open || on; b.textContent = !open ? 'Locked' : on ? 'Equipped' : 'Equip';
  $('pvNote').textContent = (calm() ? 'Reduced motion is on, so the animation is hidden. ' : '') + (!settings.sfx ? 'Sound effects are off in Settings.' : '');
  $('pvTitle').textContent = sk.name; $('pvSub').textContent = RARITIES[skinRarity(sk)] + ' skin' + (open ? '' : ' - ' + skinReq(sk).task);
}
function openPreview(id) {
  pv.id = id; pvButtons(); openModal('skPreview'); initAudio();
  (audio.ctx && audio.ctx.state !== 'running' ? audio.ctx.resume().catch(() => {}) : Promise.resolve()).then(startPreview);
}
$('pvReplay').onclick = () => { initAudio(); startPreview(); };
$('pvEquip').onclick = () => { if (prog.unlocked[pv.id]) { setSkin(pv.id); renderSkins(); pvButtons(); } };

