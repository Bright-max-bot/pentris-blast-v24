import asyncio, json, sys
sys.argv = ['x', 'none']
src = open('run25net.py').read().split("async def main")[0]
exec(src)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--disable-features=WebRtcHideLocalIpsWithMdns'])
        A, B = await mkpair(b); await pair(A, B)
        await A.wait_for_timeout(5500)
        print('states', await A.evaluate("window.__t.state"), await B.evaluate("window.__t.state"))
        await A.evaluate(PLACE, 3); await B.wait_for_timeout(800)
        # A runs out of moves
        await A.evaluate("window.__t.gameOver()"); await A.wait_for_timeout(600)
        print('A spectating:', await A.evaluate("!document.getElementById('spec').hidden"), '| B still playing:', await B.evaluate("window.__t.state"))
        # B keeps playing; A should mirror B's board live
        await B.evaluate(PLACE, 4); await A.wait_for_timeout(1200)
        ra = await A.evaluate("window.__t.mp.opp.rows"); rb = await B.evaluate("window.__t.boardRows()")
        print('A sees B board identical:', ra == rb, '| score shown', await A.evaluate("document.getElementById('specOpp').textContent"), 'B score', await B.evaluate("window.__t.score"))
        await A.screenshot(path='spec_net_A.png')
        # A queues rematch, B finishes
        await A.click('#specRematch'); await A.wait_for_timeout(500)
        await B.evaluate("window.__t.gameOver()"); await B.wait_for_timeout(1500)
        print('A result card:', await A.evaluate("({spec:!document.getElementById('spec').hidden,t:document.getElementById('oTitle').textContent,note:document.getElementById('oNote').textContent})"))
        print('B result card:', await B.evaluate("({t:document.getElementById('oTitle').textContent,note:document.getElementById('oNote').textContent})"))
        await B.evaluate("document.getElementById('rematchBtn').click()"); await A.wait_for_timeout(3000)
        print('rematch started:', await A.evaluate("[window.__t.state, window.__t.mp.match, !document.getElementById('spec').hidden]"), await B.evaluate("[window.__t.state, window.__t.mp.match]"))
        await b.close()
asyncio.run(main())
