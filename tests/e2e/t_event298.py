"""SANDFALL event: skin and theme switch on and off; the saved skin, scores and settings are never changed; expiry restores everything."""
import json
from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,d=''):
    R.append(c); print(('PASS ' if c else 'FAIL ')+n+('' if c else ' :: '+str(d)))
from datetime import datetime, timedelta, timezone
now=datetime.now(timezone.utc)
ACTIVE={'id':'sandfall','name':'SANDFALL','start':(now-timedelta(hours=1)).isoformat(),'end':(now+timedelta(hours=2)).isoformat()}
EXPIRED={'id':'sandfall','name':'SANDFALL','start':(now-timedelta(days=2)).isoformat(),'end':(now-timedelta(hours=1)).isoformat()}
def cfg_route(conf):
    return lambda route: route.fulfill(status=200, content_type='application/javascript', body='window.PB_EVENT='+json.dumps(conf)+';')
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':400,'height':860}); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.route('**/event-config.js', cfg_route(ACTIVE))
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled"); pg.wait_for_timeout(400)
    ok('event runs: the event skin is equipped', pg.evaluate("window.__s2.getSkin()")=='dunewraith', pg.evaluate("window.__s2.getSkin()"))
    ok('the saved skin is not changed by the event', pg.evaluate("window.__s2.getSavedSkin()")=='classic', pg.evaluate("window.__s2.getSavedSkin()"))
    ok('menu banner shows the event name and a countdown', not pg.evaluate("document.getElementById('eventBanner').hidden") and 'SANDFALL' in pg.inner_text('#eventTitle') and 'Ends in' in pg.inner_text('#eventTime'), pg.inner_text('#eventTime'))
    ok('menu takes the event theme', pg.evaluate("document.body.classList.contains('event-on')"))
    pg.evaluate("window.__t.checkUnlocks && window.__t.checkUnlocks()")
    ok('Sandfall challenge unlocks the event skin', pg.evaluate("!!window.__t.prog.unlocked.dunewraith"))
    pg.evaluate("window.__t.startGame()"); pg.wait_for_timeout(300)
    ok('board uses the wasteland background automatically', pg.evaluate("document.getElementById('boardBg').dataset.bg")=='wasteland', pg.evaluate("document.getElementById('boardBg').dataset.bg"))
    pg.evaluate("window.__t.setScore(777)"); pg.evaluate("window.__s2.forceOver()"); pg.wait_for_timeout(300)
    stats_before=pg.evaluate("JSON.stringify(window.__t.prog.stats)"); best_before=pg.evaluate("window.__t.best")
    ok('game over shows the SANDFALL shockwave class', pg.evaluate("document.getElementById('over').classList.contains('event-over')"))
    # the player picks another skin during the event: it is saved, and is used again after the event
    pg.evaluate("window.__t.prog.unlocked.koi=true"); pg.evaluate("window.__t.setSkin('koi')")
    ok('picking a skin during the event uses that skin and saves it', pg.evaluate("window.__s2.getSavedSkin()")=='koi' and pg.evaluate("window.__s2.getSkin()")=='koi', (pg.evaluate("window.__s2.getSavedSkin()"), pg.evaluate("window.__s2.getSkin()")))
    # expiry without reload: everything comes back
    pg.evaluate("(c)=>{window.PB_EVENT=c}", EXPIRED); pg.evaluate("window.__s2.eventTick()"); pg.wait_for_timeout(200)
    ok('after expiry the saved skin is back', pg.evaluate("window.__s2.getSkin()")=='koi', pg.evaluate("window.__s2.getSkin()"))
    ok('after expiry the banner and the event theme are gone', pg.evaluate("document.getElementById('eventBanner').hidden") and not pg.evaluate("document.body.classList.contains('event-on')"))
    ok('progress, stats and best score are unchanged by the event', pg.evaluate("JSON.stringify(window.__t.prog.stats)")==stats_before and pg.evaluate("window.__t.best")==best_before, (stats_before, pg.evaluate("JSON.stringify(window.__t.prog.stats)")))
    ok('the board background returns to the skin choice', pg.evaluate("document.getElementById('boardBg').dataset.bg")!='wasteland')
    pg.close()
    # a fresh page with the event still in the past starts with the saved skin, and with the event dates restored
    pg2=ctx.new_page(); pg2.route('**/event-config.js', cfg_route(EXPIRED))
    pg2.goto('http://localhost:8790/t.html'); pg2.wait_for_function("!document.getElementById('playBtn').disabled"); pg2.wait_for_timeout(400)
    ok('a new session after expiry uses the saved skin', pg2.evaluate("window.__s2.getSkin()")=='koi', pg2.evaluate("window.__s2.getSkin()"))
    ok('no event banner after expiry', pg2.evaluate("document.getElementById('eventBanner').hidden"))
    # the event length is configurable: a short test event works the same way
    pg3=ctx.new_page(); pg3.route('**/event-config.js', cfg_route({'id':'sandfall','name':'SANDFALL','start':(now-timedelta(minutes=1)).isoformat(),'end':(now+timedelta(minutes=5)).isoformat()}))
    pg3.goto('http://localhost:8790/t.html'); pg3.wait_for_function("!document.getElementById('playBtn').disabled"); pg3.wait_for_timeout(300)
    ok('a short test window runs the event', pg3.evaluate("window.__s2.getSkin()")=='dunewraith')
    ok('no page errors', not errs, errs); b.close()
print('ALL PASSED' if all(R) else 'FAILURES')
