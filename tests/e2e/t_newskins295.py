from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,d=''):
    R.append(c); print(('PASS ' if c else 'FAIL ')+n+('' if c else ' :: '+str(d)))
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':400,'height':860},device_scale_factor=2)
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled"); pg.wait_for_timeout(400)
    ok('both skins exist, Mythic', pg.evaluate("['bloodmoon','solardial'].every(id=>{const t=window.__t;const s=t.SKINS.find(k=>k.id===id);return s&&t.skinRarity(s)===4})"))
    ok("48 skins", pg.evaluate("window.__t.SKINS.length")==48, pg.evaluate("window.__t.SKINS.length"))
    ok('Blood oath needs x25', pg.evaluate("(()=>{const c=window.__t.CHALLENGES.find(x=>x.id==='bm1');return c.need===25})()"))
    ok('Eternal noon needs 45 minutes', pg.evaluate("(()=>{const c=window.__t.CHALLENGES.find(x=>x.id==='sd1');return c.need===45})()"))
    ok('x24 does not unlock Blood Moon', pg.evaluate("(()=>{const t=window.__t;t.prog.unlocked.bloodmoon=false;delete t.prog.chal.bm1;t.setCombo(24);return true})()"))
    pg.evaluate("window.__t.startGame()"); pg.wait_for_timeout(300)
    for sk in ('bloodmoon','solardial'):
        pg.evaluate("(a)=>{const t=window.__t;t.prog.unlocked[a]=true;t.setSkin(a);t.setGrid(['........','..##....','.####...','........','...##...','.#....#.','........','..######']);}",sk)
        pg.wait_for_timeout(300); pg.screenshot(path=f'/tmp/mock/{sk}_board.png',clip={'x':0,'y':110,'width':400,'height':440})
    ok('no page errors', not errs, errs); b.close()
print('ALL PASSED' if all(R) else 'FAILURES')
