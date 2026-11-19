"""Frame times during the Lightning wipe with the CPU throttled 4x and 6x (stand-in for a low-end phone). Informational."""
from playwright.sync_api import sync_playwright
CROWD = ['#.##.#.#', '##.#.##.', '.#.##.#.', '#.#.#.##', '.##.##.#', '#.#.#.#.', '.#.##.##', '####.###']
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    for rate in (1, 4, 6):
        for fx in (1, 2):
            pg = b.new_page(viewport={'width': 390, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled")
            c = pg.context.new_cdp_session(pg); c.send('Emulation.setCPUThrottlingRate', {'rate': rate})
            pg.evaluate("(a)=>{const [g,fx]=a; const t=window.__t; t.settings.fx=fx; t.startGame(); t.setSkin('classic'); t.setGrid(g); const one=t.SHAPES.findIndex(s=>s.cells.length===1); t.setTray([one,one,one]); const p=t.tray[0]; p.spI=0; p.spK=2;}", [CROWD, fx])
            r = pg.evaluate("""()=>new Promise(res=>{const d=[]; let last=performance.now(); const t0=last; window.__t.placePiece(0,4,7);
                (function f(n){const dt=n-last; last=n; d.push(dt); if(n-t0<2800) requestAnimationFrame(f); else res(d)})(last); })""")
            r = r[2:]; s = sorted(r); avg = sum(r) / len(r); p95 = s[int(len(s) * .95)]
            print('CPU %dx fx=%d: frames %d avg %.1f ms p95 %.1f ms worst %.1f ms, over 50 ms: %d' % (rate, fx, len(r), avg, p95, s[-1], sum(1 for x in r if x > 50)))
            pg.close()
    print('errors', errs)
