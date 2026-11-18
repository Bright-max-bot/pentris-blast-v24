from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':390,'height':800}); cdp=pg.context.new_cdp_session(pg); cdp.send('Emulation.setCPUThrottlingRate',{'rate':6})
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled"); pg.evaluate("window.__t.startGame()"); pg.wait_for_timeout(800)
    dom=pg.evaluate("window.__t.SHAPES.findIndex(s => s.n === 2 && s.cells.every(c => c[1] === 0))")
    for sk in ['classic','nebula']:
        pg.evaluate("(k)=>{const t=window.__t;t.prog.unlocked[k]=true;t.setSkin(k);}",sk)
        pg.evaluate("(d)=>{const t=window.__t;t.setGrid(['#.......','#.......','#.......','#.......','#.......','#.......','#.......','########']);t.setTray([d,d,d]);t.setCombo(5)}",dom)
        pg.evaluate("window.__t.placePiece(0,0,7)")
        r=pg.evaluate("""()=>new Promise(res=>{const d=[];let l=performance.now(),n=0;function f(t){d.push(t-l);l=t;if(++n<40)requestAnimationFrame(f);else{d.sort((a,b)=>a-b);res({avg:d.reduce((a,b)=>a+b)/d.length,p95:d[Math.floor(d.length*.95)],max:d[d.length-1],parts:window.__t.particles.length})}}requestAnimationFrame(f)})""")
        print(sk,{k:round(v,1) for k,v in r.items()})
    b.close()
