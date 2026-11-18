"""PWA checks: manifest, icons, service worker registration, offline start, and that online-only paths are not cached."""
import json, struct, urllib.request
from playwright.sync_api import sync_playwright
B = 'http://localhost:8790'
R = []
def ok(n, c, d=''): R.append(c); print(('PASS ' if c else 'FAIL ') + n + ('' if c else ' :: ' + str(d)))
def get(p): return urllib.request.urlopen(B + p).read()
def png_size(b): return struct.unpack('>II', b[16:24])
m = json.loads(get('/manifest.webmanifest'))
ok('manifest core fields', m['id'] == '/' and m['start_url'] == '/' and m['scope'] == '/' and m['display'] == 'standalone' and m['orientation'] == 'portrait', m)
ok('manifest colours match the game (#0e1013)', m['background_color'] == '#0e1013' and m['theme_color'] == '#0e1013')
ok('manifest short_name fits (<= 12)', len(m['short_name']) <= 12, m['short_name'])
for i in m['icons']:
    w, h = map(int, i['sizes'].split('x')); ok('icon ' + i['src'] + ' (' + i['purpose'] + ') is really ' + i['sizes'], png_size(get(i['src'])) == (w, h))
ok('has 192 and 512 icons, both any and maskable', {(i['sizes'], i['purpose']) for i in m['icons']} >= {('192x192', 'any'), ('512x512', 'any'), ('192x192', 'maskable'), ('512x512', 'maskable')})
ok('assetlinks.json is valid JSON', isinstance(json.loads(get('/.well-known/assetlinks.json')), list))
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 800}); pg = c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m_: errs.append(m_.text) if m_.type == 'error' else None)
    pg.goto(B + '/index.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled")
    ok('manifest link present', pg.evaluate("document.querySelector('link[rel=manifest]').getAttribute('href')") == '/manifest.webmanifest')
    ok('service worker registers and activates', pg.evaluate("navigator.serviceWorker.ready.then(r => !!r.active)"))
    pg.reload(); pg.wait_for_function("!document.getElementById('playBtn').disabled"); pg.wait_for_timeout(500)
    ok('page is controlled by the worker after reload', pg.evaluate("!!navigator.serviceWorker.controller"))
    keys = pg.evaluate("caches.keys().then(ks => Promise.all(ks.map(k => caches.open(k).then(c => c.keys()).then(r => r.map(x => new URL(x.url).pathname)))))")
    cached = [x for ks in keys for x in ks]
    ok('page and icons cached', '/' in cached and '/icons/icon-192.png' in cached, cached)
    ok('no /api/ or analytics paths in the cache', not any(x.startswith('/api/') or x.startswith('/_vercel/') for x in cached), cached)
    c.set_offline(True); pg.reload(); pg.wait_for_function("!document.getElementById('playBtn').disabled", timeout=8000)
    ok('game starts offline', pg.evaluate("document.getElementById('playBtn') !== null && !document.getElementById('playBtn').disabled"))
    pg.evaluate("document.getElementById('playBtn').click()"); pg.wait_for_timeout(800)
    ok('can start playing offline', pg.evaluate("!!document.querySelector('canvas')"))
    c.set_offline(False)
    bad = [e for e in errs if 'insights' not in e and 'ERR_INTERNET_DISCONNECTED' not in e and 'Failed to load resource' not in e]
    ok('no page errors', not bad, bad)
    b.close()
print('FAILURES', R.count(False))
