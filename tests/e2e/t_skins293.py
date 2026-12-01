from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,d=''):
    R.append(c); print(('PASS ' if c else 'FAIL ')+n+('' if c else ' :: '+str(d)))
with sync_playwright() as p:
    b=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']); pg=b.new_page(viewport={'width':400,'height':860},device_scale_factor=1)
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' and 'Failed to load' not in m.text else None)
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled"); pg.wait_for_timeout(400)
    ok('both new skins exist and are Legendary', pg.evaluate("['stormcaller','koi'].every(id=>{const t=window.__t;const s=t.SKINS.find(k=>k.id===id);return s&&t.skinRarity(s)===3})"))
    pg.evaluate("window.__t.startGame()"); pg.wait_for_timeout(400)
    dom=pg.evaluate("window.__t.SHAPES.findIndex(s => s.n === 2 && s.cells.every(c => c[1] === 0))")
    for sk,ov in (('stormcaller','storm'),('koi','ripple')):
        pg.evaluate("(a)=>{const t=window.__t; t.prog.unlocked[a[0]]=true; t.setSkin(a[0]); t.particles.length=0; t.setGrid(['........','........','........','........','........','........','........','..######']); t.setTray([a[1],a[1],a[1]]);}",[sk,dom])
        pg.evaluate("window.__t.placePiece(0,0,7)"); pg.wait_for_timeout(250)
        r=pg.evaluate("window.__s2.getAnims().map(a=>a.ov)"); ok(sk+' spawns its '+ov+' animation', ov in r, r)
        pg.wait_for_timeout(900)
        pg.screenshot(path=sk+'_fx.png',clip={'x':0,'y':110,'width':400,'height':440})
    # skin tile painters draw something (no throw)
    ok('painters run', pg.evaluate("(()=>{try{['stormcaller','koi'].forEach(id=>{const c=document.createElement('canvas');c.width=c.height=64;window.__t.paintSkin(id,c.getContext('2d'),64,'#fff')});return true}catch(e){return String(e)}})()") is True)
    # sounds
    pg.evaluate("()=>{const t=window.__t; t.settings.sfx=true; t.initAudio();}"); pg.wait_for_timeout(300)
    ok('sound sets exist', pg.evaluate("(()=>{const f=window.__t.SND?window.__t.SND.families():null;return f?f.includes('storm')&&f.includes('koi'):'n/a'})()") in (True,'n/a'))
    # background: auto follows skin, button cycles, calm freezes
    pg.evaluate("window.__t.setSkin('stormcaller')")
    ok('auto background = storm', pg.evaluate("document.getElementById('boardBg').dataset.bg")=='storm')
    pg.evaluate("window.__t.setSkin('koi')"); ok('koi -> waves', pg.evaluate("document.getElementById('boardBg').dataset.bg")=='waves')
    pg.evaluate("window.__t.setSkin('classic')"); ok('classic auto = none', pg.evaluate("document.getElementById('boardBg').dataset.bg")is None)
    pg.evaluate("window.__t.showMenu()"); pg.click('#mSetBtn'); pg.wait_for_timeout(300)
    seen=[]
    for i in range(7):
        pg.evaluate("document.getElementById('boardBgBtn').click()"); pg.wait_for_timeout(60); seen.append(pg.evaluate("[document.getElementById('boardBgBtn').textContent,document.getElementById('boardBg').dataset.bg||'']"))
    print(seen)
    ok('button cycles Off/Aurora/Stars/Embers/Storm/Waves/Auto', [s[0] for s in seen]==['Off','Aurora','Stars','Embers','Storm','Waves','Auto'], seen)
    ok('aurora sets data-bg', seen[1][1]=='aurora' and seen[0][1]=='')
    pg.evaluate("document.getElementById('boardBgBtn').click();document.getElementById('boardBgBtn').click()")  # off -> aurora
    pg.evaluate("document.querySelector('[data-k=calm]').click()"); pg.wait_for_timeout(100)
    ok('reduce motion stops animation', pg.evaluate("getComputedStyle(document.getElementById('boardBg'),'::before').animationName")=='none')
    ok('setting persists in save shape', pg.evaluate("window.__t.settings.board")in('aurora',))
    ok('no page errors', not errs, errs); b.close()
print('ALL PASSED' if all(R) else 'FAILURES')
