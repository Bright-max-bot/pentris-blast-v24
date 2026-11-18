import json
from playwright.sync_api import sync_playwright
ok=bad=0
def chk(n,c,d=''):
    global ok,bad
    if c: ok+=1; print('PASS',n,d)
    else: bad+=1; print('FAIL',n,d)
with sync_playwright() as p:
    b=p.chromium.launch(); A=b.new_page(); B=b.new_page(); errs=[]
    for pg in (A,B):
        pg.on('pageerror',lambda e:errs.append(str(e))); pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled")
        pg.evaluate("Object.assign(window.__s2.SPECIAL,{light:0.4,bomb:0.2,minGap:1,maxPerGame:99})")
        pg.evaluate("window.__s.startMatch(777)"); pg.wait_for_timeout(3600); pg.evaluate("window.__t.state='play'")
    sig="""()=>{const t=window.__t, out=[]; const f=p=>p?[p.spI,p.spK,p.sid]:null;
      for(let r=0;r<6;r++){ out.push(t.tray.map(f), t.nextSet.map(f)); const i=t.tray.findIndex(Boolean);
        // consume tray quickly by emptying it so the next set arrives
        for(let k=0;k<3;k++) t.tray[k]=null; t.afterMoveHook&&0; }
      return out}"""
    # use real flow: call placePiece for whatever fits repeatedly
    flow="""()=>{const t=window.__t, out=[]; const f=p=>p?[p.spI,p.spK,p.sid]:null; out.push(t.tray.map(f), t.nextSet.map(f));
      for(let r=0;r<5;r++){ for(let k=0;k<3;k++){ if(!t.tray[k]) continue; let done=false; for(let y=0;y<8&&!done;y++) for(let x=0;x<8&&!done;x++) if(t.fits(t.tray[k],x,y)){ t.placePiece(k,x,y); done=true; }
          if(t.state!=='play') return out; }
        out.push(t.tray.map(f), t.nextSet.map(f)); }
      return out}"""
    a=A.evaluate(flow); bb=B.evaluate(flow)
    chk('both players are dealt identical specials in the same pieces', a==bb and any(x and x[0]>=0 for s in a for x in s), json.dumps(a)[:200])
    # snapshot carries specials
    A.evaluate("()=>{const t=window.__t; t.setGrid(['........']*7+['####....']); const one=t.SHAPES.findIndex(s=>s.cells.length===1); t.setTray([one,one,one]); t.tray[0].spI=0; t.tray[0].spK=2; t.placePiece(0,4,7); window.__log=[]; t.net.ch={readyState:'open',send:m=>window.__log.push(m)}; t.net.hole=false;}")
    A.evaluate("window.__t.deliver({t:'rq'})") if False else None
    A.evaluate("window.__t.onWire(JSON.stringify({t:'rq'}))")
    msgs=[json.loads(m) for m in A.evaluate("window.__log")]; sn=[m for m in msgs if m['t']=='sn']
    chk('snapshot includes the special list', sn and (7*8+4)*4+2 in sn[0].get('sx'), sn[:1])
    B.evaluate("(m)=>window.__t.deliver(m)",sn[0])
    chk('snapshot restores friend specials', '60' in B.evaluate("window.__t.mp.opp.sp"), B.evaluate("window.__t.mp.opp.sp"))
    # lite scene in versus: input never blocked
    A.evaluate("()=>{const t=window.__t; t.setGrid(['....#...','....#...','........','........','........','........','........','####.###']); const one=t.SHAPES.findIndex(s=>s.cells.length===1); t.setTray([one,one,one]); t.tray[0].spI=0; t.tray[0].spK=2; t.placePiece(0,4,7);}")
    r=A.evaluate("({on:window.__s2.cine.on, mode:window.__s2.cine.mode, blk:window.__s2.cine.block})")
    chk('versus uses the short non-blocking scene', r['on'] and r['mode']=='lite' and not r['blk'], r)
    A.wait_for_timeout(1500)
    chk('versus scene ended by 1.5 s', not A.evaluate("window.__s2.cine.on"))
    print('errs',errs); b.close()
print('ok',ok,'bad',bad)
