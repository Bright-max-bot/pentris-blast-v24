import asyncio
from playwright.async_api import async_playwright
JS="""(lv) => { const t=window.__t; t.startGame(); const cnt={}; let tot=0;
 for (let g=0; g<40; g++) { t.startGame(); for (let k=0;k<60&&t.state==='play';k++){ for(const p of t.tray){ if(!p) continue; const sh=t.SHAPES[p.sid]; if(!sh) continue; const key=sh.n+':'+(Math.max(...sh.cells.map(c=>c[0]))+1)+'x'+(Math.max(...sh.cells.map(c=>c[1]))+1); cnt[key]=(cnt[key]||0)+1; tot++; }
   const opts=[]; for (let i=0;i<3;i++){const p=t.tray[i]; if(!p) continue; for(let y=0;y<8;y++)for(let x=0;x<8;x++) if(t.fits(p,x,y)) opts.push([i,x,y]);}
   if(!opts.length) break; const o=opts[Math.random()*opts.length|0]; t.placePiece(o[0],o[1],o[2]); } }
 const f=k=>((cnt[k]||0)/tot*100).toFixed(1)+'%'; return {tot, '2x2':f('4:2x2'), '3x2':f('6:3x2')+'/'+f('6:2x3'), '3x3':f('9:3x3')}; }"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); P=await (await b.new_context()).new_page()
        await P.goto('http://localhost:8790/t.html'); await P.wait_for_function("!document.getElementById('playBtn').disabled")
        print(await P.evaluate(JS,0))
asyncio.run(main())
