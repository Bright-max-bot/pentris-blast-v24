//# 34-ads.js - Rewarded-ad revive (2.9.2). Solo only. Talks to the AdMob Capacitor plugin when running inside the Android app; in a browser it only explains.
/* A revive is granted ONLY by the plugin's reward event ('onRewardedVideoAdReward'). Opening, closing, skipping or failing an ad never grants one.
   Settings come from window.PB_ADS (public/ads-config.js). With useTestAds true Google's sample ad unit is used; a production unit id is never invented. */
const ADS_TEST = { rewarded: 'ca-app-pub-3940256099942544/5224354917' };       // Google's official sample rewarded ad unit
const ADS_TIMEOUT_MS = 15000, ADS_SHOW_WATCHDOG_MS = 180000, ADS_REWARD_GRACE_MS = 6000;
const ADS_MSG = {
  browser: 'Rewarded ads are available in the Android app.', unavailable: 'Ad not available right now. Please try again later.', offline: 'No internet connection. Please check it and try again.',
  timeout: 'The ad took too long to load. Please try again later.', failShow: 'The ad could not be shown. Please try again later.', closed: 'The ad was closed before the reward. No revive was given.',
  init: 'Ads could not be started. Please try again later.', notConfigured: 'Ads are not set up yet.', consent: 'Ads need your privacy choice first. Please try again.'
};
const adRev = { busy: false, rewarded: false, done: true, token: 0, handles: [], timers: [], inited: false, shown: false };
let reviveSnap = null;                                   // progress as it was just before the game-over counting, so a revive can undo that counting

