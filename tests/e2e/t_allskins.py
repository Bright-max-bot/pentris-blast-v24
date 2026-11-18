from playwright.sync_api import sync_playwright
F=[]
def ok(n,c,x=''):
    if not c: print('FAIL',n,x); F.append(n)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']); c=b.new_context(viewport={'width':390,'height':800}); pg=c.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled")
    E=pg.evaluate
    ids=E("window.__t.SKINS.map(k=>k.id)"); print(len(ids),'skins')
    fams=E("(()=>Object.fromEntries(window.__t.SKINS.map(k=>[k.id,window.__s2.famOf(k.id)])))()")
    ok('every skin has a family (or is classic)', all(v!='classic' or k=='classic' for k,v in fams.items()), [k for k,v in fams.items() if v=='classic'])
    E("window.__t.initAudio()"); pg.wait_for_timeout(300)
    print('audio state', E("window.__t.audio.ctx.state"))
    prof=E("(()=>Object.fromEntries(window.__t.SKINS.map(k=>{const p=window.__s2.sndProfile(k.id);return [k.id,[p.fam,p.root,p.sc.join(',')]]})))()")
    sigs={}
    for sid in ids:
        E(f"window.__t.startGame(); window.__t.setSkin('{sid}'); window.__t.settings.calm=false; window.__t.settings.sfx=true;")
        # place
        E("""()=>{const t=window.__t; t.setGrid(['........','........','........','........','........','........','........','.#######']); t.setTray([0,0,0]); t.setScore(0); t.setCombo(0)}""" if False else "0")
        r=E("""(()=>{const t=window.__t; t.particles.length=0; t.setGrid(['........','........','........','........','........','........','######..','######..']);
          const d=t.SHAPES.findIndex(s=>s.cells.length===4&&Math.max(...s.cells.map(c=>c[0]))===1&&Math.max(...s.cells.map(c=>c[1]))===1);
          t.setTray([d,d,d]); t.setScore(0); t.setCombo(0); t.placePiece(0,6,6);
          return {anims:window.__s2.getAnims().map(a=>a.ov), parts:t.particles.length, kinds:[...new Set(t.particles.map(p=>p.k))]};})()""")
        sigs[sid]=r
        pg.wait_for_timeout(60)
        # combo / streak / bomb / perfect
        E("""(()=>{const t=window.__t; t.setCombo(3); t.setGrid(['........','........','........','........','........','........','........','.#######']); const d=t.SHAPES.findIndex(s=>s.cells.length===1); t.setTray([d,d,d]); t.placePiece(0,0,7);})()""")  # clear w/ combo, perfect
        E("""(()=>{const t=window.__t; t.setGrid(['........','........','........','...##...','...##...','........','........','........']); t.setTray([null,null,null]); t.tray[0]=t.makeBomb(); t.placePiece(0,3,3);})()""")
        pg.wait_for_timeout(120)
        # draw a few frames while animations run
        pg.wait_for_timeout(400)
    for sid,r in sigs.items():
        fam=fams[sid]
        if fam not in ('cat',): ok(f'{sid} ({fam}) spawns signature anim', len(r['anims'])>0, r)
    print('families:', sorted(set(fams.values())))
    print('errors', errs); ok('no page errors', not errs, errs)
    # unique sound profiles
    keys=[tuple(v) for v in prof.values()]; print('unique sound profiles:', len(set(keys)), 'of', len(keys))
    b.close()
print('FAILURES',len(F))
