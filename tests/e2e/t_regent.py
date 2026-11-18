import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); c = await b.new_context(viewport={'width':390,'height':800}, device_scale_factor=2); P = await c.new_page(); errs=[]
        P.on('pageerror', lambda e: errs.append(str(e)))
        await P.goto('http://localhost:8790/t.html'); await P.wait_for_function("!document.getElementById('playBtn').disabled")
        r = await P.evaluate("""(()=>{const T=window.__t;T.startGame();T.setSkin('regent');
          T.setGrid(['########','#.######','########','########','..######','########','########','########'].map(r=>r));return [T.SKINS.length, T.CHALLENGES.find(c=>c.id==='d1').reward, T.curFx().rar]})()""")
        print('skins, reward, rarity', r)
        await P.wait_for_timeout(300)
        await P.evaluate("""(()=>{const T=window.__t;T.setTray([0,1,2]);})()""")
        await P.evaluate("document.querySelector('canvas') && 0")
        # trigger clear burst via full-row placement: simulate by calling placePiece on a clearing spot
        await P.evaluate("""(()=>{const T=window.__t;T.setGrid(['########','########','########','########','########','########','########','.#######']);T.setTray([0,null,null]);})()""")
        await P.wait_for_timeout(200)
        await P.screenshot(path='regent_board.png')
        await P.evaluate("(()=>{const T=window.__t;const p=T.tray[0];for(let y=0;y<=8-p.h;y++)for(let x=0;x<=8-p.w;x++){if(T.fits(p,x,y)){T.placePiece(0,x,y);return}}})()")
        await P.wait_for_timeout(260); await P.screenshot(path='regent_fx.png')
        print('particles', await P.evaluate("window.__t.particles.length"), 'errors', errs)
        await b.close()
asyncio.run(main())
