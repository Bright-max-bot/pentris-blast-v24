import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for (w,h) in [(390,800),(360,480),(360,640)]:
            c = await b.new_context(viewport={'width':w,'height':h}); P = await c.new_page()
            await P.goto('http://localhost:8790/t.html'); await P.wait_for_function("!document.getElementById('playBtn').disabled")
            await P.evaluate("window.__t.showMenu()"); await P.wait_for_timeout(1200)
            r = await P.evaluate("""(()=>{let mx=0,mn=1e9,who='';document.querySelectorAll('#menu button, #menu .pcard, #menu .hero, #menu .menu-foot').forEach(e=>{if(e.hidden||!e.offsetParent&&e.id!=='mFoot')return;const r=e.getBoundingClientRect();if(!r.height)return;if(r.bottom>mx){mx=r.bottom;who=e.id||e.className}mn=Math.min(mn,r.top)});return {top:Math.round(mn),bottom:Math.round(mx),who,vh:innerHeight}})()""")
            print(w,h,r)
            await P.screenshot(path=f'menu_{w}x{h}.png'); await c.close()
        await b.close()
asyncio.run(main())
