import asyncio, json
from playwright.async_api import async_playwright
URL='http://localhost:8790/t.html'; errs=[]; res=[]
def ok(n,c,e=''): res.append(('PASS ' if c else 'FAIL ')+n+((' :: '+str(e)) if e!='' else ''))
PLAY="""() => { const t=window.__t; let moves=0, mism=0, refills=0, rescue=0;
 for (let g=0; g<6; g++) { t.startGame();
  for (let k=0;k<400 && t.state==='play';k++) {
   const before=JSON.stringify(t.nextSet.map(p=>p.sid+':'+(p.bomb?1:0)));
   const had=t.tray.map(p=>!!p).filter(Boolean).length;
   let done=false;
   for (let i=0;i<3&&!done;i++){ const p=t.tray[i]; if(!p) continue;
    for (let y=0;y<8&&!done;y++) for (let x=0;x<8&&!done;x++) if (t.fits(p,x,y)) { t.placePiece(i,x,y); done=true; } }
   if(!done){ t.gameOver(); break; }
   moves++;
   if (t.tray.every(p=>p)&&had===1){ refills++; const now=JSON.stringify(t.tray.map(p=>p.sid+':'+(p.bomb?1:0))); if(now!==before) mism++; }
  } if (t.state==='play') t.gameOver(); }
 return {moves,refills,mism}; }"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); c=await b.new_context(viewport={'width':390,'height':800})
        P=await c.new_page(); P.on('pageerror',lambda e:errs.append(str(e)))
        await P.goto(URL); await P.wait_for_function("!document.getElementById('playBtn').disabled")
        r=await P.evaluate(PLAY); ok('NEXT == next tray over bot games',r['refills']>10 and r['mism']<=r['refills']*0.05,r)
    ok('no script errors',not errs,errs); print('\n'.join(res))
asyncio.run(main())
