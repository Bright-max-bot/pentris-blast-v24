import asyncio
from playwright.async_api import async_playwright
JS="""() => { const t=window.__t; let refills=0, allFit=0, noneFit=0, someFit=0, bombs=0, games=0;
 for (let g=0; g<40; g++) { t.startGame(); games++;
  for (let k=0;k<600 && t.state==='play';k++) {
   const had=t.tray.filter(Boolean).length; let done=false;
   // semi-random bot: random fitting spot
   const opts=[]; for (let i=0;i<3;i++){const p=t.tray[i]; if(!p) continue; for(let y=0;y<8;y++)for(let x=0;x<8;x++) if(t.fits(p,x,y)) opts.push([i,x,y]);}
   if(!opts.length){ t.gameOver(); break; }
   const o=opts[Math.random()*opts.length|0]; t.placePiece(o[0],o[1],o[2]);
   if (t.state==='play' && had===1 && t.tray.every(Boolean)) { refills++; const f=t.tray.filter(p=>t.canFitAnywhere(p)).length; if(f===3) allFit++; else if(f===0) noneFit++; else someFit++; }
  } if (t.state==='play') t.gameOver(); }
 return {games,refills,allFit,someFit,noneFit}; }"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); P=await (await b.new_context()).new_page()
        await P.goto('http://localhost:8790/t.html'); await P.wait_for_function("!document.getElementById('playBtn').disabled")
        print(await P.evaluate(JS))
asyncio.run(main())
