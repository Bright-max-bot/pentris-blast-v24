from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,d=''):
    R.append(c); print(('PASS ' if c else 'FAIL ')+n+('' if c else ' :: '+str(d)))
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':400,'height':860}, permissions=['clipboard-read','clipboard-write']); pg=ctx.new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled"); pg.wait_for_timeout(400)
    pg.evaluate("window.__t.startGame()"); pg.wait_for_timeout(300)
    pg.evaluate("window.__s2.forceOver()"); pg.wait_for_timeout(500)
    ok('share button shown in solo game-over', pg.evaluate("!document.getElementById('shareBtn').hidden"))
    # capture what the share sheet receives
    pg.evaluate("""()=>{window.__shared=null; navigator.share=async(d)=>{window.__shared={text:d.text,url:d.url,files:(d.files||[]).length, name:(d.files&&d.files[0]||{}).name, size:(d.files&&d.files[0]||{}).size}}; navigator.canShare=()=>true;}""")
    pg.evaluate("document.getElementById('shareBtn').click()"); pg.wait_for_timeout(900)
    s=pg.evaluate("window.__shared")
    ok('share sheet called with text and link', s is not None and '?beat=' in s['text'] and s['url'].startswith('https://pentris-blast-x.vercel.app'), s)
    ok('share sheet gets a PNG file', s is not None and s['files']==1 and s['name']=='pentris-blast-score.png' and s['size']>5000, s)
    ok('share text has no secrets or personal ids', s is not None and 'METERED' not in s['text'] and 'device' not in s['text'].lower())
    # no share API: falls back without error
    pg.evaluate("()=>{navigator.share=undefined;}")
    pg.evaluate("document.getElementById('shareBtn').click()"); pg.wait_for_timeout(600)
    ok('no share API: no page error', not errs, errs)
    b.close()
    # friend link
    b2=p.chromium.launch(); pg2=b2.new_page(viewport={'width':400,'height':860}); e2=[]; pg2.on('pageerror',lambda e:e2.append(str(e)))
    pg2.goto('http://localhost:8790/t.html?beat=12345'); pg2.wait_for_function("!document.getElementById('playBtn').disabled"); pg2.wait_for_timeout(3200)
    ok('friend link shows the score to beat', pg2.evaluate("document.body.innerText.includes('12,345')"))
    pg2.goto('http://localhost:8790/t.html?beat=<script>1'); pg2.wait_for_function("!document.getElementById('playBtn').disabled"); pg2.wait_for_timeout(3200)
    ok('bad beat value ignored', not pg2.evaluate("document.body.innerText.includes('A friend scored')"))
    ok('no page errors on friend link', not e2, e2)
    b2.close()
print('ALL PASSED' if all(R) else 'FAILURES')
