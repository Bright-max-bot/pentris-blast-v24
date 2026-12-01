/* Pentris Blast rewarded-ad settings (2.9.2). Edit this file only; it holds no secrets (AdMob unit ids are public).
   useTestAds: true  -> Google's official sample rewarded ad is used (safe for development, never earns money).
   useTestAds: false -> your own Rewarded Ad Unit ID below is used. Leave it empty until you have created one in AdMob;
                        with an empty id the game shows "Ads are not set up yet" and never falls back to test ads.
   The AdMob *App* ID is a separate setting that lives in the Android manifest (tools/setup-admob.js writes it). */
window.PB_ADS = {
  useTestAds: true,
  rewardedAdUnitId: ''            // e.g. 'ca-app-pub-XXXXXXXXXXXXXXXX/YYYYYYYYYY' from AdMob > Apps > Ad units
};
