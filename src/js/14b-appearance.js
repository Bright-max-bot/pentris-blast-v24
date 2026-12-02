//# 14b-appearance.js - Appearance (Dark / Light / System) and the "match my skin" accent colour
/* ==========================================================================
   Appearance. Dark is the original look and stays the default. Light swaps the colour tokens (see 18-appearance.css); the board and the
   colourful main menu keep their own look in both. System follows the phone's light/dark setting live. Accent "Skin" takes its colour from the
   equipped skin. Nothing here touches gameplay, the board or the network.
   ========================================================================== */
const APPEARANCES = { dark: 'Dark', light: 'Light', auto: 'System' }, MODE_KEY = 'pentrisBlastMode', MODE_BG = { dark: '#0e1013', light: '#eef1f6' };
const sysLight = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
function appearanceMode() { const a = settings.appearance; return a === 'light' ? 'light' : a === 'auto' && sysLight && sysLight.matches ? 'light' : 'dark'; }
function applyAppearance() {
  const m = appearanceMode(); document.documentElement.dataset.mode = m;
  const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.setAttribute('content', MODE_BG[m]);
  try { localStorage.setItem(MODE_KEY, settings.appearance || 'dark'); } catch (e) { /* storage may be blocked */ }       // read by the page head so the first paint already has the right look
  const btn = $('appearBtn'); if (btn) btn.textContent = APPEARANCES[settings.appearance] || 'Dark';
  const n = $('appearNote'); if (n) n.textContent = settings.appearance === 'auto' ? 'Follows your phone - now ' + (m === 'light' ? 'light' : 'dark') : settings.appearance === 'light' ? 'Light screens, the board stays dark' : 'The original dark look';
}
function cycleAppearance() { const o = ['dark', 'light', 'auto'], i = o.indexOf(settings.appearance || 'dark'); settings.appearance = o[(i + 1) % 3]; applyAppearance(); saveSettings(); flashSaved(); }
/** The strongest colour of the equipped skin (the one with the most chroma), with a readable text colour on top of it. */
function skinAccent() {
  const f = curFx(), list = f && f.c ? f.c : [], hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  let best = null, bc = 40;
  list.forEach(h => { if (/^#[0-9a-f]{6}$/i.test(h)) { const [r, g, b] = hex(h), ch = Math.max(r, g, b) - Math.min(r, g, b); if (ch > bc) { bc = ch; best = h; } } });
  if (!best) return THEMES.amber;
  const [r, g, b] = hex(best); return [best, (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.55 ? '#1a1405' : '#ffffff'];
}
function applyAccent() { const [a, ink] = settings.theme === 'skin' ? skinAccent() : (THEMES[settings.theme] || THEMES.amber), root = document.documentElement.style; root.setProperty('--accent', a); root.setProperty('--accent-ink', ink); }
if (sysLight) { const onSys = () => { if (settings.appearance === 'auto') applyAppearance(); }; sysLight.addEventListener ? sysLight.addEventListener('change', onSys) : sysLight.addListener(onSys); }
if ($('appearBtn')) $('appearBtn').addEventListener('click', cycleAppearance);
