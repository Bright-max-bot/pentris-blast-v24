import asyncio, json, sys
from playwright.async_api import async_playwright
URL = 'http://localhost:8790/t.html'
errs = []
async def pair(A, B, vsname=('Alice','Bob')):
    await A.click('#mVsBtn'); await A.fill('#vsName', vsname[0]); await A.click('#vsHost')
    await A.wait_for_function("/^\\d{3} \\d{3}$/.test(document.getElementById('hostPin').textContent)", timeout=30000)
    pin = (await A.inner_text('#hostPin')).replace(' ', '')
    await B.click('#mVsBtn'); await B.fill('#vsName', vsname[1]); await B.click('#vsJoin'); await B.type('#joinPin', pin); await B.click('#joinPinGo')
    for pg in (A, B): await pg.wait_for_function("window.__t.net.open", timeout=20000)
    await A.click('#vsStart')
    for pg in (A, B): await pg.wait_for_function("window.__t.state==='play'", timeout=8000)
PLACE = """(n) => { const t = window.__t; let done = 0; for (let k = 0; k < n; k++) { const i = t.tray.findIndex(Boolean); if (i < 0) break; const p = t.tray[i]; let ok = false;
  for (let y = 0; y <= 8 - p.h && !ok; y++) for (let x = 0; x <= 8 - p.w && !ok; x++) if (t.fits(p, x, y)) { t.placePiece(i, x, y); ok = true; done++; } if (!ok) break; } return done; }"""
SAME = "JSON.stringify([window.__t.boardRows().join(''), window.__t.proto.tx, window.__t.proto.rx, window.__t.proto.out.length, (window.__t.mp.opp.rows||[]).join('')])"
async def snap(A, B):
    a = json.loads(await A.evaluate(SAME)); b = json.loads(await B.evaluate(SAME)); return a, b
def same(a, b):  # A's own board == B's shadow of A, and sequence counters match
    return a[0] == b[4] and a[1] == b[2]
async def mkpair(b, init=None):
    mk = lambda: b.new_context(viewport={'width':390,'height':800}, device_scale_factor=2, has_touch=True)
    cA, cB = await mk(), await mk()
    if init:
        for c in (cA, cB): await c.add_init_script(init)
    A, B = await cA.new_page(), await cB.new_page()
    for n, pg in (('A', A), ('B', B)): pg.on('pageerror', lambda e, n=n: errs.append(n + ': ' + str(e))); await pg.goto(URL)
    return A, B
