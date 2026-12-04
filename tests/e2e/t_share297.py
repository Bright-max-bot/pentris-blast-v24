"""Share and save on the game-over card, with real mouse clicks. Each result must show in the card (#shareMsg)."""
from playwright.sync_api import sync_playwright
import os
R=[]
def ok(n,c,d=''):
    R.append(c); print(('PASS ' if c else 'FAIL ')+n+('' if c else ' :: '+str(d)))
def open_over(pg, score=550):
    pg.evaluate("window.__t.startGame()"); pg.wait_for_timeout(200)
    pg.evaluate("window.__t.setScore(%d)"%score); pg.evaluate("window.__s2.forceOver()"); pg.wait_for_timeout(700)
def click(pg, id):
    box=pg.locator('#'+id).bounding_box(); pg.mouse.click(box['x']+box['width']/2, box['y']+box['height']/2)
def msg(pg): return pg.evaluate("(()=>{const e=document.getElementById('shareMsg');return {t:e.textContent,h:e.hidden,err:e.classList.contains('err')}})()")
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':481,'height':852}, accept_downloads=True); ctx.grant_permissions(['clipboard-read','clipboard-write'], origin='http://localhost:8790')
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled"); pg.wait_for_timeout(400)
    open_over(pg)
    ok('share block is visible with both buttons', pg.evaluate("!document.getElementById('ogShare').hidden && !document.getElementById('shareBtn').hidden && !document.getElementById('saveBtn').hidden"))
    ok('status is empty at the start', msg(pg)['h'])
    # 1. no system share sheet (desktop): copies the link and says so
    click(pg,'shareBtn'); pg.wait_for_timeout(500)
    m=msg(pg); ok('no share sheet: link copied and the card says so', 'Link copied' in m['t'] and not m['err'], m)
    clip=pg.evaluate("navigator.clipboard.readText().catch(()=> 'unreadable')")
    ok('clipboard holds the share link', 'https://pentris-blast-x.vercel.app/api/share?s=550' in clip, clip)
    # 2. share sheet works
    pg.evaluate("""()=>{window.__shared=null; navigator.share=async(d)=>{window.__shared={url:d.url,text:d.text,keys:Object.keys(d)}}}""")
    click(pg,'shareBtn'); pg.wait_for_timeout(500)
    s=pg.evaluate("window.__shared")
    ok('share sheet gets the link and text', s and s['url']=='https://pentris-blast-x.vercel.app/api/share?s=550' and '550' in s['text'], s)
    ok('card says shared', 'Shared' in msg(pg)['t'], msg(pg))
    # 3. share sheet refused by the browser: falls back to copy, card explains
    pg.evaluate("()=>{navigator.share=async()=>{const e=new Error('denied'); e.name='NotAllowedError'; throw e}}")
    click(pg,'shareBtn'); pg.wait_for_timeout(500)
    ok('refused share sheet falls back to copying', 'Link copied' in msg(pg)['t'], msg(pg))
    # 4. share sheet opened by the player and closed: no error message
    pg.evaluate("()=>{navigator.share=async()=>{const e=new Error('closed'); e.name='AbortError'; throw e}}")
    click(pg,'shareBtn'); pg.wait_for_timeout(400)
    ok('closing the share sheet shows no error', not msg(pg)['err'], msg(pg))
    # 5. share sheet never answers: after 8 s, the link is copied
    pg.evaluate("()=>{navigator.share=()=>new Promise(()=>{})}")
    click(pg,'shareBtn'); pg.wait_for_timeout(300)
    ok('while waiting the card says so', 'Opening share' in msg(pg)['t'], msg(pg))
    pg.wait_for_timeout(8600)
    ok('a share sheet that never answers falls back to copying after 8 s', 'Link copied' in msg(pg)['t'], msg(pg))
    # 6. save picture on a computer: downloads a PNG and says where
    pg.evaluate("()=>{navigator.share=undefined}")
    with pg.expect_download(timeout=5000) as dl: click(pg,'saveBtn')
    d=dl.value; ok('save downloads pentris-blast-550.png', d.suggested_filename=='pentris-blast-550.png', d.suggested_filename)
    ok('save picture is a real PNG', open(d.path(),'rb').read(8)==b'\x89PNG\r\n\x1a\n')
    ok('card says the picture was saved', 'Picture saved' in msg(pg)['t'], msg(pg))
    pg.screenshot(path='/home/claude/Pentris-Blast/tests/gameover_redesign_check.png')
    # 7. phone path: share sheet offers the picture as a file
    pg.evaluate("""()=>{window.__files=null; Object.defineProperty(navigator,'share',{configurable:true,value:async(d)=>{window.__files={n:(d.files||[]).length,name:d.files&&d.files[0]&&d.files[0].name}}}); navigator.canShare=()=>true;}""")
    pg.evaluate("()=>{window.matchMedia=(q)=>({matches:q.includes('coarse'),addEventListener(){},addListener(){},removeEventListener(){},removeListener(){}})}")
    click(pg,'saveBtn'); pg.wait_for_timeout(700)
    f=pg.evaluate("window.__files")
    ok('phone: save sends the PNG to the share sheet as a file', f and f['n']==1 and f['name']=='pentris-blast-550.png', f)
    ok('phone: card says the picture is in the share menu', 'share menu' in msg(pg)['t'], msg(pg))
    # 8. busy guard (fresh page): two quick taps make one share
    pg8=ctx.new_page(); pg8.goto('http://localhost:8790/t.html'); pg8.wait_for_function("!document.getElementById('playBtn').disabled"); pg8.wait_for_timeout(300)
    open_over(pg8)
    pg8.evaluate("()=>{window.__n=0; navigator.share=(d)=>{window.__n++; return new Promise(r=>setTimeout(r,800))}}")
    pg8.evaluate("document.getElementById('shareBtn').click(); document.getElementById('shareBtn').click()"); pg8.wait_for_timeout(1200)
    ok('double tap shares once', pg8.evaluate("window.__n")==1, pg8.evaluate("window.__n"))
    pg8.close()
    # 9. status clears on the next game
    pg.evaluate("window.__t.startGame()"); pg.wait_for_timeout(200)
    pg.evaluate("window.__t.setScore(90)"); pg.evaluate("window.__s2.forceOver()"); pg.wait_for_timeout(500)
    ok('status is cleared for the next game over', msg(pg)['h'], msg(pg))
    ok('no page errors', not errs, errs)
    b.close()
print('ALL PASSED' if all(R) else 'FAILURES')
