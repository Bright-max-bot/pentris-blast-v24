from playwright.sync_api import sync_playwright
G=['........']*5+['####.###','####.###','####.###']
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(viewport={'width':390,'height':800}); pg=c.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled")
    ids=pg.evaluate("window.__t.SKINS.map(s=>s.id)")
    cdp=c.new_cdp_session(pg); cdp.send('Emulation.setCPUThrottlingRate',{'rate':6})
    worst=[]
    for fx in (1,2):
      for i,sk in enumerate(ids):
        if fx==2 and i%6: continue
        pg.evaluate(f"""()=>{{const t=window.__t; t.settings.fx={fx}; t.startGame(); t.setSkin('{sk}'); t.setGrid({G!r}); const one=t.SHAPES.findIndex(s=>s.cells.length===1); t.setTray([one,one,one]); t.setCombo(4);
          window.__ft=[]; let last=performance.now(); const loop=n=>{{window.__ft.push(n-last); last=n; if(window.__ft.length<70) requestAnimationFrame(loop);}}; requestAnimationFrame(loop); setTimeout(()=>t.placePiece(0,4,5),100);}}""")
        pg.wait_for_timeout(2000)
        r=pg.evaluate("()=>{const a=window.__ft.slice(3).sort((x,y)=>x-y); return [a.reduce((s,x)=>s+x,0)/a.length, a[Math.floor(a.length*.95)], a[a.length-1], window.__t.particles.length]}")
        worst.append((fx,sk,round(r[0],1),round(r[1],1),round(r[2],1)))
    print('skins x runs',len(worst)); print('worst avg',max(worst,key=lambda w:w[2])); print('worst p95',max(worst,key=lambda w:w[3])); print('worst max',max(worst,key=lambda w:w[4]))
    print('errs',errs)
