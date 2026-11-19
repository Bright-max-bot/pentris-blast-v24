"""Renders the Lightning sounds offline (same compressor chain as the game's effects bus) and reports peak/RMS/length. Informational: sound quality still needs ears."""
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled")
    res = pg.evaluate("""async () => {
      const A = window.__t.audio, S = window.__s2.sfx, out = {}; const real = { ctx: A.ctx, sfx: A.sfx };
      for (const [name, fn] of [['thunder(old)', () => S.thunder()], ['megaStrike', () => S.megaStrike(1)], ['megaStrike lite', () => S.megaStrike(0.6)], ['charge', () => S.charge(1)], ['wipeChime', () => S.wipeChime(1)], ['clear x4 (reference)', () => S.clear(4)], ['blast (bomb, reference)', () => S.blast()]]) {
        const off = new OfflineAudioContext(1, 44100 * 4, 44100); Object.defineProperty(off, 'state', { value: 'running' });
        const comp = off.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.001; comp.release.value = 0.2;
        const g = off.createGain(); g.gain.value = 0.9; g.connect(comp); comp.connect(off.destination); A.ctx = off; A.sfx = g; fn();
        const buf = await off.startRendering(), d = buf.getChannelData(0); let pk = 0, sq = 0, last = 0;
        for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > pk) pk = v; sq += d[i] * d[i]; if (v > 0.002) last = i; }
        out[name] = { peak: +pk.toFixed(3), rms: +Math.sqrt(sq / d.length).toFixed(4), len: +(last / 44100).toFixed(2) };
      }
      A.ctx = real.ctx; A.sfx = real.sfx; return out; }""")
    for k, v in res.items(): print('%-26s peak %.3f  rms %.4f  audible length %.2fs' % (k, v['peak'], v['rms'], v['len']))
    print('errors', errs)
    print('PASS no clipping (peak < 0.98)' if res['megaStrike']['peak'] < 0.98 else 'FAIL megaStrike clips')
    print('PASS not more than 1.3x the old thunder peak' if res['megaStrike']['peak'] <= res['thunder(old)']['peak'] * 1.3 else 'FAIL megaStrike much louder than thunder')
    print('PASS lite version quieter than full' if res['megaStrike lite']['peak'] < res['megaStrike']['peak'] else 'FAIL lite not quieter')
