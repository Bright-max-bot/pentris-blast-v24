from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,d=''):
    R.append(c); print(('PASS ' if c else 'FAIL ')+n+('' if c else ' :: '+str(d)))
with sync_playwright() as p:
    b=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']); pg=b.new_page(viewport={'width':400,'height':860},device_scale_factor=2)
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' and 'Failed to load' not in m.text else None)
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled"); pg.wait_for_timeout(400)
    ok('old cat skins are gone, Legend Cat exists', pg.evaluate("(()=>{const t=window.__t; const ids=t.SKINS.map(s=>s.id); return ids.includes('megacat') && !['loaf','catbox','judgy','spooked','zoomies'].some(x=>ids.includes(x))})()"))
    ok('Legend Cat is Legendary rarity', pg.evaluate("window.__t.skinRarity(window.__t.SKINS.find(s=>s.id==='megacat'))")==3)
    pg.evaluate("window.__t.startGame()"); pg.wait_for_timeout(500)
    dom=pg.evaluate("window.__t.SHAPES.findIndex(s => s.n === 2 && s.cells.every(c => c[1] === 0))")
    for i in range(10):
        pg.evaluate("(d)=>{const t=window.__t; t.setGrid(['........','........','........','........','........','........','........','..######']); t.setTray([d,d,d]);}",dom)
        pg.evaluate("window.__t.placePiece(0,0,7)")
    pg.evaluate("()=>{const t=window.__t; t.checkUnlocks();}")
    ok('Legend Cat unlocks from the x10 streak challenge', pg.evaluate("!!window.__t.prog.unlocked.megacat"))
    pg.evaluate("()=>{const t=window.__t; t.settings.sfx=true; t.initAudio();}"); pg.wait_for_timeout(300)
    res=pg.evaluate("()=>{const t=window.__t; try{['mrrp','mrow','zoom','hiss','meow','legend'].forEach(k=>t.catSound(k)); return true}catch(e){return String(e)}}")
    ok('cat sounds incl. legend synthesise', res is True, res)
    pg.evaluate("(d)=>{const t=window.__t; t.setSkin('megacat'); t.particles.length=0; t.setGrid(['........','........','........','........','........','........','........','..######']); t.setTray([d,d,d]); t.setCombo(0); t.placePiece(0,0,7);}",dom); pg.wait_for_timeout(250)
    r=pg.evaluate("({anims:window.__s2.getAnims().map(a=>a.ov),kinds:[...new Set(window.__t.particles.map(p=>p.k))]})")
    print(r); ok('Legend Cat spawns its meme animation', 'meme' in r['anims'], r)
    pg.wait_for_timeout(300); pg.screenshot(path='cat_legend_fx.png',clip={'x':0,'y':110,'width':400,'height':440})
    pg.evaluate("window.__t.showMenu()"); pg.click('#mSkinBtn'); pg.wait_for_timeout(500)
    n=pg.evaluate("[...document.querySelectorAll('#skinList .skin')].map(e=>e.innerText.split('\\n')[0]).filter(x=>x.includes('Legend Cat')).length")
    ok('Legend Cat shows in the skin list', n==1, n)
    ok('no page errors', not errs, errs); b.close()
print('ALL PASSED' if all(R) else 'FAILURES')
