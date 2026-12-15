//# 29-logo-save-about.js - Animated logo, save data panel, about dialog
/* ---------- animated logo: four pentominoes slide and drop together, the board clears, repeat ---------- */
/* Only the game's own official pieces (the shapes in 07-shapes.js, with their colours), so the logo never shows a piece players can't get. */
const PUZZLE = [   // [colour, entry direction, cells as [col, row] on a 5 x 4 board]; order = order of arrival
  ['#b07ee0', 'L', [[0, 3], [1, 3], [2, 3], [3, 3], [4, 3]]],                 // 5-block line
  ['#f2b441', 'R', [[0, 1], [1, 1], [0, 2], [1, 2]]],                         // 2 x 2 square
  ['#52b7d9', 'T', [[3, 1], [2, 2], [3, 2], [4, 2]]],                         // T (4 blocks)
  ['#8fbf5a', 'T', [[0, 0], [1, 0], [2, 0], [2, 1]]]                          // L (4 blocks)
];
function buildLogo() {
  const host = $('puzzle'), step = 24;
  PUZZLE.forEach(([col, , cells]) => {
    const piece = document.createElement('div'); piece.className = 'pz-piece';
    cells.forEach(([x, y]) => {
      const c = document.createElement('i'); c.className = 'pz-cell'; c.dataset.row = y;
      c.dataset.block = col; c.dataset.size = 24; c.style.cssText = 'left:' + x * step + 'px;top:' + y * step + 'px'; piece.appendChild(c);
    });
    host.appendChild(piece);
  });
}
function buildDrift() {
  const box = $('drift'), cols = ['#e8604c', '#f2b441', '#3fb59a', '#5b8def', '#e87fa8'];
  for (let i = 0; i < 8; i++) {
    const e = document.createElement('i'), z = 24 + (i * 7) % 26;
    e.dataset.block = cols[i % cols.length]; e.dataset.size = z;
    e.style.cssText = 'left:' + ((i * 37 + 8) % 92) + '%;width:' + z + 'px;height:' + z + 'px;animation-duration:' + (20 + (i * 5) % 14) + 's;animation-delay:-' + (i * 3.1).toFixed(1) + 's';
    box.appendChild(e);
  }
}
function startLogo() {
  const host = $('puzzle'); if (!host || !host.firstChild || !host.firstChild.animate) return;
  host.querySelectorAll('.pz-piece, .pz-cell').forEach(el => el.getAnimations().forEach(a => a.cancel()));
  if (calm()) return;                                       // reduce motion: the finished logo, standing still
  const T = 7000, f = t => Math.min(1, t / T), from = { L: 'translateX(-130px)', R: 'translateX(130px)', T: 'translateY(-120px)' };
  host.querySelectorAll('.pz-piece').forEach((piece, i) => {
    const dir = PUZZLE[i][1], a = 500 + i * 900, land = a + (dir === 'T' ? 420 : 380), rebound = dir === 'T' ? 'translateY(-4px)' : dir === 'L' ? 'translateX(-3px)' : 'translateX(3px)', off = 5000 + 700;
    piece.animate([
      { offset: 0, transform: from[dir], easing: 'linear' },
      { offset: f(a), transform: from[dir], easing: dir === 'T' ? 'cubic-bezier(.5,0,.9,.6)' : 'cubic-bezier(.2,.8,.3,1)' },
      { offset: f(land), transform: 'none', easing: 'ease-out' },
      { offset: f(land + 90), transform: rebound, easing: 'ease-in' },
      { offset: f(land + 180), transform: 'none' },
      { offset: f(off), transform: 'none', easing: 'linear' },
      { offset: f(off + 100), transform: from[dir] },
      { offset: 1, transform: from[dir] }
    ], { duration: T, iterations: Infinity });
  });
  host.querySelectorAll('.pz-cell').forEach(c => {
    const t0 = 4800 + (3 - +c.dataset.row) * 160;           // the finished board clears bottom row first
    c.animate([
      { offset: 0, transform: 'scale(1)', opacity: 1, filter: 'none', easing: 'linear' },
      { offset: f(t0), transform: 'scale(1)', opacity: 1, filter: 'none', easing: 'ease-out' },
      { offset: f(t0 + 120), transform: 'scale(1.1)', opacity: 1, filter: 'brightness(1.9)', easing: 'ease-in' },
      { offset: f(t0 + 340), transform: 'scale(0)', opacity: 0, filter: 'brightness(1.9)' },
      { offset: 1, transform: 'scale(0)', opacity: 0, filter: 'brightness(1.9)' }
    ], { duration: T, iterations: Infinity });
  });
}
function applyLook() {
  applyAccent(); applyAppearance(); document.body.classList.toggle('calm', !!settings.calm); startLogo(); applyBoardBg();
}
/** Pushes a loaded or restored save into the running game and refreshes every screen that shows it. */
function applySave(sv) {
  Object.assign(settings, sv.settings);
  prog.stats = sv.stats; prog.hist = sv.hist; prog.rec = sv.rec || sanitizeRec(null, sv.best); prog.xp = sv.xp; prog.unlocked = sv.unlocked; prog.chal = sv.chal; prog.cbest = sv.cbest; prog.skin = sv.skin; prog.skill = sv.skill || { r: 0.06 };
  best = sv.best; skin = effectiveSkin(sv.skin);
  applyLook(); applyVolume(); syncSettingsUi(); if (tray) { layout(); updateHud(); }
  if (!$('menu').hidden) showMenu();
}
Store.onForeign = sv => { applySave(sv); toast('Progress merged from another tab'); };

