from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled")
    r=pg.evaluate("""()=>{const X=window.__s2, t=window.__t; const mk=()=>({cells:[[0,0],[1,0]],bomb:false,spI:-1,spK:0});
      const SP=X.SPECIAL; let pieces=0,b=0,l=0,maxGame=0,consec=0,over=0; const G=3000;
      for(let g=0; g<G; g++){ X.spawn.n=0; X.spawn.last=-9; let prev=-9, cnt=0;
        for(let i=0;i<120;i++){ const set=[mk(),mk(),mk()]; X.applySpecials(set,i); pieces+=3;
          const h=set.filter(p=>p.spI>=0); h.forEach(p=>{ if(p.spK===1) b++; else l++; });
          if(h.length>1) over++; if(h.length){ if(i-prev<2) consec++; prev=i; cnt++; } }
        maxGame=Math.max(maxGame,cnt); }
      // raw per-piece rates with gating lifted
      const save={...SP}; SP.maxPerGame=1e9; SP.minGap=0; let rp=0,rb=0,rl=0; for(let i=0;i<60000;i++){ X.spawn.n=0; const set=[mk()]; X.applySpecials(set,i); rp++; if(set[0].spI>=0){ if(set[0].spK===1) rb++; else rl++; } }
      Object.assign(SP,save);
      return {games:G, perGame:{bomb:b/G, light:l/G}, maxGame, consec, over, raw:{bomb:rb/rp, light:rl/rp}}}""")
    print(r); print('errs',errs)
