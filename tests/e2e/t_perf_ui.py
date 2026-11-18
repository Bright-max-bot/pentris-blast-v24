import asyncio, json
from playwright.async_api import async_playwright
exec(open('rec_lib.py').read().split("async def main")[0])
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        c = await b.new_context(viewport={'width': 390, 'height': 800}, device_scale_factor=2, has_touch=True); P = await c.new_page(); errs = []; P.on('pageerror', lambda e: errs.append(str(e)))
        await P.goto('http://localhost:8790/t.html'); await P.wait_for_function("!document.getElementById('playBtn').disabled"); await P.evaluate(JS)
        boards = await P.evaluate("window.__rec.boards(20)")
        cdp = await c.new_cdp_session(P); await cdp.send('Emulation.setCPUThrottlingRate', {'rate': 6})
        for prof in ('beginner', 'expert'):
            await P.evaluate("(d) => { window.__t.settings.diff = d; }", prof)
            r = await P.evaluate("""([b]) => { const T = window.__t; const ts = []; for (const bd of b) for (let k = 0; k < 10; k++) { T.resetBoardState(); T.state = 'play'; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { T.grid[y][x] = bd[y][x] ? '#e8604c' : 0; } T.syncOccupancy(); T.resetPace(); const t0 = performance.now(); T.dealSet(false); ts.push(performance.now() - t0); }
              ts.sort((a, b) => a - b); return { avg: ts.reduce((a, b) => a + b, 0) / ts.length, p95: ts[Math.floor(ts.length * 0.95)], max: ts[ts.length - 1] }; }""", [boards])
            print('CPU 6x slower (approximates a low-end phone), %-8s crowded boards: deal avg %.1f ms | p95 %.1f ms | worst %.1f ms' % (prof, r['avg'], r['p95'], r['max']))
        await cdp.send('Emulation.setCPUThrottlingRate', {'rate': 1})
        # ---- screenshots
        await P.evaluate("window.__t.settings.diff = 'auto'; window.__t.startGame()")
        await P.evaluate("(a) => { const t = window.__t; t.setGrid(['#.......','#.......','#.......','........','........','........','#######.','#######.']); t.setTray([a[0], a[1], a[0]]); t.setScore(120); t.setCombo(1); }", [await P.evaluate("window.__t.SHAPES.findIndex(s => s.n === 1)"), await P.evaluate("window.__t.SHAPES.findIndex(s => s.n === 2 && s.cells.every(c => c[0] === 0))")])
        await P.evaluate("window.__t.placePiece(0, 7, 6)"); await P.wait_for_timeout(450); await P.screenshot(path='ui_breakdown.png')
        await P.wait_for_timeout(2300)
        await P.evaluate("window.__t.gameOver()"); await P.wait_for_timeout(1500); await P.screenshot(path='ui_over.png')
        await P.reload(); await P.wait_for_function("!document.getElementById('playBtn').disabled"); await P.wait_for_timeout(500); await P.screenshot(path='ui_menu.png')
        await P.evaluate("document.getElementById('mSetBtn').click()"); await P.wait_for_timeout(400); await P.evaluate("document.querySelector('#settings .panel').scrollTop = 0"); await P.screenshot(path='ui_settings.png')
        print('errors:', errs); await b.close()
asyncio.run(main())
