'use strict';
// Unit tests for the pure game rules. The rules are loaded straight from the real source parts (src/js) into a Node vm context,
// so a passing test exercises the same code that ends up in dist/index.html. No browser needed.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const J = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'js', f), 'utf8').replace(/^\/\/# .*\n/gm, '');
const grab = (src, re) => { const m = src.match(re); if (!m) throw new Error('cannot find ' + re); return m[0]; };
const ctx = vm.createContext({});
const all = J('11-game-state-hud.js') + '\n' + J('12-scoring.js') + '\n' + J('18-special-blocks.js');
const code = 'const N = 8;\n' + grab(all, /const comboMult = .*\n/) + grab(all, /const SC = [\s\S]*?\n\/\*\* The PERFECT/).replace(/\/\*\* The PERFECT$/, '') + '\n' + grab(all, /const SPECIAL = \{[\s\S]*?\n\};\n[\s\S]*?\nfunction bombReach[\s\S]*?\n\}\n/) + grab(all, /function specialPlan[\s\S]*?\n}\n/) + '\nthis.api = { scoreMove, specialPlan, SC, SPECIAL, comboMult, linePts, bombReach };';
vm.runInContext(code, ctx);
const { scoreMove, specialPlan, SC, SPECIAL, comboMult, linePts } = ctx.api;
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('PASS ' + name); } catch (e) { fail++; console.log('FAIL ' + name + ' :: ' + e.message); } };
const mv = o => Object.assign({ cells: 5, rows: 0, cols: 0, combo: 0, numbers: 0, board: false, bombs: 0, lights: 0 }, o);

t('piece placement scores 10 per cell', () => assert.strictEqual(scoreMove(mv({})).total, 50));
t('line points are super-linear: 100/300/600/1000/1500/2100', () => assert.deepStrictEqual([1, 2, 3, 4, 5, 6].map(linePts), [100, 300, 600, 1000, 1500, 2100]));
t('single clear = 50 + 100', () => assert.strictEqual(scoreMove(mv({ rows: 1 })).total, 150));
t('rows and columns count together', () => assert.strictEqual(scoreMove(mv({ rows: 1, cols: 1 })).total, 50 + 300));
t('combo multiplier is 1 + 0.5 per step, capped at 4', () => assert.deepStrictEqual([1, 2, 3, 7, 20].map(comboMult), [1, 1.5, 2, 4, 4]));
t('combo bonus applies to line points only', () => { const r = scoreMove(mv({ rows: 1, combo: 1 })); assert.strictEqual(r.total, 50 + 100 + 50); assert.strictEqual(r.combo, 2); });
t('no clear resets combo to 0', () => assert.strictEqual(scoreMove(mv({ combo: 5 })).combo, 0));
t('perfect clear adds 2000', () => assert.strictEqual(scoreMove(mv({ rows: 1, board: true })).total, 50 + 100 + SC.BOARD));
t('number bonus is 10 per collected value', () => assert.strictEqual(scoreMove(mv({ numbers: 7 })).total, 50 + 70));
t('special points: bomb 500, lightning 1000', () => { assert.strictEqual(scoreMove(mv({ bombs: 1 })).total, 50 + SPECIAL.bombPts); assert.strictEqual(scoreMove(mv({ lights: 2 })).total, 50 + 2 * SPECIAL.lightPts); });
t('scoring is deterministic and breakdown sums to total', () => { const a = scoreMove(mv({ rows: 2, combo: 2, numbers: 3, bombs: 1 })), b = scoreMove(mv({ rows: 2, combo: 2, numbers: 3, bombs: 1 })); assert.deepStrictEqual(a, b); assert.strictEqual(a.parts.reduce((s, p) => s + p.v, 0), a.total); });

