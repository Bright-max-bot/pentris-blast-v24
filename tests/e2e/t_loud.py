from playwright.sync_api import sync_playwright
import json
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8790/t.html'); pg.wait_for_function("!document.getElementById('playBtn').disabled")
    res=pg.evaluate("""async () => {
      const A = window.__t.audio, S = window.__s2.SND, out = [];
      const real = { ctx: A.ctx, sfx: A.sfx, skin: A.skin };
      for (const k of window.__t.SKINS) for (const [ev, arg] of [['place',0],['clear',1],['clear',3],['special',0],['perfect',0],['combo',5]]) {
        const off = new OfflineAudioContext(1, 44100 * 3, 44100); Object.defineProperty(off, 'state', { value: 'running' });
        const comp = off.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.001; comp.release.value = 0.2;
        const g = off.createGain(); g.gain.value = 0.9; g.connect(comp); comp.connect(off.destination); const sk = off.createGain(); sk.gain.value = 0.9; sk.connect(off.destination); A.ctx = off; A.sfx = g; A.skin = sk;
        const handled = S.play(ev, arg, k.id);
        const buf = await off.startRendering(), d = buf.getChannelData(0); let pk = 0, sq = 0, last = 0;
        for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > pk) pk = v; sq += d[i] * d[i]; if (v > 0.002) last = i; }
        out.push({ id: k.id, ev: ev + arg, handled, peak: +pk.toFixed(3), rms: +Math.sqrt(sq / d.length).toFixed(4), dur: +(last / 44100).toFixed(2) });
      }
      A.ctx = real.ctx; A.sfx = real.sfx; A.skin = real.skin; return out; }""")
    h=[r for r in res if r['handled']]
    print('events rendered', len(res), 'handled by skin sound sets', len(h))
    print('max peak', max(r['peak'] for r in h), '| silent:', [ (r['id'],r['ev']) for r in h if r['peak']<0.01][:5], '| clipping>0.95:', [(r['id'],r['ev'],r['peak']) for r in h if r['peak']>0.95][:5])
    for ev in ['place0','clear1','clear3','special0','perfect0','combo5']:
        v=[r for r in h if r['ev']==ev]; print(ev, 'peak max %.2f avg %.2f | longest %.2fs' % (max(r['peak'] for r in v), sum(r['peak'] for r in v)/len(v), max(r['dur'] for r in v)))
    unh=sorted({r['id'] for r in res if not r['handled']}); print('classic-sound skins:', unh)
    top=sorted(h,key=lambda r:-r['peak'])[:8]; print('loudest:', [(r['id'],r['ev'],r['peak']) for r in top]); old=[r for r in res if not r['handled']]; print('classic peaks', [(r['ev'],r['peak']) for r in old]); print('errors', errs); b.close()
