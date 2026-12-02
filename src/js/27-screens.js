//# 27-screens.js - Changelog data, menu, modals, game-over screen wiring
/* ==========================================================================
   Screens and dialogs
   ========================================================================== */
const CHANGELOG = [
  { v: '2.9.4', t: 'New main menu', items: ['Redesigned main menu: a big card for your equipped skin with its rarity badge, level and XP bar (Legendary and Mythic skins glow and shine)', 'Multiplayer, Challenges and Skins are now three tiles; Challenges shows how many you have completed', 'A stats strip with your best score, best combo and games played opens Statistics', 'Bigger glowing Play button and a twinkling night sky'] },
  { v: '2.9.3', t: 'Skins and backgrounds', items: ['Two new Legendary skins: Stormcaller (lightning strikes and rain on every clear) and Shogun Koi (water ripples and swimming koi), each with its own look, clear animation, particles and sound set', 'Unlock Stormcaller with a x15 streak and Shogun Koi with 150 blocks in one game without a bomb', 'Animated board backgrounds: Aurora, Stars, Embers, Storm and Waves, or Auto to match your skin (Settings > Board background). Reduce motion keeps them still'] },
  { v: '2.9.2', t: 'Revive', items: ['Watch an ad to revive: after a solo game over, the Android app can offer one revive per game. You get it only after the ad finishes and the reward is confirmed; closing or skipping early gives nothing', 'Your score and board are kept, some blocks are cleared and new pieces that fit are dealt'] },
  { v: '2.9.1', t: 'Personal bests', items: ['Personal records for solo play: high score, best combo, most lines, bombs, lightning and longest run, with a high-score history, in Statistics', 'A NEW PB tag appears in the game once you pass your previous best', 'The game-over screen shows the previous best, the improvement, survival time, bomb and lightning blocks and any records you broke', 'Game feel: bigger combo milestones that fire once per streak, bomb blasts light up the cells they hit, score milestone notes, a small nudge when a piece does not fit'] },
  { v: '2.9.0', t: 'Big update', items: ['New bomb variants: Cross Bomb (row and column), X Bomb (both diagonals) and Mega Bomb (5 x 5), each with its own look, blast and sound', 'Block Blast style scoring: more lines at once pay much more, a streak survives 3 placements without a clear, perfect clear is worth 2000', 'New Legend Cat skin (Legendary) with a crown, shades, meme captions and its own clear animation and sounds; it replaces the five old cat skins', 'New catchy background music, better bomb sounds, a livelier title screen and new special-block challenges', 'Difficulty, effects intensity and the backup and relay options are now hidden (Auto and High stay selected)'] },
  { v: '2.8.4', t: 'Update prompt', items: ['When a new version is published, a small bar offers Reload on the menu or game-over screen', 'It never interrupts a game or a versus match, and Later hides it for the visit'] },
  { v: '2.8.3', t: 'Lightning wipe', items: ['A Lightning Block now clears the ENTIRE board when its line clears, not just its row and column', 'New full-board scene: sky bolts, an electric web that spreads to every block, a shockwave and a screen-wide flash', 'Bigger thunder with a falling electric sweep, crackles that follow the shockwave and a rising chime when the board is clear', 'The wipe pays +1000 plus any number bonuses; Perfect Clear is not awarded for it'] },
  { v: '2.8.2', t: 'Animation polish', items: ['Blocks land with a squash, rebound and settle; each skin family lands differently (soft skins jiggle, stone and cyber skins snap)', 'Completed lines glow, then twist and dissolve, with an impact flash and a ripple through the neighbouring blocks', 'Combo counter bounces harder at higher tiers and each new tier gets its own flash, ring and banner', 'Special blocks in the tray pulse; menu, game over, skin and achievement screens animate in', 'All of it follows Effects (Low/Normal/High) and reduced motion']},
  { v: '2.8.1', t: 'Special blocks', items: ['Rare Bomb Blocks: when their line clears they blast the 3 x 3 area around them for +500', 'Rare Lightning Blocks: when their line clears they strike the whole row and column for +1000, with a short cinematic scene', 'In versus both players are dealt the same specials, and a special that fires is replayed on the friend\'s board and shown with a short flash']},
  { v: '2.8.0', t: 'Skin identity', items: ['Every skin now has its own signature line-clear animation, placement effect, idle shimmer and sound set', 'Eclipse: a moon slides over a bright light, the corona blooms, flares rise and a burst of light ends it', 'Bombs take on the skin\'s colours and detonate with the skin\'s effect', 'Preview button on every skin shows its animation and sound on demand', 'Sound effects are now level-limited so busy moments stay comfortable'] },
  { v: '2.7.7', t: 'Settings and About redesign', items: ['Settings are grouped into Audio, Gameplay, Appearance and Accessibility', 'New: effects volume, screen shake switch and effects intensity (Low, Normal, High)', 'Mute-everything button and a saved confirmation', 'A clearer About page with game modes, special blocks and credits'] },
  { v: '2.7.5', t: 'New scoring and a sorcery skin', items: ['Scoring now pays 10 per block, 100/300/500/800 for 1-4 lines (+200 per extra line), a growing combo bonus and +1000 for a perfect clear', 'PERFECT CLEAR animation', 'Score challenge targets were rescaled to the new point values', 'New Mythic skin: Iron Sorcerer, with arcane lightning bolts and spinning sigils (unlock: empty the board 3 times in one game without a bomb)'] },
  { v: '2.7.4', t: 'Verdant Regent skin', items: ['New Mythic skin: dark steel plates with emerald arcane energy, runic sparks, summoning rings and green lightning streaks', 'Unlock it by scoring 6000 points in one game'] },
  { v: '2.7.3', t: 'Spectator mode', items: ['When you are out in a versus match you now watch your friend play live, with their score, streak and effects', 'Tap Play again while you wait to queue a rematch; it starts when both of you agree', 'The main menu no longer scrolls; it scales to fit the screen'] },
  { v: '2.7.2', t: 'Cat skins', items: ['5 cartoon cat skins: Loaf, Box, Side-Eye, Spooked and Zoomies, each with its own effects, captions and a meow', 'Unlock them with 5 new challenges'] },
  { v: '2.7.1', t: 'Streaks and effects', items: ['Streak meter with tiers, board glow and a streak shield that saves a streak once', 'Every skin now has its own effects when you place blocks and clear lines', 'Brighter highlights for lines you are about to clear, and a sweep when they clear', 'New Mythic tier: 5 very hard challenges for 5 new skins, plus 8 more skins (41 in total)', 'Main menu shows the skin you are closest to unlocking'] },
  { v: '2.7.0', t: 'More to unlock', items: ['16 new challenges, up to Extremely hard (34 in total)', '12 new skins, each unlocked by a challenge', 'Skins now have rarities, and rarer ones sparkle in their own colours when you clear lines', 'Earned skins from before are unlocked automatically'] },
  { v: '2.6.0', t: 'Fresh look', items: ['Bright new main menu with glossy buttons and a puzzle logo made of real game blocks', 'Redesigned Multiplayer screen', 'Box blocks (2x2, 3x2, 3x3) show up more often', 'NEXT now always matches the blocks you get', 'Relay always on for multiplayer'] },
  { v: '2.5.0', t: 'Fairer game', items: ['Blocks adapt gently to how you play', 'Block Blast style score pop-ups and combos', 'Pick Beginner to Expert in Settings', 'Better relay setup and connection quality display'] },
  { v: 'Earlier', t: '', items: ['Bombs, numbered cells, skins, challenges, statistics, versus mode and saved progress'] }
];
function changelogHtml(n) {
  return CHANGELOG.slice(0, n).map(c => '<div class="news"><h4>' + (c.t || 'Earlier versions') + (c.t ? ' <span>v' + c.v + '</span>' : '') + '</h4><ul>' + c.items.map(i => '<li>' + i + '</li>').join('') + '</ul></div>').join('');
}
const artCache = new Map();
/** Paints every [data-block] element with the game's block sprite in that colour and the equipped skin. */
function refreshBlockArt() {
  document.querySelectorAll('[data-block]').forEach(el => {
    const size = +el.dataset.size || 20, key = el.dataset.block + '|' + size + '|' + skin + '|' + view.dpr;
    let url = artCache.get(key); if (!url) { url = 'url(' + sprite(el.dataset.block, size).toDataURL() + ')'; artCache.set(key, url); }
    el.style.backgroundImage = url;
  });
}
/** Scales the menu to fit the screen instead of letting it scroll. */
function fitMenu() {
  const m = $('menu'), b = m.querySelector('.menu-body'); if (!b || m.hidden) return;
  b.style.setProperty('--ms', 1);
  const cs = getComputedStyle(m), avail = m.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - (m.querySelector('.menu-foot').offsetHeight + 18);
  const need = b.offsetHeight; b.style.setProperty('--ms', need > avail && need > 0 ? Math.max(0.5, avail / need).toFixed(3) : 1);
}
window.addEventListener('resize', () => requestAnimationFrame(fitMenu));
window.addEventListener('orientationchange', () => setTimeout(fitMenu, 200));
function showMenu() {
  refreshBlockArt();
  const paused = state === 'paused';
  $('playLabel').textContent = paused ? 'Continue' : 'Play';
  $('newBtn').hidden = !paused;
  $('mBest').textContent = best.toLocaleString('en-US'); $('mCombo').textContent = 'x' + (prog.rec ? prog.rec.combo : 0); $('mGames').textContent = (prog.stats.games || 0).toLocaleString('en-US');
  const done = CHALLENGES.filter(c => prog.chal[c.id]).length; $('chBadge').textContent = done + '/' + CHALLENGES.length;
  const li = levelInfo(prog.xp);
  $('pfLv').textContent = 'Lv ' + li.lv; $('pfName').textContent = playerName();
  $('pfXpTxt').textContent = li.cur + ' / ' + li.need + ' XP'; { const sk = SKINS.find(k => k.id === skin), r = skinRarity(sk); $('pfSkinName').textContent = sk.name; $('pfRar').textContent = RARITIES[r]; $('pcard').dataset.rar = r; }
  $('pfXp').style.width = (li.cur / li.need * 100) + '%'; $('pfDiff').textContent = '';
  const pg = $('pfSkin').getContext('2d'); pg.clearRect(0, 0, 108, 108); pg.fillStyle = 'rgba(8,10,40,.4)'; roundRect(pg, 0, 0, 108, 108, 18); pg.fill();
  ['#e8604c', '#5b8def', '#f2b441', '#3fb59a'].forEach((col, i) => { pg.save(); pg.translate(4 + (i % 2) * 50, 4 + (i >> 1) * 50); paintSkin(skin, pg, 50, col); pg.restore(); });
  renderGoal();
  renderMenuTiles();
  $('menu').hidden = false; fitMenu(); requestAnimationFrame(fitMenu);
}
/** The unfinished skin challenge you are closest to, shown on the main menu. */
function renderGoal() {
  let pick = null, pr = -1;
  CHALLENGES.forEach(c => { if (prog.chal[c.id] || !c.reward) return; const r = chalProgress(c) / c.need; if (r > pr || (r === pr && c.tier < pick.tier)) { pick = c; pr = r; } });
  const card = $('goalCard'); card.hidden = !pick; if (!pick) return;
  const sk = SKINS.find(k => k.id === pick.reward), cur = chalProgress(pick);
  $('goalEye').textContent = 'Next skin: ' + sk.name + ' (' + RARITIES[skinRarity(sk)] + ')'; $('goalTitle').textContent = pick.title; $('goalText').textContent = pick.goal;
  $('goalBar').style.width = (cur / pick.need * 100) + '%'; $('goalNum').textContent = cur + ' / ' + pick.need;
  const g = $('goalSkin').getContext('2d'); g.clearRect(0, 0, 104, 104);
  ['#e8604c', '#5b8def', '#f2b441', '#3fb59a'].forEach((col, i) => { g.save(); g.translate(4 + (i % 2) * 50, 4 + (i >> 1) * 50); paintSkin(pick.reward, g, 48, col); g.restore(); });
}
function openModal(id) { $(id).classList.add('open'); }
function closeModal(id) { $(id).classList.remove('open'); if (id !== 'versus') showMenuStatsIfVisible(); }
function showMenuStatsIfVisible() { if (!$('menu').hidden) showMenu(); }
document.querySelectorAll('.modal').forEach(m => m.addEventListener('pointerdown', e => { if (e.target === m) closeModal(m.id); }));
document.addEventListener('click', e => { const b = e.target.closest('[data-close]'); if (b) closeModal(b.closest('.modal').id); });

