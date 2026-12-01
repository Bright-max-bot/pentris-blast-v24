from playwright.sync_api import sync_playwright
F=[]
def ok(n,c,x=''):
    print(('PASS ' if c else 'FAIL ')+n, '' if c else x); 
    if not c: F.append(n)
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(); pg=c.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    logs=[]; pg.on('console',lambda m: logs.append(m.text))
    def load():
        pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled"); pg.wait_for_timeout(300)
    load()
    E=lambda js: pg.evaluate(js)
    ok('PB.dev exists, G not global', E("typeof PB.dev.help==='function' && typeof window.G==='undefined'"))
    ok('PB is read-only', E("(()=>{try{PB=1}catch(e){} return typeof PB.dev==='object'})()"))
    s0=E("JSON.stringify(window.__t.prog.stats)")
    E("window.__t.prog.stats.games=7; window.__t.prog.stats.lines=33")
    r=E("PB.dev.unlockAchievement('d2')"); ok('unlock d2 ok', r['ok'] and r['reward']=='sorcerer', r)
    ok('d2 recorded + sorcerer unlocked', E("window.__t.prog.chal.d2===true && window.__t.prog.unlocked.sorcerer===true"))
    ok('other achievements untouched', E("Object.keys(window.__t.prog.chal).filter(k=>k!=='d2').length===0"))
    ok('stats untouched', E("window.__t.prog.stats.games===7 && window.__t.prog.stats.lines===33"))
    pg.wait_for_timeout(1200); load()
    ok('persists after refresh', E("window.__t.prog.chal.d2===true && window.__t.prog.unlocked.sorcerer===true && window.__t.prog.stats.games===7"), E("JSON.stringify(window.__t.prog.chal)"))
    r=E("PB.dev.unlockAchievement('d2')"); ok('repeat unlock is harmless', r['ok'] and r.get('already'))
    r=E("PB.dev.unlockAchievement('zzz')"); ok('invalid achievement error', not r['ok'] and 'Valid ids' in r['message'])
    r=E("PB.dev.unlockSkin('nope')"); ok('invalid skin error', not r['ok'] and 'Valid ids' in r['message'])
    r=E("PB.dev.resetAchievement('nope')"); ok('invalid reset error', not r['ok'])
    # second achievement to check reset isolation
    E("PB.dev.unlockAchievement('d1')")
    r=E("PB.dev.resetAchievement('d2')"); ok('reset d2', r['ok'] and r['skinLocked']=='sorcerer', r)
    ok('reset affects only d2', E("window.__t.prog.chal.d2===undefined && window.__t.prog.chal.d1===true && window.__t.prog.unlocked.sorcerer!==true && window.__t.prog.unlocked.regent===true"))
    pg.wait_for_timeout(1200); load()
    ok('reset persists after refresh (not resurrected)', E("window.__t.prog.chal.d2===undefined && !window.__t.prog.unlocked.sorcerer && window.__t.prog.chal.d1===true"), E("JSON.stringify([window.__t.prog.chal,window.__t.prog.unlocked])"))
    # skins
    E("PB.dev.unlockSkin('sorcerer')"); ok('unlockSkin', E("window.__t.prog.unlocked.sorcerer===true && !window.__t.prog.chal.d2"))
    E("window.__t.setSkin('sorcerer')")
    r=E("PB.dev.lockSkin('sorcerer')"); ok('lockSkin + falls back to classic', r['ok'] and E("window.__t.prog.unlocked.sorcerer!==true && window.__t.prog.skin==='classic'"), r)
    r=E("PB.dev.lockSkin('classic')"); ok('classic cannot be locked', not r['ok'])
    pg.wait_for_timeout(1200); load(); ok('lock persists', E("!window.__t.prog.unlocked.sorcerer"))
    # lock a challenge skin whose achievement is done
    E("PB.dev.unlockAchievement('d2')"); E("PB.dev.lockSkin('sorcerer')")
    E("window.__t.checkUnlocks()"); ok('locked challenge skin is not handed back', E("!window.__t.prog.unlocked.sorcerer && !window.__t.prog.chal.d2"))
    r=E("PB.dev.unlockAllSkins()"); ok('unlock all skins', E("window.__t.SKINS.every(k=>window.__t.prog.unlocked[k.id])"), r)
    pg.wait_for_timeout(1200); load(); ok('all skins persist', E("window.__t.SKINS.every(k=>window.__t.prog.unlocked[k.id])"))
    r=E("PB.dev.unlockAllAchievements()"); ok('unlock all achievements', E("window.__t.CHALLENGES.every(c=>window.__t.prog.chal[c.id])"), r)
    ok('lists + state + stats', E("PB.dev.listAchievements().length>10 && PB.dev.listSkins().length===46 && PB.dev.getGameState().screen && PB.dev.getPlayerStats().stats.games===7"))
    E("PB.dev.help()")
    # blocked in versus
    E("window.__s.startMatch(5)"); r=E("PB.dev.unlockSkin('neon')"); ok('refused during versus', not r['ok'] and 'versus' in r['message'])
    # gameplay still normal
    load(); E("window.__t.startGame()"); pg.wait_for_timeout(200)
    E("window.__t.setGrid(['........']*7+['.#######']); window.__t.setTray([0,0,0]); window.__t.setScore(0); window.__t.setCombo(0)")
    print('errors',errs); ok('no page errors', not errs)
    b.close()
print('FAILURES',len(F))
