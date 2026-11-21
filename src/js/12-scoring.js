//# 12-scoring.js - Scoring: the pure scoreMove function
/* ---------- scoring: one pure function, so every award is explainable and repeatable ---------- */
const SC = Object.freeze({ CELL: 10, NUM: 10, BOMB_CELL: 10, BOARD: 2000 });
const linePts = n => n <= 0 ? 0 : 50 * n * (n + 1);         // Block Blast style: more lines at once pay disproportionately. 1 = 100, 2 = 300, 3 = 600, 4 = 1000, 5 = 1500, 6 = 2100, ...
const CLEAR_NAME = ['', 'Single', 'Double', 'Triple', 'Quad', 'Penta', 'Hexa'];
/**
 * Score for one placement. in: { cells, rows, cols, combo (streak before this move), numbers (sum of collected
 * number values), board (true when the board ended empty) }. out: { parts: [{label, v}], total, combo }.
 * 10 per block, 100 x n(n+1)/2 for n lines cleared at once (rows + columns together), a combo multiplier on the line points,
 * +2000 for a perfect clear. Same input always gives the same output; nothing here touches game state.
 */
function scoreMove(m) {
  const parts = [{ label: 'Piece placed', v: m.cells * SC.CELL }], lines = m.rows + m.cols;
  let combo = 0;
  if (lines) {
    const base = linePts(lines);
    parts.push({ label: (lines <= 6 ? CLEAR_NAME[lines] : lines + '-line') + ' clear', v: base });
    combo = m.combo + 1;
    if (combo > 1) { const x = comboMult(combo); parts.push({ label: 'Combo x' + combo + ' (' + x.toFixed(1) + 'x)', v: Math.round(base * (x - 1)) }); }
  }
  if (m.bombs) parts.push({ label: m.bombs > 1 ? 'Bomb Blocks x' + m.bombs : 'Bomb Block', v: m.bombPts !== undefined ? m.bombPts : m.bombs * SPECIAL.bombPts });
  if (m.lights) parts.push({ label: m.lights > 1 ? 'Lightning x' + m.lights : 'Lightning Strike', v: m.lights * SPECIAL.lightPts });
  if (m.numbers) parts.push({ label: 'Number bonus', v: m.numbers * SC.NUM });
  if (m.board) parts.push({ label: 'Perfect clear', v: SC.BOARD });
  return { parts, total: parts.reduce((a, p) => a + p.v, 0), combo };
}
/** The PERFECT CLEAR celebration: gold text, two shockwaves and a spray of sparks. Cheap enough for a phone. */
