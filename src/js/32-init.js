//# 32-init.js - Init: version labels, save load, rAF start, lifecycle listeners
$('mFoot').innerHTML = 'Developed by Kian of PixelStudio<br>v' + APP.version; $('setVer').textContent = 'Pentris Blast v' + APP.version; $('changeBox').innerHTML = changelogHtml(3);
grantEarned(true); buildLogo(); buildDrift(); applyLook(); layout(); updateHud(); syncSettingsUi(); showMenu();
requestAnimationFrame(frame);
warmTurnCredentials();
/* Load: Play stays disabled until the save is read, so a fresh default can never be written over real progress. */
$('playBtn').disabled = true;
(async () => {
  const initP = Store.init().catch(() => null);
  const loaded = await Promise.race([initP, new Promise(r => setTimeout(() => r(undefined), 2500))]);
  Store.ready = true;
  if (loaded) {                                     // normal path: newest valid save wins
    if (loaded.save) { applySave(loaded.save); Store.adopt(loaded.save, true); if (loaded.save.session) restoreSession(loaded.save.session); }
    if (Store.needsWrite) { Store.dirty = true; Store.flush(); }
  } else if (loaded === undefined) {                // slow storage: play from the mirror; commit() merges with whatever IndexedDB holds
    Store.adopt(boot0.rev ? boot0 : null, false);
    initP.then(r => { if (r) { Store.known = r.main ? Math.max(0, r.main.rev - 1) : 0; if (Store.canWrite) { Store.dirty = true; Store.flush(); } } });
  } else { Store.status = 'error'; }                 // init failed outright: keep playing, mirror only, never write defaults
  $('playBtn').disabled = false; Store.onChange();
})();
addEventListener('pagehide', e => { Store.flush(); if (!e.persisted && mp.match && chOpen()) sendRaw({ t: 'bye' }); });
document.addEventListener('visibilitychange', () => { if (document.hidden) Store.flush(); });
eventTick();                                             // check the Sandfall event window once at start (then every 15 s)
