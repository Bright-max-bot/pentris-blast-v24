window.__bot = (function () {
  const T = window.__t;
  let seed = 12345; const R = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const N = 8;
  function moves(tray) {
    const out = [];
    tray.forEach((p, i) => { if (!p || p.bomb) return; for (let y = 0; y <= N - p.h; y++) for (let x = 0; x <= N - p.w; x++) if (T.fitsOn(p, x, y, T.occ)) out.push({ i, x, y, p }); });
    return out;
  }
  function bombSpot() { let best = -1, bx = 4, by = 4; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const gx = x + dx, gy = y + dy; if (gx >= 0 && gy >= 0 && gx < N && gy < N && T.grid[gy][gx]) n++; } if (n > best) { best = n; bx = x; by = y; } } return [bx, by]; }
  function choose(kind, tray) {
    const ms = moves(tray);
    if (!ms.length) return null;
    if (kind === 'novice') return ms[R() * ms.length | 0];
    let best = null, bc = Infinity;
    const noise = kind === 'casual' ? 0.45 : 0.02;
    if (R() < noise) return ms[R() * ms.length | 0];
    for (const m of ms) { const sim = T.simulate(T.occ, m.p, m.x, m.y); const c = T.boardCost(sim.masks) - sim.cleared * (kind === 'strong' ? 9 : 5) + R() * 0.01; if (c < bc) { bc = c; best = m; } }
    return best;
  }
  function canClear(tray) { return tray.some(p => { if (!p || p.bomb) return false; for (let y = 0; y <= N - p.h; y++) for (let x = 0; x <= N - p.w; x++) if (T.fitsOn(p, x, y, T.occ) && T.simulate(T.occ, p, x, y).cleared > 0) return true; return false; }); }
  function playGame(kind, cap) {
    T.resetBoardState(); T.state = 'play';
    let moves_ = 0, deals = 0, minMobSum = 0, clearDeals = 0, clearEligible = 0, fillSum = 0, lastTray = null, tight = 0;
    while (moves_ < cap) {
      const tray = T.tray;
      if (tray !== lastTray && tray.every(Boolean)) {                       // a fresh deal
        lastTray = tray; deals++; const fill = T.fillRatio(); fillSum += fill;
        let mm = 99; tray.forEach(p => { if (p && !p.bomb) { let n = 0; for (let y = 0; y <= N - p.h; y++) for (let x = 0; x <= N - p.w; x++) if (T.fitsOn(p, x, y, T.occ)) n++; mm = Math.min(mm, n); } });
        minMobSum += mm === 99 ? 0 : mm; if (mm <= 2) tight++;
        if (fill > 0.3) { clearEligible++; if (canClear(tray)) clearDeals++; }
      }
      let m = choose(kind, tray);
      if (!m) {
        const bi = tray.findIndex(p => p && p.bomb);
        if (bi >= 0) { const [bx, by] = bombSpot(); T.placePiece(bi, bx, by); moves_++; continue; }
        break;
      }
      T.placePiece(m.i, m.x, m.y); moves_++;
      if (T.fillRatio() > 0.78) { const bi = T.tray.findIndex(p => p && p.bomb); if (bi >= 0) { const [bx, by] = bombSpot(); T.placePiece(bi, bx, by); moves_++; } }
    }
    return { moves: moves_, score: T.score, deals, minMob: deals ? minMobSum / deals : 0, clearRate: clearEligible ? clearDeals / clearEligible : null, fill: deals ? fillSum / deals : 0, tight: deals ? tight / deals : 0, capped: moves_ >= cap };
  }
  function run(kind, games, cap, after) {
    const rs = []; const t0 = performance.now();
    for (let g = 0; g < games; g++) { rs.push(playGame(kind, cap)); if (after) after(); }
    const avg = f => rs.reduce((a, r) => a + f(r), 0) / rs.length, mv = rs.map(r => r.moves).sort((a, b) => a - b);
    const cr = rs.filter(r => r.clearRate !== null);
    return { games, moves: +avg(r => r.moves).toFixed(1), median: mv[mv.length >> 1], score: Math.round(avg(r => r.score)), early30: +(rs.filter(r => r.moves < 30).length / games * 100).toFixed(0), reachedCap: +(rs.filter(r => r.capped).length / games * 100).toFixed(0), minMob: +avg(r => r.minMob).toFixed(1), tight: +(avg(r => r.tight) * 100).toFixed(0), clearOpp: cr.length ? +(cr.reduce((a, r) => a + r.clearRate, 0) / cr.length * 100).toFixed(0) : null, fill: +(avg(r => r.fill) * 100).toFixed(0), ms: Math.round(performance.now() - t0) };
  }
  return { run, playGame };
})();
