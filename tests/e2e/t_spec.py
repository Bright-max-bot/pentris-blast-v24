import asyncio, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for (w,h) in [(390,800),(360,640),(412,915),(360,480),(800,500)]:
            c = await b.new_context(viewport={'width':w,'height':h}); P = await c.new_page(); errs=[]
            P.on('pageerror', lambda e: errs.append(str(e)))
            await P.goto('http://localhost:8790/t.html'); await P.wait_for_function("!document.getElementById('playBtn').disabled")
            await P.evaluate("window.__t.showMenu()"); await P.wait_for_timeout(300)
            m = await P.evaluate("(()=>{const e=document.getElementById('menu'),b=e.querySelector('.menu-body');const r=b.getBoundingClientRect();return {sh:e.scrollHeight,ch:e.clientHeight,ms:b.style.getPropertyValue('--ms'),top:Math.round(r.top),bot:Math.round(r.bottom),vh:innerHeight,foot:Math.round(document.getElementById('mFoot').getBoundingClientRect().bottom)}})()")
            print(w,h,'menu',m,'NO-SCROLL' if m['sh']<=m['ch'] else 'SCROLLS')
            # start versus match locally
            await P.evaluate("window.__s.startMatch(12345)"); await P.wait_for_timeout(3500)
            await P.evaluate("window.__t.state='play'")
            # friend plays a few moves
            await P.evaluate("""(()=>{const T=window.__t;T.mp.opp.score=0;
              T.oppEvent({t:'p',c:[0,1,2,3,4,5,6],k:1,s:50,o:0,h:''});})()""")
            # I get game over
            await P.evaluate("window.__t.setScore(300); window.__t.gameOver()"); await P.wait_for_timeout(1200)
            st = await P.evaluate("({spec:!document.getElementById('spec').hidden, over:!document.getElementById('over').hidden, note:document.getElementById('specNote').textContent, diff:document.getElementById('specDiff').textContent})")
            print('  after my game over:', st)
            await P.evaluate("window.__t.oppEvent({t:'p',c:[8,9,10,11,12],k:2,s:90,o:2,h:''})"); await P.wait_for_timeout(120)
            await P.screenshot(path=f'spec_{w}x{h}.png')
            await P.evaluate("window.__t.oppEvent({t:'p',c:[7],k:3,s:120,o:3,h:''})"); await P.wait_for_timeout(500)
            g = await P.evaluate("({rows:window.__t.mp.opp.rows, sc:document.getElementById('specOpp').textContent, chip:document.getElementById('specChip').textContent, hid:document.getElementById('specChip').hidden, parts:window.__s.spec.parts.length, clr:window.__s.spec.clr.length})")
            print('  friend row0:', g['rows'][0], 'score shown', g['sc'], 'chip', g['chip'], g['hid'], 'parts/clr', g['parts'], g['clr'])
            sc = await P.evaluate("(()=>{const e=document.getElementById('spec');const bd=document.querySelector('.spec-board').getBoundingClientRect();const a=document.querySelector('.spec-actions').getBoundingClientRect();return {sh:e.scrollHeight,ch:e.clientHeight,board:Math.round(bd.width),actBot:Math.round(a.bottom),vh:innerHeight}})()")
            print('  spec layout', sc, 'NO-SCROLL' if sc['sh']<=sc['ch'] and sc['actBot']<=sc['vh'] else 'OVERFLOW')
            await P.click('#specRematch'); st = await P.evaluate("({n:document.getElementById('specNote').textContent, dis:document.getElementById('specRematch').disabled, rm:window.__t.mp.rm})"); print('  rematch queued:', st)
            # friend finishes with lower score -> result card replaces spectator
            await P.evaluate("window.__t.deliver({t:'ov',s:100})") if False else await P.evaluate("(()=>{const T=window.__t;T.mp.opp.over=true;T.mp.opp.final=T.mp.opp.score=100;window.__s.checkMatch();})()")
            await P.wait_for_timeout(300)
            st = await P.evaluate("({spec:!document.getElementById('spec').hidden, over:!document.getElementById('over').hidden, t:document.getElementById('oTitle').textContent, rb:document.getElementById('rematchBtn').textContent})"); print('  match ended:', st)
            await P.screenshot(path=f'specend_{w}x{h}.png')
            # new match hides everything; leave works
            await P.evaluate("window.__s.startMatch(999)"); st=await P.evaluate("({spec:!document.getElementById('spec').hidden})"); print('  rematch start spec hidden:', not st['spec'])
            await P.evaluate("window.__t.setScore(10); window.__t.gameOver()"); await P.wait_for_timeout(300)
            await P.evaluate("window.__s.leaveMatch()"); await P.wait_for_timeout(300)
            st=await P.evaluate("({spec:!document.getElementById('spec').hidden, menu:!document.getElementById('menu').hidden})"); print('  after leave:', st, 'errors:', errs)
            await c.close()
        await b.close()
asyncio.run(main())
