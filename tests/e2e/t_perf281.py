from playwright.sync_api import sync_playwright
G=['....#...','....#...','.#..#...','....#...','....#.#.','.##.....','.##.....','####.###']
with sync_playwright() as p:
    b=p.chromium.launch()
    for label,fx,calm,thr in [('normal 1x',1,False,1),('normal 6x',1,False,6),('high 6x',2,False,6),('low 6x',0,False,6),('reduced motion 6x',1,True,6)]:
        c=b.new_context(viewport={'width':390,'height':800}); pg=c.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled")
        cdp=c.new_cdp_session(pg); cdp.send('Emulation.setCPUThrottlingRate',{'rate':thr})
        pg.evaluate(f"()=>{{const t=window.__t; t.settings.fx={fx}; t.settings.calm={str(calm).lower()}; t.startGame(); t.setSkin('classic'); t.setGrid({G!r}); const one=t.SHAPES.findIndex(s=>s.cells.length===1); t.setTray([one,one,one]); t.tray[0].spI=0; t.tray[0].spK=2; window.__ft=[]; let last=performance.now(); const loop=n=>{{window.__ft.push(n-last); last=n; if(window.__ft.length<400) requestAnimationFrame(loop);}}; requestAnimationFrame(loop); setTimeout(()=>t.placePiece(0,4,7),300);}}")
        pg.wait_for_timeout(3600 if thr==1 else 5000)
        r=pg.evaluate("()=>{const a=window.__ft.slice(5).sort((x,y)=>x-y); const n=a.length; return {n, avg:a.reduce((s,x)=>s+x,0)/n, p95:a[Math.floor(n*.95)], max:a[n-1], particles:window.__t.particles.length, cine:window.__s2.cine.on, parts:window.__t.particles.length}}")
        print(label, {k:(round(v,1) if isinstance(v,float) else v) for k,v in r.items()}, 'errs',errs)