$('playBtn').onclick = () => {
  if (state === 'paused') { state = 'play'; $('menu').hidden = true; initAudio(); startMusic(); }
  else startGame();
};
$('newBtn').onclick = startGame;
$('againBtn').onclick = startGame;
$('overMenuBtn').onclick = () => { if (mp.match) { leaveMatch(); return; } adCancel(); reviveSnap = null; $('over').hidden = true; state = 'menu'; showMenu(); };
$('menuBtn').onclick = () => {
  if (mp.match) { confirmLeave(); return; }
  if (state === 'play') { state = 'paused'; stopMusic(); Store.touch(true); showMenu(); }
};
let restartArmed = false, restartTimer;
$('restartBtn').onclick = () => {
  if (mp.match) { toast('Restart is not available in a versus match'); return; }
  if (state !== 'play') return;
  if (!restartArmed) { restartArmed = true; toast('Tap restart again to confirm'); restartTimer = setTimeout(() => { restartArmed = false; }, 2000); }
  else { clearTimeout(restartTimer); restartArmed = false; startGame(); }
};
['skinBtn', 'mSkinBtn'].forEach(id => { $(id).onclick = () => { renderSkins(); openModal('skins'); }; });
['setBtn', 'mSetBtn'].forEach(id => { $(id).onclick = () => { syncSettingsUi(); renderSave(); openModal('settings'); }; });
$('mAboutBtn').onclick = () => { renderAbout(); openModal('about'); };
// Time attack button
$('mTimeBtn').onclick = startTimeAttack;

