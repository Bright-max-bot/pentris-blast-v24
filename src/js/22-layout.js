//# 22-layout.js - Responsive layout
/* ==========================================================================
   Responsive layout
   ========================================================================== */
function layout() {
  view.dpr = Math.min(window.devicePixelRatio || 1, 2);
  sprites.clear();
  const app = view.app, cs = getComputedStyle(app);
  const availW = app.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const availH = app.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const landscape = availW > availH * 1.2;
  app.classList.toggle('land', landscape);
  const u = Math.round(Math.max(38, Math.min(58, Math.min(availH * 0.068, availW * 0.13))));
  app.style.setProperty('--u', u + 'px');
  const oppH = mp.match ? Math.round(u * 1.5) + 8 : 0;
  app.classList.toggle('vs', mp.match);
  $('opp').hidden = !mp.match;
  let slotH, panelW;
  if (!landscape) {
    const w0 = Math.min(availW, 860);
    slotH = Math.round(Math.min(130, Math.max(68, (w0 - 16) / 3 * 0.8)));
    view.size = Math.floor(Math.max(180, Math.min(w0, availH - (u + u * 1.2 + slotH + u * 2 + 40 + oppH))));
    panelW = view.size;
  } else {
    view.size = Math.floor(Math.max(180, Math.min(availH, availW - 300 - 14)));
    panelW = Math.min(availW - view.size - 14, 460);
    slotH = Math.round(Math.max(56, Math.min(120, availH - (u * 4.2 + 32 + oppH), (panelW - 16) / 3 * 0.85)));
  }
  view.cell = view.size / N;
  document.querySelectorAll('.fit').forEach(e => { e.style.width = panelW + 'px'; });
  view.slots.forEach(s => { s.style.height = slotH + 'px'; });
  view.board.style.width = view.board.style.height = view.size + 'px'; sizeBoardBg();
  view.board.width = view.board.height = Math.round(view.size * view.dpr);
  bctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  // cached empty-board background
  view.bg = document.createElement('canvas'); view.bg.width = view.bg.height = Math.round(view.size * view.dpr);
  const g = view.bg.getContext('2d'); g.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    roundRect(g, x * view.cell + 2, y * view.cell + 2, view.cell - 4, view.cell - 4, view.cell * 0.14);
    g.fillStyle = ((x >> 2) + (y >> 2)) % 2 ? 'rgba(255,255,255,.065)' : 'rgba(255,255,255,.038)'; g.fill();
  }
  if (tray) { refreshTray(); drawNext(); }
  if (mp.match) drawOpp();
  kick();
}
let layoutRaf;
const queueLayout = () => { cancelAnimationFrame(layoutRaf); layoutRaf = requestAnimationFrame(layout); };
window.addEventListener('resize', queueLayout);
window.addEventListener('orientationchange', () => setTimeout(queueLayout, 150));
if (window.visualViewport) window.visualViewport.addEventListener('resize', queueLayout);
document.addEventListener('visibilitychange', () => {
  if (!audio.ctx) return;
  if (document.hidden) { stopMusic(); audio.ctx.suspend(); }
  else audio.ctx.resume().then(() => { if (settings.music && state === 'play') startMusic(); });
});

