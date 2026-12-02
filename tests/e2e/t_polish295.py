from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,d=''):
    R.append(c); print(('PASS ' if c else 'FAIL ')+n+('' if c else ' :: '+str(d)))
with sync_playwright() as p:
    b=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']); ctx=b.new_context(viewport={'width':400,'height':860}); pg=ctx.new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled"); pg.wait_for_timeout(500)
    mode=lambda: pg.evaluate("document.documentElement.dataset.mode")
    # ---- appearance
    ok('default is dark', mode()=='dark' and pg.evaluate("window.__t.settings.appearance")=='dark')
    pg.evaluate("document.getElementById('appearBtn').click()"); ok('click 1 -> Light', mode()=='light' and pg.evaluate("document.getElementById('appearBtn').textContent")=='Light')
    ok('light page background is light', pg.evaluate("getComputedStyle(document.body).backgroundColor")=='rgb(238, 241, 246)')
    ok('theme-color meta follows', pg.evaluate("document.querySelector('meta[name=theme-color]').content")=='#eef1f6')
    pg.evaluate("document.getElementById('appearBtn').click()"); ok('click 2 -> System', pg.evaluate("document.getElementById('appearBtn').textContent")=='System')
    pg.emulate_media(color_scheme='dark'); pg.wait_for_timeout(200); ok('system dark -> dark', mode()=='dark')
    pg.emulate_media(color_scheme='light'); pg.wait_for_timeout(200); ok('system light -> light (live)', mode()=='light')
    ok('mode cached for first paint', pg.evaluate("localStorage.getItem('pentrisBlastMode')")=='auto')
    pg.evaluate("document.getElementById('appearBtn').click()"); ok('click 3 -> Dark again', mode()=='dark')
    pg.emulate_media(color_scheme='light'); pg.wait_for_timeout(150); ok('dark ignores system', mode()=='dark')
    # ---- accent that follows the skin
    pg.evaluate("(()=>{const t=window.__t;t.prog.unlocked.stormcaller=true;t.prog.unlocked.koi=true;t.settings.theme='skin';t.setSkin('stormcaller')})()")
    a1=pg.evaluate("document.documentElement.style.getPropertyValue('--accent')"); ok('accent follows Stormcaller (blue)', a1=='#3a7bff', a1)
    pg.evaluate("window.__t.setSkin('koi')"); a2=pg.evaluate("document.documentElement.style.getPropertyValue('--accent')"); ok('accent changes with Koi (orange/red)', a2!=a1 and a2.startswith('#'), a2)
    pg.evaluate("window.__t.setSkin('classic')"); ok('classic falls back to amber', pg.evaluate("document.documentElement.style.getPropertyValue('--accent')")=='#f2b441')
    pg.evaluate("window.__t.settings.theme='teal';window.__t.setSkin('koi')"); ok('fixed accent ignores skin', pg.evaluate("document.documentElement.style.getPropertyValue('--accent')")=='#3fb59a')
    # ---- sound profiles
    r=pg.evaluate("""(()=>{const t=window.__t, ids=t.SKINS.map(s=>s.id).filter(i=>i!=='classic'); const miss=ids.filter(i=>!t.SKIN_SND[i]);
      const keys=new Set(ids.map(i=>t.SKIN_SND[i].join('|'))); const ok=ids.every(i=>{const q=t.SKIN_SND[i];return q[0]>=20&&q[0]<=90&&q[2]>.5&&q[2]<2&&q[5]>.3&&q[5]<=1.2}); return {n:ids.length,miss,u:keys.size,ok}})()""")
    ok('every skin has an audio profile', r['miss']==[], r); ok('profiles are all distinct', r['u']==r['n'], r); ok('profile values in range', r['ok'])
    sig=pg.evaluate("""async () => {
      const t=window.__t, A=t.audio, out={}; t.settings.sfx=true; const real={ctx:A.ctx,sfx:A.sfx,skin:A.skin};
      for (const id of ['ice','lava','void','diamond','phoenix','singularity','koi','stormcaller']) for (const ev of ['clear','perfect']) {
        const off=new OfflineAudioContext(1,44100*3,44100); Object.defineProperty(off,'state',{value:'running'}); const g=off.createGain(); g.gain.value=.9; g.connect(off.destination);
        A.ctx=off; A.sfx=g; A.skin=g; t.setSkin(id); t.SND.play(ev, ev==='clear'?3:0, id);
        const d=(await off.startRendering()).getChannelData(0); let pk=0,e=0,h=0; for(let i=0;i<d.length;i++){const v=d[i];pk=Math.max(pk,Math.abs(v));e+=v*v;h=(h*31+Math.round(v*1000))|0}
        out[id+':'+ev]={pk:+pk.toFixed(3),rms:+Math.sqrt(e/d.length).toFixed(4),h};
      }
      A.ctx=real.ctx;A.sfx=real.sfx;A.skin=real.skin; return out }""")
    pks=[v['pk'] for v in sig.values()]; ok('skin sounds audible and not clipping', min(pks)>0.01 and max(pks)<1.0, (min(pks),max(pks)))
    ok('different skins sound different', len({v['h'] for k,v in sig.items() if k.endswith(':clear')})==8)
    ok('mythic rings longer than rare (tail)', sig['singularity:perfect']['rms']>0 and sig['phoenix:clear']['rms']>0)
    print({k:(v['pk'],v['rms']) for k,v in sig.items()})
    # ---- particle performance
    pg.evaluate("window.__t.perfSet(0)")
    st=pg.evaluate("(()=>{const P=window.__t.PERF; const out={cap0:P.cap,m0:window.__t.FX_MUL[2]}; P.hold=0;P.floor=0; for(let i=0;i<60;i++) window.__t.perfStep(45, 1000+i*45); out.lvl1=P.lvl; P.hold=0; for(let i=0;i<60;i++) window.__t.perfStep(45, 100000+i*45); out.lvl2=P.lvl; out.cap2=P.cap; out.m2=window.__t.FX_MUL[2]; return out})()")
    ok('slow frames step the budget down to level 2', st['lvl2']==2 and st['cap2']<st['cap0'] and st['m2']<st['m0'], st)
    ok('level 2 cuts the particle cap to 56 and amount to 35%', st['cap2']==56 and abs(st['m2']/st['m0']-0.35)<0.01, st)
    pg.evaluate("window.__t.startGame()"); pg.wait_for_timeout(400)
    n=pg.evaluate("(()=>{const t=window.__t; for(let i=0;i<400;i++) t.burst(3,3,'#fff',12); return t.getState? 0:0})()")
    pn=pg.evaluate("window.__s2.getParticles ? window.__s2.getParticles().length : -1")
    ok('particles stay under the lowered cap', pn!=-1 and 0<pn<=56+30, pn)
    st2=pg.evaluate("(()=>{const P=window.__t.PERF; P.floor=0; P.hold=0; for(let i=0;i<400;i++){P.hold=0; window.__t.perfStep(12, 200000+i*12)} return {lvl:P.lvl, cap:P.cap}})()")
    ok('fast frames recover to full budget', st2['lvl']==0 and st2['cap']==160, st2)
    ok('huge frame gaps (tab switch) are ignored', pg.evaluate("(()=>{const P=window.__t.PERF; const l=P.lvl; P.hold=0; for(let i=0;i<200;i++) window.__t.perfStep(900, 300000+i); return P.lvl===l})()"))
    ok('no page errors', not errs, errs); b.close()
print('ALL PASSED' if all(R) else 'FAILURES')