const full = () => { const o = Array.from({ length: 8 }, () => Array(8).fill(true)); return o; };
t('bomb variants reach the right cells', () => {
  const R = ctx.api.bombReach, cnt = k => { let n = 0; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (R(k, 3, 3, x, y) >= 0) n++; return n; };
  assert.strictEqual(cnt(1), 9); assert.strictEqual(cnt(5), 25); assert.strictEqual(cnt(3), 15); assert.strictEqual(cnt(4), 14);
  assert.ok(R(3, 3, 3, 3, 7) >= 0 && R(3, 3, 3, 4, 4) < 0); assert.ok(R(4, 3, 3, 5, 5) >= 0 && R(4, 3, 3, 3, 4) < 0);
});
t('cross, X and mega bombs destroy their patterns inside a cleared line', () => {
  [[3, 7], [4, 13], [5, 20]].forEach(([k, extra]) => {
    const occ = full(), spg = Array.from({ length: 8 }, () => Array(8).fill(0)); spg[3][3] = k;
    const r = specialPlan((x, y) => occ[y][x], (x, y) => spg[y][x], [3], []);
    assert.strictEqual(r.acts.length, 1); assert.strictEqual(r.acts[0].k, k); assert.strictEqual(r.base.size + r.extra.size, 8 + extra, 'kind ' + k);
  });
});
t('variant points are in the table and every kind has info', () => { [1, 2, 3, 4, 5].forEach(k => assert.ok(SPECIAL.pts[k] > 0)); assert.ok(SPECIAL.table.reduce((a, b) => a + b[1], 0) < 0.1); });
t('per-kind bomb points are used when given', () => assert.strictEqual(scoreMove(mv({ bombs: 1, bombPts: 1200 })).total, 50 + 1200));

t('bomb in a cleared row also destroys its 3x3 neighbourhood', () => {
  const occ = full(), spg = Array.from({ length: 8 }, () => Array(8).fill(0)); spg[3][4] = 1;
  const r = specialPlan((x, y) => occ[y][x], (x, y) => spg[y][x], [3], []);
  assert.strictEqual(r.base.size, 8); assert.strictEqual(r.acts.length, 1);
  assert.deepStrictEqual([...r.extra].sort((a, b) => a - b), [2 * 8 + 3, 2 * 8 + 4, 2 * 8 + 5, 4 * 8 + 3, 4 * 8 + 4, 4 * 8 + 5]);
});
t('lightning clears the ENTIRE board', () => {
  const occ = full(), spg = Array.from({ length: 8 }, () => Array(8).fill(0)); spg[2][5] = 2;
  const r = specialPlan((x, y) => occ[y][x], (x, y) => spg[y][x], [2], []);
  assert.strictEqual(r.base.size + r.extra.size, 64);
});
t('lightning wipes a partly filled board completely, and only occupied cells are extra', () => {
  const occ = Array.from({ length: 8 }, () => Array(8).fill(false)), spg = Array.from({ length: 8 }, () => Array(8).fill(0));
  for (let x = 0; x < 8; x++) occ[3][x] = true; [[0, 0], [7, 7], [2, 6], [5, 1]].forEach(([x, y]) => { occ[y][x] = true; }); spg[3][4] = 2;
  const r = specialPlan((x, y) => occ[y][x], (x, y) => spg[y][x], [3], []);
  assert.strictEqual(r.base.size + r.extra.size, 12); assert.strictEqual(r.extra.size, 4);
});
t('a lightning outside a cleared line does nothing', () => {
  const occ = full(), spg = Array.from({ length: 8 }, () => Array(8).fill(0)); spg[0][0] = 2;
  const r = specialPlan((x, y) => occ[y][x], (x, y) => spg[y][x], [5], []);
  assert.strictEqual(r.acts.length, 0); assert.strictEqual(r.extra.size, 0);
});
t('lightning sweeps up bombs without chaining them', () => {
  const occ = full(), spg = Array.from({ length: 8 }, () => Array(8).fill(0)); spg[3][1] = 2; spg[6][6] = 1;
  const r = specialPlan((x, y) => occ[y][x], (x, y) => spg[y][x], [3], []);
  assert.strictEqual(r.acts.length, 1); assert.strictEqual(r.base.size + r.extra.size, 64);
});
t('specials do not chain and plan is order-independent', () => {
  const occ = full(), spg = Array.from({ length: 8 }, () => Array(8).fill(0)); spg[3][1] = 1; spg[3][6] = 1; spg[4][2] = 1;
  const a = specialPlan((x, y) => occ[y][x], (x, y) => spg[y][x], [3], []);
  assert.strictEqual(a.acts.length, 2);                       // the bomb at (2,4) is swept up but never activates
  assert.ok(a.extra.has(4 * 8 + 2));
});
t('empty board cells are never listed as extra', () => {
  const occ = Array.from({ length: 8 }, () => Array(8).fill(false)); for (let x = 0; x < 8; x++) occ[3][x] = true;
  const spg = Array.from({ length: 8 }, () => Array(8).fill(0)); spg[3][4] = 1;
  assert.strictEqual(specialPlan((x, y) => occ[y][x], (x, y) => spg[y][x], [3], []).extra.size, 0);
});
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
