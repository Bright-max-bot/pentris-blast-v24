//# 07-shapes.js - Block shapes (pentominoes) and the colour palette
/* ==========================================================================
   Block shapes
   ========================================================================== */
const rect = (w, h) => { const c = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) c.push([x, y]); return c; };
const parseShape = rows => { const c = []; rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '#') c.push([x, y]); })); return c; };
const normalize = c => { const mx = Math.min(...c.map(a => a[0])), my = Math.min(...c.map(a => a[1])); return c.map(a => [a[0] - mx, a[1] - my]); };
const rotate90 = c => normalize(c.map(([x, y]) => [-y, x]));
const mirror = c => normalize(c.map(([x, y]) => [-x, y]));
const shapeKey = c => c.map(a => a.join(',')).sort().join(';');

const SHAPES = [];
let famCount = 0;
/** 0 (trivial) .. 1 (hardest): grows with block count, long spans and ragged outlines. Drives the dealer. */
function shapeTough(c) {
  const n = c.length, w = Math.max(...c.map(a => a[0])) + 1, h = Math.max(...c.map(a => a[1])) + 1;
  return clamp01((n - 1) / 8 + (Math.max(w, h) >= 4 ? 0.15 : 0) + (n / (w * h) < 0.7 ? 0.15 : 0));
}
/** Registers every unique rotation of a shape (all rotations share one family id). */
function addShape(cells, color, weight) {
  let c = normalize(cells); const seen = new Set(), fam = famCount++;
  for (let i = 0; i < 4; i++) {
    const k = shapeKey(c);
    if (!seen.has(k)) { seen.add(k); SHAPES.push({ cells: c, color, weight, id: SHAPES.length, fam, n: c.length, tough: shapeTough(c), solid: c.length >= 4 && c.length === (Math.max(...c.map(q => q[0])) + 1) * (Math.max(...c.map(q => q[1])) + 1) }); }
    c = rotate90(c);
  }
}
const L_SHAPE = parseShape(['#.', '#.', '##']), Z_SHAPE = parseShape(['##.', '.##']);
addShape(rect(2, 2), '#f2b441', 1.2);
addShape(rect(3, 3), '#e8604c', 0.4);
addShape(rect(3, 2), '#3fb59a', 0.9);
addShape(rect(4, 1), '#5b8def', 0.8);
addShape(rect(5, 1), '#b07ee0', 0.6);
addShape(L_SHAPE, '#8fbf5a', 0.5);
addShape(mirror(L_SHAPE), '#8fbf5a', 0.5);
addShape(Z_SHAPE, '#e87fa8', 0.7);
addShape(mirror(Z_SHAPE), '#e87fa8', 0.7);
addShape(parseShape(['###', '.#.']), '#52b7d9', 0.6);
/* small, flexible blocks: the backbone of beginner games and of every board recovery */
addShape(rect(1, 1), '#e87fa8', 0.55);
addShape(rect(2, 1), '#52b7d9', 0.8);
addShape(rect(3, 1), '#5b8def', 0.9);
addShape(parseShape(['#.', '##']), '#3fb59a', 0.9);

function makePiece(shape) {
  const numbered = rnd() < CFG.NUM_CHANCE;
  return {
    cells: shape.cells, color: shape.color, bomb: false, sid: shape.id, spI: -1, spK: 0,
    w: Math.max(...shape.cells.map(a => a[0])) + 1, h: Math.max(...shape.cells.map(a => a[1])) + 1,
    numI: numbered ? rnd() * shape.cells.length | 0 : -1, numV: 1 + (rnd() * 10 | 0)
  };
}
const makeBomb = () => ({ cells: [[0, 0]], color: 'bomb', bomb: true, sid: -1, w: 1, h: 1, numI: -1, numV: 0, spI: -1, spK: 0 });

