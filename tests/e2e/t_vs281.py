import json
from playwright.sync_api import sync_playwright
ok=bad=0
def chk(n,c,d=''):
    global ok,bad
    if c: ok+=1; print('PASS',n,d)
    else: bad+=1; print('FAIL',n,d)
with sync_playwright() as p:
    b=p.chromium.launch(); A=b.new_page(); B=b.new_page(); errs=[]
    for pg in (A,B): pg.on('pageerror',lambda e:errs.append(str(e))); pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled")
    for pg in (A,B): pg.evaluate("window.__s.startMatch(4242)"); pg.wait_for_timeout(3600); pg.evaluate("window.__t.state='play'")
    A.evaluate("""()=>{window.__log=[]; const t=window.__t; t.net.ch={readyState:'open',send:m=>window.__log.push(m)}; t.net.hole=false;}""")
    def drive(pg_setup_grid, k, gx, gy):
        A.evaluate("""(a)=>{const t=window.__t; t.setGrid(a.g); const one=t.SHAPES.findIndex(s=>s.cells.length===1); t.setTray([one,one,one]); const p=t.tray[0]; p.spI=a.k?0:-1; p.spK=a.k; window.__log.length=0; t.placePiece(0,a.gx,a.gy);}""",{'g':pg_setup_grid,'k':k,'gx':gx,'gy':gy})
        msgs=A.evaluate("window.__log")
        return msgs
    def sync_to_B(grid_rows):   # give B the same starting shadow board via snapshot-like state
        B.evaluate("""(rows)=>{const t=window.__t; t.mp.opp.rows=rows.slice(); t.mp.opp.sp={}; }""",grid_rows)
    # 1) lightning completing a row with a stray column
    g=['....#...','....#...','.#..#...','....#...','....#.#.','........','........','####.###']
    sync_to_B([r.replace('#','1') for r in g])
    msgs=drive(g,2,4,7)
    for m in msgs:
        B.evaluate("(m)=>{const x=JSON.parse(m); if(x.t==='p'||x.t==='b') window.__t.deliver(x);}",m)
    ra=A.evaluate("window.__t.boardRows()"); rb=B.evaluate("window.__t.mp.opp.rows")
    ev=[json.loads(m) for m in msgs if json.loads(m)['t']=='p']
    chk('placement event carries the special compactly', ev and 'sx' in ev[0] and len(ev[0]['sx'])==1, ev[0] if ev else None)
    norm=lambda r:[x.replace('0','1') for x in r]
    chk('friend shadow board == sender board after lightning strike', norm(ra)==norm(rb), (ra,rb))
    chk('friend score matches sender score', A.evaluate("window.__t.score")==B.evaluate("window.__t.mp.opp.score"))
    # 2) bomb block
    g2=['........','........','........','........','...###..','...###..','...###..','####.###']
    sync_to_B([r.replace('#','1') for r in g2])
    msgs=drive(g2,1,4,7)
    for m in msgs: B.evaluate("(m)=>{const x=JSON.parse(m); if(x.t==='p'||x.t==='b') window.__t.deliver(x);}",m)
    ra=A.evaluate("window.__t.boardRows()"); rb=B.evaluate("window.__t.mp.opp.rows")
    chk('friend shadow board == sender board after bomb block', norm(ra)==norm(rb), (ra,rb))
    # 3) special stays pending on the shadow board and fires later: place special without clear, then complete row
    g3=['........']*7+['####..##']
    sync_to_B([r.replace('#','1') for r in g3])
    msgs=drive(g3,2,4,7)
    for m in msgs: B.evaluate("(m)=>{const x=JSON.parse(m); if(x.t==='p'||x.t==='b') window.__t.deliver(x);}",m)
    spB=B.evaluate("window.__t.mp.opp.sp")
    chk('shadow tracks the pending special', len(spB)==1, spB)
    A.evaluate("()=>{const t=window.__t; const one=t.SHAPES.findIndex(s=>s.cells.length===1); t.setTray([one,one,one]); window.__log.length=0; t.placePiece(0,5,7);}")
    msgs=A.evaluate("window.__log")
    for m in msgs: B.evaluate("(m)=>{const x=JSON.parse(m); if(x.t==='p'||x.t==='b') window.__t.deliver(x);}",m)
    ra=A.evaluate("window.__t.boardRows()"); rb=B.evaluate("window.__t.mp.opp.rows")
    chk('later line clear fires the pending special on both boards (row + column)', ra==rb and rb==['........']*8, (ra,rb))
    chk('shadow special map emptied', B.evaluate("Object.keys(window.__t.mp.opp.sp).length")==0)
    # 4) duplicate delivery is ignored by the protocol layer (same seq twice)
    A.evaluate("()=>{const t=window.__t; t.setGrid(['........']*7+['####.###']); const one=t.SHAPES.findIndex(s=>s.cells.length===1); t.setTray([one,one,one]); const p=t.tray[0]; p.spI=0; p.spK=1; window.__log.length=0; t.placePiece(0,4,7);}")
    msgs=A.evaluate("window.__log")
    B.evaluate("(rows)=>{window.__t.mp.opp.rows=rows; window.__t.mp.opp.sp={}; window.__t.proto.rx=%d; window.__t.proto.buf.clear();}" % (json.loads(msgs[0])['q']-1),[r.replace('#','1') for r in ['........']*7+['####.###']])
    got=B.evaluate("window.__t.mp.opp.score")
    for m in msgs+msgs: B.evaluate("(m)=>window.__t.onWire(m)",m)
    sA=A.evaluate("window.__t.score"); sB=B.evaluate("window.__t.mp.opp.score")
    chk('duplicated packets do not apply the strike twice (score once)', sB==sA, (sA,sB))
    # 5) independent game over: A over, B keeps playing, special activation on B does not end it
    A.evaluate("window.__t.gameOver()"); A.wait_for_timeout(300)
    chk('B still playing after A game over', B.evaluate("window.__t.state")=='play')
    print('errs',errs); b.close()
print('ok',ok,'bad',bad)
