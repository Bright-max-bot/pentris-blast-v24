import asyncio, json, urllib.request
from playwright.async_api import async_playwright
URL = 'http://localhost:8790/t.html'
res, errs = [], []
def ok(n, c, x=''): res.append(('PASS ' if c else 'FAIL ') + n + ((' :: ' + str(x)) if x != '' else ''))
def posts(): return len([c for c in ctl()['calls'] if c['method'] == 'POST'])
def ctl(**kw): return json.loads(urllib.request.urlopen('http://localhost:8790/__ctl?v=' + urllib.parse.quote(json.dumps(kw))).read())
import urllib.parse
async def newpage(b, name='A'):
    c = await b.new_context(viewport={'width': 390, 'height': 800}, has_touch=True); P = await c.new_page()
    P.on('pageerror', lambda e: errs.append(name + ':' + str(e))); await P.goto(URL); await P.wait_for_function("!document.getElementById('playBtn').disabled"); return P
async def pair(A, B):
    await A.click('#mVsBtn'); await A.fill('#vsName', 'Al'); await A.click('#vsHost')
    await A.wait_for_function("/^\\d{3} \\d{3}$/.test(document.getElementById('hostPin').textContent)", timeout=10000)
    pin = (await A.inner_text('#hostPin')).replace(' ', '')
    await B.click('#mVsBtn'); await B.fill('#vsName', 'Bo'); await B.click('#vsJoin'); await B.type('#joinPin', pin); await B.click('#joinPinGo')
    for pg in (A, B): await pg.wait_for_function("window.__t.net.open", timeout=25000)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--disable-features=WebRtcHideLocalIpsWithMdns'])
        # 1 POST + validation + ready
        ctl(mode='ok', rewrite=True, expiry=None, cred=None, calls=[])
        A = await newpage(b); await A.wait_for_function("window.__t.turnState.status === 'ready'", timeout=8000)
        st = json.loads(await A.evaluate("JSON.stringify(window.__t.turnState)")); calls = ctl()['calls']
        ok('credentials requested with POST + JSON content type, once at load', len(calls) == 1 and calls[0]['method'] == 'POST' and calls[0]['ct'].startswith('application/json'), calls)
        ok('parsed iceServers: TURN entry has username/credential, STUN entry has none', st['n'] == 2 and st['servers'][1]['username'] == 'pb' and 'username' not in st['servers'][0], st['servers'])
        cfg = json.loads(await A.evaluate("JSON.stringify(window.__t.iceConfig(window.__t.turnState.servers))"))
        ok('Google STUN kept as fallback in RTCPeerConnection config', any('stun.l.google.com' in u for s in cfg['iceServers'] for u in (s['urls'] if isinstance(s['urls'], list) else [s['urls']])) and cfg['iceTransportPolicy'] == 'all', cfg['iceTransportPolicy'])
        cfg2 = json.loads(await A.evaluate("(() => { window.__t.settings.relay = true; const c = JSON.stringify(window.__t.iceConfig(window.__t.turnState.servers)); window.__t.settings.relay = false; return c; })()"))
        ok('relay-only option sets iceTransportPolicy=relay', cfg2['iceTransportPolicy'] == 'relay')
        await A.evaluate("document.getElementById('mSetBtn').click()"); await A.wait_for_timeout(200)
        ok('settings panel shows credentials ready', 'ready' in (await A.inner_text('#turnStatus')).lower(), await A.inner_text('#turnStatus'))
        try: urllib.request.urlopen('http://localhost:8790/api/turn'); g = 200
        except urllib.error.HTTPError as e: g = e.code
        ok('GET /api/turn is refused (405)', g == 405, g)
        # session cache: reload should not call API again
        await A.reload(); await A.wait_for_function("!document.getElementById('playBtn').disabled"); await A.wait_for_function("window.__t.turnState.status === 'ready'")
        ok('reload in the same tab reuses cached credentials (no new API call)', posts() == 1, posts())
        # 2 expiry refresh
        await A.evaluate("window.__t.forceTurnExpire()"); await A.evaluate("window.__t.getTurnServers()")
        ok('credentials near expiry are re-requested (POST)', posts() == 2, posts())
        await A.context.close()
        # 3 malicious/garbage response
        ctl(mode='garbage', calls=[]); A = await newpage(b); await A.wait_for_timeout(800)
        st = json.loads(await A.evaluate("JSON.stringify(window.__t.turnState)"))
        ok('invalid ICE URLs rejected: no relay servers kept, status error', st['n'] == 0 and st['status'] == 'error', st['note'])
        await A.context.close()
        # 4 API down: game still works
        ctl(mode='down', calls=[]); A = await newpage(b); await A.wait_for_timeout(800)
        st = json.loads(await A.evaluate("JSON.stringify(window.__t.turnState)"))
        ok('API outage handled: status error, no crash', st['status'] == 'error' and not errs, (st['note'], errs))
        await A.evaluate("window.__t.startGame()"); n = await A.evaluate("(() => { const t = window.__t; let d = 0; for (let k = 0; k < 3; k++) { const i = t.tray.findIndex(Boolean); const p = t.tray[i]; let done = false; for (let y = 0; y <= 8 - p.h && !done; y++) for (let x = 0; x <= 8 - p.w && !done; x++) if (t.fits(p, x, y)) { t.placePiece(i, x, y); done = true; d++; } } return d; })()")
        ok('game fully playable while relay is unavailable', n == 3, n)
        await A.context.close()
        # 5 rate limit response with Retry-After
        ctl(mode='rl', calls=[]); A = await newpage(b); await A.wait_for_timeout(800)
        st = json.loads(await A.evaluate("JSON.stringify(window.__t.turnState)")); ok('429 handled, message shown from API', st['status'] == 'error' and 'many' in st['note'].lower(), st['note'])
        n0 = len(ctl()['calls']); await A.evaluate("window.__t.getTurnServers(); window.__t.getTurnServers();"); await A.wait_for_timeout(300)
        ok('client backs off (no hammering during Retry-After)', len(ctl()['calls']) == n0, (n0, len(ctl()['calls'])))
        await A.context.close()
        # 6 connecting state + direct P2P
        ctl(mode='ok', calls=[], rewrite=True, cred=None)
        A = await newpage(b, 'A'); B = await newpage(b, 'B')
        ok('idle state reads Disconnected', json.loads(await A.evaluate("JSON.stringify(window.__t.netInfo())"))['text'] == 'Disconnected')
        await pair(A, B); await A.wait_for_timeout(5500)
        ia = json.loads(await A.evaluate("JSON.stringify(window.__t.netInfo())")); ib = json.loads(await B.evaluate("JSON.stringify(window.__t.netInfo())"))
        ok('direct connection verified from getStats: Direct P2P', 'Direct P2P' in ia['text'] and 'Direct P2P' in ib['text'], (ia, ib))
        await A.context.close(); await B.context.close()
        # 7 relay-only through local TURN
        A = await newpage(b, 'A'); B = await newpage(b, 'B')
        for pg in (A, B): await pg.evaluate("window.__t.settings.relay = true")
        await pair(A, B); await A.wait_for_timeout(5500)
        ia = json.loads(await A.evaluate("JSON.stringify(window.__t.netInfo())")); ib = json.loads(await B.evaluate("JSON.stringify(window.__t.netInfo())"))
        ok('relay-only: selected pair verified as TURN Relay on both sides', 'TURN Relay' in ia['text'] and 'TURN Relay' in ib['text'], (ia, ib))
        await A.context.close(); await B.context.close()
        # 8 Check relay button: good and bad credentials
        A = await newpage(b); await A.evaluate("document.getElementById('mSetBtn').click()"); await A.click('#turnCheck'); await A.wait_for_function("/Relay works|no address/.test(document.getElementById('turnStatus').textContent)", timeout=15000)
        ok('Check relay: real relay allocation succeeds', 'Relay works' in await A.inner_text('#turnStatus'), await A.inner_text('#turnStatus'))
        await A.context.close()
        ctl(cred='wrong-password'); A = await newpage(b); await A.evaluate("document.getElementById('mSetBtn').click()"); await A.click('#turnCheck'); await A.wait_for_function("/Relay works|no address/.test(document.getElementById('turnStatus').textContent)", timeout=15000)
        ok('Check relay: wrong credential is reported honestly (no false success)', 'Relay works' not in await A.inner_text('#turnStatus'), await A.inner_text('#turnStatus'))
        ctl(cred=None)
        await A.context.close()
        ok('no script errors', not errs, errs)
        print('\n'.join(res)); print('FAILED' if any(r.startswith('FAIL') for r in res) else 'ALL PASSED')
        await b.close()
asyncio.run(main())
