from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,d=''):
    R.append(c); print(('PASS ' if c else 'FAIL ')+n+('' if c else ' :: '+str(d)))
CATS=['loaf','catbox','judgy','spooked','zoomies']
with sync_playwright() as p:
    b=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']); pg=b.new_page(viewport={'width':400,'height':860},device_scale_factor=2)
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' and 'Failed to load' not in m.text else None)
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled"); pg.wait_for_timeout(400)
    r=pg.evaluate("""()=>{const t=window.__t; const out={}; ['k1','k2','k3','k4','k5'].forEach(id=>{const c=t.CHALLENGES.find(c=>c.id===id); out[id]=[c.tier,c.reward]}); return out}""")
    print(r)
    # unlock via challenges
    r=pg.evaluate("""()=>{const t=window.__t; t.G.moves=120; t.G.nums=4; t.setCombo(1); t.setScore(10); const old=Math.max(0,0);
      ['k1','k2','k3','k4','k5'].forEach(id=>{}); 
      t.G.sweeps=0; return null}""")
    pg.evaluate("window.__t.startGame()"); pg.wait_for_timeout(500)
    # streak challenges use gameBestCombo: drive via placePiece clears
    dom=pg.evaluate("window.__t.SHAPES.findIndex(s => s.n === 2 && s.cells.every(c => c[1] === 0))")
    for i in range(10):
        pg.evaluate("(d)=>{const t=window.__t; t.setGrid(['........','........','........','........','........','........','........','..######']); t.setTray([d,d,d]);}",dom)
        pg.evaluate("window.__t.placePiece(0,0,7)")
    pg.evaluate("()=>{const t=window.__t; t.G.moves=120; t.G.nums=4; t.checkUnlocks();}")
    un=pg.evaluate("['loaf','catbox','judgy','spooked','zoomies'].map(k=>!!window.__t.prog.unlocked[k])")
    ok('all 5 cat skins unlock from their challenges (streak x10 played for real)', un==[True]*5, un)
    # audio
    pg.evaluate("()=>{const t=window.__t; t.settings.sfx=true; t.initAudio();}"); pg.wait_for_timeout(300)
    res=pg.evaluate("""()=>{const t=window.__t; const o={state:t.audio.ctx&&t.audio.ctx.state}; try{['mrrp','mrow','zoom','hiss','meow'].forEach(k=>t.catSound(k)); o.ok=true}catch(e){o.err=String(e)} return o}""")
    ok('cat sounds synthesise without errors', res.get('ok') is True, res)
    # effects + captions
    dom_=dom
    for sk in CATS:
        pg.evaluate("(k)=>{const t=window.__t; t.setSkin(k); t.particles.length=0; t.setGrid(['........','........','........','........','........','........','........','..######']); t.setTray([%d,%d,%d]); t.setCombo(0);}"%(dom_,dom_,dom_),sk)
        pg.evaluate("window.__t.placePiece(0,0,7)"); pg.wait_for_timeout(200)
        ks=pg.evaluate("[...new Set(window.__t.particles.map(p=>p.k))]"); print(sk,ks)
        pg.screenshot(path='cat_fx_%s.png'%sk, clip={'x':0,'y':110,'width':400,'height':440})
    pg.evaluate("window.__t.setSkin('classic')")
    pg.evaluate("()=>{const l=document.getElementById('skinList'); }")
    pg.evaluate("window.__t.showMenu()"); pg.click('#mSkinBtn'); pg.wait_for_timeout(500)
    pg.evaluate("()=>{const l=document.getElementById('skinList'); l.style.maxHeight='none'; l.parentElement.style.maxHeight='none'; l.parentElement.style.overflow='visible'}")
    el=pg.query_selector_all('#skinList .skin')
    names=pg.evaluate("[...document.querySelectorAll('#skinList .skin')].map(e=>e.innerText.split('\\n')[0])")
    idx=[i for i,n in enumerate(names) if 'Cat' in n]; print(idx,[names[i] for i in idx])
    for i in idx[:5]: el[i].screenshot(path='cat_card_%d.png'%i)
    ok('no page errors', not errs, errs); b.close()
print('ALL PASSED' if all(R) else 'FAILURES')
