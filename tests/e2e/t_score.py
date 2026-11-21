import asyncio, json
from playwright.async_api import async_playwright
URL = 'http://localhost:8790/t.html'
errs = []
res = []
def ok(name, cond, extra=''):
    res.append(('PASS ' if cond else 'FAIL ') + name + ((' :: ' + str(extra)) if extra != '' else ''))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        c = await b.new_context(viewport={'width': 390, 'height': 800}, device_scale_factor=1)
        P = await c.new_page(); P.on('pageerror', lambda e: errs.append(str(e))); P.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
        await P.goto(URL); await P.wait_for_function("!document.getElementById('playBtn').disabled")
        ok('page loads, no script errors', not errs, errs)
        # ---- pure scoring function
        S = lambda m: P.evaluate("(m) => window.__t.scoreMove(m)", m)
        r = await S(dict(cells=4, rows=0, cols=0, combo=0, numbers=0, board=False)); ok('plain placement = cells', r['total'] == 40 and r['combo'] == 0, r)
        r = await S(dict(cells=5, rows=1, cols=0, combo=0, numbers=0, board=False)); ok('1 row: 50 + 100 = 150, combo 1', r['total'] == 150 and r['combo'] == 1, r)
        r = await S(dict(cells=5, rows=1, cols=1, combo=0, numbers=0, board=False)); ok('row + column = double: 50 + 300 = 350', r['total'] == 350, r)
        r = await S(dict(cells=4, rows=3, cols=0, combo=0, numbers=0, board=False)); ok('triple: 40 + 600 = 640', r['total'] == 640, r)
        r = await S(dict(cells=4, rows=2, cols=2, combo=0, numbers=0, board=False)); ok('quad (2 rows + 2 cols): 40 + 1000 = 1040', r['total'] == 1040, r)
        r = await S(dict(cells=5, rows=1, cols=0, combo=1, numbers=0, board=False)); ok('combo 2 (1.5x of 100): 50 + 100 + 50 = 200', r['total'] == 200 and r['combo'] == 2, r)
        r = await S(dict(cells=5, rows=1, cols=0, combo=3, numbers=0, board=False)); ok('combo 4 (2.5x of 100): 50 + 100 + 150 = 300', r['total'] == 300, r)
        r = await S(dict(cells=5, rows=1, cols=0, combo=20, numbers=0, board=False)); ok('combo capped at x4: 50 + 100 + 300 = 450', r['total'] == 450, r)
        r = await S(dict(cells=1, rows=0, cols=0, combo=5, numbers=0, board=False)); ok('non-clearing move resets combo to 0', r['combo'] == 0 and r['total'] == 10, r)
        r = await S(dict(cells=1, rows=1, cols=0, combo=0, numbers=7, board=True)); ok('numbers x10 and perfect clear +2000: 10 + 100 + 70 + 2000 = 2180', r['total'] == 2180, r)
        same = await P.evaluate("() => { const a = JSON.stringify(window.__t.scoreMove({cells:6,rows:2,cols:1,combo:2,numbers:3,board:false})); let ok = true; for (let i=0;i<50;i++) if (JSON.stringify(window.__t.scoreMove({cells:6,rows:2,cols:1,combo:2,numbers:3,board:false})) !== a) ok=false; return ok; }")
        ok('deterministic (50 identical calls)', same)
        # ---- end to end through placePiece
        await P.evaluate("window.__t.startGame()")
        # row 7 filled except x=0..1; place a domino to complete it
        rows = ['#.......'] + ['........'] * 6 + ['..######']
        await P.evaluate("(rows) => { const t = window.__t; t.setGrid(rows); t.setTray(['__'].map(() => null)); }", rows)
        dom = await P.evaluate("window.__t.SHAPES.findIndex(s => s.n === 2 && s.cells.every(c => c[1] === 0))")
        await P.evaluate("(d) => { const t = window.__t; t.setTray([d, d, d]); t.setScore(0); t.setCombo(0); }", dom)
        s0 = await P.evaluate("window.__t.score")
        await P.evaluate("window.__t.placePiece(0, 0, 7)")
        bd = await P.evaluate("window.__t.bd"); sc = await P.evaluate("window.__t.score"); cb = await P.evaluate("window.__t.combo")
        ok('placePiece: domino completing a row scores 20 + 100 = 120, combo 1', sc - s0 == 120 and cb == 1, (sc - s0, cb))
        ok('breakdown card lists the parts and its total equals the score awarded', bd and sum(p['v'] for p in bd['parts']) == bd['total'] == 120 and [p['label'] for p in bd['parts']] == ['Piece placed', 'Single clear'], bd)
        # plain move resets combo, awards cells
        await P.evaluate("window.__t.placePiece(1, 0, 0)"); sc2 = await P.evaluate("window.__t.score"); cb2 = await P.evaluate("window.__t.combo")
        ok('plain move: +20, streak kept by the 3-move grace (reset after the grace runs out)', sc2 - sc == 20 and cb2 == 1, (sc2 - sc, cb2)); await P.evaluate("window.__t.G.missed = 2")
        # row + column in one move: row 7 and column 7 each missing one cell (7,7 shared) -> use a dot
        rows2 = ['#......#'] + ['.......#'] * 6 + ['#######.']
        dot = await P.evaluate("window.__t.SHAPES.findIndex(s => s.n === 1)")
        await P.evaluate("(a) => { const t = window.__t; t.setGrid(a[0]); t.setTray([a[1], a[1], a[1]]); t.setScore(0); t.setCombo(0); }", [rows2, dot])
        # column 7 has rows 0..6 filled + needs (7,7); row 7 has cols 0..6 filled + needs (7,7)
        await P.evaluate("window.__t.placePiece(0, 7, 7)")
        bd = await P.evaluate("window.__t.bd"); sc = await P.evaluate("window.__t.score")
        ok('dot completing a row and a column counts as one double: 10 + 300 = 310, scored once', sc == 310 and [p['label'] for p in bd['parts']] == ['Piece placed', 'Double clear'], (sc, [ (p['label'], p['v']) for p in bd['parts']]))
        # combo chain: two clears in a row then third clears with combo 3 (2.0x)
        rows3 = ['.......#'] * 0 + ['#######.'] * 8   # every row needs column 7 -> one dot clears column 7 (8 rows? clears all rows too)
        # simpler chain via direct state: row 7 gap, then place dots into three prepared gaps
        await P.evaluate("(a) => { const t = window.__t; t.setGrid(['#.......','........','........','........','........','........','#######.','#######.']); t.setTray([a, a, a]); t.setScore(0); t.setCombo(0); }", dot)
        await P.evaluate("window.__t.placePiece(0, 7, 6)")
        c1 = await P.evaluate("[window.__t.score, window.__t.combo]")
        await P.evaluate("window.__t.placePiece(1, 7, 7)")
        c2 = await P.evaluate("[window.__t.score, window.__t.combo]")
        ok('chained clears: 1st = 110 (combo 1), 2nd = 10 + 100 + 50 = 160 (combo 2)', c1 == [110, 1] and c2 == [270, 2], (c1, c2))
        # board cleared bonus
        await P.evaluate("(a) => { const t = window.__t; t.setGrid(['........','........','........','........','........','........','........','#######.']); t.setTray([a, a, a]); t.setScore(0); t.setCombo(0); }", dot)
        await P.evaluate("window.__t.placePiece(0, 7, 7)")
        sc = await P.evaluate("window.__t.score"); bd = await P.evaluate("window.__t.bd")
        ok('emptying the board adds +2000 perfect clear', sc == 10 + 100 + 2000 and bd['parts'][-1]['label'] == 'Perfect clear', (sc, bd['parts']))
        # numbers: a numbered cell in the cleared row pays value x 10 once
        await P.evaluate("(a) => { const t = window.__t; t.setGrid(['........','........','........','........','........','........','........','#######.']); t.nums[7][3] = 4; t.setTray([a, a, a]); t.setScore(0); t.setCombo(0); }", dot)
        await P.evaluate("window.__t.placePiece(0, 7, 7)")
        sc = await P.evaluate("window.__t.score")
        ok('number bonus: 10 + 100 + 40 + 2000 (board empty) = 2150', sc == 2150, sc)

        S2 = lambda m: P.evaluate("(m) => window.__t.scoreMove(m)", m)
        r = await S2(dict(cells=5, rows=3, cols=2, combo=0, numbers=0, board=False)); ok('5 lines: 50 + 1500', r['total'] == 1550, r)
        r = await S2(dict(cells=5, rows=4, cols=2, combo=0, numbers=0, board=False)); ok('6 lines: 50 + 2100', r['total'] == 2150, r)
        r = await S2(dict(cells=1, rows=1, cols=0, combo=1, numbers=0, board=True)); ok('perfect clear is not multiplied by combo', r['total'] == 10 + 100 + 50 + 2000, r)
        # bomb: 10 per destroyed cell, no double count, perfect clear when it empties the board
        await P.evaluate("(a) => { const t = window.__t; t.startGame(); t.setGrid(['........','........','........','........','........','........','......##','......##']); t.setTray([null,null,null]); t.setScore(0); t.setCombo(0); }", 0)
        await P.evaluate("() => { const t = window.__t; t.tray[0] = t.makeBomb(); }")
        await P.evaluate("window.__t.placePiece(0, 6, 6)")
        sc = await P.evaluate("window.__t.score"); bd = await P.evaluate("window.__t.bd")
        ok('bomb on 4 cells emptying the board: 40 + 2000', sc == 2040 and [p['label'] for p in bd['parts']][-1] == 'Perfect clear', (sc, bd))
        # best score kept separate in versus
        ok('no JS errors during scoring tests', not errs, errs)
        print('\n'.join(res)); print('FAILED' if any(r.startswith('FAIL') for r in res) else 'ALL PASSED')
        await b.close()
asyncio.run(main())
