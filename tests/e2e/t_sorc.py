import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs=[]
        c = await b.new_context(viewport={'width':390,'height':800}); P = await c.new_page(); P.on('pageerror', lambda e: errs.append(str(e)))
        await P.goto('http://localhost:8790/t.html'); await P.wait_for_function("!document.getElementById('playBtn').disabled")
        await P.evaluate("window.__t.startGame()")
        # unlock via challenge
        r = await P.evaluate("()=>{const t=window.__t; t.G.sweeps=3; t.setCombo(1); t.checkUnlocks(); return !!t.prog.unlocked.sorcerer}"); print('unlocks after 3 sweeps:', r)
        r = await P.evaluate("()=>{const t=window.__t; t.G.sweeps=3; t.G.bombs=1; t.prog.unlocked.sorcerer=false; delete t.prog.chal.d2; t.checkUnlocks(); return !!t.prog.unlocked.sorcerer}"); print('locked when a bomb was used (expect False):', r)
        await P.evaluate("window.__t.setSkin('sorcerer')")
        for i,(rows,tray) in enumerate([(['........']*6+['#.######','#.######'], None),(['.#######']*4+['........']*4, None)]):
            pass
        # clear 2 lines with the skin and inspect particles
        await P.evaluate("""()=>{const t=window.__t; t.startGame(); t.setSkin('sorcerer'); t.setGrid(['........','........','........','........','........','........','######..','######..']);
          const d=t.SHAPES.findIndex(s=>s.cells.length===4&&Math.max(...s.cells.map(c=>c[0]))===1&&Math.max(...s.cells.map(c=>c[1]))===1); t.setTray([d,d,d]); t.setScore(0); t.setCombo(0); t.placePiece(0,6,6);}""")
        await P.wait_for_timeout(180)
        k = await P.evaluate("(()=>{const m={};window.__t.particles.forEach(p=>m[p.k]=(m[p.k]||0)+1);return m})()"); print('particles after double clear:', k)
        await P.screenshot(path='sorc_clear.png')
        await P.wait_for_timeout(400); await P.screenshot(path='sorc_clear2.png')
        # perfect clear text
        print('score:', await P.evaluate("window.__t.score"), '| expected 40 + 300 + 1000 =', 1340)
        # skin tile preview
        await P.evaluate("window.__t.showMenu()"); await P.click('#mSkinBtn'); await P.wait_for_timeout(500)
        await P.evaluate("document.querySelector('.modal.open .panel, .modal.open').scrollTop=1e5"); await P.wait_for_timeout(200); await P.screenshot(path='sorc_skins.png')
        # perf: 6x throttle cpu clear
        print('errors', errs); await b.close()
asyncio.run(main())
