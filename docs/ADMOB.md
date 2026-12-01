# Rewarded-ad revive (v2.9.2)

## How it works
Game over (solo) -> **Watch ad to revive** -> consent (UMP, first time) -> load -> show -> **reward event** -> ad closes -> revive.
Only `onRewardedVideoAdReward` authorises a revive. See `src/js/34-ads.js`.

## One-time setup on your PC (PowerShell, no Android Studio)
Run these inside your Capacitor project folder (the one with `capacitor.config.*` and `android/`). Copy `tools/setup-admob.js` there or give its full path.

    node tools\setup-admob.js --dry-run      # preview
    node tools\setup-admob.js                # installs the plugin, writes the TEST App ID, minSdk 23, version 2.9.2 / 20902

Check `capacitor.config.*` has `webDir: "dist"` (this project's build output).

## Build and sync
    npm run build                 # in the game project: writes dist/ (copy dist into your Capacitor project's web folder if they are separate)
    npx cap sync android

## Signed release APK (uses the signing config already in your android/app/build.gradle)
    cd android
    .\gradlew.bat assembleRelease          # APK: android\app\build\outputs\apk\release\
    .\gradlew.bat bundleRelease            # AAB for Google Play: android\app\build\outputs\bundle\release\
If your release signing lives in `keystore.properties` or environment variables, nothing here changes it.

## Going live
1. AdMob console: create the app (Android, package `com.pixelstudio.pentrisblast`) and a **Rewarded** ad unit.
2. Put the unit id in `public/ads-config.js`: `useTestAds: false`, `rewardedAdUnitId: 'ca-app-pub-.../...'`.
3. Put the App ID in the manifest: `node tools\setup-admob.js --app-id ca-app-pub-XXXXXXXXXXXXXXXX~ZZZZZZZZZZ`.
4. AdMob > Privacy & messaging: create and publish a GDPR message (UMP) and, if needed, the US states message. Without it the consent step has nothing to show.
5. Play Console: Data safety must say the app uses an advertising ID and shows ads; declare "Contains ads". Link the app in AdMob (app-ads.txt on your developer website if you have one).
6. Use your device as an AdMob test device before publishing; clicking your own live ads can get the account suspended.

Never ship with `useTestAds: true`: test ads earn nothing.