/* ---------- save data panel ---------- */
const SAVE_MSG = { loading: 'Loading saved progress...', saved: 'All progress is saved', saving: 'Saving...',
  fallback: 'IndexedDB is not available here. Progress is kept in browser storage only.', error: 'Could not write to IndexedDB. A copy is kept in browser storage and saving will retry.',
  readonly: 'This save is from a newer version of the game. Saving is paused to protect it.', recovered: 'Your progress was recovered from the backup copy.' };
function savedAgo(t) {
  const m = Math.floor((Date.now() - t) / 60000);
  return m < 1 ? 'Saved just now' : m < 60 ? 'Saved ' + m + ' min ago' : m < 1440 ? 'Saved ' + Math.floor(m / 60) + ' h ago' : 'Saved earlier';
}
function renderSave() {
  $('svStatus').textContent = SAVE_MSG[Store.status] || ''; $('svDot').dataset.s = Store.status;
  $('svLast').textContent = Store.last ? savedAgo(Store.last) : 'Nothing saved yet';
  const base = (Store.db ? 'IndexedDB' : 'Browser storage (fallback)') + (Store.persisted === true ? ', protected from cleanup' : Store.persisted === false ? ', may be cleared if the device runs low on space' : '');
  $('svStore').textContent = base;
  if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(e => { if (e && e.usage != null) $('svStore').textContent = base + '. Using ' + Math.max(1, Math.round(e.usage / 1024)) + ' KB'; }).catch(() => {});
}
Store.onChange = () => { if ($('settings').classList.contains('open')) renderSave(); };
$('svNow').onclick = () => { Store.touch(true); toast('Saved'); };
$('svExport').onclick = () => {
  Store.flush();
  const a = document.createElement('a'), snap2 = snapshot();
  a.href = URL.createObjectURL(new Blob([JSON.stringify(snap2, null, 1)], { type: 'application/json' }));
  a.download = 'pentris-blast-save-' + new Date().toISOString().slice(0, 10) + '.json';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Backup file created');
};
$('svImport').onclick = () => $('svFile').click();
$('svFile').onchange = e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  if (f.size > 262144) { toast('That file is too large'); return; }
  f.text().then(t => {
    let sv = null; try { sv = migrate(JSON.parse(t)); } catch (err) { /* not JSON */ }
    if (!sv) toast('Not a valid Pentris Blast backup');
    else if (sv.future) toast('That backup is from a newer game version');
    else confirmBox('Restore this backup?', 'It replaces your current progress: level ' + levelInfo(sv.xp).lv + ', best score ' + sv.best + ', ' + Object.keys(sv.chal).length + ' challenges done. Export first if you want to keep what you have now.', 'Restore',
      () => { Store.epoch++; Store.bkAt = 0; applySave(sv); Store.touch(true); toast('Backup restored'); });
  }).catch(() => toast('Could not read that file'));
};
/** Modal confirmation for destructive actions. */
function confirmBox(title, text, okLabel, onOk) {
  $('cfT').textContent = title; $('cfD').textContent = text; $('cfYes').textContent = okLabel;
  $('cfYes').onclick = () => { closeModal('confirm'); onOk(); }; $('cfNo').onclick = () => closeModal('confirm'); openModal('confirm');
}
$('resetBtn').onclick = () => confirmBox('Reset all progress?', 'This deletes your level, statistics, skins, challenge progress and settings on this device. Export a backup first if you might want them back.', 'Reset everything', () => {
  Store.epoch++; Store.bkAt = 0;
  Object.assign(settings, DEFAULT_SETTINGS); Object.assign(prog, defaultProgress()); best = 0; skin = 'classic';
  applySave({ settings: Object.assign({}, DEFAULT_SETTINGS), stats: prog.stats, hist: prog.hist, rec: prog.rec, xp: 0, unlocked: prog.unlocked, chal: prog.chal, cbest: prog.cbest, skin: 'classic', best: 0 });
  Store.touch(true); toast('All progress reset');
});

/* ---------- about dialog ---------- */
const ABOUT = Object.freeze({ developer: 'Pentris Blast', since: 2026 });     // edit the developer / studio name here
function renderAbout() {
  $('aVersion').textContent = 'v' + APP.version; $('aBuild').textContent = 'Build ' + APP.build;
  $('aSkins').textContent = SKINS.length + ' skins to unlock, many with their own particle effects and sounds. Rarer skins are harder to earn.';
  $('aDev').textContent = ABOUT.developer;
  const yr = Math.max(ABOUT.since, +String(APP.build).slice(0, 4) || ABOUT.since);
  $('aCopy').textContent = '© ' + (yr > ABOUT.since ? ABOUT.since + '-' + yr : ABOUT.since) + ' ' + ABOUT.developer + '. All rights reserved. Pentris Blast and its original artwork, sounds and code are owned by their creator.';
  $('aDisplay').textContent = innerWidth + ' x ' + innerHeight + ' @' + (window.devicePixelRatio || 1).toFixed(1) + 'x';
  $('aHaptics').textContent = canVibrate ? 'Supported' : 'Not supported';
  document.querySelectorAll('#about .blk').forEach((el, i) => el.style.setProperty('--i', i));
  refreshBlockArt();
}

