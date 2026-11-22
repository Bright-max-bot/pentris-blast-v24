import json
from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,d=''):
    R.append(c); print(('PASS ' if c else 'FAIL ')+n+('' if c else ' :: '+str(d)))
SHOT='/tmp/claude-0/-home-claude/5ad895f1-83cf-5ad6-a296-009cc0d5e866/scratchpad/'
FIN="""(sc)=>{const t=window.__t; t.startGame(); t.setScore(sc); t.G.nb=2; t.G.nl=1; t.G.ms=95000; t.gameOver(); return JSON.parse(JSON.stringify({rec:t.prog.rec, best:t.best, run:window.__s2.lastRun()}))}"""
with sync_playwright() as p:
    b=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']); pg=b.new_page(viewport={'width':400,'height':860},device_scale_factor=2)
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' and 'Failed to load' not in m.text else None)
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled"); pg.wait_for_timeout(400)
    ok('fresh player has empty records', pg.evaluate("JSON.stringify(window.__t.prog.rec)")==json.dumps({"score":0,"combo":0,"lines":0,"bombs":0,"lights":0,"time":0,"hist":[]},separators=(',',':')))
    # first ever run
    r=pg.evaluate(FIN,1000)
    ok('first run: record set, no fake previous', r['run']['newBest'] and r['run']['first'] and r['run']['pct'] is None and r['rec']['score']==1000 and len(r['rec']['hist'])==1 and r['rec']['hist'][0]['p']==0, r)
    ok('first run: bombs, lightning, time recorded', r['rec']['bombs']==2 and r['rec']['lights']==1 and r['rec']['time']==95, r['rec'])
    ok('game-over card shows first record text', pg.evaluate("!document.getElementById('oPb').hidden && document.getElementById('oPbUp').textContent")=='First record set')
    pg.screenshot(path=SHOT+'over_first.png')
    # beat it
    pg.evaluate("window.__t.showMenu()")
    r=pg.evaluate(FIN,1250)
    ok('beating a record: diff, pct, previous', r['run']['newBest'] and r['run']['diff']==250 and r['run']['pct']==25 and r['run']['prev']==1000 and r['rec']['score']==1250 and len(r['rec']['hist'])==2, r['run'])
    ok('multi-record run reports secondary records only when beaten', r['run']['broken']==[] , r['run']['broken'])
    ok('card shows arrow, previous and percent', pg.evaluate("[document.getElementById('oPbUp').textContent,document.getElementById('oPbPrev').textContent,document.getElementById('oPbPct').textContent]")==['▲ +250','1,000','+25%'])
    pg.screenshot(path=SHOT+'over_pb.png')
    # tie: not a PB
    pg.evaluate("window.__t.showMenu()"); r=pg.evaluate(FIN,1250)
    ok('equal score is not a new personal best', not r['run']['newBest'] and len(r['rec']['hist'])==2 and r['rec']['score']==1250, r['run'])
    ok('tie hides the PB box', pg.evaluate("document.getElementById('oPb').hidden && document.getElementById('oNew').hidden"))
    # lower: shows difference, record untouched
    pg.evaluate("window.__t.showMenu()"); r=pg.evaluate(FIN,900)
    ok('lower score keeps records and shows the gap', r['rec']['score']==1250 and 'âˆ’' not in '' and pg.evaluate("document.getElementById('oPrev').textContent").endswith('(−350)'), pg.evaluate("document.getElementById('oPrev').textContent"))
    ok('zero score never creates a record', pg.evaluate("(()=>{const t=window.__t; const h=t.prog.rec.hist.length; t.startGame(); t.setScore(0); t.gameOver(); return t.prog.rec.hist.length===h && t.prog.rec.score===1250})()"))
    # repeated game over calls
    r=pg.evaluate("""()=>{const t=window.__t; t.startGame(); t.setScore(3000); t.G.ms=10000; t.gameOver(); t.gameOver(); t.gameOver(); return {h:t.prog.rec.hist.length, g:t.prog.stats.sGames, s:t.prog.rec.score}}""")
    ok('repeated game over calls count once', r['h']==3 and r['s']==3000, r)
    # persistence
    pg.evaluate("window.__t.Store.flush && window.__t.Store.flush()"); pg.wait_for_timeout(800); pg.reload(); pg.wait_for_function("!document.getElementById('playBtn').disabled")
    rec=pg.evaluate("window.__t.prog.rec"); ok('records persist after reload', rec['score']==3000 and len(rec['hist'])==3 and rec['hist'][0]['s']==3000 and rec['bombs']==2, rec)
    # history limit
    r=pg.evaluate("""()=>{const t=window.__t; for(let i=0;i<14;i++){ t.startGame(); t.setScore(4000+i*10); t.gameOver(); } return {n:t.prog.rec.hist.length, top:t.prog.rec.hist[0].s}}""")
    ok('history keeps 10 newest first', r['n']==10 and r['top']==4130, r)
    # in-game tag
    r=pg.evaluate("""()=>{const t=window.__t; t.startGame(); const a=document.getElementById('pbTag').hidden; t.setScore(100); t.G.moves=1; t.setCombo(0); document.getElementById('score').textContent=100; return a}""")
    ok('NEW PB tag hidden at start', r is True)
    pg.evaluate("window.__t.setScore(99999)"); pg.evaluate("window.__t.updateHud ? 0 : 0")
    # use a real placement to refresh HUD
    pg.evaluate("""()=>{const t=window.__t; const d=t.SHAPES.findIndex(s=>s.n===1); t.setGrid(['........','........','........','........','........','........','........','........']); t.setTray([d,d,d]); t.tray.forEach(p=>{if(p){p.spK=0;p.spI=-1;}}); t.placePiece(0,0,0);}""")
    ok('NEW PB tag shows after passing the old best', pg.evaluate("!document.getElementById('pbTag').hidden"))
    pg.screenshot(path=SHOT+'hud_pb.png',clip={'x':0,'y':0,'width':400,'height':130})
    # stats dialog
    pg.evaluate("window.__t.showMenu()"); pg.click('#mStatBtn'); pg.wait_for_timeout(500)
    txt=pg.inner_text('#statBody').lower(); ok('stats shows personal records and history', 'personal records' in txt and 'high score history' in txt and 'longest run' in txt, txt[:200])
    pg.screenshot(path=SHOT+'stats_rec.png')
    ok('no page errors', not errs, errs); b.close()
print('ALL PASSED' if all(R) else 'FAILURES')
