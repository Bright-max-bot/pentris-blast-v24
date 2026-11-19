//# 34-revive.js - Solo rewarded revive offer, reward gate and local-only test simulator
/* ==========================================================================
   Rewarded revive system. Test simulation is restricted to localhost and an
   explicit query flag. The production adapter is intentionally unavailable until
   a real rewarded-web provider is configured.
   ========================================================================== */
const REVIVE_DURATION_MS = 5000;
const REVIVE_TEST_MODE = ['localhost', '127.0.0.1', '::1'].includes(location.hostname)
  && new URLSearchParams(location.search).get('pbReviveTest') === '1';
const revive = { used: false, offer: false, requested: false, deadline: 0, raf: 0, test: false, run: 0, timer: 0 };
function resetReviveRun() {
  clearInterval(revive.timer); cancelAnimationFrame(revive.raf);
  revive.used = false; revive.offer = false; revive.requested = false; revive.deadline = 0; revive.test = false; revive.run++;
  $('reviveOffer').hidden = true; $('reviveTestPanel').hidden = true;
  $('reviveOffer').classList.remove('expired');
}
/** Provider boundary: connect a real rewarded-web ad SDK here after account/inventory setup. */
const rewardedAdProvider = Object.freeze({
  ready: () => false,
  show: async () => ({ rewarded: false, reason: 'provider-not-configured' })
});
function reviveAvailable() { return REVIVE_TEST_MODE || rewardedAdProvider.ready(); }
function beginReviveOffer() {
  resetReviveOfferOnly();
  if (mp.match || revive.used || !reviveAvailable()) return;
  revive.offer = true; revive.deadline = performance.now() + REVIVE_DURATION_MS;
  $('reviveOffer').hidden = false;
  $('reviveTestPanel').hidden = true;
  if (REVIVE_TEST_MODE) $('reviveFoot').textContent = 'LOCAL TEST MODE • no real ad';
  else $('reviveFoot').textContent = 'One revive per run';
  updateReviveTimer();
  revive.timer = setInterval(updateReviveTimer, 40);
}
function resetReviveOfferOnly() {
  clearInterval(revive.timer); cancelAnimationFrame(revive.raf);
  revive.offer = false; revive.requested = false;
  $('reviveOffer').hidden = true; $('reviveTestPanel').hidden = true;
}
function updateReviveTimer() {
  if (!revive.offer || revive.requested) { clearInterval(revive.timer); return; }
  const left = Math.max(0, revive.deadline - performance.now());
  const seconds = Math.ceil(left / 1000);
  $('reviveCountdown').textContent = String(seconds);
  $('reviveTimerBar').style.transform = 'scaleX(' + Math.max(0, left / REVIVE_DURATION_MS) + ')';
  if (left <= 0) {
    revive.offer = false; clearInterval(revive.timer);
    const el = $('reviveOffer'); el.classList.add('expired');
    setTimeout(() => { el.hidden = true; el.classList.remove('expired'); }, 190);
  }
}
async function requestRevive() {
  if (!revive.offer || revive.requested || revive.used || state !== 'over' || mp.match || performance.now() > revive.deadline) return;
  revive.requested = true; clearInterval(revive.timer);
  $('reviveBtn').disabled = true;
  $('reviveCountdown').textContent = '…';
  const runId = revive.run;
  if (REVIVE_TEST_MODE) {
    revive.test = true;
    $('reviveTestPanel').hidden = false;
    return;
  }
  const result = await rewardedAdProvider.show();
  if (runId !== revive.run || state !== 'over') return;
  if (result && result.rewarded) acceptReviveReward(runId, 'provider');
  else failRevive(result && result.reason);
}
function acceptReviveReward(runId, source) {
  if (source === 'test' && (!REVIVE_TEST_MODE || !revive.test)) return;
  if (source !== 'test' && source !== 'provider') return;
  if (runId !== revive.run || revive.used || state !== 'over' || mp.match || !revive.requested) return;
  revive.used = true; revive.offer = false; revive.requested = false;
  clearInterval(revive.timer); $('reviveTestPanel').hidden = true;
  const now = performance.now(), old = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (grid[y][x]) {
    old.push({ x, y, color: sp[y][x] ? specialSprite(sp[y][x]) : grid[y][x] });
  }
  newBoard();
  clears = old.map((c, i) => ({ x: c.x, y: c.y, color: c.color, t0: now + Math.max(c.x, c.y) * 18 + i % 3 * 20 }));
  waves = []; flashes = []; fxAnims = []; texts = []; bd = null; pops.fill(0); ripT.fill(0);
  particles = []; flyers = [];
  if (!calm() && settings.fx > 0) old.slice(0, CFG.MAX_PARTICLES / 2).forEach(c => burst(c.x, c.y, c.color, 2));
  ringFx(view.size / 2, view.size / 2, view.size * .48, '#f2b441');
  floatText('SECOND CHANCE', view.size / 2, view.size / 2, '#f2b441', 30);
  combo = 0; snap = null; aim = null; state = 'play';
  $('over').hidden = true; $('reviveOffer').hidden = true; $('reviveBtn').disabled = false;
  stopMusic(); initAudio(); startMusic(); updateHud(); refreshTray(); drawNext(); renderPw(); layout(); kick(950);
  toast('Revived! Board cleared');
  vibrate([45, 25, 90]);
  Store.touch(true);
  scheduleDeadCheck();
}
function failRevive(reason) {
  revive.requested = false; revive.offer = false; revive.used = true;
  $('reviveTestPanel').hidden = true; $('reviveOffer').hidden = true;
  $('reviveBtn').disabled = false;
  if (reason === 'closed') toast('Ad closed. Revive not earned');
  else if (reason === 'failed') toast('Ad failed. Revive not earned');
  else if (reason === 'no-reward') toast('Reward not earned. Game over');
  else toast('Rewarded ad unavailable');
}
$('reviveBtn').addEventListener('click', requestRevive);
$('reviveTestReward').addEventListener('click', () => acceptReviveReward(revive.run, 'test'));
$('reviveTestNoReward').addEventListener('click', () => failRevive('no-reward'));
$('reviveTestFail').addEventListener('click', () => failRevive('failed'));
$('reviveTestClose').addEventListener('click', () => failRevive('closed'));
