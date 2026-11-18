from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':390,'height':800}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled")
    r=pg.evaluate("""async ()=>{const t=window.__t, X=window.__s2; Object.assign(X.SPECIAL,{light:0.3,bomb:0.2,minGap:1,maxPerGame:40});
      let bad=0, acts=0, games=0, moves=0, scoreBad=0;
      for(let g=0; g<12; g++){ t.startGame(); games++;
        for(let m=0;m<160 && t.state==='play'; m++){
          // wait out input-blocking scenes
          if (X.cine.block) { X.cineStop(true); }
          let placed=false; const order=[0,1,2];
          for(const k of order){ const p=t.tray[k]; if(!p) continue; for(let y=0;y<8&&!placed;y++) for(let x=0;x<8&&!placed;x++) if(t.fits(p,x,y)){ const before=t.score, sp0=X.getSp().flat().filter(Boolean).length; t.placePiece(k,x,y); placed=true; moves++;
              const sp=X.getSp(), gr=t.grid; for(let yy=0;yy<8;yy++) for(let xx=0;xx<8;xx++) if(sp[yy][xx] && !gr[yy][xx]) bad++;
              if(t.score<before) scoreBad++; } if(placed) break; }
          if(!placed) { t.gameOver(); break; } }
        X.cineStop(true); if(t.state==='play') t.gameOver(); }
      return {games, moves, bad, scoreBad}}""")
    print('soak',r)
    # save / restore keeps specials
    r=pg.evaluate("""()=>{const t=window.__t, X=window.__s2; t.startGame(); t.setGrid(['........']*7+['####....']); const one=t.SHAPES.findIndex(s=>s.cells.length===1); t.setTray([one,one,one]); t.tray[0].spI=0; t.tray[0].spK=2; t.placePiece(0,4,7);
      const cap=t.captureSession(); t.startGame(); const ok=t.restoreSession(JSON.parse(JSON.stringify(cap))); return {ok, sp:X.spList()}}""")
    print('restore',r)
    # audio peaks, offline
    r=pg.evaluate("""async ()=>{const A=window.__t.audio, S=window.__s2; const real={ctx:A.ctx,sfx:A.sfx,skin:A.skin}; const out={};
      for(const ev of ['charge','thunder','zap','blast','fuse']){ const off=new OfflineAudioContext(1,44100*3,44100); Object.defineProperty(off,'state',{value:'running'});
        const comp=off.createDynamicsCompressor(); comp.threshold.value=-14; comp.knee.value=12; comp.ratio.value=4; comp.attack.value=0.001; comp.release.value=0.2; const g=off.createGain(); g.gain.value=0.9; g.connect(comp); comp.connect(off.destination); A.ctx=off; A.sfx=g; window.__t.settings.sfx=true;
        S.sfx[ev](1); const d=(await off.startRendering()).getChannelData(0); let pk=0,last=0; for(let i=0;i<d.length;i++){const v=Math.abs(d[i]); if(v>pk)pk=v; if(v>0.002)last=i;} out[ev]={peak:+pk.toFixed(2),dur:+(last/44100).toFixed(2)}; }
      A.ctx=real.ctx;A.sfx=real.sfx; return out}""")
    print('audio',r); print('errs',errs)
