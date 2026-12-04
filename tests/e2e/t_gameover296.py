"""Regression: the game-over screen must still show when the share buttons or challenge elements are missing from the page
(old or partial template). Also a friend's challenge must still work. The page is served with those ids removed."""
from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,d=''):
    R.append(c); print(('PASS ' if c else 'FAIL ')+n+('' if c else ' :: '+str(d)))
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':400,'height':860}); pg=ctx.new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    def strip(route):
        r=route.fetch(); body=r.text()
        for i in ['saveBtn','shareBtn','chalBadge','oChal']: body=body.replace('id="%s"'%i,'id="%sX"'%i)
        route.fulfill(response=r, body=body)
    pg.route('**/t.html*', strip)
    pg.goto('http://localhost:8790/t.html?beat=5000'); pg.wait_for_function("!document.getElementById('playBtn').disabled"); pg.wait_for_timeout(400)
    ok('page loads with the elements missing', pg.evaluate("!document.getElementById('saveBtn') && !document.getElementById('oChal')"))
    pg.evaluate("window.__t.startGame()"); pg.wait_for_timeout(200)
    pg.evaluate("window.__t.setScore(7000)"); pg.evaluate("window.__s2.forceOver()"); pg.wait_for_timeout(500)
    ok('game-over screen is shown', pg.evaluate("!document.getElementById('over').hidden"), pg.evaluate("document.getElementById('over').hidden"))
    ok('game-over stats are filled in', pg.evaluate("document.getElementById('oBest').textContent.length>0"))
    ok('no page errors (no TDZ, no null wiring)', not errs, errs)
    pg.reload(); pg.wait_for_function("!document.getElementById('playBtn').disabled"); pg.wait_for_timeout(300)
    pg.evaluate("window.__t.startGame()"); pg.wait_for_timeout(200)
    pg.evaluate("window.__t.setScore(100)"); pg.evaluate("window.__s2.forceOver()"); pg.wait_for_timeout(400)
    ok('game over also shows after a second game', not pg.evaluate("document.getElementById('over').hidden"))
    ok('no page errors after a second game', not errs, errs)
    b.close()
print('ALL PASSED' if all(R) else 'FAILURES')
