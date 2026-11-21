from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,d=''):
    R.append(c); print(('PASS ' if c else 'FAIL ')+n+('' if c else ' :: '+str(d)))
TOTAL=6*7-6+8+0  # placeholder replaced below
# expected cells destroyed (besides the row) for a special at (3,7) when row 7 completes, on a FULL board
with sync_playwright() as p:
    b=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']); pg=b.new_page(viewport={'width':400,'height':860})
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' and 'Failed to load' not in m.text else None)
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled"); pg.wait_for_timeout(400)
    pg.evaluate("window.__t.startGame()"); pg.wait_for_timeout(400)
    dot=pg.evaluate("window.__t.SHAPES.findIndex(s => s.n === 1)")
    for k,name in [(1,'bomb 3x3'),(3,'cross'),(4,'X'),(5,'mega 5x5')]:
        r=pg.evaluate("""([k,dot])=>{const t=window.__t, X=window.__s2; X.cineStop && X.cineStop(true);
          const rows=[]; for(let y=0;y<8;y++){let r=''; for(let x=0;x<8;x++) r+= y===0 ? '.' : y===4 ? (x===3?'.':'#') : (x>=1&&x<=6?'#':'.'); rows.push(r);}   // row 4 is full but for (3,4); rows 1-7 filled in the middle; row 0 empty so no column completes
          t.setGrid(rows); const sp=Array.from({length:8},()=>Array(8).fill(0)); sp[4][5]=k; X.setSp(sp); t.setTray([dot,dot,dot]); t.setCombo(0); t.setScore(0);
          t.placePiece(0,3,4); const g=t.grid; let left=0; g.forEach(r=>r.forEach(v=>{ if(v) left++; })); return {left, score:t.score, bd:t.bd};}""",[k,dot])
        exp=pg.evaluate("""([k])=>{const X=window.__s2; const s=new Set(); const rows0=[]; for(let y=0;y<8;y++)for(let x=0;x<8;x++){ const occ = y===0 ? false : y===4 ? true : (x>=1&&x<=6); if(occ && (y===4||X.bombReach(k,5,4,x,y)>=0)) s.add(y*8+x);} return s.size;}""",[k])
        before=pg.evaluate("1")
        ok(name+': destroys exactly its pattern plus the row', r['left']==(6*6+8+0)-exp if False else r['left']==TOTAL-exp, (r['left'],exp))
        pts=pg.evaluate("window.__t.SC && 0")
        ok(name+': special points are in the breakdown', any('Bomb' in q['label'] for q in r['bd']['parts']), r['bd'])
    # Lightning still clears all
    r=pg.evaluate("""()=>{const t=window.__t, X=window.__s2; X.cineStop && X.cineStop(true); const rows=[]; for(let y=0;y<8;y++){let r=''; for(let x=0;x<8;x++) r+= y===0 ? '.' : y===4 ? (x===3?'.':'#') : (x>=1&&x<=6?'#':'.'); rows.push(r);} t.setGrid(rows); const sp=Array.from({length:8},()=>Array(8).fill(0)); sp[4][5]=2; X.setSp(sp); t.setTray([%d,%d,%d]); t.placePiece(0,3,4); return 1}"""%(dot,dot,dot))
    pg.wait_for_timeout(2600)
    left=pg.evaluate("window.__t.grid.flat().filter(v=>v).length"); ok('lightning still wipes the whole board', left==0, left)
    # wire format: stride 8
    pg.evaluate("""()=>{const X=window.__s2; const sp=Array.from({length:8},()=>Array(8).fill(0)); sp[2][3]=5; X.setSp(sp);}""")
    l=pg.evaluate("window.__s2.spList()"); ok('special list uses cell*8+kind', l==[(2*8+3)*8+5], l)
    ok('every kind has a sprite key and info', pg.evaluate("[1,2,3,4,5].every(k=>window.__s2.SPR[k]&&window.__s2.SP_INFO[k].name)"))
    pg.evaluate("window.__t.startGame()"); pg.wait_for_timeout(300)
    errs2=pg.evaluate("(()=>{const X=window.__s2; try{[1,3,4,5].forEach(k=>X.bombBlockFx(3,3,k)); return ''}catch(e){return String(e)}})()")
    ok('bomb effects run for every variant', errs2=='', errs2)
    ok('no page errors', not errs, errs); b.close()
print('ALL PASSED' if all(R) else 'FAILURES')