/** Main menu tiles */
const MENU_TILES = [
  { id: 'mVsBtn', key: 'vs', label: 'Multiplayer', icon: 'i-users', description: 'Play versus with a friend' },
  { id: 'mChalBtn', key: 'chal', label: 'Challenges', icon: 'i-trophy', description: 'Complete per-game challenges' },
  { id: 'mSkinBtn', key: 'skin', label: 'Skins', icon: 'i-skins', description: 'Browse and equip skins' },
  { id: 'mTimeBtn', key: 'time', label: 'Time Attack', icon: 'i-clock', description: 'Clear as many lines as possible in 3 minutes' }
];

function renderMenuTiles() {
  const tilesContainer = $('tiles');
  if (!tilesContainer) return;

  // Clear existing tiles (keep the first 3 original tiles: vs, chal, skin)
  // We insert time attack as a 4th tile
  const existingTiles = tilesContainer.querySelectorAll('.cbtn.tile:not(.goal)');
  // Remove any time attack tile if it already exists
  const timeTile = document.getElementById('mTimeBtn');
  if (timeTile) timeTile.remove();

  // Insert time attack tile after skins tile
  const skinBtn = document.getElementById('mSkinBtn');
  if (skinBtn) {
    const newTile = document.createElement('button');
    newTile.className = 'cbtn tile tt';
    newTile.id = 'mTimeBtn';
    newTile.setAttribute('aria-label', 'Time Attack');
    newTile.setAttribute('title', 'Time Attack: clear as many lines as possible in 3 minutes');
    newTile.innerHTML = `<svg class="ico"><use href="#i-clock"/></svg><span>Time Attack</span>`;
    skinBtn.parentNode.insertBefore(newTile, skinBtn.nextSibling);
  }

  // Add click handler if not already added
  const timeBtn = document.getElementById('mTimeBtn');
  if (timeBtn && !timeBtn.onclick) {
    timeBtn.onclick = startTimeAttack;
  }
}

