from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page()
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled")
    print(pg.evaluate("""async () => {
      const A = window.__t.audio, out = {}; window.__t.setSkin('classic'); window.__t.settings.sfx = true; const real = { ctx: A.ctx, sfx: A.sfx };
      for (const mk of [0, 1]) for (const [ev, arg] of [['clear', 1], ['clear', 3], ['bomb', 0]]) {
        const off = new OfflineAudioContext(1, 44100 * 3, 44100); Object.defineProperty(off, 'state', { value: 'running' });
        const comp = off.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.001; comp.release.value = 0.2;
        const g = off.createGain(); g.gain.value = 0.9; if (mk) { g.connect(comp); comp.connect(off.destination); } else g.connect(off.destination);
        A.ctx = off; A.sfx = g; window.__s2.sfx[ev](arg);
        const d = (await off.startRendering()).getChannelData(0); let pk = 0; for (const v of d) pk = Math.max(pk, Math.abs(v)); out[(mk ? 'comp ' : 'direct ') + ev + arg] = +pk.toFixed(3);
      }
      A.ctx = real.ctx; A.sfx = real.sfx; return JSON.stringify(out); }"""))
    b.close()
