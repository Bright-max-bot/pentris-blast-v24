from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':420,'height':900})
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_timeout(800)
    # unlock all for visual
    pg.evaluate("()=>{const t=window.__t; t.prog.unlocked={}; }")
    pg.click('#mSkinBtn'); pg.wait_for_timeout(400)
    print('locked cards',pg.evaluate("document.querySelectorAll('#skinList .skin').length"), pg.evaluate("[...document.querySelectorAll('.skin-head')].map(h=>h.innerText.replace(/\\n/g,' '))"))
    pg.evaluate("()=>{}")
    # unlock everything and re-render
    pg.evaluate("""()=>{const t=window.__t; ['ice','brick','circuit','bubble','lava','sunset','obsidian','prism','jade','marble','steel','aurora','toxic','royal','facet','crystal','inferno','void','diamond','celestial','candy','wood','glass','neon','pixel','galaxy','gold'].forEach(k=>t.prog.unlocked[k]=true);}""")
    pg.evaluate("document.querySelectorAll('.modal.open [data-close],[data-close]').forEach(e=>e.offsetParent&&e.click())")
    pg.wait_for_timeout(200); pg.click('#mSkinBtn'); pg.wait_for_timeout(400)
    el=pg.query_selector('#skinList'); 
    pg.evaluate("document.getElementById('skinList').style.maxHeight='none';document.getElementById('skinList').parentElement.style.maxHeight='none';document.getElementById('skinList').parentElement.style.overflow='visible'")
    pg.set_viewport_size({'width':420,'height':4200}); pg.wait_for_timeout(300)
    pg.screenshot(path='skins27.png',full_page=True)
    # challenge flow: complete h5 via G.sweeps
    pg.keyboard.press('Escape')
    r=pg.evaluate("""()=>{const t=window.__t; t.G.sweeps=1; t.G.multi=4; t.G.nums=6; delete t.prog.unlocked.steel; delete t.prog.unlocked.aurora; delete t.prog.unlocked.toxic; t.prog.chal={}; 
      t.checkUnlocks && t.checkUnlocks(); return [t.prog.chal.h4,t.prog.chal.h5,t.prog.chal.h6,t.prog.unlocked.steel,t.prog.unlocked.aurora,t.prog.unlocked.toxic]}""")
    print('flow',r)
    b.close(); print('errs',errs)
