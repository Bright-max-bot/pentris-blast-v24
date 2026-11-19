//# 12-scoring.js - Scoring: the pure scoreMove function
/* ---------- scoring: one pure function, so every award is explainable and repeatable ---------- */
const SC = Object.freeze({ CELL: 10, NUM: 10, BOMB_CELL: 10, BOARD: 1500 });
const LINE_PTS = [0, 100, 300, 500, 800];                       // 1, 2, 3 and 4 lines cleared by one piece (rows + columns together)
const linePts = n => n <= 0 ? 0 : n < LINE_PTS.length ? LINE_PTS[n] : 800 + 200 * (n - 4);   // 5 lines = 1000, 6 = 1200, ...
const CLEAR_NAME = ['', 'Single', 'Double', 'Triple', 'Quad', 'Penta', 'Hexa'];
/**
 * Score for one placement. in: { cells, rows, cols, combo (streak before this move), numbers (sum of collected
 * number values), board (true when the board ended empty) }. out: { parts: [{label, v}], total, combo }.
 * 10 per block, 100/300/500/800 for 1-4 lines (+200 per extra line), a combo multiplier on the line points,
 * +1000 for a perfect clear. Same input always gives the same output; nothing here touches game state.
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
  if (m.bombs) parts.push({ label: m.bombLabel || (m.bombs > 1 ? 'Bomb Blocks x' + m.bombs : 'Bomb Block'), v: Number.isFinite(m.bombPoints) ? m.bombPoints : m.bombs * SPECIAL.bombPts });
  if (m.lights) parts.push({ label: m.lights > 1 ? 'Lightning x' + m.lights : 'Lightning Strike', v: m.lights * SPECIAL.lightPts });
  if (m.numbers) parts.push({ label: 'Number bonus', v: m.numbers * SC.NUM });
  if (m.board) parts.push({ label: 'Perfect clear', v: SC.BOARD });
  return { parts, total: parts.reduce((a, p) => a + p.v, 0), combo };
}
/** The PERFECT CLEAR celebration: gold text, two shockwaves and a spray of sparks. Cheap enough for a phone. */
