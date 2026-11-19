//# 33-update.js - "New version available" prompt: compares this page's build id with /version.json
/* ==========================================================================
   Update prompt. build.js stamps every page with a build id (<meta name="pb-build">) and writes the same id to /version.json.
   While the game is open it re-reads version.json (on start, when you come back to the app, and every 30 minutes). If the id changed
   a deploy happened, so a small bar offers "Reload". It never appears during a game or a versus match, and "Later" hides it for the visit.
   ========================================================================== */
const upd = { build: (document.querySelector('meta[name="pb-build"]') || {}).content || '', shown: false, last: 0, timer: 0, ver: '' };
const updBar = $('updBar');
const updSkip = () => { try { return sessionStorage.getItem('pb_upd_later') === upd.next; } catch (e) { return false; } };
function updOffer() {
  clearTimeout(upd.timer); upd.timer = 0;
  if (upd.shown || updSkip()) return;
  if (state === 'play' || mp.match || net.open) { upd.timer = setTimeout(updOffer, 20000); return; }       // wait for a quiet moment
  upd.shown = true; $('updMsg').firstChild.textContent = upd.ver ? 'Version ' + upd.ver + ' is ready' : 'A new version is ready';
  updBar.hidden = false; void updBar.offsetWidth; updBar.classList.add('show');
}
function updHide() { updBar.classList.remove('show'); setTimeout(() => { if (!updBar.classList.contains('show')) updBar.hidden = true; }, 300); }
async function updCheck(force) {
  if (!upd.build || upd.build === 'dev' || !/^https?:$/.test(location.protocol) || navigator.onLine === false) return;
  const now = Date.now(); if (!force && now - upd.last < 60000) return; upd.last = now;
  try {
    const r = await fetch('/version.json', { cache: 'no-store' }); if (!r.ok) return;
    const j = await r.json();
    if (j && typeof j.h === 'string' && /^[a-f0-9]{6,64}$/.test(j.h) && j.h !== upd.build) { upd.next = j.h; upd.ver = typeof j.v === 'string' && /^[0-9.]{1,12}$/.test(j.v) && j.v !== APP.version ? j.v : ''; updOffer(); }
  } catch (e) { /* offline or blocked: try again later */ }
}
$('updReload').onclick = () => { Store.flush(); location.reload(); };
$('updLater').onclick = () => { try { sessionStorage.setItem('pb_upd_later', upd.next || ''); } catch (e) { /* ignore */ } upd.shown = false; updHide(); };
if (upd.build) {
  setTimeout(() => updCheck(true), 6000);
  setInterval(() => updCheck(true), 30 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) updCheck(false); });
}
