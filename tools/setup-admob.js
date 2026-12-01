#!/usr/bin/env node
/* Pentris Blast 2.9.2 - one-time AdMob setup for the Capacitor Android project (no Android Studio needed).
   Run from the folder that contains capacitor.config.* and the android/ folder:
     node path/to/tools/setup-admob.js                      (test App ID, installs the plugin that matches your Capacitor)
     node tools/setup-admob.js --app-id ca-app-pub-XXXXXXXXXXXXXXXX~ZZZZZZZZZZ   (your real AdMob App ID, for release)
     node tools/setup-admob.js --dry-run                    (show what would change, change nothing)
   It does NOT touch signing configuration. It is safe to run again. */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const TEST_APP_ID = 'ca-app-pub-3940256099942544~3347511713';           // Google's official sample AdMob App ID
const PLUGIN = { 6: '6.2.0', 7: '7.2.0', 8: '8.4.2' };                  // @capacitor-community/admob release that matches each Capacitor major
const VERSION_NAME = '2.9.2', VERSION_CODE = 20902;
const argv = process.argv.slice(2), has = f => argv.includes(f), val = f => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : null; };
const dry = has('--dry-run'), root = path.resolve(val('--project') || process.cwd()), appId = val('--app-id') || TEST_APP_ID;
const log = m => console.log(m), die = m => { console.error('ERROR: ' + m); process.exit(1); };

if (!/^ca-app-pub-\d{16}~\d{10}$/.test(appId)) die('App ID looks wrong. It must look like ca-app-pub-1234567890123456~1234567890 (note the ~).');
const pkgPath = path.join(root, 'package.json'); if (!fs.existsSync(pkgPath)) die('No package.json in ' + root + '. Run this from your Capacitor project folder or pass --project <folder>.');
const androidDir = path.join(root, 'android'); if (!fs.existsSync(androidDir)) die('No android/ folder in ' + root + '. Run "npx cap add android" first.');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
let capVer = null;
try { capVer = JSON.parse(fs.readFileSync(path.join(root, 'node_modules', '@capacitor', 'core', 'package.json'), 'utf8')).version; } catch (e) { /* not installed */ }
if (!capVer) { const r = (pkg.dependencies || {})['@capacitor/core'] || (pkg.devDependencies || {})['@capacitor/core']; capVer = r && String(r).replace(/[^\d.]/g, ''); }
if (!capVer) die('@capacitor/core was not found. Install your Capacitor packages first (npm install).');
const major = parseInt(capVer, 10), plugin = PLUGIN[major];
if (!plugin) die('Capacitor ' + capVer + ' is not one of the supported majors (6, 7, 8). Tell me the version and I will pick the right plugin.');
log('Capacitor core ' + capVer + ' -> @capacitor-community/admob@' + plugin);

// 1. plugin
const installed = (() => { try { return JSON.parse(fs.readFileSync(path.join(root, 'node_modules', '@capacitor-community', 'admob', 'package.json'), 'utf8')).version; } catch (e) { return null; } })();
if (installed === plugin) log('plugin already installed (' + installed + ')');
else if (dry) log('[dry-run] would run: npm install --save @capacitor-community/admob@' + plugin);
else { log('installing plugin...'); const r = cp.spawnSync('npm', ['install', '--save', '@capacitor-community/admob@' + plugin], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' }); if (r.status !== 0) die('npm install failed.'); }

// 2. AndroidManifest: AdMob App ID
const mf = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml'); if (!fs.existsSync(mf)) die('AndroidManifest.xml not found at ' + mf);
let xml = fs.readFileSync(mf, 'utf8'); const tag = '<meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="' + appId + '"/>';
if (/com\.google\.android\.gms\.ads\.APPLICATION_ID/.test(xml)) {
  const cur = (xml.match(/APPLICATION_ID"\s+android:value="([^"]*)"/) || [])[1];
  if (cur === appId) log('manifest: AdMob App ID already set');
  else if (val('--app-id') || cur === TEST_APP_ID) { xml = xml.replace(/(com\.google\.android\.gms\.ads\.APPLICATION_ID"\s+android:value=")[^"]*(")/, '$1' + appId + '$2'); log('manifest: AdMob App ID updated ' + cur + ' -> ' + appId); }
  else log('manifest: keeping existing App ID ' + cur + ' (pass --app-id to change it)');
} else if (/<application[^>]*>/.test(xml)) { xml = xml.replace(/(<application[^>]*>)/, '$1\n        ' + tag); log('manifest: added AdMob App ID (' + (appId === TEST_APP_ID ? 'Google TEST id' : 'your id') + ')'); }
else die('No <application> element in the manifest.');
if (!/android\.permission\.INTERNET/.test(xml)) { xml = xml.replace(/(<\/application>)/, '$1\n    <uses-permission android:name="android.permission.INTERNET" />'); log('manifest: added INTERNET permission'); }
if (!dry) fs.writeFileSync(mf, xml);

// 3. minSdk 23 (Google Mobile Ads needs it)
const vg = path.join(androidDir, 'variables.gradle');
if (fs.existsSync(vg)) { let g = fs.readFileSync(vg, 'utf8'); const m = g.match(/minSdkVersion\s*=\s*(\d+)/);
  if (m && +m[1] < 23) { g = g.replace(/minSdkVersion\s*=\s*\d+/, 'minSdkVersion = 23'); if (!dry) fs.writeFileSync(vg, g); log('variables.gradle: minSdkVersion ' + m[1] + ' -> 23'); } else log('variables.gradle: minSdkVersion ok (' + (m ? m[1] : 'not set') + ')'); }
else log('variables.gradle not found - check that minSdkVersion is at least 23 in android/app/build.gradle');

// 4. version name / code (signing is not touched)
const bg = path.join(androidDir, 'app', 'build.gradle');
if (fs.existsSync(bg)) { let g = fs.readFileSync(bg, 'utf8'); const before = g;
  g = g.replace(/versionCode\s+\d+/, 'versionCode ' + VERSION_CODE).replace(/versionName\s+"[^"]*"/, 'versionName "' + VERSION_NAME + '"');
  if (g !== before) { if (!dry) fs.writeFileSync(bg, g); log('build.gradle: versionCode ' + VERSION_CODE + ', versionName ' + VERSION_NAME + ' (signingConfigs untouched)'); } else log('build.gradle: version already ' + VERSION_NAME + ' / ' + VERSION_CODE + ' (or not found - set them by hand)'); }
else log('android/app/build.gradle not found');
log('\nDone' + (dry ? ' (dry run, nothing written)' : '') + '. Next: npm run build, then npx cap sync android.');
