"""Update prompt (2.8.4): appears only when /version.json has a different build id, never during a game or match, Later/Reload work, bad data ignored."""
import json
from playwright.sync_api import sync_playwright
ok = 0; bad = 0
def chk(n, c, d=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, d)
VIS = "(()=>{const b=document.getElementById('updBar'); return !b.hidden && b.classList.contains('show')})()"
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 800}); pg = c.new_page(); errs = []; loads = [0]
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('load', lambda: loads.__setitem__(0, loads[0] + 1))
    mode = {'body': None, 'status': 200}
    def handler(route):
        if mode['body'] is None: route.continue_()
        else: route.fulfill(status=mode['status'], content_type='application/json', body=mode['body'])
    pg.route('**/version.json', handler)
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled")
    real = json.loads(pg.evaluate("fetch('/version.json',{cache:'no-store'}).then(r=>r.text())"))
    meta = pg.evaluate("document.querySelector('meta[name=pb-build]').content")
    chk('page build id equals the one in version.json (same deploy)', real['h'] == meta, (real, meta))
    chk('version.json carries the game version', ('v' + real['v']) in pg.evaluate("document.getElementById('setVer').textContent"))
    pg.evaluate("window.__s2.updCheck(true)"); pg.wait_for_timeout(400)
    chk('same build: no bar', not pg.evaluate(VIS))
    mode['body'] = json.dumps({'v': '9.9.9', 'h': 'aaaaaaaaaaaa'}); pg.evaluate("window.__t.startGame()"); pg.evaluate("window.__s2.updCheck(true)"); pg.wait_for_timeout(500)
    chk('new build while playing: bar stays hidden', not pg.evaluate(VIS))
    pg.evaluate("window.__t.state='paused'; window.__t.showMenu()"); pg.evaluate("window.__s2.updOffer()"); pg.wait_for_timeout(500)
    chk('back at the menu: bar appears', pg.evaluate(VIS))
    chk('bar names the new version', 'Version 9.9.9 is ready' in pg.inner_text('#updMsg'), pg.inner_text('#updMsg'))
    pg.screenshot(path='/tmp/shots/upd_bar.png')
    pg.click('#updLater'); pg.wait_for_timeout(500)
    chk('Later hides the bar', not pg.evaluate(VIS))
    pg.evaluate("window.__s2.updCheck(true)"); pg.wait_for_timeout(400)
    chk('Later is remembered for the same build', not pg.evaluate(VIS))
    mode['body'] = json.dumps({'v': '9.9.10', 'h': 'bbbbbbbbbbbb'}); pg.evaluate("window.__s2.updCheck(true)"); pg.wait_for_timeout(500)
    chk('an even newer build shows it again', pg.evaluate(VIS))
    pg.click('#updLater'); pg.wait_for_timeout(400)
    # versus match: held back
    mode['body'] = json.dumps({'v': '9.9.11', 'h': 'cccccccccccc'}); pg.evaluate("window.__t.mp.match = {}"); pg.evaluate("window.__s2.updCheck(true)"); pg.wait_for_timeout(500)
    chk('during a versus match: bar stays hidden', not pg.evaluate(VIS)); pg.evaluate("window.__t.mp.match = null"); pg.evaluate("window.__s2.upd.shown=false; clearTimeout(window.__s2.upd.timer)")
    # bad data is ignored
    for body, label in [('{"v":"<img src=x>","h":"zz"}', 'malformed id'), ('not json', 'not JSON'), ('{"h":123}', 'wrong type'), ('{}', 'empty object')]:
        mode['body'] = body; pg.evaluate("window.__s2.upd.shown=false"); pg.evaluate("window.__s2.updCheck(true)"); pg.wait_for_timeout(300)
        chk('ignored: ' + label, not pg.evaluate(VIS))
    mode['body'] = '{"h":"dddddddddddd","v":"<b>x</b>"}'; pg.evaluate("window.__s2.upd.shown=false"); pg.evaluate("window.__s2.updCheck(true)"); pg.wait_for_timeout(400)
    chk('unsafe version text is dropped, generic message used', pg.evaluate(VIS) and 'A new version is ready' in pg.inner_text('#updMsg') and '<' not in pg.inner_text('#updMsg'), pg.inner_text('#updMsg'))
    pg.click('#updLater'); pg.wait_for_timeout(400)
    mode['status'] = 500; mode['body'] = '{"h":"eeeeeeeeeeee"}'; pg.evaluate("window.__s2.upd.shown=false"); pg.evaluate("window.__s2.updCheck(true)"); pg.wait_for_timeout(300)
    chk('server error: no bar', not pg.evaluate(VIS)); mode['status'] = 200
    c.set_offline(True); pg.evaluate("window.__s2.updCheck(true)"); pg.wait_for_timeout(300); chk('offline: no bar and no error', not pg.evaluate(VIS) and not errs, errs); c.set_offline(False)
    # service worker never caches version.json
    pg.evaluate("navigator.serviceWorker.ready"); pg.wait_for_timeout(300)
    keys = pg.evaluate("caches.keys().then(ks=>Promise.all(ks.map(k=>caches.open(k).then(c=>c.keys()).then(r=>r.map(x=>new URL(x.url).pathname)))))")
    chk('/version.json is not in the cache', not any('/version.json' in x for ks in keys for x in ks), keys)
    # Reload button reloads the page
    mode['body'] = json.dumps({'v': '9.9.12', 'h': 'ffffffffffff'}); pg.evaluate("window.__s2.upd.shown=false; sessionStorage.clear()"); pg.evaluate("window.__s2.updCheck(true)"); pg.wait_for_timeout(500)
    before = loads[0]; pg.click('#updReload'); pg.wait_for_timeout(1500)
    chk('Reload button reloads the page', loads[0] > before, (before, loads[0]))
    chk('no page errors', not errs, errs)
    b.close()
print('FAILURES', bad)