function startTimeAttack() {
  // Reset time attack specific state
  attackTime = 180; // 3 minutes in seconds
  attackStartTime = performance.now();
  attackLines = 0;
  attackCombo = 0;
  attackBestCombo = 0;
  attackPerfectClears = 0;
  attackModeActive = true;

  // Set up countdown display
  $('count').hidden = false;
  $('count').textContent = '180';

  // Reset board state for fresh game
  resetBoardState();

  // Start the game loop with timer tracking
  state = 'play';
  $('menu').hidden = true;
  initAudio();
  startMusic();

  // Start timer interval
  attackTimerInterval = setInterval(updateTimeAttack, 1000);
}

function updateTimeAttack() {
  const elapsed = Math.max(0, 180 - Math.floor((performance.now() - attackStartTime) / 1000));
  $('count').textContent = elapsed;

  if (elapsed <= 0) {
    clearInterval(attackTimerInterval);
    endTimeAttack();
    return;
  }

  // Update HUD with attack-specific stats
  updateHud();
}

function endTimeAttack() {
  attackModeActive = false;
  state = 'over';

  // Save time attack stats
  prog.stats.timeAttackGames = (prog.stats.timeAttackGames || 0) + 1;
  prog.stats.timeAttackBestLines = Math.max(prog.stats.timeAttackBestLines || 0, attackLines);

  // Show time over screen
  $('oScore').textContent = attackLines;
  $('oBest').textContent = prog.stats.timeAttackBestLines || 0;
  $('oLines').textContent = attackLines;
  $('oCombo').textContent = 'x' + attackBestCombo;
  $('oNote').textContent = `Time's up! You cleared ${attackLines} lines in 3 minutes`;

  // Update records if needed
  if (attackLines > (prog.stats.timeAttackBestLines || 0)) {
    prog.stats.timeAttackBestLines = attackLines;
    toast('New time attack best: ${attackLines} lines!');
  }

  // Show versus-specific parts hidden
  $('oOppRow').hidden = true;
  $('oDiffRow').hidden = true;

  // Show game over
  renderOver();

  // Hide countdown
  $('count').hidden = true;
}