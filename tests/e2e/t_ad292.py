"""Rewarded-ad revive: a revive happens only after the plugin's reward event. A fake AdMob plugin is injected (no real ads are shown or tested)."""
from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,d=''):
    R.append(c); print(('PASS ' if c else 'FAIL ')+n+('' if c else ' :: '+str(d)))
FAKE="""
(()=>{ const L={}; window.__fake={calls:[],mode:'ok'};
 const emit=(e,a)=>(L[e]||[]).slice().forEach(f=>f(a));
 window.__emit=emit;
 window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'android',Plugins:{AdMob:{
  initialize:async o=>{__fake.calls.push('init')},
  requestConsentInfo:async()=>({status:'NOT_REQUIRED',isConsentFormAvailable:false,canRequestAds:true}),
  showConsentForm:async()=>{},
  addListener:async(e,f)=>{(L[e]=L[e]||[]).push(f); return {remove:()=>{L[e]=(L[e]||[]).filter(x=>x!==f)}}},
  prepareRewardVideoAd:async o=>{__fake.calls.push('prepare:'+o.adId+':'+o.isTesting); if(__fake.mode==='loadfail'){ setTimeout(()=>emit('onRewardedVideoAdFailedToLoad',{code:3}),20); return; } if(__fake.mode==='ok'||__fake.mode==='close'||__fake.mode==='dup') setTimeout(()=>emit('onRewardedVideoAdLoaded'),20); if(__fake.mode==='showfail') setTimeout(()=>emit('onRewardedVideoAdLoaded'),20);},
  showRewardVideoAd:async()=>{__fake.calls.push('show'); if(__fake.mode==='showfail'){ setTimeout(()=>emit('onRewardedVideoAdFailedToShow',{}),10); return; }
     setTimeout(()=>{ if(__fake.mode==='ok'||__fake.mode==='dup'){ emit('onRewardedVideoAdReward',{type:'coins',amount:1}); if(__fake.mode==='dup') emit('onRewardedVideoAdReward',{type:'coins',amount:1}); } emit('onRewardedVideoAdDismissed'); },30); }
 }}};})();
"""
OVER="""()=>{const t=window.__t; t.startGame(); t.setScore(1234); t.G.ms=20000; t.setGrid(['########','########','########','########','########','########','########','#######.']); t.setTray([t.SHAPES.findIndex(s=>s.n===5),0,0].map((v,i)=>v)); t.gameOver();}"""
def state(pg): return pg.evaluate("({st:window.__s2.getState(), sc:window.__t.score, rv:window.__t.G.revived, games:window.__t.prog.stats.sGames, hidden:document.getElementById('reviveBtn').hidden})")
def run(mode, fake=True):
    b=P.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']); pg=b.new_page(viewport={'width':400,'height':860})
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    if fake: pg.add_init_script(FAKE)
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled"); pg.wait_for_timeout(300)
    if fake: pg.evaluate("m=>{window.__fake.mode=m}",mode)
    pg.evaluate(OVER); pg.wait_for_timeout(300)
    return b,pg,errs
