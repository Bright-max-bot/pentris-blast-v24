import asyncio, json
from playwright.async_api import async_playwright
JS = r"""
window.__rec = {
  boards(n) {   // crowded boards produced by random legal play
    const T = window.__t, out = [];
    let guard = 0;
    while (out.length < n && guard++ < 4000) {
      T.resetBoardState(); T.state = 'play';
      let steps = 0;
      while (steps++ < 80) {
        const f = T.fillRatio();
        if (f >= 0.58 && f <= 0.74) { out.push(T.grid.map(r => r.map(v => v ? 1 : 0))); break; }
        const ms = []; T.tray.forEach((p, i) => { if (!p || p.bomb) return; for (let y = 0; y <= 8 - p.h; y++) for (let x = 0; x <= 8 - p.w; x++) if (T.fitsOn(p, x, y, T.occ)) ms.push([i, x, y]); });
        if (!ms.length) break; const m = ms[Math.random() * ms.length | 0]; T.placePiece(m[0], m[1], m[2]);
      }
    }
    return out;
  },
  measure(boards, setup, deals) {
    const T = window.__t; let n = 0, solv = 0, minMob = 0, clearNow = 0, big = 0, allFit = 0, fillSum = 0, bombs = 0;
    for (const b of boards) {
      for (let k = 0; k < deals; k++) {
        T.resetBoardState(); T.state = 'play';
        for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { T.grid[y][x] = b[y][x] ? '#e8604c' : 0; T.nums[y][x] = 0; } T.syncOccupancy(); if (setup) setup();
        const set = T.dealSet(false, undefined); n++; fillSum += T.fillRatio();
        const ps = set.filter(p => !p.bomb); bombs += set.length - ps.length;
        if (T.isSolvable(set)) solv++;
        let mm = 99, cn = false, bg = 0, af = true;
        ps.forEach(p => { let c = 0; for (let y = 0; y <= 8 - p.h; y++) for (let x = 0; x <= 8 - p.w; x++) if (T.fitsOn(p, x, y, T.occ)) { c++; if (T.simulate(T.occ, p, x, y).cleared > 0) cn = true; } mm = Math.min(mm, c); if (p.cells.length >= 6) bg++; if (!c) af = false; });
        minMob += mm === 99 ? 0 : mm; if (cn) clearNow++; big += bg; if (af) allFit++;
      }
    }
    return { deals: n, solvable: +(solv / n * 100).toFixed(1), everyPieceFits: +(allFit / n * 100).toFixed(1), minMob: +(minMob / n).toFixed(1), clearNow: +(clearNow / n * 100).toFixed(0), bigPerSet: +(big / n).toFixed(2), fill: +(fillSum / n * 100).toFixed(0) };
  }
};
"""
async def load(b, url):
    c = await b.new_context(viewport={'width': 390, 'height': 800}); P = await c.new_page(); P.on('pageerror', lambda e: print('ERR', e))
    await P.goto(url); await P.wait_for_function("!document.getElementById('playBtn').disabled"); await P.evaluate(JS); return P
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        P5 = await load(b, 'http://localhost:8790/t.html'); P4 = await load(b, 'http://localhost:8790/t24.html')
        boards = await P5.evaluate("window.__rec.boards(25)"); print('crowded test boards:', len(boards), '(fill 58-74% of cells)')
        print('dealer                 deals  solvable  every piece fits now  min placements  can clear now  big pieces/set')
        r = await P4.evaluate("([b]) => window.__rec.measure(b, null, 40)", [boards]); print('%-22s %5d %8s%% %17s%% %14s %12s%% %12s' % ('v2.4 (uploaded)', r['deals'], r['solvable'], r['everyPieceFits'], r['minMob'], r['clearNow'], r['bigPerSet']))
        for prof in ('beginner', 'casual', 'intermediate', 'advanced', 'expert'):
            await P5.evaluate("(d) => { window.__t.settings.diff = d; }", prof)
            r = await P5.evaluate("([b]) => window.__rec.measure(b, () => window.__t.resetPace(), 40)", [boards]); print('%-22s %5d %8s%% %17s%% %14s %12s%% %12s' % ('v2.5 ' + prof, r['deals'], r['solvable'], r['everyPieceFits'], r['minMob'], r['clearNow'], r['bigPerSet']))
        # variety: distinct shape families per 100 deals on an empty board at each level
        for prof in ('beginner', 'expert'):
            await P5.evaluate("(d) => { window.__t.settings.diff = d; }", prof)
            v = await P5.evaluate("() => { const T = window.__t; const seen = {}; let sets = new Set(); for (let k = 0; k < 150; k++) { T.resetBoardState(); T.state = 'play'; const s = T.dealSet(false); s.forEach(p => { if (!p.bomb) seen[T.SHAPES[p.sid].fam] = (seen[T.SHAPES[p.sid].fam] || 0) + 1; }); sets.add(s.map(p => p.bomb ? 'B' : p.sid).sort().join()); } return [Object.keys(seen).length, sets.size, Object.values(seen).sort((a, b) => b - a).slice(0, 3)]; }")
            print('variety (150 fresh-board deals, %s): %d of %d shape families used, %d distinct sets, top-3 family counts %s' % (prof, v[0], 14, v[1], v[2]))
        await b.close()
asyncio.run(main())
