from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,d=''):
    R.append(c); print(('PASS ' if c else 'FAIL ')+n+('' if c else ' :: '+str(d)))
ORIGIN='https://pentris-blast-x.vercel.app'
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':400,'height':860}, accept_downloads=True); pg=ctx.new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled"); pg.wait_for_timeout(400)
    ok('no challenge badge without ?beat', pg.evaluate("document.getElementById('chalBadge').hidden"))
    pg.evaluate("window.__t.startGame()"); pg.wait_for_timeout(200)
    pg.evaluate("window.__t.setScore(4321)"); pg.evaluate("window.__s2.forceOver()"); pg.wait_for_timeout(500)
    ok('share and save buttons shown after a solo game', pg.evaluate("!document.getElementById('shareBtn').hidden && !document.getElementById('saveBtn').hidden"))
    ok('no challenge line without a friend link', pg.evaluate("document.getElementById('oChal').hidden"))
    # share sends the LINK (no file), with the score and the share-page URL
    pg.evaluate("""()=>{window.__shared=null; navigator.share=async(d)=>{window.__shared={keys:Object.keys(d),text:d.text,url:d.url}}}""")
    pg.evaluate("document.getElementById('shareBtn').click()"); pg.wait_for_timeout(300)
    s=pg.evaluate("window.__shared")
    ok('share sends a link to the share page', s is not None and s['url']==ORIGIN+'/api/share?s=4321', s)
    ok('share sends text with the score, no file attached', s is not None and '4,321' in s['text'] and 'files' not in s['keys'], s)
    # with a name set, the link carries it
    pg.evaluate("window.__t.settings.name='Kian'"); pg.evaluate("document.getElementById('shareBtn').click()"); pg.wait_for_timeout(300)
    s=pg.evaluate("window.__shared")
    ok('name is added to the link', s['url']==ORIGIN+'/api/share?s=4321&n=Kian', s)
    pg.evaluate("window.__t.settings.name=''")
    # no share API: clipboard fallback, no error
    pg.evaluate("navigator.share=undefined"); pg.evaluate("document.getElementById('shareBtn').click()"); pg.wait_for_timeout(400)
    ok('no share API: no page error', not errs, errs)
    # save picture downloads a PNG
    with pg.expect_download() as dl:
        pg.evaluate("document.getElementById('saveBtn').click()")
    d=dl.value; path=d.path()
    ok('save picture downloads a PNG named with the score', d.suggested_filename=='pentris-blast-4321.png', d.suggested_filename)
    import os
    ok('picture is a real PNG', open(path,'rb').read(8)==b'\x89PNG\r\n\x1a\n' and os.path.getsize(path)>5000, os.path.getsize(path))
    pg.screenshot(path='/home/claude/Pentris-Blast/tests/share_picture_check.png')
    # the share page itself, as a link preview crawler would read it
    r=pg.request.get('http://localhost:8790/api/share?s=4321&n=Kian')
    body=r.text()
    ok('share page returns 200 HTML with preview tags', r.status==200 and 'og:title' in body and 'I scored 4,321' in body, r.status)
    ok('banner image is served', pg.request.get('http://localhost:8790/share/banner.png').status==200)
    # friend opens the link: badge on the menu
    pg2=ctx.new_page(); e2=[]; pg2.on('pageerror',lambda e:e2.append(str(e)))
    pg2.goto('http://localhost:8790/t.html?beat=12345'); pg2.wait_for_function("!document.getElementById('playBtn').disabled"); pg2.wait_for_timeout(400)
    ok('friend link shows the Beat badge on the menu', not pg2.evaluate("document.getElementById('chalBadge').hidden") and '12,345' in pg2.inner_text('#chalBadge'), pg2.inner_text('#chalBadge'))
    pg2.screenshot(path='/home/claude/Pentris-Blast/tests/challenge_badge_check.png')
    pg2.evaluate("window.__t.startGame()"); pg2.wait_for_timeout(200)
    pg2.evaluate("window.__t.setScore(13000)"); pg2.evaluate("window.__s2.forceOver()"); pg2.wait_for_timeout(400)
    ok('beating the challenge is shown on game over', not pg2.evaluate("document.getElementById('oChal').hidden") and 'You beat the challenge' in pg2.inner_text('#oChal'), pg2.inner_text('#oChal'))
    pg2.evaluate("window.__t.startGame()"); pg2.wait_for_timeout(200)
    pg2.evaluate("window.__t.setScore(100)"); pg2.evaluate("window.__s2.forceOver()"); pg2.wait_for_timeout(400)
    ok('short of the challenge shows how many more', 'more to beat' in pg2.inner_text('#oChal') and '12,245' in pg2.inner_text('#oChal'), pg2.inner_text('#oChal'))
    ok('no page errors on the friend link', not e2, e2)
    pg3=ctx.new_page(); pg3.goto('http://localhost:8790/t.html?beat=%3Cimg%3E'); pg3.wait_for_function("!document.getElementById('playBtn').disabled"); pg3.wait_for_timeout(300)
    ok('bad beat value ignored (no badge)', pg3.evaluate("document.getElementById('chalBadge').hidden"))
    pg4=ctx.new_page(); pg4.goto('http://localhost:8790/t.html?beat=0'); pg4.wait_for_function("!document.getElementById('playBtn').disabled"); pg4.wait_for_timeout(300)
    ok('beat=0 ignored', pg4.evaluate("document.getElementById('chalBadge').hidden"))
    ok('no page errors overall', not errs, errs); b.close()
print('ALL PASSED' if all(R) else 'FAILURES')