async def main():
    part = sys.argv[1] if len(sys.argv) > 1 else 'core'
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--disable-features=WebRtcHideLocalIpsWithMdns'])
        if part == 'core':
            WRAP = "(() => { window.__frames = []; const ch = window.__t.net.ch, send = ch.send.bind(ch); ch.send = d => { window.__frames.push(d); return send(d); }; })()"
            A, B = await mkpair(b); await pair(A, B); await A.evaluate(WRAP)
            await A.wait_for_timeout(5500)
            print('T1 idle 5.5s, frames sent:', await A.evaluate("window.__frames.map(f => JSON.parse(f).t).join(',')"))
            print('T1 A link:', await A.evaluate("JSON.stringify(window.__t.netInfo())"), '| B link:', await B.evaluate("JSON.stringify(window.__t.netInfo())"))
            await B.screenshot(path='net_panel.png')
            await A.evaluate("window.__frames = []"); n = await A.evaluate(PLACE, 14); await A.wait_for_timeout(1500)
            fr = [json.loads(f) for f in await A.evaluate("window.__frames")]; ev = [f for f in fr if f['t'] in ('p', 'b', 'pb', 'pr', 'pu', 'sn')]
            sizes = [len(json.dumps(f, separators=(',', ':'))) for f in ev]
            a, bb = await snap(A, B); print('T2 %d placements -> %d event frames, avg %.0f bytes | shadow == real board: %s | outbox drained: %s | snapshot requested: %s' % (n, len(ev), sum(sizes)/max(1, len(sizes)), same(a, bb), a[3] == 0, await B.evaluate("window.__t.proto.rqAt > 0")))
            print('   sample event:', json.dumps(ev[0], separators=(',', ':')), '| a full board snapshot would be', len(json.dumps({'t': 'sn', 'r': ['.' * 8] * 8}, separators=(',', ':'))), 'bytes')
            await A.context.close(); await B.context.close()
            # T3 duplicate + out-of-order delivery (fresh match)
            A, B = await mkpair(b); await pair(A, B); await A.evaluate(WRAP)
            await B.evaluate("window.__t.net.hole = true"); await A.evaluate("window.__frames = []"); k = await A.evaluate(PLACE, 3)
            fr = await A.evaluate("window.__frames.filter(f => JSON.parse(f).q)"); await B.evaluate("window.__t.net.hole = false")
            print('T3 A made %d moves, captured %d sequenced frames' % (k, len(fr)))
            await B.evaluate("(fr) => { const o = window.__t.onWire; [2, 1, 1, 0, 2, 0, 1].forEach(i => o(fr[i])); }", fr)
            a, bb = await snap(A, B); print('T3 delivered as 3,2,2,1,3,1,2 -> shadow == real:', same(a, bb), '| B applied up to', bb[2], 'of', a[1], '| duplicates dropped:', await B.evaluate("window.__t.proto.dup"))
            await A.context.close(); await B.context.close()
            # T4 packet loss then recovery
            A, B = await mkpair(b); await pair(A, B)
            await A.evaluate("window.__t.net.hole = true"); m = await A.evaluate(PLACE, 3); await A.wait_for_timeout(3800)
            a, bb = await snap(A, B); print('T4 during loss: %d moves queued, unacked in outbox: %d, B shows them: %s' % (m, a[3], same(a, bb)))
            await A.evaluate("window.__t.net.hole = false"); await A.wait_for_timeout(3500)
            a, bb = await snap(A, B); print('T4 after link returns: B up to date:', same(a, bb), '| outbox drained:', a[3] == 0, '| duplicates dropped by B:', await B.evaluate("window.__t.proto.dup"))
            await A.context.close(); await B.context.close()
            # T5 high latency
            A, B = await mkpair(b); await pair(A, B)
            await A.evaluate("(() => { const ch = window.__t.net.ch, o = ch.onmessage; window.__orig = o; ch.onmessage = e => setTimeout(() => o(e), 220); })()")
            ms = await A.evaluate("(() => { const s = performance.now(); (" + PLACE + ")(3); return performance.now() - s; })()")
            await A.wait_for_timeout(9000)
            print('T5 +220 ms on the link: 3 local moves took %.1f ms | measured:' % ms, await A.evaluate("JSON.stringify(window.__t.netInfo())"))
            await A.evaluate("(() => { window.__t.net.ch.onmessage = window.__orig; })()"); await A.wait_for_timeout(12000)
            print('T5 delay removed:', await A.evaluate("JSON.stringify(window.__t.netInfo())"))
            await A.context.close(); await B.context.close()
            # T6 undo / power-up events and independent game over
            A, B = await mkpair(b); await pair(A, B)
            await B.evaluate(PLACE, 3); await B.evaluate("window.__t.undoMove()"); await B.wait_for_timeout(900)
            a, bb = await snap(B, A); print('T6 undo event keeps the shadow exact:', same(a, bb))
            await A.evaluate("window.__t.setScore(33); window.__t.gameOver()"); await B.wait_for_timeout(600)
            print('T6 A out of moves -> B state:', await B.evaluate("window.__t.state"), '| B sees A over:', await B.evaluate("window.__t.mp.opp.over"), '| B can still play:', await B.evaluate(PLACE, 1) == 1)
            await B.evaluate("window.__t.setScore(500); window.__t.gameOver()"); await A.wait_for_timeout(600); print('T6 final:', await A.inner_text('#oTitle'), '/', await B.inner_text('#oTitle'))
        elif part == 'drop':
            A, B = await mkpair(b); await pair(A, B)
            for pg in (A, B): await pg.evaluate("window.__t.NET.DEAD_MS = 3500; window.__t.NET.GRACE_MS = 14000; window.__t.NET.PING_MS = 1000")
            await A.wait_for_timeout(1500)
            # T7: A's link dies for ~7 s while both keep playing
            await A.evaluate("window.__t.net.hole = true")
            ma = await A.evaluate(PLACE, 3); mb = await B.evaluate(PLACE, 3)
            await B.wait_for_function("window.__t.net.state === 'reconnecting'", timeout=9000)
            print('T7 B notices silence -> link state:', await B.evaluate("window.__t.net.state"), '| text:', await B.inner_text('#oNetTxt'), '| B game state:', await B.evaluate("window.__t.state"))
            await B.screenshot(path='net_reconnecting.png')
            mb2 = await B.evaluate(PLACE, 2); print('T7 B keeps playing during the interruption (%d more moves), A also queued %d' % (mb2, ma))
            await A.wait_for_timeout(2500); await A.evaluate("window.__t.net.hole = false")
            await B.wait_for_function("window.__t.net.state === 'open'", timeout=9000); await A.wait_for_timeout(3000)
            a, bb = await snap(A, B); c, d = await snap(B, A)
            print('T7 after reconnect: A board mirrored on B:', same(a, bb), '| B board mirrored on A:', same(c, d), '| outboxes:', a[3], c[3], '| state', await A.evaluate("window.__t.net.state"), await B.evaluate("window.__t.net.state"))
            # T8: link stays down past the grace period: not a defeat
            await A.evaluate("window.__t.net.hole = true"); await B.wait_for_function("window.__t.net.state === 'lost'", timeout=30000)
            print('T8 after grace: B opp gone:', await B.evaluate("window.__t.mp.opp.gone"), '| B still playing:', await B.evaluate("window.__t.state"), '| text:', await B.inner_text('#oNetTxt'))
            await B.evaluate("window.__t.gameOver()"); await B.wait_for_timeout(300); print('T8 B result card:', await B.inner_text('#oTitle'), '|', await B.inner_text('#oNote'))
            # T9: friend closes the tab
            A2, B2 = await mkpair(b); await pair(A2, B2); await A2.close(); await B2.wait_for_timeout(1500)
            print('T9 friend closed tab -> B:', await B2.evaluate("[window.__t.mp.opp.gone, window.__t.state, window.__t.net.state]"))
        elif part == 'turn':
            init = "localStorage.setItem('pentrisBlastSave', JSON.stringify({schema:2,rev:1,epoch:0,updated:1,stats:{},unlocked:{classic:true},settings:{name:'',turnUrl:'turn:127.0.0.1:3478',turnUser:'pb',turnPass:'secret',relay:true}}));"
            A, B = await mkpair(b, init)
            print('ICE config:', await A.evaluate("JSON.stringify(window.__t.iceConfig())"))
            await pair(A, B); await A.wait_for_timeout(2500)
            for n, pg in (('A', A), ('B', B)): print('TURN', n, await pg.evaluate("JSON.stringify(window.__t.netInfo())"))
            for pg in (A, B): await pg.evaluate("window.__t.NET.GRACE_MS = 70000; window.__t.NET.RESTART_MS = 5000")
            print('moves over relay:', await A.evaluate(PLACE, 4)); await A.wait_for_timeout(800); a, bb = await snap(A, B); print('shadow == real over relay:', same(a, bb))
            print('RELAY-GO-DOWN'); sys.stdout.flush()
            await A.wait_for_timeout(int(sys.argv[2]) * 1000 if len(sys.argv) > 2 else 20000)
            print('relay state during outage: A', await A.evaluate("window.__t.net.state"), 'B', await B.evaluate("window.__t.net.state"), '| playing:', await B.evaluate("window.__t.state"))
            await A.evaluate(PLACE, 2); await B.evaluate(PLACE, 2)
            print('RELAY-COMES-BACK'); sys.stdout.flush()
            try:
                await B.wait_for_function("window.__t.net.state === 'open'", timeout=60000); await A.wait_for_function("window.__t.net.state === 'open'", timeout=5000)
                await A.wait_for_timeout(3500); a, bb = await snap(A, B); c, d = await snap(B, A)
                print('RECONNECTED through restarted relay. mirrors ok:', same(a, bb), same(c, d), '| route:', await A.evaluate("window.__t.net.route"))
            except Exception as e: print('did not reconnect:', await A.evaluate("window.__t.net.state"), await B.evaluate("window.__t.net.state"))
        print('errors:', errs)
        await b.close()
asyncio.run(main())
