from playwright.sync_api import sync_playwright
import json, urllib.request, time
B='http://127.0.0.1:8792'
def get(p): return urllib.request.urlopen(B+p).read()
R=[]
def ok(n,c,d=''):
    R.append(c); print(('PASS ' if c else 'FAIL ')+n+('' if c else ' :: '+str(d)))
get('/__reset')
with sync_playwright() as p:
    b=p.chromium.launch()
    def newctx(state=None):
        return b.new_context(viewport={'width':400,'height':820},device_scale_factor=2,storage_state=state)
    c1=newctx(); pg=c1.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None)
    pg.goto(B+'/t.html'); pg.wait_for_timeout(900)
    pg.screenshot(path='pf_menu0.png')
    pg.click('#pfCard'); pg.wait_for_timeout(500)
    ok('create form shown for a new player', pg.locator('text=Create your profile').count()==1)
    pg.screenshot(path='pf_create.png')
    pg.fill('#pbName','x'); pg.click('[data-act=create]'); pg.wait_for_timeout(200)
    ok('client-side name validation message', 'Use 3 to 14' in pg.inner_text('#pbErr'))
    pg.fill('#pbName','PENTRIS DEV'); pg.click('[data-act=create]'); pg.wait_for_timeout(700)
    ok('reserved name refused by server', 'reserved' in pg.inner_text('#pbErr'), pg.inner_text('#pbErr'))
    pg.click('[data-act=sym][data-v="3"]'); pg.click('[data-act=col][data-v="4"]')
    pg.fill('#pbName','Alice'); pg.click('[data-act=create]'); pg.wait_for_timeout(900)
    ok('profile created and shown', pg.locator('.pf-card strong').inner_text()=='Alice')
    pf=pg.evaluate("JSON.parse(localStorage.getItem('pentrisBlastProfile'))")
    ok('avatar choice saved (3-4) and auth key stored', pf['profile']['avatar']=='3-4' and pf['auth'].startswith('P'), pf['profile']['avatar'])
    pg.wait_for_timeout(600); pg.screenshot(path='pf_profile.png',full_page=False)
    # play a game through the hook
    pg.evaluate("document.querySelectorAll('[data-close]').forEach(e=>e.offsetParent&&e.click())"); pg.wait_for_timeout(300)
    pg.evaluate("window.__t.startGame()"); pg.wait_for_timeout(700)
    get('/__ticketage?ms=60000')
    pg.evaluate("()=>{const t=window.__t; t.G.moves=30; t.setScore(800); t.gameOver();}"); pg.wait_for_timeout(900)
    me=pg.evaluate("JSON.parse(localStorage.getItem('pentrisBlastProfile')).profile.stats")
    ok('solo game result recorded on the server profile', me['games']==1 and me['high']==800, me)
    # reload retains
    pg.reload(); pg.wait_for_timeout(1500); pg.click('#pfCard'); pg.wait_for_timeout(600)
    ok('profile retained after refresh', pg.locator('.pf-card strong').inner_text()=='Alice')
    st=c1.storage_state(); c1.close()
    c1b=newctx(st); pg=c1b.new_page(); pg.goto(B+'/t.html'); pg.wait_for_timeout(1500); pg.click('#pfCard'); pg.wait_for_timeout(700)
    ok('profile retained after closing the browser and returning', pg.locator('.pf-card strong').inner_text()=='Alice' and '800' in pg.inner_text('.pf-stats'))
    # leaderboard tab
    pg.click('[data-act=tab-lb]'); pg.wait_for_timeout(700); pg.screenshot(path='pf_lb.png')
    rows=pg.eval_on_selector_all('.lb-row','e=>e.map(x=>x.innerText.replace(/\\n+/g," "))')
    ok('leaderboard: developer first with 999,999 and badge', 'PENTRIS DEVELOPER' in rows[0] and '999,999' in rows[0] and 'DEV' in rows[0], rows)
    ok('leaderboard lists Alice as YOU at rank 2', 'Alice' in rows[1] and 'YOU' in rows[1], rows)
    # second player independent
    c2=newctx(); p2=c2.new_page(); p2.goto(B+'/t.html'); p2.wait_for_timeout(900); p2.click('#pfCard'); p2.wait_for_timeout(300)
    p2.fill('#pbName','Bobby'); p2.click('[data-act=create]'); p2.wait_for_timeout(900)
    ok('second player has an independent profile', p2.locator('.pf-card strong').inner_text()=='Bobby' and p2.eval_on_selector('.pf-stats','e=>e.innerText').find('800')<0)
    # tampering: local dev flag
    p2.evaluate("()=>{const k='pentrisBlastProfile',o=JSON.parse(localStorage.getItem(k));o.profile.type='DEVELOPER';o.profile.name='PENTRIS DEVELOPER';o.profile.stats.high=999999;localStorage.setItem(k,JSON.stringify(o));}")
    p2.reload(); p2.wait_for_timeout(2500); p2.click('#pfCard'); p2.wait_for_timeout(900)
    dbg=(p2.locator('.pf-card strong').inner_text(), p2.locator('.pf-card .badge-dev').count()); ok('localStorage tampering is overwritten by the server', dbg==('Bobby',0), dbg)
    p2.click('[data-act=tab-lb]'); p2.wait_for_timeout(700)
    ok('tampered client does not appear on the leaderboard', p2.eval_on_selector_all('.lb-row.dev','e=>e.length')==1)
    # dev claim: wrong, then right
    p2.click('[data-act=tab-p]'); p2.click('[data-act=dev-open]'); p2.fill('#pbDev','wrong-secret'); p2.click('[data-act=dev]'); p2.wait_for_timeout(600)
    ok('wrong developer secret refused in UI', 'Not authorised' in p2.inner_text('#pbErr'))
    pg.click('[data-act=tab-p]'); pg.click('[data-act=dev-open]'); pg.fill('#pbDev','test-dev-secret-0123456789abcdef'); pg.click('[data-act=dev]'); pg.wait_for_timeout(1200)
    ok('developer verified: badge, title, 999,999', pg.locator('.badge-dev').count()>=1 and 'original developer' in pg.inner_text('.pf-card').lower() and '999,999' in pg.inner_text('.pf-stats'))
    pg.screenshot(path='pf_dev.png'); pg.evaluate("document.querySelectorAll('[data-close]').forEach(e=>e.offsetParent&&e.click())"); pg.wait_for_timeout(500); pg.screenshot(path='pf_menu_dev.png')
    ok('menu card shows developer styling', pg.evaluate("document.getElementById('pfCard').classList.contains('dev')"))
    # offline queue
    get('/__down?v=1'); pg.evaluate("window.__t.startGame()"); pg.wait_for_timeout(500)
    pg.evaluate("()=>{const t=window.__t; t.G.moves=10; t.setScore(100); t.gameOver();}"); pg.wait_for_timeout(600)
    pg.evaluate("document.getElementById('over').hidden=true; window.__t.showMenu()"); pg.click('#pfCard'); pg.wait_for_timeout(500)
    ok('offline: no crash, saved profile still shown', pg.locator('.pf-card').count()==1 and not errs, errs)
    get('/__down?v=0'); pg.close(); c1b.close(); c2.close(); b.close()
    print('page errors:',errs)
print('ALL PASSED' if all(R) else 'FAILURES %d'%R.count(False))
