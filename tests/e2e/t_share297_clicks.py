"""Real mouse clicks on the game-over share and save buttons (not .click() from script)."""
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':481,'height':852}, accept_downloads=True); pg=ctx.new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append('PAGE '+str(e))); pg.on('console',lambda m: errs.append('CONSOLE '+m.text) if m.type=='error' else None)
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled"); pg.wait_for_timeout(400)
    pg.evaluate("window.__t.startGame()"); pg.wait_for_timeout(200)
    pg.evaluate("window.__t.setScore(550)"); pg.evaluate("window.__s2.forceOver()"); pg.wait_for_timeout(900)
    print('navigator.share:', pg.evaluate("typeof navigator.share"), 'clipboard:', pg.evaluate("typeof navigator.clipboard"))
    for id in ['shareBtn','saveBtn']:
        box=pg.locator('#'+id).bounding_box(); cx=box['x']+box['width']/2; cy=box['y']+box['height']/2
        hit=pg.evaluate("([x,y])=>{const e=document.elementFromPoint(x,y); return e? (e.id||e.className||e.tagName):'none'}", [cx,cy])
        print(id, 'box', {k:round(v) for k,v in box.items()}, 'element at centre:', hit)
        if id=='saveBtn':
            try:
                with pg.expect_download(timeout=4000) as dl:
                    pg.mouse.click(cx,cy)
                print('  download:', dl.value.suggested_filename, os.path.getsize(dl.value.path()))
            except Exception as e: print('  NO DOWNLOAD', str(e)[:120])
        else:
            pg.mouse.click(cx,cy); pg.wait_for_timeout(600)
            print('  toast:', pg.evaluate("(()=>{const t=document.getElementById('toast');return t?t.textContent+' | shown='+t.className:'no toast el'})()"))
    print('errors:', errs)
    b.close()
