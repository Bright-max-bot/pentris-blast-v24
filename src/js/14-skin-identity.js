//# 14-skin-identity.js - Skin families: signature animations (SIG), place/clear/bomb effects, idle
/* ==========================================================================
   Skin identity. Every skin belongs to an effect family (signature clear animation, placement effect, idle
   animation and sound set) and adds its own colours, particles and pitch. All of it is cosmetic: nothing here
   touches the board, the score, the dealer or the network.
   ========================================================================== */
const FAMILY_OF = {};
[['eclipse', 'eclipse bloodmoon'], ['arcane', 'sorcerer regent'], ['fire', 'inferno lava phoenix dragon ruby sunset'], ['cyber', 'neon circuit pixel carbon'],
 ['frost', 'ice glass crystal diamond facet prism sapphire'], ['cosmic', 'galaxy nebula celestial singularity zenith aurora void solardial'],
 ['gem', 'gold royal emerald jade'], ['stone', 'wood brick marble steel obsidian amber'], ['soft', 'candy bubble sakura toxic mint'],
 ['cat', 'megacat'], ['storm', 'stormcaller'], ['koi', 'koi'], ['wasteland', 'dunewraith']].forEach(([f, ids]) => ids.split(' ').forEach(id => { FAMILY_OF[id] = f; }));
let fxId = null;                                               // set while the preview draws, so the effect helpers use the previewed skin
const curId = () => fxId || skin, famOf = id => FAMILY_OF[id || curId()] || 'classic';
const withSkin = (id, fn) => { const o = fxId; fxId = id; try { return fn(); } finally { fxId = o; } };
const CELL_H = Array.from({ length: N * N }, (_, i) => ((((i % N) * 73856093) ^ (((i / N) | 0) * 19349663)) >>> 0) % 997 / 997);
const easeIO = u => u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
let fxAnims = [];                                              // board-level signature animations in progress

