//# 14a-board-bg.js - Animated board backgrounds
/* ==========================================================================
   Animated board backgrounds. A plain <div> sits behind the (transparent) board canvas and is animated by CSS using
   transform and opacity only, so the game's canvas drawing is not slowed down. Nothing here touches the board, the
   score or the network. Reduce motion shows the same picture without movement.
   ========================================================================== */
const BOARD_BGS = { off: 'Off', aurora: 'Aurora', stars: 'Stars', embers: 'Embers', storm: 'Storm', waves: 'Waves' };
const BG_AUTO = { wasteland: 'wasteland', storm: 'storm', koi: 'waves', fire: 'embers', cosmic: 'stars', eclipse: 'stars', frost: 'aurora', arcane: 'aurora' };
function boardBgKind() {
  const b = settings.board; if (b && b !== 'auto') return b === 'off' ? '' : (BOARD_BGS[b] ? b : '');
  if (eventActive()) return 'wasteland';                                 // the event theme while it runs
  return BG_AUTO[famOf(skin)] || '';
}
function applyBoardBg() {
  const el = $('boardBg'); if (!el) return; const k = boardBgKind();
  if (k) el.dataset.bg = k; else delete el.dataset.bg;
  view.board.classList.toggle('hasbg', !!k); el.classList.toggle('still', !!calm());
  const n = $('boardBgNote'), btn = $('boardBgBtn');
  if (btn) btn.textContent = settings.board === 'auto' || !settings.board ? 'Auto' : BOARD_BGS[settings.board] || 'Auto';
  if (n) n.textContent = settings.board === 'auto' || !settings.board ? 'Follows your skin' + (k ? ' - now ' + BOARD_BGS[k] : '') : 'Moving picture behind the board';
}
function sizeBoardBg() { const el = $('boardBg'); if (el) el.style.width = el.style.height = view.size + 'px'; }
function cycleBoardBg() {
  const order = ['auto', 'off', 'aurora', 'stars', 'embers', 'storm', 'waves'], i = order.indexOf(settings.board || 'auto');
  settings.board = order[(i + 1) % order.length]; applyBoardBg(); saveSettings(); flashSaved();
}
$('boardBgBtn').addEventListener('click', cycleBoardBg);
