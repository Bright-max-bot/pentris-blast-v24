import asyncio, json
from playwright.async_api import async_playwright
URL = 'http://localhost:8790/t.html'
res, errs = [], []
def ok(n, c, x=''): res.append(('PASS ' if c else 'FAIL ') + n + ((' :: ' + str(x)) if x != '' else ''))
PLACE = """(n) => { const t = window.__t; let done = 0; t.tray.forEach(p => { if (p) { p.spK = 0; p.spI = -1; } });   // random deals can carry a special; this test is about ordinary scoring
 for (let k = 0; k < n; k++) { const i = t.tray.findIndex(p => p && !p.bomb); if (i < 0) break; const p = t.tray[i]; let ok = false;
  for (let y = 0; y <= 8 - p.h && !ok; y++) for (let x = 0; x <= 8 - p.w && !ok; x++) if (t.fits(p, x, y)) { t.placePiece(i, x, y); ok = true; done++; } if (!ok) break; } return done; }"""
async def boot(c):
    P = await c.new_page(); P.on('pageerror', lambda e: errs.append(str(e))); await P.goto(URL); await P.wait_for_function("!document.getElementById('playBtn').disabled"); return P
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        # ---- migration of an older (v2.4-style, schema 3, no skill/difficulty) save
        c = await b.new_context(viewport={'width': 390, 'height': 800})
        await c.add_init_script("if (!localStorage.getItem('pentrisBlastSave')) localStorage.setItem('pentrisBlastSave', JSON.stringify({schema:3,rev:4,epoch:0,updated:5,device:'old',stats:{games:5,lines:40,bestScore:1500},hist:[900,1200,1500],unlocked:{classic:true},settings:{name:'Zed',sound:true},best:1500,xp:200,chal:{},cbest:{},skin:'classic'}))")
        P = await boot(c)
        r = await P.evaluate("JSON.stringify({skill: window.__t.prog.skill, diff: window.__t.settings.diff, detail: window.__t.settings.detail, name: window.__t.settings.name, best: window.__t.best, games: window.__t.prog.stats.games})")
        r = json.loads(r); ok('v2.4-style save migrates: progress kept, new fields defaulted', r['name'] == 'Zed' and r['best'] == 1500 and r['games'] == 5 and r['diff'] == 'auto' and r['detail'] is True, r)
        ok('rating estimated from past scores (gentle), within [0.06, 0.45]', 0.3 < r['skill']['r'] < 0.45, r['skill'])
        await c.close()
        # ---- new player: starts at Beginner, forgiving first games
        c = await b.new_context(viewport={'width': 390, 'height': 800}); P = await boot(c)
        r = json.loads(await P.evaluate("JSON.stringify({r: window.__t.prog.skill.r, bounds: window.__t.levelBounds(), name: window.__t.diffName()})"))
        ok('new player starts at Beginner (auto), first games capped at a gentle level', r['r'] <= 0.1 and r['bounds'][1] <= 0.2 and r['name'].startswith('Beginner'), r)
        # ---- session restore
        await P.evaluate("window.__t.startGame()"); n = await P.evaluate(PLACE, 7)
        snap = json.loads(await P.evaluate("JSON.stringify({score: window.__t.score, grid: window.__t.grid, tray: window.__t.tray.map(p => p && p.cells.length + ':' + p.color), combo: window.__t.combo, pace: window.__t.pace, games: window.__t.prog.stats.games})"))
        await P.evaluate("window.__t.Store.flush()"); await P.wait_for_timeout(600)
        await P.reload(); await P.wait_for_function("!document.getElementById('playBtn').disabled")
        snap2 = json.loads(await P.evaluate("JSON.stringify({score: window.__t.score, grid: window.__t.grid, tray: window.__t.tray && window.__t.tray.map(p => p && p.cells.length + ':' + p.color), combo: window.__t.combo, pace: window.__t.pace, games: window.__t.prog.stats.games, state: window.__t.state})"))
        ok('reload restores the running game (score, board, tray, combo)', snap['score'] == snap2['score'] and snap['grid'] == snap2['grid'] and snap['tray'] == snap2['tray'] and snap['combo'] == snap2['combo'], (snap['score'], snap2['score']))
        ok('dealer state restored and the game resumes in play', abs(snap['pace']['D'] - snap2['pace']['D']) < 1e-9 and abs(snap['pace']['assist'] - snap2['pace']['assist']) < 1e-9 and snap2['state'] == 'play', (snap['pace'], snap2['pace'], snap2['state']))
        ok('restoring does not count a game or award anything', snap2['games'] == snap['games'], snap2['games'])
        # keep playing from the restored state: next move scores normally, no double award
        await P.evaluate("window.__t.state = 'play'"); s0 = await P.evaluate("window.__t.score"); await P.evaluate(PLACE, 1); s1 = await P.evaluate("window.__t.score")
        ok('first move after restore adds a normal amount (no replayed rewards)', 0 < s1 - s0 < 400, s1 - s0)
        # finish game once, reload twice, stats counted once
        g0 = await P.evaluate("window.__t.prog.stats.games"); sc = await P.evaluate("window.__t.score")
        await P.evaluate("window.__t.gameOver()"); await P.wait_for_timeout(300); await P.evaluate("window.__t.Store.flush()"); await P.wait_for_timeout(600)
        g1 = await P.evaluate("window.__t.prog.stats.games"); r1 = await P.evaluate("window.__t.prog.skill.r")
        await P.reload(); await P.wait_for_function("!document.getElementById('playBtn').disabled")
        await P.reload(); await P.wait_for_function("!document.getElementById('playBtn').disabled")
        r = json.loads(await P.evaluate("JSON.stringify({games: window.__t.prog.stats.games, best: window.__t.best, bestScore: window.__t.prog.stats.bestScore, rating: window.__t.prog.skill.r, label: document.getElementById('playLabel').textContent, hist: window.__t.prog.hist})"))
        ok('game over counted exactly once, survives two reloads', g1 == g0 + 1 and r['games'] == g1, (g0, g1, r['games']))
        ok('high score and statistics persisted', r['best'] >= sc and r['bestScore'] >= sc, r)
        ok('finished game is not offered for restore, rating persisted', r['label'] == 'Play' and abs(r['rating'] - r1) < 1e-9, (r['label'], r['rating'], r1))
        # difficulty and effects are hidden settings forced to Auto / High
        await P.evaluate("window.__t.settings.diff = 'expert'; window.__t.settings.fx = 0; window.__t.Store.touch(true)"); await P.wait_for_timeout(300); await P.evaluate("window.__t.Store.flush()"); await P.wait_for_timeout(500)
        await P.reload(); await P.wait_for_function("!document.getElementById('playBtn').disabled")
        r = json.loads(await P.evaluate("JSON.stringify({fx: window.__t.settings.fx, d: window.__t.settings.diff, b: window.__t.levelBounds(), n: window.__t.diffName()})"))
        ok('hidden Difficulty stays Auto and Effects stay High even if an old save says otherwise', r['d'] == 'auto' and r['fx'] == 2, r)
        # versus keeps its own record: best score untouched by versus play
        r = json.loads(await P.evaluate("""(() => { const t = window.__t; const before = [t.best, t.prog.stats.bestScore]; t.mp.match = true; t.resetBoardState(); t.state = 'play';
           for (let k = 0; k < 9; k++) { const i = t.tray.findIndex(p => p && !p.bomb); if (i < 0) break; const p = t.tray[i]; let d = false; for (let y = 0; y <= 8 - p.h && !d; y++) for (let x = 0; x <= 8 - p.w && !d; x++) if (t.fits(p, x, y)) { t.placePiece(i, x, y); d = true; } }
           const out = JSON.stringify({before, after: [t.best, t.prog.stats.bestScore], score: t.score, bounds: t.levelBounds()}); t.mp.match = false; return out; })()"""))
        ok('versus play does not touch solo best score; versus uses a fixed neutral difficulty', r['before'] == r['after'] and r['bounds'] == [0.35, 0.35], r)
        ok('no script errors', not errs, errs)
        print('\n'.join(res)); print('FAILED' if any(x.startswith('FAIL') for x in res) else 'ALL PASSED')
        await b.close()
asyncio.run(main())
