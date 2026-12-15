//# 10-sprites-skin-painters.js - Sprite cache, all skin painters, block/piece drawing helpers
/* ==========================================================================
   Rendering: sprites, skins, board
   ========================================================================== */
const view = {
  board: $('board'), ctx: $('board').getContext('2d'), app: $('app'),
  slots: [...document.querySelectorAll('.slot')], nextCanvases: [...document.querySelectorAll('.nbox canvas')],
  size: 300, cell: 37, dpr: 1, bg: null, rect: null
};
const bctx = view.ctx;
const sprites = new Map();
let dirty = true, animUntil = 0;
const kick = (ms = 0) => { dirty = true; if (ms) animUntil = Math.max(animUntil, performance.now() + ms); };

function roundRect(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function shade(hex, a) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = Math.abs(a), f = a < 0 ? 0 : 255;
  r = Math.round(r + (f - r) * t); g = Math.round(g + (f - g) * t); b = Math.round(b + (f - b) * t);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

/** Shared parts for the cat skins (original cartoon cats). c is the fur colour, so each block shape keeps its own colour. */
function catHead(g, s, c, spiky) {
  const dk = shade(c, -0.5), lw = Math.max(1.2, s * 0.045);
  g.lineJoin = 'round'; g.lineWidth = lw; g.strokeStyle = dk;
  const ear = (a, fill) => { g.beginPath(); g.moveTo(s * a[0], s * a[1]); g.lineTo(s * a[2], s * a[3]); g.lineTo(s * a[4], s * a[5]); g.closePath(); g.fillStyle = fill; g.fill(); if (fill !== '#ffb3c7') g.stroke(); };
  const e1 = spiky ? [[0.08, 0.4, 0.06, 0.02, 0.4, 0.22], [0.92, 0.4, 0.94, 0.02, 0.6, 0.22]] : [[0.1, 0.38, 0.14, 0.04, 0.4, 0.2], [0.9, 0.38, 0.86, 0.04, 0.6, 0.2]];
  e1.forEach(a => ear(a, shade(c, -0.1)));
  [[0.18, 0.31, 0.2, 0.12, 0.34, 0.22], [0.82, 0.31, 0.8, 0.12, 0.66, 0.22]].forEach(a => ear(a, '#ffb3c7'));
  const gr = g.createLinearGradient(0, s * 0.15, 0, s);
  gr.addColorStop(0, shade(c, 0.3)); gr.addColorStop(0.5, c); gr.addColorStop(1, shade(c, -0.18));
  if (spiky) {
    g.beginPath(); for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, r = i % 2 ? 0.43 : 0.52; g.lineTo(s * 0.5 + Math.cos(a) * r * s * 1.02, s * 0.58 + Math.sin(a) * r * s * 0.84); } g.closePath();
  } else roundRect(g, 1.5, s * 0.17, s - 3, s * 0.8, s * 0.3);
  g.fillStyle = gr; g.fill(); g.stroke();
}
/** A little gold crown. w is its width; (cx, cy) is its centre when given, otherwise it is drawn around the origin. */
function catCrown(g, w, cx, cy) {
  g.save(); if (cx !== undefined) g.translate(cx, cy); const h = w * 0.62;
  g.beginPath(); g.moveTo(-w / 2, h / 2); g.lineTo(-w / 2, -h * 0.1); g.lineTo(-w * 0.25, h * 0.15); g.lineTo(0, -h / 2); g.lineTo(w * 0.25, h * 0.15); g.lineTo(w / 2, -h * 0.1); g.lineTo(w / 2, h / 2); g.closePath();
  const gr = g.createLinearGradient(0, -h / 2, 0, h / 2); gr.addColorStop(0, '#fff0a0'); gr.addColorStop(0.5, '#ffc928'); gr.addColorStop(1, '#c98a00');
  g.fillStyle = gr; g.fill(); g.lineJoin = 'round'; g.lineWidth = Math.max(1, w * 0.06); g.strokeStyle = '#7a4d00'; g.stroke();
  [['#ff4d6d', 0], ['#5ee7ff', -w * 0.3], ['#5ee7ff', w * 0.3]].forEach(([col, dx]) => { g.fillStyle = col; g.beginPath(); g.arc(dx, h * 0.22, w * 0.06, 0, 7); g.fill(); });
  g.restore();
}
/** Pixel-style "deal with it" sunglasses, w wide, centred on (cx, cy) or the origin. */
function catShades(g, w, a, cx, cy) {
  g.save(); if (cx !== undefined) g.translate(cx, cy); g.globalAlpha *= a; const h = w * 0.2, y0 = -h / 2;
  g.fillStyle = '#0b0b10'; g.fillRect(-w / 2, y0, w, h * 0.36);
  g.fillRect(-w * 0.46, y0, w * 0.4, h); g.fillRect(w * 0.06, y0, w * 0.4, h);
  g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(-w * 0.4, y0 + h * 0.12, w * 0.1, h * 0.2); g.fillRect(w * 0.12, y0 + h * 0.12, w * 0.1, h * 0.2);
  g.restore();
}
function catNose(g, s) {
  g.fillStyle = '#ff7fa6'; g.beginPath(); g.moveTo(s * 0.46, s * 0.58); g.lineTo(s * 0.54, s * 0.58); g.lineTo(s * 0.5, s * 0.63); g.closePath(); g.fill();
}
function catWhiskers(g, s, a) {
  g.strokeStyle = 'rgba(255,255,255,' + (a || 0.75) + ')'; g.lineWidth = Math.max(1, s * 0.025); g.lineCap = 'round';
  [[0.3, 0.64, 0.06, 0.58], [0.3, 0.68, 0.06, 0.7], [0.7, 0.64, 0.94, 0.58], [0.7, 0.68, 0.94, 0.7]].forEach(w => { g.beginPath(); g.moveTo(s * w[0], s * w[1]); g.lineTo(s * w[2], s * w[3]); g.stroke(); });
}
const SKIN_PAINTERS = {
  classic(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.16); g.fillStyle = c; g.fill();
    const gr = g.createLinearGradient(0, 0, 0, s);
    gr.addColorStop(0, 'rgba(255,255,255,.18)'); gr.addColorStop(0.55, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,.18)');
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.16); g.fillStyle = gr; g.fill();
    roundRect(g, 1.5, 1.5, s - 3, s - 3, s * 0.15); g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 1; g.stroke();
  },
  candy(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.32);
    const gr = g.createRadialGradient(s * 0.38, s * 0.3, s * 0.05, s * 0.5, s * 0.5, s * 0.72);
    gr.addColorStop(0, shade(c, 0.6)); gr.addColorStop(0.45, c); gr.addColorStop(1, shade(c, -0.3));
    g.fillStyle = gr; g.fill(); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = Math.max(1.5, s * 0.05); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.ellipse(s * 0.3, s * 0.26, s * 0.13, s * 0.07, -0.6, 0, 7); g.fill();
  },
  neon(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.18); g.fillStyle = 'rgba(10,12,18,.94)'; g.fill();
    g.shadowColor = c; g.shadowBlur = s * 0.22; g.strokeStyle = c; g.lineWidth = Math.max(2, s * 0.07);
    roundRect(g, s * 0.12, s * 0.12, s * 0.76, s * 0.76, s * 0.14); g.stroke(); g.shadowBlur = 0;
    roundRect(g, s * 0.28, s * 0.28, s * 0.44, s * 0.44, s * 0.08); g.globalAlpha = 0.55; g.fillStyle = c; g.fill(); g.globalAlpha = 1;
  },
  glass(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.22); g.globalAlpha = 0.55; g.fillStyle = c; g.fill(); g.globalAlpha = 1;
    const gr = g.createLinearGradient(0, 0, s, s);
    gr.addColorStop(0, 'rgba(255,255,255,.65)'); gr.addColorStop(0.5, 'rgba(255,255,255,.05)'); gr.addColorStop(1, 'rgba(255,255,255,.25)');
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.22); g.fillStyle = gr; g.fill();
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = Math.max(1.5, s * 0.045); g.stroke();
  },
  pixel(g, s, c) {
    const p = Math.max(2, Math.round(s / 8));
    g.fillStyle = shade(c, -0.5); g.fillRect(1, 1, s - 2, s - 2);
    g.fillStyle = c; g.fillRect(1 + p, 1 + p, s - 2 - p * 2, s - 2 - p * 2);
    g.fillStyle = shade(c, 0.55); g.fillRect(1 + p, 1 + p, p * 2, p); g.fillRect(1 + p, 1 + p, p, p * 2);
    g.fillStyle = shade(c, -0.3); g.fillRect(s - 1 - p * 3, s - 1 - p * 2, p * 2, p); g.fillRect(s - 1 - p * 2, s - 1 - p * 3, p, p * 2);
    g.clearRect(1, 1, p, p); g.clearRect(s - 1 - p, 1, p, p); g.clearRect(1, s - 1 - p, p, p); g.clearRect(s - 1 - p, s - 1 - p, p, p);
  },
  wood(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.1); g.fillStyle = '#b9824a'; g.fill();
    g.globalAlpha = 0.3; g.fillStyle = c; g.fill(); g.globalAlpha = 1;
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.1); g.clip();
    g.strokeStyle = 'rgba(70,38,12,.38)'; g.lineWidth = Math.max(1, s * 0.03);
    for (let i = 1; i < 5; i++) { const y = s * i / 5; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(s * 0.3, y - s * 0.06, s * 0.65, y + s * 0.06, s, y); g.stroke(); }
    g.restore();
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.1); g.strokeStyle = 'rgba(60,30,10,.75)'; g.lineWidth = Math.max(1.5, s * 0.06); g.stroke();
    g.fillStyle = 'rgba(40,20,5,.55)';
    [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]].forEach(([x, y]) => { g.beginPath(); g.arc(s * x, s * y, s * 0.04, 0, 7); g.fill(); });
  },
  gold(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.16);
    const gr = g.createLinearGradient(0, 0, s, s);
    gr.addColorStop(0, '#fff1a8'); gr.addColorStop(0.35, '#f5c542'); gr.addColorStop(0.7, '#b8860b'); gr.addColorStop(1, '#f5c542');
    g.fillStyle = gr; g.fill(); g.strokeStyle = '#8a6508'; g.lineWidth = Math.max(1.5, s * 0.05); g.stroke();
    roundRect(g, s * 0.16, s * 0.16, s * 0.68, s * 0.68, s * 0.1); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = Math.max(1, s * 0.035); g.stroke();
    g.beginPath(); g.arc(s / 2, s / 2, s * 0.14, 0, 7); g.fillStyle = c; g.fill();
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = Math.max(1, s * 0.03); g.stroke();
  },
  ice(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.12);
    const gr = g.createLinearGradient(0, 0, s, s);
    gr.addColorStop(0, shade(c, 0.75)); gr.addColorStop(1, shade(c, 0.15));
    g.fillStyle = gr; g.fill();
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.12); g.clip();
    g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(s, 0); g.lineTo(s * 0.5, s * 0.5); g.closePath(); g.fill();
    g.fillStyle = 'rgba(10,40,90,.16)'; g.beginPath(); g.moveTo(0, s); g.lineTo(s, s); g.lineTo(s * 0.5, s * 0.5); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = Math.max(1, s * 0.03);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(s * 0.5, s * 0.5); g.lineTo(s, 0); g.moveTo(s * 0.5, s * 0.5); g.lineTo(s * 0.5, s); g.stroke();
    g.restore();
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.12); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = Math.max(1.5, s * 0.045); g.stroke();
  },
  lava(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.14); g.clip();
    const bg = g.createLinearGradient(0, 0, 0, s); bg.addColorStop(0, '#2a1c1a'); bg.addColorStop(1, '#140c0b');
    g.fillStyle = bg; g.fillRect(0, 0, s, s);
    g.shadowColor = c; g.shadowBlur = s * 0.2; g.strokeStyle = c; g.lineWidth = Math.max(1.5, s * 0.07); g.lineJoin = 'round'; g.lineCap = 'round';
    g.beginPath(); g.moveTo(s * 0.1, s * 0.3); g.lineTo(s * 0.38, s * 0.42); g.lineTo(s * 0.3, s * 0.7); g.lineTo(s * 0.62, s * 0.78); g.lineTo(s * 0.9, s * 0.6);
    g.moveTo(s * 0.38, s * 0.42); g.lineTo(s * 0.7, s * 0.22); g.stroke(); g.shadowBlur = 0;
    g.restore();
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.14); g.strokeStyle = shade(c, -0.35); g.lineWidth = Math.max(1.5, s * 0.05); g.stroke();
  },
  circuit(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.1); g.fillStyle = '#0d241c'; g.fill();
    g.strokeStyle = c; g.lineWidth = Math.max(1.5, s * 0.055); g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(s * 0.12, s * 0.3); g.lineTo(s * 0.4, s * 0.3); g.lineTo(s * 0.4, s * 0.62); g.lineTo(s * 0.78, s * 0.62);
    g.moveTo(s * 0.62, s * 0.12); g.lineTo(s * 0.62, s * 0.4); g.lineTo(s * 0.88, s * 0.4);
    g.moveTo(s * 0.22, s * 0.88); g.lineTo(s * 0.22, s * 0.62); g.stroke();
    g.fillStyle = c;
    [[0.4, 0.3], [0.78, 0.62], [0.88, 0.4], [0.62, 0.12], [0.22, 0.88]].forEach(([x, y]) => { g.beginPath(); g.arc(s * x, s * y, s * 0.06, 0, 7); g.fill(); });
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.1); g.strokeStyle = shade(c, -0.4); g.lineWidth = Math.max(1.5, s * 0.045); g.stroke();
  },
  brick(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.08); g.clip();
    g.fillStyle = shade(c, -0.3); g.fillRect(0, 0, s, s);
    const rows = 3, h = s / rows;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? s * 0.25 : 0;
      for (let x = -off; x < s; x += s * 0.5) { g.fillStyle = shade(c, r % 2 ? -0.1 : 0.05); g.fillRect(x + 1.5, r * h + 1.5, s * 0.5 - 3, h - 3); }
    }
    g.restore();
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.08); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = Math.max(1.5, s * 0.05); g.stroke();
  },
  bubble(g, s, c) {
    const r = s * 0.46;
    g.beginPath(); g.arc(s / 2, s / 2, r, 0, 7);
    const gr = g.createRadialGradient(s * 0.4, s * 0.36, s * 0.04, s / 2, s / 2, r);
    gr.addColorStop(0, shade(c, 0.7)); gr.addColorStop(0.55, c); gr.addColorStop(1, shade(c, -0.35));
    g.fillStyle = gr; g.fill();
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(1.2, s * 0.035); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(s * 0.36, s * 0.3, s * 0.12, s * 0.07, -0.7, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.ellipse(s * 0.62, s * 0.72, s * 0.1, s * 0.05, -0.7, 0, 7); g.fill();
  },
  sunset(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.14); g.clip();
    const gr = g.createLinearGradient(0, 0, 0, s);
    gr.addColorStop(0, shade(c, 0.55)); gr.addColorStop(0.5, c); gr.addColorStop(1, shade(c, -0.5));
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.arc(s * 0.5, s * 0.52, s * 0.2, 0, 7); g.fill();
    g.fillStyle = 'rgba(0,0,0,.28)';
    for (let i = 0; i < 4; i++) g.fillRect(0, s * (0.58 + i * 0.1), s, s * (0.02 + i * 0.012));
    g.restore();
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.14); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = Math.max(1.2, s * 0.04); g.stroke();
  },
  obsidian(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.1);
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#2b2f38'); gr.addColorStop(1, '#0a0b0e');
    g.fillStyle = gr; g.fill();
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.1); g.clip();
    g.fillStyle = shade(c, 0.1); g.globalAlpha = 0.28; g.beginPath(); g.moveTo(0, s); g.lineTo(s * 0.55, 0); g.lineTo(s, 0); g.lineTo(s * 0.45, s); g.closePath(); g.fill(); g.globalAlpha = 1;
    g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = Math.max(1, s * 0.03); g.beginPath(); g.moveTo(0, s * 0.62); g.lineTo(s * 0.62, 0); g.stroke();
    g.restore();
    roundRect(g, 1.5, 1.5, s - 3, s - 3, s * 0.1); g.strokeStyle = c; g.lineWidth = Math.max(1.5, s * 0.06); g.stroke();
    roundRect(g, s * 0.2, s * 0.2, s * 0.6, s * 0.6, s * 0.06); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = Math.max(1, s * 0.025); g.stroke();
  },
  prism(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.1); g.clip();
    const gr = g.createLinearGradient(0, 0, s, s);
    ['#ff5d73', '#ffb347', '#f6f06a', '#5fe3a1', '#5bb8ff', '#b57bee'].forEach((col, i, a) => gr.addColorStop(i / (a.length - 1), col));
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(255,255,255,.34)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(s, 0); g.lineTo(s * 0.5, s * 0.5); g.closePath(); g.fill();
    g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.moveTo(0, s); g.lineTo(s, s); g.lineTo(s * 0.5, s * 0.5); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = Math.max(1, s * 0.03); g.beginPath(); g.moveTo(0, 0); g.lineTo(s, s); g.moveTo(s, 0); g.lineTo(0, s); g.stroke();
    g.restore();
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.1); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = Math.max(1.5, s * 0.045); g.stroke();
  },
  galaxy(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.16); g.clip();
    const bg = g.createRadialGradient(s * 0.4, s * 0.4, 0, s * 0.5, s * 0.5, s * 0.8);
    bg.addColorStop(0, '#2a1d6e'); bg.addColorStop(1, '#05030f'); g.fillStyle = bg; g.fillRect(0, 0, s, s);
    const nb = g.createRadialGradient(s * 0.68, s * 0.34, 0, s * 0.68, s * 0.34, s * 0.55);
    nb.addColorStop(0, c); nb.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = 0.65; g.fillStyle = nb; g.fillRect(0, 0, s, s); g.globalAlpha = 1;
    g.fillStyle = '#ffffff';
    [[0.2, 0.25, 0.035], [0.72, 0.2, 0.025], [0.45, 0.62, 0.03], [0.82, 0.78, 0.035], [0.24, 0.8, 0.025], [0.6, 0.45, 0.02]]
      .forEach(([x, y, r]) => { g.beginPath(); g.arc(s * x, s * y, s * r, 0, 7); g.fill(); });
    g.restore();
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.16); g.strokeStyle = c; g.globalAlpha = 0.7; g.lineWidth = Math.max(1.5, s * 0.045); g.stroke(); g.globalAlpha = 1;
  },
  jade(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.2); g.clip();
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, shade(c, 0.45)); gr.addColorStop(0.5, shade(c, -0.05)); gr.addColorStop(1, shade(c, -0.42));
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    g.globalAlpha = 0.24; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(s * 0.35, s * 0.3, s * 0.34, s * 0.16, -0.5, 0, 7); g.fill();
    g.globalAlpha = 0.2; g.fillStyle = shade(c, -0.65); g.beginPath(); g.ellipse(s * 0.68, s * 0.72, s * 0.3, s * 0.14, -0.4, 0, 7); g.fill(); g.globalAlpha = 1;
    g.strokeStyle = 'rgba(255,255,255,.38)'; g.lineWidth = Math.max(1, s * 0.025); g.lineCap = 'round';
    g.beginPath(); g.moveTo(s * 0.1, s * 0.72); g.bezierCurveTo(s * 0.3, s * 0.5, s * 0.5, s * 0.82, s * 0.9, s * 0.4); g.stroke();
    g.restore();
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.2); g.strokeStyle = shade(c, -0.58); g.lineWidth = Math.max(1.5, s * 0.06); g.stroke();
    roundRect(g, s * 0.1, s * 0.1, s * 0.8, s * 0.8, s * 0.14); g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = Math.max(1, s * 0.03); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(s * 0.27, s * 0.22, s * 0.1, s * 0.05, -0.6, 0, 7); g.fill();
  },
  marble(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.1); g.clip();
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#fbfbfd'); gr.addColorStop(1, '#d6d9e1'); g.fillStyle = gr; g.fillRect(0, 0, s, s);
    g.globalAlpha = 0.26; g.fillStyle = c; g.fillRect(0, 0, s, s); g.globalAlpha = 1;
    g.strokeStyle = 'rgba(80,86,102,.55)'; g.lineWidth = Math.max(1, s * 0.03); g.lineCap = 'round';
    g.beginPath(); g.moveTo(s * 0.05, s * 0.35); g.bezierCurveTo(s * 0.3, s * 0.2, s * 0.45, s * 0.6, s * 0.7, s * 0.45); g.bezierCurveTo(s * 0.82, s * 0.38, s * 0.9, s * 0.5, s, s * 0.42); g.stroke();
    g.lineWidth = Math.max(0.8, s * 0.018); g.globalAlpha = 0.7;
    g.beginPath(); g.moveTo(s * 0.4, s * 0.55); g.lineTo(s * 0.32, s * 0.86); g.moveTo(s * 0.62, s * 0.46); g.lineTo(s * 0.7, s * 0.12); g.stroke(); g.globalAlpha = 1;
    g.restore();
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.1); g.strokeStyle = shade(c, -0.15); g.lineWidth = Math.max(1.5, s * 0.07); g.stroke();
    roundRect(g, s * 0.1, s * 0.1, s * 0.8, s * 0.8, s * 0.06); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = Math.max(1, s * 0.03); g.stroke();
  },
  steel(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.12); g.clip();
    const gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, '#e6eaf0'); gr.addColorStop(0.5, '#9aa3b0'); gr.addColorStop(1, '#656e7d'); g.fillStyle = gr; g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 1;
    for (let y = s * 0.08; y < s; y += Math.max(2, s * 0.07)) { g.beginPath(); g.moveTo(0, y); g.lineTo(s, y); g.stroke(); }
    g.fillStyle = c; g.fillRect(0, s * 0.4, s, s * 0.2);
    g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(0, s * 0.4, s, s * 0.04); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, s * 0.56, s, s * 0.04);
    g.restore();
    [[0.17, 0.17], [0.83, 0.17], [0.17, 0.83], [0.83, 0.83]].forEach(([x, y]) => {
      const r = s * 0.065, rg = g.createRadialGradient(s * x - r * 0.3, s * y - r * 0.3, 0, s * x, s * y, r);
      rg.addColorStop(0, '#fff'); rg.addColorStop(1, '#6b7482'); g.fillStyle = rg; g.beginPath(); g.arc(s * x, s * y, r, 0, 7); g.fill();
    });
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.12); g.strokeStyle = 'rgba(28,34,44,.85)'; g.lineWidth = Math.max(1.5, s * 0.055); g.stroke();
  },
  aurora(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.16); g.clip();
    const bg = g.createLinearGradient(0, 0, 0, s); bg.addColorStop(0, '#071428'); bg.addColorStop(1, '#14103f'); g.fillStyle = bg; g.fillRect(0, 0, s, s);
    [['#34f5b0', 0.3], [c, 0.55], ['#a779ff', 0.78]].forEach(([col, y], i) => {
      const gr = g.createLinearGradient(0, y * s - s * 0.2, 0, y * s + s * 0.3); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = 0.72; g.fillStyle = gr; g.beginPath(); g.moveTo(0, y * s);
      g.bezierCurveTo(s * 0.3, y * s - s * 0.2 + i * s * 0.05, s * 0.6, y * s + s * 0.2, s, y * s - s * 0.05); g.lineTo(s, y * s + s * 0.25);
      g.bezierCurveTo(s * 0.6, y * s + s * 0.4, s * 0.3, y * s + s * 0.1, 0, y * s + s * 0.25); g.closePath(); g.fill();
    });
    g.globalAlpha = 1; g.fillStyle = '#fff';
    [[0.15, 0.2, 0.025], [0.8, 0.14, 0.03], [0.55, 0.9, 0.02], [0.9, 0.7, 0.02], [0.3, 0.85, 0.025]].forEach(([x, y, r]) => { g.beginPath(); g.arc(s * x, s * y, s * r, 0, 7); g.fill(); });
    g.restore();
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.16); g.strokeStyle = 'rgba(130,255,220,.75)'; g.lineWidth = Math.max(1.5, s * 0.045); g.stroke();
  },
  toxic(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.14); g.clip();
    const bg = g.createLinearGradient(0, 0, 0, s); bg.addColorStop(0, '#12240f'); bg.addColorStop(1, '#050a05'); g.fillStyle = bg; g.fillRect(0, 0, s, s);
    const sl = g.createLinearGradient(0, 0, 0, s * 0.7); sl.addColorStop(0, '#d6ff5a'); sl.addColorStop(1, '#6fe024');
    g.fillStyle = sl; g.beginPath(); g.moveTo(0, 0); g.lineTo(s, 0); g.lineTo(s, s * 0.28);
    g.quadraticCurveTo(s * 0.88, s * 0.34, s * 0.82, s * 0.28); g.lineTo(s * 0.78, s * 0.56); g.quadraticCurveTo(s * 0.72, s * 0.64, s * 0.66, s * 0.56); g.lineTo(s * 0.62, s * 0.3);
    g.quadraticCurveTo(s * 0.45, s * 0.4, s * 0.36, s * 0.3); g.lineTo(s * 0.32, s * 0.44); g.quadraticCurveTo(s * 0.26, s * 0.5, s * 0.2, s * 0.44); g.lineTo(s * 0.17, s * 0.28);
    g.quadraticCurveTo(s * 0.08, s * 0.34, 0, s * 0.28); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(s * 0.06, s * 0.05, s * 0.5, s * 0.04);
    g.strokeStyle = 'rgba(190,255,90,.8)'; g.lineWidth = Math.max(1, s * 0.03);
    [[0.3, 0.78, 0.09], [0.6, 0.86, 0.06], [0.74, 0.72, 0.075]].forEach(([x, y, r]) => { g.beginPath(); g.arc(s * x, s * y, s * r, 0, 7); g.stroke(); });
    g.restore();
    g.save(); g.shadowColor = c; g.shadowBlur = s * 0.16; roundRect(g, 1.5, 1.5, s - 3, s - 3, s * 0.14); g.strokeStyle = c; g.lineWidth = Math.max(1.5, s * 0.06); g.stroke(); g.restore();
  },
  royal(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.12); g.clip();
    const bg = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s * 0.75); bg.addColorStop(0, shade(c, -0.25)); bg.addColorStop(1, shade(c, -0.7)); g.fillStyle = bg; g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(245,197,66,.18)'; g.lineWidth = 1;
    for (let i = -2; i < 6; i++) { g.beginPath(); g.moveTo(i * s * 0.25, 0); g.lineTo(i * s * 0.25 + s, s); g.moveTo(i * s * 0.25 + s, 0); g.lineTo(i * s * 0.25, s); g.stroke(); }
    g.restore();
    const gold = g.createLinearGradient(0, 0, s, s); gold.addColorStop(0, '#fff1a8'); gold.addColorStop(0.5, '#d4a017'); gold.addColorStop(1, '#fff1a8');
    roundRect(g, 1.5, 1.5, s - 3, s - 3, s * 0.12); g.strokeStyle = gold; g.lineWidth = Math.max(2, s * 0.08); g.stroke();
    roundRect(g, s * 0.17, s * 0.17, s * 0.66, s * 0.66, s * 0.05); g.strokeStyle = 'rgba(245,197,66,.7)'; g.lineWidth = Math.max(1, s * 0.025); g.stroke();
    g.fillStyle = gold;
    [[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]].forEach(([x, y]) => { g.beginPath(); g.arc(s * x, s * y, s * 0.045, 0, 7); g.fill(); });
    g.beginPath(); g.moveTo(s * 0.5, s * 0.27); g.lineTo(s * 0.73, s * 0.5); g.lineTo(s * 0.5, s * 0.73); g.lineTo(s * 0.27, s * 0.5); g.closePath();
    const gem = g.createLinearGradient(s * 0.3, s * 0.3, s * 0.7, s * 0.7); gem.addColorStop(0, shade(c, 0.7)); gem.addColorStop(1, shade(c, -0.1)); g.fillStyle = gem; g.fill();
    g.strokeStyle = gold; g.lineWidth = Math.max(1.2, s * 0.035); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.moveTo(s * 0.5, s * 0.33); g.lineTo(s * 0.58, s * 0.45); g.lineTo(s * 0.42, s * 0.45); g.closePath(); g.fill();
  },
  facet(g, s, c) {
    const m = s * 0.2, o = 1, t = s * 0.3;
    const oct = [[m, o], [s - m, o], [s - o, m], [s - o, s - m], [s - m, s - o], [m, s - o], [o, s - m], [o, m]];
    const tab = [[t, t], [s - t, t], [s - t, s - t], [t, s - t]];
    const poly = (pts, fill) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fillStyle = fill; g.fill(); };
    poly(oct, c);
    poly([oct[0], oct[1], tab[1], tab[0]], shade(c, 0.55)); poly([oct[1], oct[2], oct[3], tab[2], tab[1]], shade(c, -0.05));
    poly([oct[3], oct[4], oct[5], tab[3], tab[2]], shade(c, -0.45)); poly([oct[5], oct[6], oct[7], oct[0], tab[0], tab[3]], shade(c, 0.2));
    const tg = g.createLinearGradient(t, t, s - t, s - t); tg.addColorStop(0, shade(c, 0.75)); tg.addColorStop(1, shade(c, 0.1)); poly(tab, tg);
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(1, s * 0.03); g.lineJoin = 'round';
    g.beginPath(); oct.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.stroke();
    g.beginPath(); tab.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.stroke();
    tab.forEach((p, i) => { const q = [oct[(i * 2 + 1) % 8], oct[(i * 2 + 2) % 8]][0]; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); });
    g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(s * 0.4, s * 0.38, s * 0.04, 0, 7); g.fill();
  },
  crystal(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.14); g.clip();
    const P = [[0, 0], [s / 2, 0], [s, 0], [s, s / 2], [s, s], [s / 2, s], [0, s], [0, s / 2]];
    for (let i = 0; i < 8; i++) {
      const a = P[i], b = P[(i + 1) % 8];
      g.beginPath(); g.moveTo(s / 2, s / 2); g.lineTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.closePath();
      g.fillStyle = shade(c, [0.55, 0.1, -0.2, 0.3, -0.4, -0.05, 0.4, 0.15][i]); g.fill();
    }
    const gl = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s * 0.4); gl.addColorStop(0, 'rgba(255,255,255,.85)'); gl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = Math.max(1, s * 0.025);
    P.forEach(p => { g.beginPath(); g.moveTo(s / 2, s / 2); g.lineTo(p[0], p[1]); g.stroke(); });
    g.restore();
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.14); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = Math.max(1.5, s * 0.05); g.stroke();
  },
  diamond(g, s, c) {
    const m = s * 0.22, o = 1, t = s * 0.3;
    const oct = [[m, o], [s - m, o], [s - o, m], [s - o, s - m], [s - m, s - o], [m, s - o], [o, s - m], [o, m]];
    const tab = [[t, t], [s - t, t], [s - t, s - t], [t, s - t]];
    const poly = (pts, fill) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fillStyle = fill; g.fill(); };
    const tint = (a) => shade(c, a);
    poly(oct, '#e9f6ff');
    poly([oct[0], oct[1], tab[1], tab[0]], '#ffffff'); poly([oct[1], oct[2], oct[3], tab[2], tab[1]], '#c9e6ff');
    poly([oct[3], oct[4], oct[5], tab[3], tab[2]], '#9fc8ee'); poly([oct[5], oct[6], oct[7], oct[0], tab[0], tab[3]], '#dff0ff');
    g.globalAlpha = 0.28; poly([oct[1], oct[2], oct[3], tab[2], tab[1]], tint(0.2)); poly([oct[5], oct[6], oct[7], oct[0], tab[0], tab[3]], tint(0.5)); g.globalAlpha = 1;
    const tg = g.createLinearGradient(t, t, s - t, s - t); tg.addColorStop(0, '#ffffff'); tg.addColorStop(1, '#bfe3ff'); poly(tab, tg);
    const rb = g.createLinearGradient(0, 0, s, s); ['#ff7aa8', '#ffd36b', '#7affc2', '#6fc3ff', '#c08bff'].forEach((col, i, a) => rb.addColorStop(i / (a.length - 1), col));
    g.strokeStyle = rb; g.lineWidth = Math.max(1.4, s * 0.05); g.lineJoin = 'round';
    g.beginPath(); oct.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.stroke();
    g.strokeStyle = 'rgba(120,170,220,.7)'; g.lineWidth = Math.max(1, s * 0.025);
    g.beginPath(); tab.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.stroke();
    const sx = s * 0.34, sy = s * 0.34, r = s * 0.17; g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath();
    g.moveTo(sx, sy - r); g.quadraticCurveTo(sx, sy, sx + r, sy); g.quadraticCurveTo(sx, sy, sx, sy + r); g.quadraticCurveTo(sx, sy, sx - r, sy); g.quadraticCurveTo(sx, sy, sx, sy - r); g.fill();
  },
  inferno(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.14); g.clip();
    const bg = g.createLinearGradient(0, 0, 0, s); bg.addColorStop(0, '#1a0806'); bg.addColorStop(1, '#5a1405'); g.fillStyle = bg; g.fillRect(0, 0, s, s);
    const flame = (x, w, h, col) => { g.beginPath(); g.moveTo(x - w, s); g.bezierCurveTo(x - w, s - h * 0.5, x - w * 0.2, s - h * 0.55, x, s - h); g.bezierCurveTo(x + w * 0.2, s - h * 0.55, x + w, s - h * 0.5, x + w, s); g.closePath(); g.fillStyle = col; g.fill(); };
    const fg = g.createLinearGradient(0, s * 0.2, 0, s); fg.addColorStop(0, c); fg.addColorStop(0.5, '#ff5a1f'); fg.addColorStop(1, '#ffb02e');
    flame(s * 0.25, s * 0.2, s * 0.62, fg); flame(s * 0.72, s * 0.22, s * 0.7, fg); flame(s * 0.5, s * 0.26, s * 0.88, fg);
    const ig = g.createLinearGradient(0, s * 0.3, 0, s); ig.addColorStop(0, '#ffe27a'); ig.addColorStop(1, '#fff6c8');
    flame(s * 0.5, s * 0.13, s * 0.5, ig); flame(s * 0.25, s * 0.09, s * 0.3, ig); flame(s * 0.72, s * 0.1, s * 0.34, ig);
    g.fillStyle = '#ffd54a'; [[0.16, 0.25, 0.02], [0.84, 0.3, 0.025], [0.6, 0.12, 0.018]].forEach(([x, y, r]) => { g.beginPath(); g.arc(s * x, s * y, s * r, 0, 7); g.fill(); });
    g.restore();
    g.save(); g.shadowColor = '#ff6a1a'; g.shadowBlur = s * 0.14; roundRect(g, 1.5, 1.5, s - 3, s - 3, s * 0.14); g.strokeStyle = '#ff8a2e'; g.lineWidth = Math.max(1.5, s * 0.055); g.stroke(); g.restore();
  },
  void(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.16); g.clip();
    const bg = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s * 0.75); bg.addColorStop(0, '#000'); bg.addColorStop(0.5, '#0b0420'); bg.addColorStop(1, '#17083a'); g.fillStyle = bg; g.fillRect(0, 0, s, s);
    g.translate(s / 2, s / 2); g.rotate(-0.5);
    [[0.44, 0.15, c, 0.85], [0.36, 0.11, '#b07cff', 0.8], [0.28, 0.08, '#f1e4ff', 0.9]].forEach(([rx, ry, col, a]) => {
      g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = Math.max(1.2, s * 0.045); g.beginPath(); g.ellipse(0, 0, s * rx, s * ry, 0, 0, 7); g.stroke();
    });
    g.globalAlpha = 1; g.rotate(0.5); g.translate(-s / 2, -s / 2);
    g.fillStyle = '#000'; g.beginPath(); g.arc(s / 2, s / 2, s * 0.17, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = Math.max(1, s * 0.025); g.beginPath(); g.arc(s / 2, s / 2, s * 0.17, 0, 7); g.stroke();
    g.fillStyle = '#fff'; [[0.15, 0.2, 0.02], [0.85, 0.82, 0.025], [0.8, 0.15, 0.015], [0.2, 0.85, 0.018]].forEach(([x, y, r]) => { g.beginPath(); g.arc(s * x, s * y, s * r, 0, 7); g.fill(); });
    g.restore();
    g.save(); g.shadowColor = c; g.shadowBlur = s * 0.14; roundRect(g, 1.5, 1.5, s - 3, s - 3, s * 0.16); g.strokeStyle = '#a56cff'; g.lineWidth = Math.max(1.5, s * 0.05); g.stroke(); g.restore();
  },
  celestial(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.14); g.clip();
    const bg = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s * 0.75); bg.addColorStop(0, '#4b3aa8'); bg.addColorStop(1, '#0b0724'); g.fillStyle = bg; g.fillRect(0, 0, s, s);
    g.translate(s / 2, s / 2);
    for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.fillStyle = 'rgba(255,214,107,.3)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-s * 0.07, -s * 0.7); g.lineTo(s * 0.07, -s * 0.7); g.closePath(); g.fill(); }
    g.translate(-s / 2, -s / 2);
    g.strokeStyle = c; g.globalAlpha = 0.8; g.lineWidth = Math.max(1.5, s * 0.05); g.beginPath(); g.arc(s / 2, s / 2, s * 0.27, 0, 7); g.stroke(); g.globalAlpha = 1;
    const gold = g.createLinearGradient(0, 0, s, s); gold.addColorStop(0, '#fff7c2'); gold.addColorStop(1, '#e0a91c');
    const star = (r, ir) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + i * Math.PI / 4, rr = i % 2 ? ir : r; g.lineTo(s / 2 + Math.cos(a) * rr, s / 2 + Math.sin(a) * rr); } g.closePath(); };
    star(s * 0.24, s * 0.08); g.fillStyle = gold; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = Math.max(1, s * 0.02); g.stroke();
    g.fillStyle = '#fff'; [[0.14, 0.2, 0.022], [0.86, 0.18, 0.018], [0.8, 0.86, 0.024], [0.18, 0.82, 0.018]].forEach(([x, y, r]) => { g.beginPath(); g.arc(s * x, s * y, s * r, 0, 7); g.fill(); });
    g.restore();
    roundRect(g, 1.5, 1.5, s - 3, s - 3, s * 0.14); g.strokeStyle = gold; g.lineWidth = Math.max(2, s * 0.06); g.stroke();
  },
  mint(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.28);
    const gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, '#e2fff3'); gr.addColorStop(1, '#7fe0bf');
    g.fillStyle = gr; g.fill(); g.strokeStyle = '#4fb896'; g.lineWidth = Math.max(1.5, s * 0.05); g.stroke();
    roundRect(g, s * 0.22, s * 0.22, s * 0.56, s * 0.56, s * 0.2); g.globalAlpha = 0.9; g.fillStyle = c; g.fill(); g.globalAlpha = 1;
    g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(s * 0.34, s * 0.3, s * 0.13, s * 0.065, -0.6, 0, 7); g.fill();
  },
  amber(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.2);
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#ffd27a'); gr.addColorStop(0.55, '#f0951c'); gr.addColorStop(1, '#a8590a');
    g.fillStyle = gr; g.fill(); g.strokeStyle = '#7a3f06'; g.lineWidth = Math.max(1.5, s * 0.05); g.stroke();
    g.fillStyle = 'rgba(255,240,200,.55)'; [[0.3, 0.3, 0.07], [0.7, 0.62, 0.05], [0.6, 0.25, 0.035], [0.28, 0.72, 0.04]].forEach(b => { g.beginPath(); g.arc(s * b[0], s * b[1], s * b[2], 0, 7); g.fill(); });
    g.beginPath(); g.arc(s / 2, s / 2, s * 0.15, 0, 7); g.fillStyle = shade(c, -0.15); g.fill(); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(1, s * 0.03); g.stroke();
  },
  sakura(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.2);
    const gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, '#ffe3ee'); gr.addColorStop(1, '#ff9fc3');
    g.fillStyle = gr; g.fill(); g.strokeStyle = '#d96a96'; g.lineWidth = Math.max(1.5, s * 0.05); g.stroke();
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 2 / 5 - Math.PI / 2; g.beginPath(); g.ellipse(s / 2 + Math.cos(a) * s * 0.17, s / 2 + Math.sin(a) * s * 0.17, s * 0.13, s * 0.085, a, 0, 7);
      g.fillStyle = 'rgba(255,255,255,.92)'; g.fill(); g.strokeStyle = 'rgba(217,106,150,.55)'; g.lineWidth = Math.max(1, s * 0.025); g.stroke();
    }
    g.beginPath(); g.arc(s / 2, s / 2, s * 0.07, 0, 7); g.fillStyle = c; g.fill();
  },
  carbon(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.14);
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#3a3f49'); gr.addColorStop(1, '#14161b'); g.fillStyle = gr; g.fill();
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.14); g.clip(); g.lineWidth = Math.max(1, s * 0.06);
    const k = s / 5; for (let i = -5; i < 10; i++) { g.strokeStyle = i % 2 ? 'rgba(255,255,255,.1)' : 'rgba(0,0,0,.35)'; g.beginPath(); g.moveTo(i * k, 0); g.lineTo(i * k + s, s); g.stroke(); }
    g.restore();
    g.strokeStyle = c; g.lineWidth = Math.max(2, s * 0.07); roundRect(g, s * 0.1, s * 0.1, s * 0.8, s * 0.8, s * 0.1); g.stroke();
  },
  ruby(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.14);
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#ff7a8f'); gr.addColorStop(0.5, '#c4143a'); gr.addColorStop(1, '#6d0720'); g.fillStyle = gr; g.fill();
    g.strokeStyle = '#4a0414'; g.lineWidth = Math.max(1.5, s * 0.05); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.moveTo(s * 0.12, s * 0.12); g.lineTo(s * 0.88, s * 0.12); g.lineTo(s * 0.7, s * 0.3); g.lineTo(s * 0.3, s * 0.3); g.closePath(); g.fill();
    g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.moveTo(s * 0.88, s * 0.88); g.lineTo(s * 0.12, s * 0.88); g.lineTo(s * 0.3, s * 0.7); g.lineTo(s * 0.7, s * 0.7); g.closePath(); g.fill();
    g.fillStyle = c; g.globalAlpha = 0.85; roundRect(g, s * 0.36, s * 0.36, s * 0.28, s * 0.28, s * 0.05); g.fill(); g.globalAlpha = 1;
    g.fillStyle = '#fff'; g.beginPath(); g.arc(s * 0.27, s * 0.22, s * 0.035, 0, 7); g.fill();
  },
  emerald(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.14);
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#74f0b0'); gr.addColorStop(0.5, '#0f9a5a'); gr.addColorStop(1, '#055a35'); g.fillStyle = gr; g.fill();
    g.strokeStyle = '#033d24'; g.lineWidth = Math.max(1.5, s * 0.05); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = Math.max(1, s * 0.03);
    [0.2, 0.34].forEach(m => { g.beginPath(); g.moveTo(s * (m + 0.08), s * m); g.lineTo(s * (1 - m - 0.08), s * m); g.lineTo(s * (1 - m), s * (m + 0.08)); g.lineTo(s * (1 - m), s * (1 - m - 0.08)); g.lineTo(s * (1 - m - 0.08), s * (1 - m)); g.lineTo(s * (m + 0.08), s * (1 - m)); g.lineTo(s * m, s * (1 - m - 0.08)); g.lineTo(s * m, s * (m + 0.08)); g.closePath(); g.stroke(); });
    g.fillStyle = c; g.globalAlpha = 0.8; g.fillRect(s * 0.42, s * 0.42, s * 0.16, s * 0.16); g.globalAlpha = 1;
    g.fillStyle = '#fff'; g.beginPath(); g.arc(s * 0.26, s * 0.22, s * 0.035, 0, 7); g.fill();
  },
  sapphire(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.3);
    const gr = g.createRadialGradient(s * 0.35, s * 0.3, s * 0.05, s / 2, s / 2, s * 0.7); gr.addColorStop(0, '#9fc4ff'); gr.addColorStop(0.5, '#2457d6'); gr.addColorStop(1, '#0a1f66'); g.fillStyle = gr; g.fill();
    g.strokeStyle = '#08184d'; g.lineWidth = Math.max(1.5, s * 0.05); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = Math.max(1, s * 0.03);
    g.beginPath(); g.moveTo(s / 2, s * 0.14); g.lineTo(s * 0.86, s / 2); g.lineTo(s / 2, s * 0.86); g.lineTo(s * 0.14, s / 2); g.closePath(); g.stroke();
    g.beginPath(); g.moveTo(s * 0.14, s / 2); g.lineTo(s * 0.86, s / 2); g.moveTo(s / 2, s * 0.14); g.lineTo(s / 2, s * 0.86); g.stroke();
    g.beginPath(); g.arc(s / 2, s / 2, s * 0.1, 0, 7); g.fillStyle = c; g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(s * 0.3, s * 0.26, s * 0.04, 0, 7); g.fill();
  },
  dragon(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.16);
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#2bbf6f'); gr.addColorStop(1, '#0b5a34'); g.fillStyle = gr; g.fill();
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.16); g.clip();
    const k = s / 4; g.lineWidth = Math.max(1, s * 0.035);
    for (let r = 0; r < 5; r++) for (let q = -1; q < 5; q++) {
      const x = q * k + (r % 2 ? k / 2 : 0), y = r * k * 0.7; g.beginPath(); g.arc(x + k / 2, y + k * 0.15, k * 0.5, 0, Math.PI);
      g.fillStyle = r % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.1)'; g.fill(); g.strokeStyle = 'rgba(255,225,120,.55)'; g.stroke();
    }
    g.restore();
    g.strokeStyle = '#f5c542'; g.lineWidth = Math.max(1.5, s * 0.06); roundRect(g, 1, 1, s - 2, s - 2, s * 0.16); g.stroke();
    g.beginPath(); g.ellipse(s / 2, s / 2, s * 0.1, s * 0.17, 0, 0, 7); g.fillStyle = c; g.fill(); g.strokeStyle = '#2a1a00'; g.lineWidth = Math.max(1, s * 0.03); g.stroke();
    g.fillStyle = '#1a1000'; g.fillRect(s / 2 - s * 0.018, s * 0.36, s * 0.036, s * 0.28);
  },
  phoenix(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.18);
    const gr = g.createLinearGradient(0, s, s, 0); gr.addColorStop(0, '#8a0f10'); gr.addColorStop(0.45, '#ff5a1f'); gr.addColorStop(1, '#ffd54a'); g.fillStyle = gr; g.fill();
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.18); g.clip();
    [[0.22, 'rgba(255,220,120,.5)'], [0.5, 'rgba(255,245,200,.6)'], [0.78, 'rgba(255,200,90,.5)']].forEach(f => {
      g.beginPath(); g.moveTo(s * f[0], s * 1.02); g.bezierCurveTo(s * (f[0] - 0.2), s * 0.6, s * (f[0] + 0.12), s * 0.45, s * f[0], s * 0.06); g.bezierCurveTo(s * (f[0] + 0.26), s * 0.45, s * (f[0] + 0.12), s * 0.7, s * (f[0] + 0.1), s * 1.02); g.closePath(); g.fillStyle = f[1]; g.fill();
    });
    g.restore();
    g.strokeStyle = '#ffe6a0'; g.lineWidth = Math.max(1.5, s * 0.06); roundRect(g, 1, 1, s - 2, s - 2, s * 0.18); g.stroke();
    g.beginPath(); g.arc(s / 2, s * 0.55, s * 0.1, 0, 7); g.fillStyle = c; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = Math.max(1, s * 0.035); g.stroke();
  },
  nebula(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.18);
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#12062e'); gr.addColorStop(1, '#050a2a'); g.fillStyle = gr; g.fill();
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.18); g.clip();
    [[0.3, 0.35, 0.5, 'rgba(255,79,163,.55)'], [0.72, 0.65, 0.5, 'rgba(79,140,255,.55)'], [0.6, 0.25, 0.3, 'rgba(180,120,255,.45)']].forEach(n => {
      const r = g.createRadialGradient(s * n[0], s * n[1], 0, s * n[0], s * n[1], s * n[2]); r.addColorStop(0, n[3]); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s);
    });
    g.fillStyle = '#fff'; [[0.2, 0.2, 0.025], [0.8, 0.3, 0.02], [0.45, 0.8, 0.025], [0.88, 0.82, 0.018], [0.12, 0.62, 0.018], [0.62, 0.12, 0.016]].forEach(p => { g.beginPath(); g.arc(s * p[0], s * p[1], s * p[2], 0, 7); g.fill(); });
    g.restore();
    g.strokeStyle = 'rgba(190,170,255,.8)'; g.lineWidth = Math.max(1.5, s * 0.05); roundRect(g, 1, 1, s - 2, s - 2, s * 0.18); g.stroke();
    g.beginPath(); g.arc(s / 2, s / 2, s * 0.13, 0, 7); g.fillStyle = c; g.fill(); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = Math.max(1, s * 0.03); g.stroke();
  },
  eclipse(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.18);
    const gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, '#1b1530'); gr.addColorStop(1, '#07060f'); g.fillStyle = gr; g.fill();
    const corona = g.createRadialGradient(s / 2, s / 2, s * 0.2, s / 2, s / 2, s * 0.5); corona.addColorStop(0, 'rgba(255,214,102,.95)'); corona.addColorStop(0.5, 'rgba(255,170,60,.35)'); corona.addColorStop(1, 'rgba(255,170,60,0)');
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.18); g.clip(); g.fillStyle = corona; g.fillRect(0, 0, s, s); g.restore();
    g.beginPath(); g.arc(s / 2, s / 2, s * 0.24, 0, 7); g.fillStyle = '#050409'; g.fill(); g.strokeStyle = '#ffe08a'; g.lineWidth = Math.max(1.5, s * 0.045); g.stroke();
    g.beginPath(); g.arc(s * 0.73, s * 0.27, s * 0.05, 0, 7); g.fillStyle = c; g.fill();
    g.strokeStyle = 'rgba(255,214,102,.7)'; g.lineWidth = Math.max(1.5, s * 0.05); roundRect(g, 1, 1, s - 2, s - 2, s * 0.18); g.stroke();
  },
  singularity(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.18); g.fillStyle = '#04030a'; g.fill();
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.18); g.clip(); g.translate(s / 2, s / 2); g.lineWidth = Math.max(1.5, s * 0.045); g.lineCap = 'round';
    for (let i = 0; i < 3; i++) { g.rotate(Math.PI * 2 / 3); g.strokeStyle = ['rgba(150,100,255,.9)', 'rgba(255,255,255,.75)', 'rgba(90,200,255,.8)'][i]; g.beginPath(); g.arc(s * 0.12, 0, s * 0.3, -2.4, 1.2); g.stroke(); }
    g.restore();
    g.beginPath(); g.arc(s / 2, s / 2, s * 0.1, 0, 7); g.fillStyle = '#000'; g.fill(); g.strokeStyle = c; g.lineWidth = Math.max(1.5, s * 0.04); g.stroke();
    g.strokeStyle = 'rgba(170,130,255,.85)'; g.lineWidth = Math.max(1.5, s * 0.05); roundRect(g, 1, 1, s - 2, s - 2, s * 0.18); g.stroke();
  },
  zenith(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.18);
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s * 0.75); gr.addColorStop(0, '#fffbe6'); gr.addColorStop(0.55, '#ffd36b'); gr.addColorStop(1, '#c47a10'); g.fillStyle = gr; g.fill();
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.18); g.clip(); g.translate(s / 2, s / 2); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(1, s * 0.04);
    for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.beginPath(); g.moveTo(s * 0.14, 0); g.lineTo(s * 0.7, 0); g.stroke(); }
    g.restore();
    const rb = g.createLinearGradient(0, 0, s, s); ['#ff5d73', '#ffb347', '#f6f06a', '#5fe3a1', '#5bb8ff', '#b57bee'].forEach((col, i) => rb.addColorStop(i / 5, col));
    g.strokeStyle = rb; g.lineWidth = Math.max(2, s * 0.07); roundRect(g, 1.5, 1.5, s - 3, s - 3, s * 0.18); g.stroke();
    g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? s * 0.07 : s * 0.17; g.lineTo(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r); } g.closePath(); g.fillStyle = c; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = Math.max(1, s * 0.03); g.stroke();
  },
  /** Legend Cat (Legendary): a smug golden-crowned cat in pixel sunglasses. c is the fur, so every shape keeps its colour. */
  megacat(g, s, c) {
    catHead(g, s, c);
    catCrown(g, s * 0.62, s * 0.5, s * 0.1);
    catShades(g, s * 0.82, 1, s * 0.5, s * 0.5);
    catNose(g, s); g.strokeStyle = '#2a1a10'; g.lineWidth = Math.max(1.2, s * 0.04); g.lineCap = 'round';
    g.beginPath(); g.moveTo(s * 0.4, s * 0.72); g.quadraticCurveTo(s * 0.5, s * 0.78, s * 0.6, s * 0.7); g.lineTo(s * 0.63, s * 0.67); g.stroke();      // smirk
    catWhiskers(g, s, 0.8);
    g.fillStyle = '#fff'; [[0.84, 0.82, 0.05], [0.14, 0.9, 0.03]].forEach(q => { const x = s * q[0], y = s * q[1], r = s * q[2]; g.beginPath(); g.moveTo(x, y - r * 2); g.lineTo(x + r * 0.5, y - r * 0.5); g.lineTo(x + r * 2, y); g.lineTo(x + r * 0.5, y + r * 0.5); g.lineTo(x, y + r * 2); g.lineTo(x - r * 0.5, y + r * 0.5); g.lineTo(x - r * 2, y); g.lineTo(x - r * 0.5, y - r * 0.5); g.closePath(); g.fill(); });
  },
  /** Solar Oracle (Mythic): a navy tile with a golden sun disc, twelve rays and a warm rim. Original design. */
  /** Blood Moon (Legendary-hard, Mythic unlock): a black tile with a rising red moon, craters and a red halo. Original design. */
  bloodmoon(g, s, c) {
    const r = s * 0.16, cx = s / 2, cy = s / 2;
    roundRect(g, s * 0.02, s * 0.02, s * 0.96, s * 0.96, r); g.fillStyle = '#0c0304'; g.fill();
    g.save(); roundRect(g, s * 0.02, s * 0.02, s * 0.96, s * 0.96, r); g.clip();
    const halo = g.createRadialGradient(cx, cy, s * 0.2, cx, cy, s * 0.6); halo.addColorStop(0, 'rgba(255,61,61,.45)'); halo.addColorStop(1, 'rgba(255,61,61,0)'); g.fillStyle = halo; g.fillRect(0, 0, s, s);
    const moon = g.createRadialGradient(cx - s * 0.1, cy - s * 0.1, s * 0.05, cx, cy, s * 0.32); moon.addColorStop(0, '#ff7a5a'); moon.addColorStop(0.7, '#b8202a'); moon.addColorStop(1, '#5a0a10');
    g.beginPath(); g.arc(cx, cy, s * 0.3, 0, 7); g.fillStyle = moon; g.fill();
    g.fillStyle = 'rgba(60,4,8,.6)'; [[0.42, 0.42, 0.07], [0.6, 0.34, 0.045], [0.6, 0.6, 0.085], [0.44, 0.6, 0.035], [0.52, 0.48, 0.025]].forEach(q => { g.beginPath(); g.arc(s * q[0], s * q[1], s * q[2], 0, 7); g.fill(); });
    g.restore();
    g.strokeStyle = '#ff3d3d'; g.lineWidth = Math.max(1.5, s * 0.045); roundRect(g, 1.5, 1.5, s - 3, s - 3, r); g.stroke();
    g.fillStyle = '#ffd27a'; [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]].forEach(q => { g.beginPath(); g.arc(s * q[0], s * q[1], s * 0.022, 0, 7); g.fill(); });
  },
  /** Solar Dial (Mythic, very hard unlock): a dark face with a glowing sun, a ring of hour marks and a dashed orbit. Original design. */
  solardial(g, s, c) {
    const r = s * 0.16, cx = s / 2, cy = s / 2;
    roundRect(g, s * 0.02, s * 0.02, s * 0.96, s * 0.96, r); g.fillStyle = '#0a0d20'; g.fill();
    g.save(); roundRect(g, s * 0.02, s * 0.02, s * 0.96, s * 0.96, r); g.clip();
    g.strokeStyle = 'rgba(255,200,58,.6)'; g.lineWidth = Math.max(1, s * 0.022); g.beginPath(); g.arc(cx, cy, s * 0.39, 0, 7); g.stroke();
    g.setLineDash([s * 0.04, s * 0.05]); g.beginPath(); g.arc(cx, cy, s * 0.31, 0, 7); g.stroke(); g.setLineDash([]);
    g.strokeStyle = '#ffc83a'; g.lineWidth = Math.max(1, s * 0.02); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, r1 = s * 0.36, r2 = s * 0.4; g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); g.stroke(); }
    const glow = g.createRadialGradient(cx, cy, s * 0.1, cx, cy, s * 0.4); glow.addColorStop(0, 'rgba(255,200,58,.5)'); glow.addColorStop(1, 'rgba(255,200,58,0)'); g.fillStyle = glow; g.fillRect(0, 0, s, s);
    const sun = g.createRadialGradient(cx - s * 0.05, cy - s * 0.05, s * 0.02, cx, cy, s * 0.22); sun.addColorStop(0, '#fff9dc'); sun.addColorStop(0.5, '#ffc83a'); sun.addColorStop(1, '#8a4a00');
    g.beginPath(); g.arc(cx, cy, s * 0.2, 0, 7); g.fillStyle = sun; g.fill();
    g.restore();
    g.strokeStyle = '#ffc83a'; g.lineWidth = Math.max(1.5, s * 0.045); roundRect(g, 1.5, 1.5, s - 3, s - 3, r); g.stroke();
    g.fillStyle = '#ffc83a'; [0, 1, 2, 3].forEach(i => { const a = i * Math.PI / 2; g.beginPath(); g.arc(cx + Math.cos(a) * s * 0.44, cy + Math.sin(a) * s * 0.44, s * 0.022, 0, 7); g.fill(); });
  },
  /** Dune Wraith (event): a sand-coloured hooded survivor with glowing green eyes and a green energy seam. Original design. */
  dunewraith(g, s, c) {
    const r = s * 0.16, cx = s / 2;
    roundRect(g, s * 0.02, s * 0.02, s * 0.96, s * 0.96, r); const bg = g.createLinearGradient(0, 0, 0, s); bg.addColorStop(0, '#3a3424'); bg.addColorStop(1, '#14120b'); g.fillStyle = bg; g.fill();
    g.save(); roundRect(g, s * 0.02, s * 0.02, s * 0.96, s * 0.96, r); g.clip();
    g.fillStyle = 'rgba(232,217,168,.18)'; for (let i = 0; i < 26; i++) { g.fillRect((i * 37) % s, s * 0.7 + ((i * 23) % (s * 0.3)), s * 0.03, s * 0.012); }
    const hood = g.createLinearGradient(0, s * 0.12, 0, s * 0.8); hood.addColorStop(0, '#e8d9a8'); hood.addColorStop(1, '#8a7449');
    g.beginPath(); g.moveTo(cx, s * 0.12); g.quadraticCurveTo(s * 0.9, s * 0.2, s * 0.82, s * 0.86); g.lineTo(s * 0.18, s * 0.86); g.quadraticCurveTo(s * 0.1, s * 0.2, cx, s * 0.12); g.fillStyle = hood; g.fill();
    g.fillStyle = '#0c0d08'; g.beginPath(); g.ellipse(cx, s * 0.5, s * 0.22, s * 0.2, 0, 0, 6.3); g.fill();
    const glow = g.createRadialGradient(cx, s * 0.5, s * 0.02, cx, s * 0.5, s * 0.26); glow.addColorStop(0, 'rgba(125,255,58,.6)'); glow.addColorStop(1, 'rgba(125,255,58,0)'); g.fillStyle = glow; g.fillRect(0, 0, s, s);
    g.fillStyle = '#7dff3a'; g.shadowColor = '#7dff3a'; g.shadowBlur = s * 0.12; [[cx - s * 0.09, s * 0.49], [cx + s * 0.09, s * 0.49]].forEach(q => { g.beginPath(); g.ellipse(q[0], q[1], s * 0.045, s * 0.03, 0, 0, 6.3); g.fill(); }); g.shadowBlur = 0;
    g.strokeStyle = '#7dff3a'; g.lineWidth = Math.max(1.5, s * 0.035); g.globalAlpha = 0.85; g.beginPath(); g.moveTo(s * 0.2, s * 0.8); g.quadraticCurveTo(cx, s * 0.7, s * 0.8, s * 0.8); g.stroke(); g.globalAlpha = 1;
    g.restore();
    g.strokeStyle = '#7dff3a'; g.lineWidth = Math.max(1.5, s * 0.045); roundRect(g, 1.5, 1.5, s - 3, s - 3, r); g.stroke();
  },
  regent(g, s, c) {
    const r = s * 0.16, cx = s / 2, cy = s / 2;
    roundRect(g, s * 0.02, s * 0.02, s * 0.96, s * 0.96, r); const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#2a2f6b'); gr.addColorStop(0.55, '#141a40'); gr.addColorStop(1, '#0a0d24'); g.fillStyle = gr; g.fill();
    g.save(); roundRect(g, s * 0.02, s * 0.02, s * 0.96, s * 0.96, r); g.clip();
    g.strokeStyle = 'rgba(255,213,74,.35)'; g.lineWidth = Math.max(1, s * 0.03); g.lineCap = 'round'; g.beginPath();
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, r1 = s * 0.36, r2 = i % 2 ? s * 0.44 : s * 0.5; g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); } g.stroke();
    g.restore();
    const glow = g.createRadialGradient(cx, cy, 0, cx, cy, s * 0.4); glow.addColorStop(0, 'rgba(255,213,74,.55)'); glow.addColorStop(1, 'rgba(255,213,74,0)'); g.fillStyle = glow; g.fillRect(0, 0, s, s);
    const disc = g.createRadialGradient(cx - s * 0.06, cy - s * 0.06, s * 0.02, cx, cy, s * 0.24); disc.addColorStop(0, '#fff6c8'); disc.addColorStop(0.6, '#ffc83a'); disc.addColorStop(1, '#e0872a');
    g.beginPath(); g.arc(cx, cy, s * 0.24, 0, 7); g.fillStyle = disc; g.fill(); g.strokeStyle = '#ffe9a0'; g.lineWidth = Math.max(1.2, s * 0.035); g.stroke();
    g.beginPath(); g.arc(cx, cy, s * 0.13, 0, 7); g.strokeStyle = 'rgba(160,70,10,.45)'; g.lineWidth = Math.max(1, s * 0.02); g.stroke();
    g.strokeStyle = '#ffd54a'; g.lineWidth = Math.max(1.5, s * 0.05); roundRect(g, 1.5, 1.5, s - 3, s - 3, r); g.stroke();
  },
  /** Crimson Hourglass (Mythic): a black tile with a red-and-gold hourglass and falling sand. Original design. */
  sorcerer(g, s, c) {
    const r = s * 0.16, cx = s / 2, cy = s / 2, h = s * 0.3, w = s * 0.2;
    roundRect(g, s * 0.02, s * 0.02, s * 0.96, s * 0.96, r); const gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, '#3a0a0e'); gr.addColorStop(1, '#0c0203'); g.fillStyle = gr; g.fill();
    g.strokeStyle = '#ff4d4d'; g.lineWidth = Math.max(1.5, s * 0.04); roundRect(g, 1.5, 1.5, s - 3, s - 3, r); g.stroke();
    const glow = g.createRadialGradient(cx, cy, 0, cx, cy, s * 0.42); glow.addColorStop(0, 'rgba(255,77,77,.4)'); glow.addColorStop(1, 'rgba(255,77,77,0)'); g.fillStyle = glow; g.fillRect(0, 0, s, s);
    g.fillStyle = '#ffb13b'; g.fillRect(cx - w * 0.9, cy - h - s * 0.05, w * 1.8, s * 0.05); g.fillRect(cx - w * 0.9, cy + h, w * 1.8, s * 0.05);
    g.beginPath(); g.moveTo(cx - w, cy - h); g.lineTo(cx + w, cy - h); g.lineTo(cx, cy); g.lineTo(cx + w, cy + h); g.lineTo(cx - w, cy + h); g.lineTo(cx, cy); g.closePath();
    g.fillStyle = 'rgba(255,77,77,.22)'; g.fill(); g.strokeStyle = '#ff4d4d'; g.lineWidth = Math.max(1.2, s * 0.035); g.lineJoin = 'round'; g.stroke();
    g.beginPath(); g.moveTo(cx - w * 0.55, cy + h * 0.55); g.lineTo(cx + w * 0.55, cy + h * 0.55); g.lineTo(cx, cy + h * 0.15); g.closePath(); g.fillStyle = '#ffb13b'; g.fill();
    g.fillStyle = '#ffe2a8'; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(cx + (i - 1.5) * s * 0.035, cy - h * 0.1 + i * s * 0.06, s * 0.016, 0, 7); g.fill(); }
    g.strokeStyle = '#ffb13b'; g.lineWidth = Math.max(1, s * 0.022); g.beginPath(); g.moveTo(cx, cy + h * 0.55); g.lineTo(cx, cy + h * 0.9); g.stroke();
    g.fillStyle = '#ff4d4d'; [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]].forEach(q => { g.beginPath(); g.arc(s * q[0], s * q[1], s * 0.03, 0, 7); g.fill(); });
  },
};
/** A small koi seen from above, nose to the right, centred on the origin and about s long. Shared by the Shogun Koi tile and its clear animation. */
function koiFish(g, s, col) {
  g.fillStyle = col; g.beginPath(); g.moveTo(s * 0.5, 0); g.quadraticCurveTo(s * 0.2, -s * 0.22, -s * 0.2, -s * 0.07); g.lineTo(-s * 0.5, -s * 0.2); g.quadraticCurveTo(-s * 0.38, 0, -s * 0.5, s * 0.2); g.lineTo(-s * 0.2, s * 0.07); g.quadraticCurveTo(s * 0.2, s * 0.22, s * 0.5, 0); g.fill();
  g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(s * 0.02, 0, s * 0.14, s * 0.07, 0, 0, 6.3); g.fill();
  g.fillStyle = '#1a0f0a'; g.beginPath(); g.arc(s * 0.33, -s * 0.05, s * 0.025, 0, 7); g.arc(s * 0.33, s * 0.05, s * 0.025, 0, 7); g.fill();
}
function paintSkin(id, g, s, c) { (SKIN_PAINTERS[id] || SKIN_PAINTERS.classic)(g, s, c); }
function paintBomb(g, s, fx) {
  const acc = fx && fx.c ? fx.c[0] : '#e8604c', spark = fx && fx.c ? (fx.c[1] || '#f2b441') : '#f2b441';      // the bomb takes the skin's accent colours
  roundRect(g, 1, 1, s - 2, s - 2, s * 0.16); g.fillStyle = '#262b34'; g.fill();
  g.strokeStyle = acc; g.lineWidth = Math.max(1.5, s * 0.05); g.stroke();
  g.fillStyle = '#0b0d10'; g.beginPath(); g.arc(s * 0.48, s * 0.57, s * 0.24, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(s * 0.4, s * 0.49, s * 0.06, 0, 7); g.fill();
  g.strokeStyle = '#c9a46a'; g.lineWidth = Math.max(1.5, s * 0.05); g.lineCap = 'round';
  g.beginPath(); g.moveTo(s * 0.58, s * 0.4); g.quadraticCurveTo(s * 0.66, s * 0.3, s * 0.74, s * 0.3); g.stroke();
  g.fillStyle = spark; g.beginPath(); g.arc(s * 0.76, s * 0.3, s * 0.06, 0, 7); g.fill();
}
function paintBadge(g, s, v) {
  g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(s / 2, s / 2, s * 0.31, 0, 7); g.fill();
  g.font = '700 ' + (s * 0.44) + 'px ui-monospace, Menlo, Consolas, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = v <= 3 ? '#e8604c' : '#ffffff'; g.fillText(v, s / 2, s / 2 + 1);
}
/** Returns a cached sprite for (kind, size, skin). */
function sprite(kind, s) {
  const px = Math.max(1, Math.round(s * view.dpr)), key = kind + '|' + px + '|' + skin;
  let c = sprites.get(key); if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = px;
  const g = c.getContext('2d'); g.setTransform(px / s, 0, 0, px / s, 0, 0);
  if (kind === 'bomb') paintBomb(g, s, SKIN_FX[skin]);
  else if (kind === 'sb' || kind === 'sl' || kind === 'sc' || kind === 'sx' || kind === 'sm') paintSpecial(g, s, kind);
  else if (kind.charAt(0) === 'n') paintBadge(g, s, +kind.slice(1));
  else paintSkin(skin, g, s, kind);
  sprites.set(key, c); return c;
}
function drawBlock(c, x, y, s, color, alpha = 1, scale = 1) {
  const img = sprite(color, s);
  if (alpha !== 1) c.globalAlpha = alpha;
  if (scale === 1) c.drawImage(img, x, y, s, s);
  else { const d = s * scale; c.drawImage(img, x + (s - d) / 2, y + (s - d) / 2, d, d); }
  if (alpha !== 1) c.globalAlpha = 1;
}
const drawBadge = (c, x, y, s, v, alpha = 1) => drawBlock(c, x, y, s, 'n' + v, alpha);
function drawPiece(c, p, ox, oy, s, alpha = 1) {
  p.cells.forEach(([x, y], i) => {
    drawBlock(c, ox + x * s, oy + y * s, s, i === p.spI ? SPR[p.spK] : p.color, alpha);
    if (i === p.numI) drawBadge(c, ox + x * s, oy + y * s, s, p.numV, alpha);
  });
}
function fitCanvas(cv) {
  const w = cv.clientWidth, h = cv.clientHeight;
  const pw = Math.max(1, Math.round(w * view.dpr)), ph = Math.max(1, Math.round(h * view.dpr));
  if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
  const c = cv.getContext('2d'); c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); c.clearRect(0, 0, w, h);
  return { c, w, h };
}
function drawCentered(cv, p, k) {
  const { c, w, h } = fitCanvas(cv);
  if (!p) return;
  const s = Math.min(w, h) / k;
  drawPiece(c, p, (w - p.w * s) / 2, (h - p.h * s) / 2, s);
}

