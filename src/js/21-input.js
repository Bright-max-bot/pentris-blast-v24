//# 21-input.js - Input: drag and drop from the tray
/* ==========================================================================
   Input: drag and drop from the tray
   ========================================================================== */
view.slots.forEach((slot, i) => {
  slot.addEventListener('pointerdown', e => {
    if (state !== 'play' || !tray[i] || drag || slot.flying || cine.block) return;
    cancelAim(); e.preventDefault();
    const p = tray[i], cell = view.cell;
    view.rect = view.board.getBoundingClientRect();
    const el = document.createElement('canvas');
    const w = p.w * cell, h = p.h * cell;
    el.width = Math.round(w * view.dpr); el.height = Math.round(h * view.dpr);
    el.style.cssText = 'position:fixed;left:0;top:0;width:' + w + 'px;height:' + h + 'px;pointer-events:none;z-index:50;will-change:transform';
    const c = el.getContext('2d'); c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    drawPiece(c, p, 0, 0, cell);
    document.body.appendChild(el);
    slot.classList.add('lifted');
    const trayCell = Math.min(slot.clientWidth, slot.clientHeight) / 5.4;
    drag = { i, p, el, slot, gx: -99, gy: -99, valid: false, fr: [], fc: [], pid: e.pointerId, x: 0, y: 0, sc: Math.min(1, trayCell / cell) };
    moveDrag(e); sfx.pick(); vibrate(8);
  });
});
function moveDrag(e) {
  const d = drag, p = d.p, r = view.rect, cell = view.cell;
  d.x = e.clientX - p.w * cell / 2; d.y = e.clientY - p.h * cell - CFG.DRAG_LIFT;
  d.el.style.transform = 'translate3d(' + d.x + 'px,' + d.y + 'px,0) scale(' + d.sc + ')';
  const gx = Math.round((d.x - r.left) / cell), gy = Math.round((d.y - r.top) / cell);
  if (gx !== d.gx || gy !== d.gy) {
    d.gx = gx; d.gy = gy; d.valid = fits(p, gx, gy);
    if (d.valid && !p.bomb) { const l = linesIf(p, gx, gy); d.fr = l.fr; d.fc = l.fc; } else { d.fr = []; d.fc = []; }
    kick();
  }
}
function endDrag(e, cancelled) {
  if (!drag || (e && e.pointerId !== drag.pid)) return;
  const d = drag; drag = null; kick();
  if (!cancelled && d.valid && state === 'play') {
    d.el.remove(); d.slot.classList.remove('lifted');
    placePiece(d.i, d.gx, d.gy);
  } else {
    if (!cancelled && state === 'play' && e && view.rect && e.clientX > view.rect.left - view.cell && e.clientX < view.rect.right + view.cell &&
        e.clientY > view.rect.top - view.cell * 2 && e.clientY < view.rect.bottom + view.cell) { pace.fails = Math.min(8, pace.fails + 1); nudgeBoard(); }   // dropped on the board but it did not fit
    const r = d.slot.getBoundingClientRect(), p = d.p, cell = view.cell;
    const trayCell = Math.min(d.slot.clientWidth, d.slot.clientHeight) / 5.4;
    d.slot.flying = true;
    flyers.push({ el: d.el, slot: d.slot, x0: d.x, y0: d.y, s0: d.sc,
                  x1: r.left + r.width / 2 - p.w * cell / 2, y1: r.top + r.height / 2 - p.h * cell / 2,
                  s1: Math.min(1, trayCell / cell), t0: performance.now(), dur: 180 });
  }
}
window.addEventListener('pointermove', e => { if (drag && e.pointerId === drag.pid) moveDrag(e); });
window.addEventListener('pointerup', e => endDrag(e, false));
window.addEventListener('pointercancel', e => endDrag(e, true));
window.addEventListener('blur', () => endDrag(null, true));
document.addEventListener('visibilitychange', () => { if (document.hidden) endDrag(null, true); });
document.addEventListener('contextmenu', e => e.preventDefault());

