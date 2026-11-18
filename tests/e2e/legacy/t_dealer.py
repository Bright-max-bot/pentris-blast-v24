import asyncio, json, sys
from playwright.async_api import async_playwright
BOT = open('bot.js').read()
GAMES = int(sys.argv[1]) if len(sys.argv) > 1 else 30
CAP = 220
async def load(b, url):
    c = await b.new_context(viewport={'width': 390, 'height': 800}); P = await c.new_page(); errs = []
    P.on('pageerror', lambda e: errs.append(str(e)))
    await P.goto(url); await P.wait_for_function("!document.getElementById('playBtn').disabled"); await P.evaluate(BOT); return P, errs
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        P4, e4 = await load(b, 'http://localhost:8790/t24.html')
        print('config            bot      games moves median score  early<30  survived220  minMob tight<=2  clearOpp  fill')
        for bot in ('novice', 'casual', 'strong'):
            r = await P4.evaluate("([k,g,c]) => window.__bot.run(k, g, c)", [bot, GAMES, CAP])
            print('%-17s %-8s %4d %6.1f %5d %6d %7d%% %9d%% %9.1f %7d%% %8s %5d%%' % ('v2.4 (uploaded)', bot, r['games'], r['moves'], r['median'], r['score'], r['early30'], r['reachedCap'], r['minMob'], r['tight'], str(r['clearOpp']) + '%', r['fill']))
        P5, e5 = await load(b, 'http://localhost:8790/t.html')
        for prof in ('beginner', 'casual', 'intermediate', 'advanced', 'expert'):
            await P5.evaluate("(d) => { window.__t.settings.diff = d; }", prof)
            for bot in ('novice', 'casual', 'strong'):
                r = await P5.evaluate("([k,g,c]) => window.__bot.run(k, g, c)", [bot, GAMES, CAP])
                print('%-17s %-8s %4d %6.1f %5d %6d %7d%% %9d%% %9.1f %7d%% %8s %5d%%' % ('v2.5 ' + prof, bot, r['games'], r['moves'], r['median'], r['score'], r['early30'], r['reachedCap'], r['minMob'], r['tight'], str(r['clearOpp']) + '%', r['fill']))
        dm = await P5.evaluate("window.__t.dealAvg"); print('avg ms per full deal at end (desktop Chromium): %.2f' % dm)
        print('errors:', e4 + e5)
        await b.close()
asyncio.run(main())