const adCfg = () => { const c = window.PB_ADS || {}; return { useTest: c.useTestAds !== false, unit: String(c.rewardedAdUnitId || '') }; };
/** The AdMob plugin, or null in a browser / when the native plugin is missing. */
function adPlugin() {
  const C = window.Capacitor; if (!C || !(C.isNativePlatform ? C.isNativePlatform() : (C.getPlatform && C.getPlatform() !== 'web'))) return null;
  return (C.Plugins && C.Plugins.AdMob) || null;
}
/** Is a revive on offer right now? Solo, game over, none used in this run. */
const reviveOffered = () => !mp.match && state === 'over' && !!G && !G.revived && !!reviveSnap;
function adMsg(text) { const el = $('adMsg'); el.textContent = text || ''; el.hidden = !text; }
function adUi() {
  const b = $('reviveBtn'), show = reviveOffered();
  b.hidden = !show; b.classList.toggle('loading', adRev.busy); b.disabled = adRev.busy;
  b.querySelector('span').textContent = adRev.busy ? 'Loading ad...' : 'Watch ad to revive';
  $('againBtn').disabled = adRev.busy; $('overMenuBtn').disabled = adRev.busy;
  if (!show) adMsg('');
}
function adClean() {
  adRev.timers.forEach(clearTimeout); adRev.timers = [];
  adRev.handles.forEach(h => { try { h && h.remove && h.remove(); } catch (e) { /* ignore */ } }); adRev.handles = [];
}
/** Forget any ad in progress (new game, menu). Late callbacks from it are ignored. */
function adCancel() { adRev.token++; adRev.busy = false; adRev.rewarded = false; adRev.done = true; adClean(); }
function adFail(token, key) {
  if (token !== adRev.token || adRev.done) return;
  adRev.done = true; adClean(); adRev.busy = false; adMsg(ADS_MSG[key] || ADS_MSG.unavailable); adUi();
}
/** Runs once when the ad is over. Grants the revive only if the reward event arrived. */
function adFinish(token) {
  if (token !== adRev.token || adRev.done) return;
  adRev.done = true; const earned = adRev.rewarded; adClean(); adRev.busy = false;
  if (earned && reviveOffered()) { adMsg(''); reviveRun(); }
  else { adMsg(earned ? ADS_MSG.unavailable : ADS_MSG.closed); adUi(); }
}
async function adEnsureInit(P, test) {
  if (adRev.inited) return;
  await P.initialize({ initializeForTesting: test });
  try {                                                  // Google UMP: ask for consent where required
    const info = await P.requestConsentInfo();
    if (info && info.isConsentFormAvailable && info.status === 'REQUIRED') await P.showConsentForm();
    const after = info && info.status === 'REQUIRED' ? await P.requestConsentInfo() : info;
    if (after && after.canRequestAds === false) throw new Error('consent');
  } catch (e) { const err = new Error(String(e && e.message || e)); err.consent = true; throw err; }
  adRev.inited = true;
}
/** The button handler: explicit player choice -> load -> show -> wait for the reward event. */
async function watchAdToRevive() {
  if (adRev.busy || !reviveOffered()) return;
  const P = adPlugin(); if (!P) { adMsg(ADS_MSG.browser); return; }
  const cfg = adCfg(), unit = cfg.useTest ? ADS_TEST.rewarded : cfg.unit;
  if (!unit) { adMsg(ADS_MSG.notConfigured); return; }
  if (navigator.onLine === false) { adMsg(ADS_MSG.offline); return; }
  const token = ++adRev.token; adRev.busy = true; adRev.done = false; adRev.rewarded = false; adRev.shown = false; adMsg(''); adUi();
  try {
    await adEnsureInit(P, cfg.useTest);
    if (token !== adRev.token) return;
    const on = async (ev, fn) => { const h = await P.addListener(ev, (...a) => { if (token === adRev.token) fn(...a); }); adRev.handles.push(h); };
    await on('onRewardedVideoAdFailedToLoad', () => adFail(token, navigator.onLine === false ? 'offline' : 'unavailable'));
    await on('onRewardedVideoAdFailedToShow', () => adFail(token, 'failShow'));
    await on('onRewardedVideoAdReward', () => {          // the ONLY thing that authorises a revive
      if (adRev.done || adRev.rewarded) return;          // duplicate callbacks are ignored
      adRev.rewarded = true; adRev.timers.push(setTimeout(() => adFinish(token), ADS_REWARD_GRACE_MS));   // fallback if the dismiss event never comes
    });
    await on('onRewardedVideoAdDismissed', () => adFinish(token));
    await on('onRewardedVideoAdLoaded', async () => {
      if (adRev.shown) return; adRev.shown = true; adRev.timers.forEach(clearTimeout); adRev.timers = [];
      adRev.timers.push(setTimeout(() => adFail(token, 'unavailable'), ADS_SHOW_WATCHDOG_MS));    // an ad that never reports back: give up, no reward
      try { await P.showRewardVideoAd(); } catch (e) { adFail(token, 'failShow'); }
    });
    adRev.timers.push(setTimeout(() => adFail(token, 'timeout'), ADS_TIMEOUT_MS));
    await P.prepareRewardVideoAd({ adId: unit, isTesting: cfg.useTest });
  } catch (e) { adFail(token, e && e.consent ? 'consent' : adRev.inited ? 'unavailable' : 'init'); }
}
/** Takes a copy of progress just before the game-over counting (called from gameOver, solo only). */
function reviveCapture() {
  const c = v => JSON.parse(JSON.stringify(v));
  reviveSnap = mp.match || G.revived ? null : { stats: c(prog.stats), hist: prog.hist.slice(), rec: c(prog.rec), xp: prog.xp, skill: c(prog.skill) };
}
/** Puts the run back in play: undoes the game-over counting, clears some blocks, deals pieces that fit and gives a short breather. One per run. */
function reviveRun() {
  if (!reviveOffered() || G.revived) return false;
  const s = reviveSnap; reviveSnap = null; G.revived = true;
  prog.stats = s.stats; prog.hist = s.hist; prog.rec = s.rec; prog.xp = s.xp; prog.skill = s.skill;
  gameCounted = false; lastRun = null; cineStop(true);
  const now = performance.now(), gone = [];
  const clearCells = n => {                              // same idea as the Rescue power-up: take away the cells that hurt the board most
    const m = occ.slice();
    for (let k = 0; k < n; k++) {
      let bc = Infinity, bx = -1, by = -1;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if (!(m[y] >> x & 1)) continue; m[y] ^= 1 << x; const c = boardCost(m); m[y] ^= 1 << x; if (c < bc) { bc = c; bx = x; by = y; } }
      if (bx < 0) break;
      m[by] ^= 1 << bx; clears.push({ x: bx, y: by, color: grid[by][bx], t0: now + gone.length * 40 }); gone.push(by * N + bx); grid[by][bx] = 0; nums[by][bx] = 0; sp[by][bx] = 0;
    }
    syncOccupancy();
  };
  clearCells(12);
  for (let tries = 0; tries < 6; tries++) { trayRound++; tray = dealSet(false, trayRound); if (tray.some(p => p && canFitAnywhere(p))) break; if (tries === 3) clearCells(10); }
  state = 'play'; $('over').hidden = true; snap = null; combo = 0; G.missed = 0; G.revives = 1; movesSinceClear = 0; runLast = performance.now();
  pbSync(true); refreshTray(); updateHud(); animateTrayIn(); kick(400);
  burst(N / 2 - 0.5, N / 2 - 0.5, '#7be3ff', 14); ringFx(view.size / 2, view.size / 2, view.size * 0.6, '#7be3ff'); floatText('REVIVED', view.size / 2, view.size / 2, '#7be3ff', 32);
  toast('Revived! Make it count.'); sfx.perfect(); vibrate([40, 30, 80]); startMusic(); adUi(); scheduleDeadCheck(); Store.touch(true);
  return true;
}
$('reviveBtn').onclick = watchAdToRevive;
document.addEventListener('visibilitychange', () => { if (!document.hidden) adUi(); });