/* ---------- signature clear animations ---------- */
const OVERLAY = { eclipse: 'eclipse', arcane: 'arcane', fire: 'fire', cyber: 'cyber', frost: 'frost', cosmic: 'cosmic', gem: 'gem', stone: 'puff', soft: 'pop', cat: 'meme', storm: 'storm', koi: 'ripple', wasteland: 'pop' };
const SIG_DUR = { eclipse: 1150, arcane: 820, fire: 880, cyber: 780, frost: 920, cosmic: 720, gem: 720, puff: 540, pop: 620, meme: 1000, storm: 900, ripple: 1100 };
/** Pushes a plain particle (respecting the particle cap and the effects-intensity setting). */
function pPush(arr, o) { if (arr.length > PERF.cap + 30) return; arr.push(Object.assign({ vx: 0, vy: 0, g: 0, d: 1.8, r: 0, vr: 0, life: 1, sz: 3, k: 'dot' }, o)); }
const fxN = n => Math.max(1, Math.round(n * FX_MUL[settings.fx]));
function famClear(cx, cy, lines, cells, perfect, stage) {
  const id = curId(), ov = OVERLAY[famOf(id)]; if (!ov || calm()) return;
  const arr = stage ? stage.anims : fxAnims, cell = stage ? stage.cell : view.cell, size = stage ? stage.size : view.size, parts = stage ? stage.parts : particles;
  if (arr.length >= 3) arr.shift();
  const f = curFx(), R = perfect ? size * 0.44 : cell * (1.5 + 0.45 * Math.min(lines, 4));
  const a = { ov, id, x: cx, y: cy, t0: performance.now() + 40, dur: SIG_DUR[ov] * (perfect ? 1.15 : 1), lines, perfect: !!perfect, cell, size, R, c0: f.c ? f.c[0] : '#fff', c1: f.c ? (f.c[1] || '#fff') : '#fff', c2: f.c ? (f.c[2] || '#fff') : '#fff', seed: Math.random() * 100, spawned: 0, cells: (cells || []).slice(0, 8), inward: f.inward };
  const rj = () => (Math.random() - 0.5);
  if (ov === 'fire') {
    a.cracks = []; const n = perfect ? 9 : 5 + Math.min(lines, 3);
    for (let k = 0; k < n; k++) { let ang = k / n * 6.283 + rj() * 0.6, px = 0, py = 0; const pts = [[0, 0]], L = R * (1.3 + Math.random() * 0.7) / 5; for (let i = 0; i < 5; i++) { ang += rj() * 0.9; px += Math.cos(ang) * L; py += Math.sin(ang) * L; pts.push([px, py]); } a.cracks.push(pts); }
  } else if (ov === 'frost') {
    a.arms = []; for (let k = 0; k < 6; k++) { const ang = k * Math.PI / 3 + rj() * 0.15, L = R * 1.7, br = []; [0.35, 0.6, 0.8].forEach(p => { const l = L * 0.3 * (1 - p * 0.45); br.push([p, ang + 1.05, l], [p, ang - 1.05, l]); }); a.arms.push({ ang, L, br }); }
  } else if (ov === 'arcane') {
    a.runes = []; for (let k = 0; k < 6; k++) { const pts = [[0, -1], [0, 1]]; for (let i = 0; i < 2; i++) { const y = Math.random() * 1.6 - 0.8, s = Math.random() < 0.5 ? -1 : 1; pts.push([0, y], [s * (0.5 + Math.random() * 0.5), y + (Math.random() - 0.3) * 0.8]); } a.runes.push({ ang: k / 6 * 6.283, pts }); }
    pPush(parts, { x: cx, y: cy, d: 1.3, r: Math.random() * 6, vr: 0.12, color: f.c[0], sz: cell * (0.7 + lines * 0.25), k: 'rune' });
    const nb = Math.min(12, 4 + lines * 2); for (let i = 0; i < fxN(nb); i++) boltParticle(parts, cx, cy, i / nb * 6.283 + Math.random() * 0.5, cell * (1.6 + Math.random() * 1.8 + lines * 0.3), f.c[i % 3], cell * 0.16);
  }
  arr.push(a);
}
const SIG = {
  eclipse(c, a, u, parts) {
    const R = a.R, x = a.x, y = a.y, fade = u > 0.82 ? 1 - (u - 0.82) / 0.18 : 1, cover = u < 0.5 ? easeIO(u / 0.5) : 1, bloom = clamp01((u - 0.44) / 0.14);
    const off = (1 - cover) * R * 1.8, mx = x - off * 0.86, my = y - off * 0.5;
    c.globalAlpha = clamp01(u / 0.1) * fade;                                       // the bright light source
    let g = c.createRadialGradient(x, y, 0, x, y, R * 1.05); g.addColorStop(0, '#fffbe8'); g.addColorStop(0.7, '#ffe49a'); g.addColorStop(1, 'rgba(255,200,90,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, R * 1.05, 0, 6.3); c.fill();
    c.globalAlpha = 0.97 * fade; c.fillStyle = '#04040a'; c.beginPath(); c.arc(mx, my, R, 0, 6.3); c.fill();   // the moon slides over it
    c.globalCompositeOperation = 'lighter';
    if (bloom > 0) {                                                               // corona around the dark disc
      c.globalAlpha = bloom * fade; g = c.createRadialGradient(mx, my, R * 0.96, mx, my, R * 2.15); g.addColorStop(0, 'rgba(255,238,196,.9)'); g.addColorStop(0.22, 'rgba(255,192,104,.4)'); g.addColorStop(1, 'rgba(255,150,60,0)');
      c.fillStyle = g; c.beginPath(); c.arc(mx, my, R * 2.15, 0, 6.3); c.fill();
      c.strokeStyle = 'rgba(255,232,170,.55)'; c.lineWidth = 1.2; c.beginPath();
      for (let i = 0; i < 26; i++) { const ang = i / 26 * 6.283 + a.seed, len = R * (1.14 + 0.5 * (0.5 + 0.5 * Math.sin(i * 12.9 + a.seed + u * 6))); c.moveTo(mx + Math.cos(ang) * R * 1.02, my + Math.sin(ang) * R * 1.02); c.lineTo(mx + Math.cos(ang) * len, my + Math.sin(ang) * len); }
      c.stroke();
      const gr = clamp01((u - 0.5) / 0.26) * fade; c.globalAlpha = gr; c.strokeStyle = 'rgba(255,140,60,.85)'; c.lineWidth = 2.4; c.lineCap = 'round';      // solar flares
      for (let k = 0; k < 4; k++) { const ang = a.seed + k * 1.6, r0 = R * 1.02, r1 = R * (1.05 + 0.5 * gr * (0.6 + 0.4 * Math.sin(k * 3 + u * 5))); c.beginPath(); c.moveTo(mx + Math.cos(ang - 0.13) * r0, my + Math.sin(ang - 0.13) * r0); c.quadraticCurveTo(mx + Math.cos(ang) * r1, my + Math.sin(ang) * r1, mx + Math.cos(ang + 0.13) * r0, my + Math.sin(ang + 0.13) * r0); c.stroke(); }
    }
    const bead = Math.max(0, 1 - Math.abs(u - 0.5) / 0.06) + 0.8 * Math.max(0, 1 - Math.abs(u - 0.8) / 0.05);       // diamond ring at both contacts
    if (bead > 0) { const th = -0.85 + u * 0.5, bx = mx + Math.cos(th) * R, by = my + Math.sin(th) * R; c.globalAlpha = Math.min(1, bead) * fade; g = c.createRadialGradient(bx, by, 0, bx, by, R * 0.45); g.addColorStop(0, '#fff'); g.addColorStop(0.3, 'rgba(255,230,160,.6)'); g.addColorStop(1, 'rgba(255,200,100,0)'); c.fillStyle = g; c.beginPath(); c.arc(bx, by, R * 0.45, 0, 6.3); c.fill(); }
    if (u > 0.78) {                                                                // controlled burst of light
      const b = (u - 0.78) / 0.22; c.globalAlpha = (1 - b) * 0.9; c.strokeStyle = '#fff3d0'; c.lineWidth = 1 + 3 * (1 - b); c.beginPath(); c.arc(x, y, R * (1.05 + 1.7 * easeOut(b)), 0, 6.3); c.stroke();
      c.lineWidth = 2; c.beginPath(); for (let i = 0; i < 14; i++) { const ang = i / 14 * 6.283 + a.seed, r0 = R * (1.1 + 1.6 * easeOut(b)), r1 = r0 + R * 0.35 * (1 - b); c.moveTo(x + Math.cos(ang) * r0, y + Math.sin(ang) * r0); c.lineTo(x + Math.cos(ang) * r1, y + Math.sin(ang) * r1); } c.stroke();
      if (!a.spawned) { a.spawned = 1; for (let i = 0; i < fxN(a.perfect ? 26 : 14); i++) { const ang = Math.random() * 6.283, sp = a.cell * (0.1 + Math.random() * 0.22); pPush(parts, { x: x + Math.cos(ang) * R, y: y + Math.sin(ang) * R, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, d: 1.5, color: i % 3 ? a.c0 : '#fff', sz: a.cell * (0.07 + Math.random() * 0.08), k: i % 4 ? 'dot' : 'streak' }); } }
    }
  },
  arcane(c, a, u, parts) {
    const r1 = a.R * (0.5 + 0.9 * easeOut(u)), al = 1 - u * u; c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    c.globalAlpha = al * 0.9; c.strokeStyle = a.c0; c.lineWidth = 2; c.beginPath(); c.arc(a.x, a.y, r1, 0, 6.3); c.stroke();
    c.globalAlpha = al * 0.7; c.strokeStyle = a.c1; c.lineWidth = 1.2; c.beginPath(); c.arc(a.x, a.y, r1 * 0.72, 0, 6.3); c.stroke();
    c.beginPath(); for (let i = 0; i < 18; i++) { const ang = i / 18 * 6.283 + u * 3; c.moveTo(a.x + Math.cos(ang) * (r1 - 5), a.y + Math.sin(ang) * (r1 - 5)); c.lineTo(a.x + Math.cos(ang) * (r1 + 3), a.y + Math.sin(ang) * (r1 + 3)); } c.stroke();
    c.globalAlpha = al * 0.8; c.strokeStyle = a.c0; c.beginPath();
    for (let t = 0; t < 2; t++) for (let i = 0; i < 3; i++) { const ang = i * 2.0944 + t * Math.PI - u * 2.2, x = a.x + Math.cos(ang) * r1 * 0.72, y = a.y + Math.sin(ang) * r1 * 0.72; if (!i) c.moveTo(x, y); else c.lineTo(x, y); if (i === 2) c.closePath(); }
    c.stroke(); c.globalAlpha = al * clamp01(u * 4); c.lineWidth = 1.6; c.strokeStyle = a.c2;
    const sc = a.cell * 0.2; a.runes.forEach(r => { const ang = r.ang + u * 0.8, px = a.x + Math.cos(ang) * r1 * 1.12, py = a.y + Math.sin(ang) * r1 * 1.12; c.beginPath(); for (let i = 0; i < r.pts.length; i += 2) { c.moveTo(px + r.pts[i][0] * sc, py + r.pts[i][1] * sc); c.lineTo(px + r.pts[i + 1][0] * sc, py + r.pts[i + 1][1] * sc); } c.stroke(); });
  },
  fire(c, a, u, parts) {
    const g = easeOut(clamp01(u / 0.45)), fade = u > 0.6 ? clamp01((1 - u) / 0.4) : 1; c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'; c.lineJoin = 'round';
    [[7, 0.28, a.c0], [2.4, 0.95, '#ffe08a']].forEach(([w, al, col]) => {
      c.lineWidth = w; c.strokeStyle = col; c.globalAlpha = al * fade; c.beginPath();
      a.cracks.forEach(pts => { const n = pts.length - 1, upto = g * n; c.moveTo(a.x + pts[0][0], a.y + pts[0][1]); for (let i = 1; i <= n; i++) { const k = Math.min(1, upto - (i - 1)); if (k <= 0) break; const px = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, py = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k; c.lineTo(a.x + px, a.y + py); } });
      c.stroke();
    });
    if (u > 0.3 && u < 0.88) { const k = (u - 0.3) / 0.58, r = a.R * (0.4 + 0.9 * easeOut(k)), gr = c.createRadialGradient(a.x, a.y, 0, a.x, a.y, r); gr.addColorStop(0, 'rgba(255,240,180,.85)'); gr.addColorStop(0.45, a.c0); gr.addColorStop(1, 'rgba(255,80,20,0)'); c.globalAlpha = 0.6 * (1 - k); c.fillStyle = gr; c.beginPath(); c.arc(a.x, a.y, r, 0, 6.3); c.fill(); }
    if (u > 0.32 && !a.spawned) { a.spawned = 1; for (let i = 0; i < fxN(12 + a.lines * 2); i++) pPush(parts, { x: a.x + (Math.random() - 0.5) * a.R, y: a.y + (Math.random() - 0.5) * a.R * 0.6, vx: (Math.random() - 0.5) * a.cell * 0.09, vy: -(0.05 + Math.random() * 0.14) * a.cell, g: -0.05, d: 1.1 + Math.random() * 0.5, color: i % 2 ? a.c0 : a.c1, sz: a.cell * (0.06 + Math.random() * 0.07) }); }
  },
  cyber(c, a, u, parts) {
    const W = a.perfect || a.lines >= 3 ? a.size : Math.min(a.size, a.R * 3.4), H = Math.min(a.size, a.cell * 3.4), rx = Math.max(0, Math.min(a.size - W, a.x - W / 2)), ry = Math.max(0, Math.min(a.size - H, a.y - H / 2));
    const fade = u > 0.7 ? clamp01((1 - u) / 0.3) : 1; c.globalCompositeOperation = 'lighter';
    c.globalAlpha = 0.09 * fade; c.fillStyle = a.c0; for (let yy = ry; yy < ry + H; yy += 4) c.fillRect(rx, yy, W, 1.2);
    c.globalAlpha = 0.85 * fade; c.strokeStyle = a.c0; c.lineWidth = 2; const L = a.cell * 0.5;
    c.beginPath(); [[rx, ry, 1, 1], [rx + W, ry, -1, 1], [rx, ry + H, 1, -1], [rx + W, ry + H, -1, -1]].forEach(([px, py, dx, dy]) => { c.moveTo(px + dx * L, py); c.lineTo(px, py); c.lineTo(px, py + dy * L); }); c.stroke();
    if (u < 0.6) { const bx = rx + W * easeIO(u / 0.6), bw = a.cell * 1.1, gr = c.createLinearGradient(bx - bw, 0, bx + 3, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.85, a.c0); gr.addColorStop(1, '#fff'); c.globalAlpha = 0.85 * fade; c.fillStyle = gr; c.fillRect(bx - bw, ry, bw + 3, H); }
    if (u > 0.4 && u < 0.64) {                                                    // glitch: shifted slices of the board itself
      const k = c.canvas.width / a.size, step = Math.floor(u * 40); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 0.9;
      for (let i = 0; i < 3; i++) { const h = ((Math.sin(step * 7.3 + i * 3.1 + a.seed) * 0.5 + 0.5)), sy = ry + h * (H - a.cell * 0.5), sh = a.cell * (0.25 + 0.15 * i), dx = (h - 0.5) * a.cell * 1.1; c.drawImage(c.canvas, rx * k, sy * k, W * k, sh * k, rx + dx, sy, W, sh); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.18; c.fillStyle = i % 2 ? '#ff2bd6' : a.c0; c.fillRect(rx + dx, sy, W, sh); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 0.9; }
    }
    if (u > 0.5 && !a.spawned) { a.spawned = 1; const src = a.cells.length ? a.cells : [[a.x / a.cell | 0, a.y / a.cell | 0]]; src.forEach(([cx, cy]) => { for (let i = 0; i < fxN(4); i++) pPush(parts, { x: (cx + Math.random()) * a.cell, y: (cy + Math.random()) * a.cell, vx: (Math.random() - 0.5) * a.cell * 0.12, vy: (Math.random() - 0.7) * a.cell * 0.1, g: 0.3, d: 2.2, color: i % 2 ? a.c0 : a.c1, sz: a.cell * 0.1, k: 'sq' }); }); }
  },
  frost(c, a, u, parts) {
    const g = easeOut(clamp01(u / 0.5)), fade = u > 0.62 ? clamp01(1 - (u - 0.62) / 0.16) : 1;
    c.globalCompositeOperation = 'lighter'; const vg = c.createRadialGradient(a.x, a.y, 0, a.x, a.y, a.R * (0.5 + 1.4 * g)); vg.addColorStop(0, 'rgba(200,238,255,.32)'); vg.addColorStop(1, 'rgba(160,215,255,0)');
    c.globalAlpha = fade; c.fillStyle = vg; c.beginPath(); c.arc(a.x, a.y, a.R * (0.5 + 1.4 * g), 0, 6.3); c.fill();
    c.lineCap = 'round'; [[4.5, 0.2], [1.5, 0.95]].forEach(([w, al]) => {
      c.lineWidth = w; c.strokeStyle = w > 2 ? a.c0 : '#f2fbff'; c.globalAlpha = al * fade; c.beginPath();
      a.arms.forEach(m => { const L = m.L * g, ex = a.x + Math.cos(m.ang) * L, ey = a.y + Math.sin(m.ang) * L; c.moveTo(a.x, a.y); c.lineTo(ex, ey); m.br.forEach(([p, ang, l]) => { if (g < p / 1.1) return; const bx = a.x + Math.cos(m.ang) * m.L * p * g, by = a.y + Math.sin(m.ang) * m.L * p * g, k = clamp01((g - p / 1.1) * 3); c.moveTo(bx, by); c.lineTo(bx + Math.cos(ang) * l * k, by + Math.sin(ang) * l * k); }); });
      c.stroke();
    });
    if (u >= 0.62 && !a.spawned) { a.spawned = 1; for (let i = 0; i < fxN(a.perfect ? 30 : 16); i++) { const ang = Math.random() * 6.283, sp = a.cell * (0.05 + Math.random() * 0.18); pPush(parts, { x: a.x + Math.cos(ang) * a.R * Math.random() * 1.2, y: a.y + Math.sin(ang) * a.R * Math.random() * 1.2, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - a.cell * 0.04, g: 0.9, d: 1.4, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, color: i % 3 ? a.c0 : '#ffffff', sz: a.cell * (0.1 + Math.random() * 0.1), k: 'shard' }); } }
    if (u > 0.6 && u < 0.72) { c.globalAlpha = 0.35 * (1 - (u - 0.6) / 0.12); c.fillStyle = '#e8f8ff'; c.beginPath(); c.arc(a.x, a.y, a.R * 1.2, 0, 6.3); c.fill(); }
  },
  cosmic(c, a, u) {
    const r = a.inward ? a.R * (0.2 + 1.6 * (1 - easeOut(u))) : a.R * (0.3 + 1.5 * easeOut(u)), al = a.inward ? Math.sin(u * Math.PI) : 1 - u; c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    c.globalAlpha = al * 0.85; c.strokeStyle = a.c0; c.lineWidth = 1 + 4 * al; c.beginPath(); c.arc(a.x, a.y, r, 0, 6.3); c.stroke();
    c.globalAlpha = al * 0.5; c.strokeStyle = a.c1; c.lineWidth = 2; c.beginPath(); c.arc(a.x, a.y, r * 0.68, 0, 6.3); c.stroke();
    c.globalAlpha = al * 0.7; c.strokeStyle = a.c2; c.lineWidth = 1.4; c.beginPath();
    for (let i = 0; i < 16; i++) { const ang = i / 16 * 6.283 + a.seed, r0 = r * 0.8, r1 = r * (a.inward ? 1.35 : 1.18); c.moveTo(a.x + Math.cos(ang) * r0, a.y + Math.sin(ang) * r0); c.lineTo(a.x + Math.cos(ang) * r1, a.y + Math.sin(ang) * r1); }
    c.stroke();
  },
  gem(c, a, u) {
    c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    const src = a.cells.length ? a.cells.map(([x, y]) => [(x + 0.5) * a.cell, (y + 0.5) * a.cell]) : [[a.x - a.R, a.y], [a.x, a.y - a.R * 0.4], [a.x + a.R, a.y], [a.x, a.y + a.R * 0.5]];
    src.forEach(([px, py], i) => { const g = (u - (i % 4) * 0.08) / 0.38; if (g < 0 || g > 1) return; const k = Math.sin(g * Math.PI), L = a.cell * 0.95 * k; c.globalAlpha = k; c.strokeStyle = '#fff'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(px - L, py); c.lineTo(px + L, py); c.moveTo(px, py - L); c.lineTo(px, py + L); c.stroke(); c.globalAlpha = k * 0.5; c.fillStyle = a.c0; c.beginPath(); c.arc(px, py, a.cell * 0.2 * k, 0, 6.3); c.fill(); });
    const pos = a.x - a.R * 1.6 + u * a.R * 3.2, gr = c.createLinearGradient(pos - a.R * 0.5, a.y - a.R * 0.5, pos + a.R * 0.5, a.y + a.R * 0.5); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.globalAlpha = Math.sin(u * Math.PI) * 0.6; c.fillStyle = gr; c.fillRect(a.x - a.R * 1.8, a.y - a.R, a.R * 3.6, a.R * 2);
  },
  puff(c, a, u) {
    const r = a.R * (0.5 + 1.1 * easeOut(u)), g = c.createRadialGradient(a.x, a.y, r * 0.2, a.x, a.y, r); g.addColorStop(0, a.c0); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalAlpha = 0.3 * (1 - u); c.fillStyle = g; c.beginPath(); c.arc(a.x, a.y, r, 0, 6.3); c.fill();
  },
  /** Legend Cat: golden shockwave, a spinning crown rising from the clear, sunglasses that drop in and a ring of confetti stars. */
  meme(c, a, u) {
    const R = a.R, x = a.x, y = a.y, fade = u > 0.8 ? 1 - (u - 0.8) / 0.2 : 1;
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.sin(clamp01(u / 0.35) * Math.PI / 2) * (1 - clamp01((u - 0.2) / 0.5)) * 0.8;
    const g = c.createRadialGradient(x, y, 0, x, y, R * (0.4 + 1.3 * easeOut(clamp01(u / 0.6)))); g.addColorStop(0, '#fff6c0'); g.addColorStop(0.5, 'rgba(255,200,60,.6)'); g.addColorStop(1, 'rgba(255,111,181,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, R * 1.8, 0, 6.3); c.fill();
    c.strokeStyle = '#ffd54a'; c.lineWidth = 2 + 4 * (1 - u); c.globalAlpha = (1 - u) * 0.9; c.beginPath(); c.arc(x, y, R * (0.3 + 1.4 * easeOut(u)), 0, 6.3); c.stroke();
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = fade;
    const cr = clamp01((u - 0.05) / 0.5), cs = a.cell * (0.9 + 0.3 * Math.min(a.lines, 4) / 4) * (0.4 + 0.6 * easeOut(cr));
    c.save(); c.translate(x, y - a.cell * 0.6 - u * a.cell * 1.4); c.rotate(Math.sin(u * 9) * 0.18); catCrown(c, cs); c.restore();
    const sd = clamp01((u - 0.15) / 0.35), bounce = sd < 1 ? 1 - Math.pow(1 - sd, 3) : 1 + 0.05 * Math.sin((u - 0.5) * 30) * (1 - u);
    if (sd > 0) { c.save(); c.translate(x, y - a.R * 0.8 + bounce * a.R * 0.8 + a.cell * 0.4); catShades(c, a.cell * 1.7, 1); c.restore(); }
    for (let i = 0; i < 10; i++) { const p = clamp01((u - i * 0.015) / 0.8), ang = a.seed + i / 10 * 6.283, rr = R * (0.4 + 1.3 * easeOut(p)); c.globalAlpha = (1 - p) * fade; c.fillStyle = [a.c0, a.c1, a.c2][i % 3]; c.save(); c.translate(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr * 0.8 + p * p * a.cell * 1.5); c.rotate(p * 8 + i); c.fillRect(-a.cell * 0.07, -a.cell * 0.14, a.cell * 0.14, a.cell * 0.28); c.restore(); }
  },
  /** Stormcaller: a forked lightning bolt strikes the clear, a shock ring and a rain squall follow. */
  storm(c, a, u, parts) {
    const x = a.x, y = a.y, R = a.R, fade = u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1;
    if (!a.bolts) { a.bolts = []; const n = a.perfect ? 5 : 2 + Math.min(a.lines, 2); for (let b = 0; b < n; b++) { const pts = [], sx = x + (b - (n - 1) / 2) * R * 0.45, top = y - R * 1.6; let px = sx + (Math.random() - 0.5) * R * 0.3; for (let i = 0; i <= 7; i++) { pts.push([px, top + (y - top) * i / 7]); px += (Math.random() - 0.5) * R * 0.5; } pts[7][0] = sx; a.bolts.push(pts); } }
    c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'; c.lineJoin = 'round';
    const flash = u < 0.18 ? 1 - u / 0.18 : 0; if (flash > 0) { c.globalAlpha = flash * 0.35; c.fillStyle = a.c1; c.fillRect(x - R * 2, y - R * 2, R * 4, R * 4); }
    const reveal = clamp01(u / 0.12), flick = (u > 0.16 && u < 0.3) ? (Math.sin(u * 90) > 0 ? 0.35 : 1) : 1;
    a.bolts.forEach(pts => { const upto = Math.ceil(reveal * (pts.length - 1)); [[7, 0.25, a.c0], [3, 0.9, a.c1]].forEach(([w, al, col]) => { c.globalAlpha = al * fade * flick; c.strokeStyle = col; c.lineWidth = w; c.beginPath(); pts.slice(0, upto + 1).forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); }); });
    const rr = R * (0.2 + 1.3 * easeOut(clamp01((u - 0.1) / 0.6))); c.globalAlpha = (1 - clamp01((u - 0.1) / 0.6)) * 0.8 * (u > 0.1 ? 1 : 0); c.strokeStyle = a.c0; c.lineWidth = 3; c.beginPath(); c.ellipse(x, y, rr, rr * 0.55, 0, 0, 6.3); c.stroke();
    if (!a.spawned) { a.spawned = 1; for (let i = 0; i < fxN(a.perfect ? 26 : 12); i++) pPush(parts, { x: x + (Math.random() - 0.5) * R * 2, y: y - R * 1.2 * Math.random(), vx: 0.4, vy: 5 + Math.random() * 3, d: 1.3, color: [a.c0, a.c1, a.c2][i % 3], sz: a.cell * 0.12, k: 'streak', r: 1.2 }); }
  },
  /** Shogun Koi: golden water rings spread out from the clear while koi fish swim across the board. */
  ripple(c, a, u, parts) {
    const x = a.x, y = a.y, R = a.R, fade = u > 0.75 ? 1 - (u - 0.75) / 0.25 : 1;
    c.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 4; k++) { const p = clamp01((u - k * 0.1) / 0.7); if (p <= 0) continue; c.globalAlpha = (1 - p) * 0.8; c.strokeStyle = k % 2 ? a.c1 : a.c0; c.lineWidth = 1.5 + 3 * (1 - p); c.beginPath(); c.ellipse(x, y, R * (0.2 + 1.5 * easeOut(p)), R * (0.2 + 1.5 * easeOut(p)) * 0.62, 0, 0, 6.3); c.stroke(); }
    c.globalCompositeOperation = 'source-over';
    const n = a.perfect ? 4 : 2; for (let f = 0; f < n; f++) {
      const dir = f % 2 ? -1 : 1, p = clamp01(u * 1.05), lane = (f - (n - 1) / 2) * a.cell * 0.9, fx = x + dir * (p - 0.5) * R * 3.4, fy = y + lane + Math.sin(p * 10 + f) * a.cell * 0.25, ang = Math.cos(p * 10 + f) * 0.4 + (dir < 0 ? Math.PI : 0);
      c.globalAlpha = Math.sin(p * Math.PI) * fade; c.save(); c.translate(fx, fy); c.rotate(ang); koiFish(c, a.cell * 1.1, f % 2 ? '#fff3e0' : '#ff7a3d'); c.restore();
    }
    if (!a.spawned && u > 0.2) { a.spawned = 1; for (let i = 0; i < fxN(a.perfect ? 20 : 8); i++) { const ang = Math.random() * 6.283; pPush(parts, { x: x + Math.cos(ang) * R * 0.5, y: y + Math.sin(ang) * R * 0.4, vx: Math.cos(ang) * 0.6, vy: -1.2 - Math.random(), g: 0.3, d: 1.5, color: a.c1, sz: a.cell * 0.1, k: 'dot' }); } }
  },
  pop(c, a, u) {
    for (let j = 0; j < 4; j++) { const p = (u - j * 0.12) / 0.5; if (p < 0 || p > 1) continue; const ang = a.seed + j * 1.9, px = a.x + Math.cos(ang) * a.R * 0.8 * (j % 2 ? 1 : 0.5), py = a.y + Math.sin(ang) * a.R * 0.6; c.globalAlpha = 1 - p; c.strokeStyle = j % 2 ? a.c0 : a.c1; c.lineWidth = 2.5 * (1 - p) + 0.8; c.beginPath(); c.arc(px, py, a.cell * (0.15 + 0.75 * easeOut(p)), 0, 6.3); c.stroke(); c.fillStyle = '#fff'; c.globalAlpha = (1 - p) * 0.8; c.beginPath(); c.arc(px - a.cell * 0.1, py - a.cell * 0.1, a.cell * 0.05, 0, 6.3); c.fill(); }
  }
};
/** Draws one signature animation; returns false when it has finished. */
function drawSig(c, a, t, parts) {
  const u = (t - a.t0) / a.dur; if (u < 0) return true; if (u >= 1) return false;
  c.save(); withSkin(a.id, () => SIG[a.ov](c, a, u, parts)); c.restore(); return true;
}
/** A bomb or similar special block going off: the skin's clear animation, centred on the blast. */
function famBomb(gx, gy, stage) {
  const cell = stage ? stage.cell : view.cell, cells = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) cells.push([gx + dx, gy + dy]);
  famClear((gx + 0.5) * cell, (gy + 0.5) * cell, 3, cells, false, stage);
}
/** Placement animation per family; small, quick and only on the cells that were just filled. */
function famPlace(cells, stage) {
  if (calm()) return; const fam = famOf(), parts = stage ? stage.parts : particles, cell = stage ? stage.cell : view.cell, f = curFx(), fc = f.c || ['#fff', '#fff', '#fff'], col = fc[0];
  const kind = { eclipse: 'ecl', arcane: 'rune', fire: 'glow', cyber: 'glitch', frost: 'flake', cosmic: 'glow', gem: 'glint', stone: 'glow', soft: 'ring', storm: 'glitch', koi: 'ring' }[fam]; if (!kind) return;
  cells.forEach(([x, y]) => {
    if (settings.fx === 0 && Math.random() < 0.5) return;
    const o = { x: (x + 0.5) * cell, y: (y + 0.5) * cell, color: col, sz: cell, k: kind, d: 2.4 };
    if (kind === 'rune') { o.sz = cell * 0.2; o.r = Math.random() * 6; o.vr = 0.15; o.d = 2.2; }
    else if (kind === 'glow') { o.color = fam === 'stone' ? '#d9c3a0' : fam === 'cosmic' ? (fc[2] || col) : (fc[1] || col); o.d = fam === 'stone' ? 3.4 : 2.8; }
    else if (kind === 'glitch') { o.d = 4.2; o.r = Math.random() * 6; o.color = col; }
    else if (kind === 'flake') { o.d = 2.1; o.r = Math.random(); }
    else if (kind === 'glint') { o.d = 2.4; o.color = '#ffffff'; }
    else if (kind === 'ring') { o.R = cell * 0.7; o.sz = 2; o.d = 2.6; o.inward = false; }
    pPush(parts, o);
  });
}
/** Subtle always-on animation per family, drawn over occupied cells a few times a second. */
function idleCell(c, fam, x, y, s, t, h, ic) {
  const px = x * s, py = y * s;
  switch (fam) {
    case 'eclipse': { const p = ((t / 2800 + h) % 1) * 4, side = p | 0, q = p - side, ex = side === 0 ? q : side === 1 ? 1 : side === 2 ? 1 - q : 0, ey = side === 0 ? 0 : side === 1 ? q : side === 2 ? 1 : 1 - q, bx = px + 2 + ex * (s - 4), by = py + 2 + ey * (s - 4);
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.28; c.fillStyle = '#ffb45a'; c.beginPath(); c.arc(bx, by, s * 0.17, 0, 6.3); c.fill(); c.globalAlpha = 0.8; c.fillStyle = '#ffe9a8'; c.beginPath(); c.arc(bx, by, s * 0.07, 0, 6.3); c.fill(); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; break; }
    case 'arcane': { const k = 0.5 + 0.5 * Math.sin(t / 700 + h * 6.28); c.globalAlpha = 0.05 + 0.11 * k; c.fillStyle = ic; c.beginPath(); c.arc(px + s / 2, py + s / 2, s * 0.27, 0, 6.3); c.fill(); c.globalAlpha = 1; break; }
    case 'fire': { const k = 0.5 + 0.5 * Math.sin(t / 85 + h * 40) * Math.sin(t / 230 + h * 9); c.globalAlpha = 0.04 + 0.13 * k; c.fillStyle = ic; c.fillRect(px + 3, py + s * 0.5, s - 6, s * 0.42); c.globalAlpha = 1; break; }
    case 'cyber': { const row = ((t / 1500) % 1) * N * s, d = Math.abs(py + s / 2 - row); if (d < s * 0.6) { c.globalAlpha = 0.55 * (1 - d / (s * 0.6)); c.fillStyle = ic; c.fillRect(px + 1, Math.max(py + 1, Math.min(py + s - 3, row)), s - 2, 2); c.globalAlpha = 1; } break; }
    case 'frost': { const ph = (t / 2400 + h) % 1; if (ph < 0.14) { const k = Math.sin(ph / 0.14 * Math.PI), sx = px + s * (0.22 + 0.56 * ((h * 7) % 1)), sy = py + s * (0.22 + 0.56 * ((h * 13) % 1)), L = s * 0.17 * k; c.globalAlpha = k; c.fillStyle = '#ffffff'; c.fillRect(sx - L, sy - 0.7, L * 2, 1.4); c.fillRect(sx - 0.7, sy - L, 1.4, L * 2); c.globalAlpha = 1; } break; }
    case 'cosmic': { if (h < 0.6) { const k = 0.5 + 0.5 * Math.sin(t / 420 + h * 40); c.globalAlpha = 0.1 + 0.6 * k; c.fillStyle = '#fff'; c.beginPath(); c.arc(px + s * (0.2 + 0.6 * ((h * 9) % 1)), py + s * (0.2 + 0.6 * ((h * 17) % 1)), s * 0.035, 0, 6.3); c.fill(); c.globalAlpha = 1; } break; }
    case 'gem': case 'stone': { const bc = ((t / (fam === 'gem' ? 5200 : 8000)) % 1.7 - 0.3) * N * s * 2, d = Math.abs(px + py + s - bc), w = s * 1.6; if (d < w) { c.globalAlpha = (1 - d / w) * (fam === 'gem' ? 0.32 : 0.14); c.fillStyle = fam === 'gem' ? '#fff' : ic; c.fillRect(px + 2, py + 2, s - 4, s - 4); c.globalAlpha = 1; } break; }
  }
}
const IDLE_FAMS = new Set(['eclipse', 'arcane', 'fire', 'cyber', 'frost', 'cosmic', 'gem', 'stone', 'storm', 'koi']);

