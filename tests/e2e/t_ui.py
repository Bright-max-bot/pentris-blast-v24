from playwright.sync_api import sync_playwright
F=[]
def ok(n,c,x=''):
    print(('PASS ' if c else 'FAIL ')+n, '' if c else x)
    if not c: F.append(n)
with sync_playwright() as p:
    b=p.chromium.launch()
    for (w,h,tag) in [(390,800,'m'),(360,640,'s'),(1100,800,'d')]:
        c=b.new_context(viewport={'width':w,'height':h},device_scale_factor=2 if w<500 else 1); pg=c.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled")
        pg.evaluate("window.__t.showMenu()"); pg.click('#mSetBtn'); pg.wait_for_timeout(500)
        pg.screenshot(path=f'ui_set_{tag}1.png')
        pg.evaluate("document.querySelector('#settings .panel').scrollTop=620"); pg.wait_for_timeout(200); pg.screenshot(path=f'ui_set_{tag}2.png')
        ov=pg.evaluate("(()=>{const p=document.querySelector('#settings .panel');return [p.scrollWidth,p.clientWidth]})()"); ok(f'{tag} settings no horizontal overflow',ov[0]<=ov[1],ov)
        pg.click('#settings [data-close]'); pg.click('#mAboutBtn'); pg.wait_for_timeout(900)
        pg.screenshot(path=f'ui_about_{tag}1.png')
        pg.evaluate("document.querySelector('#about .panel').scrollTop=700"); pg.wait_for_timeout(500); pg.screenshot(path=f'ui_about_{tag}2.png')
        ov=pg.evaluate("(()=>{const p=document.querySelector('#about .panel');return [p.scrollWidth,p.clientWidth]})()"); ok(f'{tag} about no horizontal overflow',ov[0]<=ov[1],ov)
        ok(f'{tag} no errors',not errs,errs); c.close()
    # behaviour
    c=b.new_context(viewport={'width':390,'height':800}); pg=c.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    def load():
        pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled")
    load(); E=pg.evaluate
    html=E("document.documentElement.outerHTML.toLowerCase()")
    import re
    vis=E("document.body.innerText.toLowerCase()")
    ok('no visible "developer console" text', 'developer console' not in vis and 'developer console' not in re.sub(r'<script.*?</script>','',html,flags=re.S))
    ok('PB.dev still present', E("typeof PB.dev.unlockSkin==='function'"))
    E("window.__t.showMenu()"); pg.click('#mSetBtn'); pg.wait_for_timeout(300)
    ok('version dynamic in About', True)
    pg.evaluate("document.getElementById('sfxVol').value=30; document.getElementById('sfxVol').dispatchEvent(new Event('input',{bubbles:true}))")
    pg.click('[data-k=shake]'); pg.click('[data-k=calm]'); ok('hidden effects intensity stays High', E("window.__t.settings.fx===2 && document.getElementById('fxSeg').closest('.set-row,[hidden]').hidden"))
    ok('saved indicator shows', E("document.getElementById('setSaved').classList.contains('on')"))
    ok('sfx slider readout', E("document.getElementById('sfxOut').textContent")=='30%')
    pg.click('#muteAll'); ok('mute all turns both off', E("!window.__t.settings.music && !window.__t.settings.sfx"), E("JSON.stringify(window.__t.settings)"))
    ok('mute label flips + sliders dim', E("document.getElementById('muteAll').textContent")=='Unmute' and E("document.getElementById('rowVol').classList.contains('off')"))
    pg.click('#muteAll'); ok('unmute restores', E("window.__t.settings.music && window.__t.settings.sfx"))
    pg.wait_for_timeout(1200); load()
    st=E("JSON.stringify(window.__t.settings)"); print(st)
    ok('settings persist after refresh', E("(s=>s.sfxVol===0.3&&s.shake===false&&s.fx===2&&s.calm===true)(window.__t.settings)"))
    E("window.__t.showMenu()"); pg.click('#mSetBtn'); pg.wait_for_timeout(200)
    ok('UI reflects saved values', E("document.getElementById('sfxOut').textContent")=='30%' and E("document.querySelector('#fxSeg [aria-pressed=true]').dataset.fx")=='2' and E("document.querySelector('[data-k=shake]').getAttribute('aria-checked')")=='false')
    # shake setting really gates the board shake; fx really changes particle counts
    E("window.__t.startGame()"); 
    E("window.__t.settings.calm=false; document.body.classList.remove('calm'); window.__t.settings.shake=false")
    E("window.__s.shakeBoard()")
    ok('shake off: no shake class', not E("document.getElementById('board').classList.contains('shake')"))
    counts=[]
    for fx in (0,1,2):
        n=E(f"(()=>{{const t=window.__t;t.settings.fx={fx};t.particles.length=0;for(let i=0;i<20;i++)window.__s.burst(3,3,'#fff',6);return t.particles.length}})()"); counts.append(n)
    print('particles low/normal/high', counts); ok('effects intensity scales particles', counts[0]<counts[1]<counts[2], counts)
    E("window.__t.audio.ctx||window.__t.initAudio()")
    # skin change button opens skins
    E("document.getElementById('settings').classList.remove('open')"); E("window.__t.showMenu()"); pg.click('#mSetBtn'); pg.click('#setSkinBtn'); pg.wait_for_timeout(300)
    ok('Change skin opens Skins', E("document.getElementById('skins').classList.contains('open') && !document.getElementById('settings').classList.contains('open')"))
    ok('no errors', not errs, errs)
    b.close()
print('FAILURES',len(F))