with sync_playwright() as P:
    # browser (no plugin)
    b,pg,errs=run('',fake=False)
    s=state(pg); ok('game over shows the revive button (solo)', s['st']=='over' and not s['hidden'], s)
    pg.click('#reviveBtn'); pg.wait_for_timeout(200)
    ok('browser: explains ads are in the Android app, no revive', 'Android app' in pg.inner_text('#adMsg') and state(pg)['st']=='over' and not state(pg)['rv'])
    ok('browser: no crash', not errs, errs); b.close()
    # success
    b,pg,errs=run('ok'); g0=state(pg)['games']
    pg.click('#reviveBtn'); pg.wait_for_function("window.__s2.getState()==='play'",timeout=5000)
    s=state(pg); calls=pg.evaluate("window.__fake.calls")
    ok('reward earned -> revived into the same run, score kept', s['st']=='play' and s['sc']==1234 and s['rv'] is True, s)
    ok('test ad unit + testing flag used', any(c.startswith('prepare:ca-app-pub-3940256099942544/5224354917:true') for c in calls), calls)
    ok('the revive undoes the game-over counting', s['games']==g0-1, (g0,s['games']))
    ok('a piece fits after the revive (not instantly dead)', pg.evaluate("window.__t.tray.some(p=>p && window.__s2.canFitAnywhere(p))"))
    pg.wait_for_timeout(1200); ok('still playing after the dead-check delay', state(pg)['st']=='play')
    # lose again: no second revive
    pg.evaluate("window.__t.setGrid(['########','########','########','########','########','########','########','########']); window.__t.gameOver && 0"); pg.evaluate("window.__s2.forceOver()"); pg.wait_for_timeout(200)
    s=state(pg); ok('second game over: revive button hidden (one per run)', s['st']=='over' and s['hidden'], s)
    n=len(pg.evaluate("window.__fake.calls")); pg.evaluate("document.getElementById('reviveBtn').click()"); pg.wait_for_timeout(300)
    ok('no second ad request', len(pg.evaluate("window.__fake.calls"))==n)
    # new game resets
    pg.evaluate("window.__t.startGame()"); pg.evaluate(OVER); pg.wait_for_timeout(200)
    ok('new game resets the revive', not state(pg)['hidden'] and not state(pg)['rv'])
    ok('no page errors', not errs, errs); b.close()
    # duplicate reward
    b,pg,errs=run('dup'); pg.click('#reviveBtn'); pg.wait_for_function("window.__s2.getState()==='play'",timeout=5000); pg.wait_for_timeout(300)
    ok('duplicate reward callbacks give one revive', pg.evaluate("window.__t.G.revives")==1 and state(pg)['st']=='play'); b.close()
    # close early
    b,pg,errs=run('close'); pg.click('#reviveBtn'); pg.wait_for_timeout(1000); s=state(pg)
    ok('closed without reward -> no revive, still on game over', s['st']=='over' and not s['rv'] and not s['hidden'] and 'closed' in pg.inner_text('#adMsg'), s)
    ok('buttons usable again after a failed ad', pg.evaluate("!document.getElementById('reviveBtn').disabled && !document.getElementById('againBtn').disabled")); b.close()
    # load fail
    b,pg,errs=run('loadfail'); pg.click('#reviveBtn'); pg.wait_for_timeout(700); s=state(pg)
    ok('load failure -> no revive, friendly message', s['st']=='over' and not s['rv'] and 'not available' in pg.inner_text('#adMsg'), pg.inner_text('#adMsg')); b.close()
    # show fail
    b,pg,errs=run('showfail'); pg.click('#reviveBtn'); pg.wait_for_timeout(700); s=state(pg)
    ok('show failure -> no revive', s['st']=='over' and not s['rv'] and 'could not be shown' in pg.inner_text('#adMsg')); b.close()
    # double tap
    b,pg,errs=run('ok'); pg.evaluate("document.getElementById('reviveBtn').click(); document.getElementById('reviveBtn').click(); document.getElementById('reviveBtn').click()")
    pg.wait_for_function("window.__s2.getState()==='play'",timeout=5000); ok('rapid taps make one ad request', pg.evaluate("window.__fake.calls.filter(c=>c.startsWith('prepare')).length")==1); b.close()
    # leaving mid-ad: a late reward must not revive the next game
    b,pg,errs=run('ok'); pg.click('#reviveBtn'); pg.evaluate("window.__t.startGame()"); pg.wait_for_timeout(800)
    ok('reward arriving after a new game started is ignored', pg.evaluate("window.__t.G.revived")==False and state(pg)['st']=='play' and pg.evaluate("window.__t.score")==0); b.close()
    # not configured (production mode, empty id)
    b,pg,errs=run('ok'); pg.evaluate("window.PB_ADS={useTestAds:false,rewardedAdUnitId:''}"); pg.click('#reviveBtn'); pg.wait_for_timeout(300)
    ok('production mode with no unit id never falls back to test ads', 'not set up' in pg.inner_text('#adMsg') and state(pg)['st']=='over' and not any(c.startswith('prepare') for c in pg.evaluate("window.__fake.calls"))); b.close()
    # multiplayer: no revive button
    b,pg,errs=run('ok'); pg.evaluate("window.__t.mp.match=true; window.__t.G.revived=false"); pg.evaluate("window.__s2.adUi()")
    ok('versus: no revive button', pg.evaluate("document.getElementById('reviveBtn').hidden")); b.close()
print('ALL PASSED' if all(R) else 'FAILURES')
