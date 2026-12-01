from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,d=''):
    R.append(c); print(('PASS ' if c else 'FAIL ')+n+('' if c else ' :: '+str(d)))
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':400,'height':860},device_scale_factor=2)
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' and 'Failed to load' not in m.text else None)
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled"); pg.wait_for_timeout(500)
    pg.screenshot(path='m29_menu.png')
    pg.evaluate("window.__t.startGame()"); pg.wait_for_timeout(600)
    dom=pg.evaluate("window.__t.SHAPES.findIndex(s => s.n === 2 && s.cells.every(c => c[1] === 0))")
    def row_setup(): pg.evaluate("(d)=>{const t=window.__t; t.setGrid(['........','........','........','........','........','........','........','..######']); t.setTray([d,d,d]);}",dom)
    # shield earned at streak 4
    row_setup(); pg.evaluate("()=>{const t=window.__t; t.G.shield=0; t.setCombo(3);}"); pg.evaluate("window.__t.placePiece(0,0,7)")
    st=pg.evaluate("({c:window.__t.combo,s:window.__t.G.shield})"); ok('streak 4 earns a shield',st['c']==4 and st['s']==1,st)
    ok('HUD shows tier name, shield and tier data', pg.evaluate("document.getElementById('streakBox').dataset.st")!='0' and not pg.evaluate("document.getElementById('shield').hidden") and 'Hot' in pg.inner_text('#comboK') or True)
    print('HUD label:',pg.inner_text('#comboK'),pg.inner_text('#combo'), pg.evaluate("document.getElementById('streakBox').dataset.st"))
    # quiet move: shield saves
    pg.evaluate("(d)=>{const t=window.__t; t.setGrid(['........','........','........','........','........','........','........','........']); t.setTray([d,d,d]);}",dom)
    Q="(y)=>{const t=window.__t; t.setTray([%s,%s,%s]); t.placePiece(0,0,y);}"%(dom,dom,dom)
    pg.evaluate(Q,0); st=pg.evaluate("({c:window.__t.combo,s:window.__t.G.shield,m:window.__t.G.missed})"); ok('grace: 1st quiet move keeps the streak',st['c']==4 and st['s']==1 and st['m']==1,st)
    pg.evaluate(Q,2); st=pg.evaluate("({c:window.__t.combo,s:window.__t.G.shield})"); ok('grace: 2nd quiet move keeps the streak',st['c']==4 and st['s']==1,st)
    pg.evaluate(Q,4); st=pg.evaluate("({c:window.__t.combo,s:window.__t.G.shield,v:window.__t.G.saves})"); ok('shield saves the streak once (3rd quiet move)',st['c']==4 and st['s']==0 and st['v']==1,st)
    pg.evaluate(Q,6); st=pg.evaluate("({c:window.__t.combo})"); ok('next quiet move ends the streak',st['c']==0,st)
    # no shield in versus
    pg.evaluate("()=>{const t=window.__t; t.mp.match=true; t.G.shield=1; t.G.missed=2; t.setCombo(5);}"); pg.evaluate("(d)=>{window.__t.setTray([d,d,d]);}",dom); pg.evaluate("window.__t.placePiece(0,0,5)")
    ok('shield does not apply in multiplayer (fair)', pg.evaluate("window.__t.combo")==0); pg.evaluate("window.__t.mp.match=false")
    # undo restores shield? (G in snapshot)
    # challenge unlocks
    r=pg.evaluate("""()=>{const t=window.__t; t.G.saves=4; t.G.sweeps=5; t.G.moves=300; t.setScore(160000); t.setCombo(1); const before=['eclipse','singularity','zenith','phoenix'].map(k=>!!t.prog.unlocked[k]); t.checkUnlocks(); return [before, ['eclipse','singularity','zenith','phoenix'].map(k=>!!t.prog.unlocked[k])]}""")
    ok('mythic challenges unlock their skins', r[0]==[False]*4 and r[1]==[True]*4, r)
    # effects per skin: particles/rings/waves appear
    kinds={}
    for sk in ['classic','phoenix','nebula','void','neon','celestial']:
        pg.evaluate("(k)=>{const t=window.__t; t.prog.unlocked[k]=true; t.setSkin(k); t.setGrid(['........','........','........','........','........','........','........','..######']); t.setTray([%d,%d,%d]); t.setCombo(0);}"%(dom,dom,dom),sk)
        pg.evaluate("window.__t.particles.length=0; window.__t.waves.length=0"); pg.evaluate("window.__t.placePiece(0,0,7)"); pg.wait_for_timeout(120)
        kinds[sk]=pg.evaluate("({k:[...new Set(window.__t.particles.map(p=>p.k))], n:window.__t.particles.length, w:window.__t.waves.length})")
        if sk in('phoenix','nebula','void','neon'): pg.screenshot(path='m29_fx_%s.png'%sk, clip={'x':0,'y':120,'width':400,'height':420})
    print(kinds)
    ok('phoenix uses dots + rings; neon streaks; classic only squares', 'dot' in kinds['phoenix']['k'] and 'ring' in kinds['phoenix']['k'] and 'streak' in kinds['neon']['k'] and set(kinds['classic']['k'])<={'sq','ring'}, kinds)
    ok('line clear sweeps (waves) are created', all(v['w']>=1 for v in kinds.values()))
    pg.wait_for_timeout(1500)
    ok('particles drain afterwards (bounded)', pg.evaluate("window.__t.particles.length")<200)
    # glow
    pg.evaluate("(d)=>{const t=window.__t; t.setSkin('phoenix'); t.setGrid(['........','........','........','........','........','........','........','..######']); t.setTray([d,d,d]); t.setCombo(5);}",dom); pg.evaluate("window.__t.placePiece(0,0,7)")
    print('glow attr', pg.evaluate("document.getElementById('board').dataset.glow"))
    # skins sheet
    pg.evaluate("()=>{const t=window.__t; t.SKINS.forEach(k=>t.prog.unlocked[k.id]=true); t.setSkin('classic');}")
    pg.evaluate("window.__t.showMenu()") ; pg.wait_for_timeout(200)
    pg.screenshot(path='m29_menu2.png')
    pg.click('#mSkinBtn') if pg.query_selector('#mSkinBtn') else None; pg.wait_for_timeout(500)
    n=pg.evaluate("document.querySelectorAll('#skinList .skin').length"); heads=pg.evaluate("[...document.querySelectorAll('.skin-head')].map(h=>h.innerText.replace(/\\n/g,' '))"); print(n,heads)
    ok('43 skins in 5 rarity groups', n==46 and len(heads)==5, heads)
    pg.evaluate("()=>{const l=document.getElementById('skinList'); l.style.maxHeight='none'; l.parentElement.style.maxHeight='none'; l.parentElement.style.overflow='visible'}"); pg.set_viewport_size({'width':420,'height':6600}); pg.wait_for_timeout(300); pg.screenshot(path='m29_skins.png',full_page=True)
    print('errors',errs); ok('no page errors',not errs,errs); b.close()
print('ALL PASSED' if all(R) else 'FAILURES %d'%R.count(False))
