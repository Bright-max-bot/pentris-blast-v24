from playwright.sync_api import sync_playwright
from PIL import Image
ok=bad=0
def chk(n,c,d=''):
    global ok,bad
    if c: ok+=1; print('PASS',n,d)
    else: bad+=1; print('FAIL',n,d)
G2=['........','........','........','........','........','........','####.###','####.###']
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(viewport={'width':390,'height':800}); pg=c.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled")
    # 1. landing squash differs by family: sample popped cell scale via transform-hook: count pixel bbox of piece cell across time
    def land(skin):
        pg.evaluate(f"""()=>{{const t=window.__t; t.settings.fx=1; t.startGame(); t.setSkin('{skin}'); t.setGrid(['........']*8); const one=t.SHAPES.findIndex(s=>s.cells.length===1); t.setTray([one,one,one]);}}""")
        pg.wait_for_timeout(300)
        box=pg.evaluate("()=>{const r=document.getElementById('board').getBoundingClientRect(); return [r.left,r.top,r.width]}")
        s_=box[2]/8; clip={'x':box[0]+3*s_-6,'y':box[1]+4*s_-6,'width':s_+12,'height':s_+12}
        pg.evaluate("window.__t.placePiece(0,3,4)")
        shots=[]; import time; t0=time.time()
        for ms in (0,50,100,160,230,700):
            d=ms-(time.time()-t0)*1000
            if d>0: pg.wait_for_timeout(d)
            pg.screenshot(path='_l.png',clip=clip); shots.append(Image.open('_l.png').convert('L').copy())
        fin=shots[-1]; from PIL import ImageChops
        return [sum(ImageChops.difference(im,fin).getdata())//100 for im in shots[:-1]]
    prev=[0]
    res={}
    for sk in ['classic','candy','brick','neon']: res[sk]=land(sk)
    print(res)
    chk('landing animates (differs from settled early, matches at end)', max(res['classic'][:3])>20 and res['classic'][-1]<=max(res['classic'])*0.5+5, res['classic'])
    
    amp=lambda r:sum(r)
    chk('soft skin lands with more motion than stone skin', amp(res['candy'])>amp(res['brick']), (amp(res['candy']),amp(res['brick'])))
    # 2. clear: ripple + flash + glow
    pg.evaluate(f"""()=>{{const t=window.__t; t.startGame(); t.setSkin('classic'); t.setGrid({G2!r}); const one=t.SHAPES.findIndex(s=>s.cells.length===1); t.setTray([one,one,one]); t.setCombo(0); t.placePiece(0,4,6);}}""")
    pg.wait_for_timeout(30); fl=pg.evaluate("window.__s2.flashes.length"); chk('line clear adds an impact flash', fl>=1, fl)
    pg.screenshot(path='a_clear0.png'); pg.wait_for_timeout(90); pg.screenshot(path='a_clear1.png'); pg.wait_for_timeout(120); pg.screenshot(path='a_clear2.png')
    # 3. combo tier fx
    pg.evaluate("window.__t.startGame()")
    r=pg.evaluate("""()=>{const t=window.__t; t.setCombo(1); const n0=window.__t.texts?window.__t.texts().length:null; t.setCombo(3); return document.getElementById('streakBox').className}""")
    print('combo box', r)
    # 4. tray special pulse
    pg.evaluate("""()=>{const X=window.__s2; X.SPECIAL.table.length=0; X.SPECIAL.table.push([2,1]); Object.assign(X.SPECIAL,{minGap:0,maxPerGame:99}); window.__t.startGame();}""")
    ds=pg.evaluate("[...document.querySelectorAll('.slot')].map(s=>s.dataset.sp||'')")
    chk('tray slot flags a special piece', '2' in ds, ds)
    pg.evaluate("Object.assign(window.__s2.SPECIAL,{light:0.02,bomb:0.005,minGap:2,maxPerGame:6})")
    # 5. game over count-up
    pg.evaluate("()=>{const t=window.__t; t.startGame(); t.setScore(4200); t.gameOver();}"); pg.wait_for_timeout(250)
    mid=pg.evaluate("+document.getElementById('oScore').textContent"); pg.wait_for_timeout(900)
    end=pg.evaluate("+document.getElementById('oScore').textContent")
    chk('game-over score counts up to the real score', 0<mid<4200 and end==4200, (mid,end))
    # 6. reduced motion: no ripple, no tier effects, count-up instant
    pg.evaluate("()=>{window.__t.settings.calm=true;}")
    pg.evaluate("()=>{const t=window.__t; t.startGame(); t.setScore(4200); t.gameOver();}"); pg.wait_for_timeout(60)
    chk('reduced motion: count-up skipped', pg.evaluate("+document.getElementById('oScore').textContent")==4200)
    print('errs',errs); b.close()
print('ok',ok,'bad',bad)
ims=[Image.open(f'a_clear{i}.png').crop((0,60,390,560)).resize((260,333)) for i in range(3)]
W=Image.new('RGB',(780,333)); [W.paste(im,(i*260,0)) for i,im in enumerate(ims)]; W.save('a_clear_sheet.png')
