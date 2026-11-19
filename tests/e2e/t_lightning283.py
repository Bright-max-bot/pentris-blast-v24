"""Lightning wipe (2.8.3): a Lightning Block that clears wipes the ENTIRE board, with the staged scene and its sounds."""
from playwright.sync_api import sync_playwright
ok = 0; bad = 0
def chk(n, c, d=''):
    global ok, bad
    if c: ok += 1; print('PASS', n, d if not c else '')
    else: bad += 1; print('FAIL', n, d)
SETUP = """(spec)=>{const t=window.__t, X=window.__s2; t.startGame(); t.setSkin('classic'); t.setScore(0); t.setCombo(0);
  t.setGrid(spec.grid); (spec.nums||[]).forEach(([x,y,v])=>{t.nums[y][x]=v;}); const one=t.SHAPES.findIndex(s=>s.cells.length===1); t.setTray([one,one,one,]);
  const p=t.tray[0]; p.spI=0; p.spK=2; X.spawn.n=0;
  window.__calls={mega:0,chime:0,thunder:0,charge:0}; const s=X.sfx;
  ['megaStrike','wipeChime','thunder','charge'].forEach(k=>{ const o=s[k]; if(!o.__w){ s[k]=function(){ window.__calls[{megaStrike:'mega',wipeChime:'chime',thunder:'thunder',charge:'charge'}[k]]++; return o.apply(this,arguments); }; s[k].__w=1; s[k].__o=o; } else {} });
  t.setScore(0); return t.grid.flat().filter(Boolean).length}"""
CROWD = ['#.##.#.#', '##.#.##.', '.#.##.#.', '#.#.#.##', '.##.##.#', '#.#.#.#.', '.#.##.##', '####.###']
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 390, 'height': 800}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled")
    pg.evaluate("window.__t.settings.fx=1")
    n0 = pg.evaluate(SETUP, {'grid': CROWD, 'nums': [[0, 0, 3], [6, 6, 8], [2, 3, 5]]})
    chk('setup: crowded board', n0 >= 40, n0)
    gp = pg.evaluate("()=>{const t=window.__t; const p=t.tray[0]; return window.__t.state}")
    pg.evaluate("window.__t.placePiece(0,4,7)")
    pg.wait_for_timeout(60)
    r = pg.evaluate("""()=>{const X=window.__s2, t=window.__t, cl=X.getClears(); return {n:cl.length, sc:t.score, grid:t.grid.flat().filter(Boolean).length, sp:X.getSp().flat().filter(Boolean).length,
        parts:(t.bd.parts||[]).map(q=>q.label), on:X.cine.on, blk:X.cine.block, links:X.cine.links.length, mode:X.cine.mode, sweeps:t.G.sweeps}}""")
    chk('every block was removed from the grid straight away', r['grid'] == 0 and r['sp'] == 0, r)
    chk('every block gets its own destroy animation', r['n'] == n0 + 1, (r['n'], n0 + 1))
    chk('scene is running and input blocked', r['on'] and r['blk'] and r['mode'] == 'full', r)
    chk('electric web covers the board (links > 10)', 10 < r['links'] <= 56, r['links'])
    labels = r['parts']
    chk('score parts: piece + single clear + Lightning + number bonus, no Perfect clear', 'Perfect clear' not in labels and any('Lightning' in l for l in labels) and 'Number bonus' in labels, labels)
    chk('score = 10 + 100 + 1000 + 160 (numbers 3+8+5 = 16 x 10)', r['sc'] == 1270, r['sc'])
    chk('Perfect Clear statistic not incremented by a wipe', r['sweeps'] == 0, r['sweeps'])
    order = pg.evaluate("""()=>{const X=window.__s2, cl=X.getClears().slice(); const src=cl.find(c=>c.color==='sl')||cl[0]; const d=c=>Math.hypot(c.x-src.x,c.y-src.y);
        const s=cl.slice().sort((a,b)=>d(a)-d(b)); let mono=true; for(let i=1;i<s.length;i++) if(s[i].t0 < s[i-1].t0 - 0.001) mono=false; const ts=cl.map(c=>c.t0); return {mono, spread: Math.max(...ts)-Math.min(...ts), src:[src.x,src.y]}}""")
    chk('destroy order follows distance from the Lightning Block (outward wave)', order['mono'], order)
    chk('wave takes a visible time to cross the board (200-700 ms)', 200 < order['spread'] < 700, order['spread'])
    pg.wait_for_timeout(1500)
    r = pg.evaluate("""()=>({bolts:window.__s2.cine.bolts.length, calls:window.__calls, flashes:window.__s2.flashes.length})""")
    chk('strike produced cross bolts, branches and sky bolts (>= 12)', r['bolts'] >= 12, r['bolts'])
    chk('new thunder played once; old thunder not used; charge once', r['calls']['mega'] == 1 and r['calls']['thunder'] == 0 and r['calls']['charge'] == 1, r['calls'])
    pg.wait_for_timeout(1600)
    r = pg.evaluate("""()=>({on:window.__s2.cine.on, blk:window.__s2.cine.block, calls:window.__calls, st:window.__t.state, sc:window.__t.score, tf:document.getElementById('board').style.transform,
        grid:window.__t.grid.flat().filter(Boolean).length})""")
    chk('scene ends, input restored, zoom reset', not r['on'] and not r['blk'] and r['tf'] == '', r)
    chk('wipe chime played once at the end', r['calls']['chime'] == 1, r['calls'])
    chk('score counted exactly once and board still empty', r['sc'] == 1270 and r['grid'] == 0, r)
    chk('game continues: next piece can be placed', pg.evaluate("()=>{const t=window.__t; const before=t.score; t.placePiece(1,0,0); return t.score-before}") == 10)
    # lite mode: effects off
    pg.evaluate("window.__t.settings.fx=0")
    pg.evaluate(SETUP, {'grid': CROWD}); pg.evaluate("window.__t.placePiece(0,4,7)"); pg.wait_for_timeout(60)
    r = pg.evaluate("({mode:window.__s2.cine.mode, g:window.__t.grid.flat().filter(Boolean).length, links:window.__s2.cine.links.length})")
    chk('effects off: lite scene, board still fully wiped, fewer links', r['mode'] == 'lite' and r['g'] == 0 and r['links'] <= 18, r)
    pg.wait_for_timeout(1600)
    chk('effects off: scene over within 1.6 s', not pg.evaluate("window.__s2.cine.on"))
    # a bomb elsewhere on the board is swept up, never exploding
    pg.evaluate("window.__t.settings.fx=1")
    pg.evaluate(SETUP, {'grid': CROWD}); pg.evaluate("window.__s2.getSp()[1][1]=1"); pg.evaluate("window.__t.placePiece(0,4,7)"); pg.wait_for_timeout(60)
    r = pg.evaluate("({sp:window.__s2.getSp().flat().filter(Boolean).length, g:window.__t.grid.flat().filter(Boolean).length, parts:(window.__t.bd.parts||[]).map(q=>q.label)})")
    chk('bomb on the board is destroyed without exploding (no Bomb points)', r['sp'] == 0 and r['g'] == 0 and not any('Bomb' in l for l in r['parts']), r)
    pg.wait_for_timeout(2900)
    chk('no page errors', not errs, errs)
    b.close()
print('FAILURES', bad)
