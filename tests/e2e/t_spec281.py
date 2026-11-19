from playwright.sync_api import sync_playwright
ok=0; bad=0
def chk(n,c,d=''):
    global ok,bad
    if c: ok+=1; print('PASS',n,d)
    else: bad+=1; print('FAIL',n,d)
SETUP="""(spec)=>{const t=window.__t, X=window.__s2; t.startGame(); t.setSkin('classic'); t.setScore(0); t.setCombo(0);
  t.setGrid(spec.grid); const one=t.SHAPES.findIndex(s=>s.cells.length===1); t.setTray([one,one,one]);
  const p=t.tray[0]; p.spI=0; p.spK=spec.k; window.__s2.spawn.n=0; return true}"""
def place(pg,spec,gx,gy):
    pg.evaluate(SETUP,spec); 
    pg.evaluate("window.__t.setScore(0)")
    return pg.evaluate(f"""()=>{{const t=window.__t; const X=window.__s2; t.placePiece(0,{gx},{gy}); const sp=X.getSp();
      return {{score:t.score, grid:t.grid.map(r=>r.map(c=>c?1:0).join('')), sp:sp.map(r=>r.join('')).join('|'), n:X.cine.on, lm:null}} }}""")
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':390,'height':800}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled")
    pg.evaluate("window.__t.startGame()")
    r=pg.evaluate("""()=>{const X=window.__s2; const spm={}; spm[5*8+4]=1; const pl=X.specialPlan(()=>true,(x,y)=>spm[y*8+x]|0,[5],[]); return {a:pl.acts.length,e:pl.extra.size,b:pl.base.size}}""")
    chk('bomb plan: 1 act, 6 extra cells', r=={'a':1,'e':6,'b':8}, r)
    r=pg.evaluate("""()=>{const X=window.__s2; const spm={0:1}; return X.specialPlan(()=>true,(x,y)=>spm[y*8+x]|0,[0],[]).extra.size}""")
    chk('bomb at board corner stays inside the board', r==2, r)
    r=pg.evaluate("""()=>{const X=window.__s2; const spm={}; spm[3*8+7]=2; const pl=X.specialPlan(()=>true,(x,y)=>spm[y*8+x]|0,[3],[]); return [pl.extra.size,pl.acts.length]}""")
    chk('lightning plan adds every other block on the board (64 - 8 line cells)', r==[56,1], r)
    r=pg.evaluate("""()=>{const X=window.__s2; const spm={}; spm[3*8+7]=2; spm[3*8+2]=1; return X.specialPlan(()=>true,(x,y)=>spm[y*8+x]|0,[3],[]).acts.length}""")
    chk('two specials in one line each activate once', r==2, r)
    r=pg.evaluate("""()=>{const X=window.__s2; const spm={}; spm[3*8+7]=2; return X.specialPlan(()=>true,(x,y)=>spm[y*8+x]|0,[],[]).acts.length}""")
    chk('no cleared line: nothing activates', r==0, r)
    # full game: bomb block completes row 7; surrounding blocks
    G=['........']*8
    g=['........','........','........','........','........','.##.....','.##.....','####.###']  # bomb block placed at (4,7)
    base=pg.evaluate("1")
    r=place(pg,{'grid':g,'k':1},4,7)
    # row 7 cleared (8) + bomb 3x3 around (4,7): cells (3..5, 6) none occupied except? (1,6),(2,6) not in range -> only row
    chk('bomb: row clears, piece+10*1 +100 +500', r['score']==10+100+500, r)
    g2=['........','........','........','........','...###..','...###..','...###..','####.###']
    r=place(pg,{'grid':g2,'k':1},4,7)
    # cleared: row 7 (8 cells incl placed) + (3,6),(4,6),(5,6) = 3 extra. score = 10 piece + 100 + 500
    chk('bomb: extra blocks cleared, grid shows 3x3 gone', r['grid'][6]=='00000000' and r['grid'][5]=='00011100' and r['grid'][4]=='00011100' , r)
    # lightning completing row 7 at x=4: the ENTIRE board is wiped
    g3=['....#...','....#...','.#..#...','....#...','....#.#.','........','........','####.###']
    r=place(pg,{'grid':g3,'k':2},4,7)
    chk('lightning: every block on the board is gone', all(set(row)=={'0'} for row in r['grid']), r['grid'])
    chk('lightning score = 10 + 100 + 1000 (no Perfect Clear bonus for a wipe)', r['score']==1110, r['score'])
    chk('cinematic started in solo', r['n']==True, r['n'])
    pg.wait_for_timeout(100)
    r2=pg.evaluate("({blk:window.__s2.cine.block, on:window.__s2.cine.on})")
    chk('input blocked while the scene plays', r2['blk'] is True, r2)
    pg.wait_for_timeout(2600)
    r2=pg.evaluate("({blk:window.__s2.cine.block, on:window.__s2.cine.on, tf:document.getElementById('board').style.transform, v:document.getElementById('cineVeil').style.opacity})")
    chk('scene ends, input restored, zoom + veil reset', r2['on'] is False and r2['blk'] is False and r2['tf']=='' and r2['v'] in ('0',0), r2)
    # same lightning with no line complete: nothing happens
    g4=['....#...','........','........','........','........','........','........','####.##.']
    r=place(pg,{'grid':g4,'k':2},4,7)
    chk('lightning only activates when its line clears (7 filled -> no)', r['score']==10 and r['grid'][0][4]=='1', r['score'])
    # no clear at all: piece at (7,7)? row not full
    g5=['........']*7+['####....']
    r=place(pg,{'grid':g5,'k':2},6,7)
    chk('no line, no activation, special stays on the board', r['score']==10 and r['sp'].split('|')[7][6]=='2', r)
    # undo restores specials
    g6=['........','........','........','........','........','........','........','####.###']
    place(pg,{'grid':g6,'k':1},4,7)
    pg.evaluate("window.__t.undoMove()")
    r=pg.evaluate("({sp:window.__s2.getSp().map(r=>r.join('')).join('|'), tray0: !!window.__t.tray[0]})")
    chk('undo after a bomb-block clear restores a clean board state', r['sp'].count('1')==0 and r['tray0'], r)
    # simultaneous: both specials in the same cleared row
    pg.evaluate(SETUP,{'grid':['........']*7+['#.#####.'],'k':1})
    print('errs',errs)
    b.close()
print('ok',ok,'bad',bad)
