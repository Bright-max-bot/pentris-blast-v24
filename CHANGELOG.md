# Changelog

## SANDFALL limited-time event (version still 2.9.5; no version change made yet)
- Event window and name in `public/event-config.js` (`start`, `end`, `name`). Edit the dates there; for the website no rebuild is needed (the file is not cached by the service worker). The Android app uses the copy bundled in its build, so change the dates and rebuild the APK.
- While the event runs: the **Dune Wraith** skin (`dunewraith`) is equipped, the menu takes the wasteland theme (sandstorm drift, pulsing green moon, floating particles), the board uses the wasteland background automatically (unless you choose a background yourself), and a SANDFALL banner with a live countdown shows on the menu.
- Your saved skin, settings, scores, records and progress are never changed by the event. If you pick another skin during the event, that pick is used and saved. When the event ends (checked at start and every 15 seconds), the saved skin is back automatically.
- Dune Wraith unlocks through the **Sandfall** challenge (it unlocks while the event runs and stays unlocked after it).
- The game-over card shows a green shockwave while the event runs.
- Not built yet: animated energy inside the block textures, the green energy drop trail, sand particles on landing, a special green combo text, a new game-over title, a custom sound design for this event (it uses an existing sound family with its own tuning), and event art on the other screens.
- Tests: `tests/e2e/t_event298.py` (20 checks: activation, saved skin untouched, banner, theme, unlock, background, expiry without reload, progress unchanged, a new session after expiry, a short configurable window). The test server runs with the event off unless `PB_EVENT_LIVE=1`.

## 2.9.5 - Sound profiles, particle budget, appearance
- **Per-skin audio profiles** (`SKIN_SND` in `src/js/15-sound-identity.js`): for every skin except Classic, a hand-set `[root note, scale, length multiplier, low-pass Hz, detune cents, loudness trim]`. The family still decides what each event is made of; the profile decides how that skin voices it (`vc`/`nz` read `sndP`). The low-pass never drops below 2.5x the note frequency. Rare and better skins add a rarity tail (1 to 4 high pings, plus a sub drop from Legendary and an air swell for Mythic) after perfect clears, 2+ line clears and streaks of 5+.
- **Adaptive particle budget** (`PERF` in `01-config.js`, `perfStep`/`perfSet` in `13-board-render-effects.js`): while effects run the frame time is averaged; slow (over 26 ms) steps down to level 1 (cap 100, 65% amount) then 2 (cap 56, 35%); fast (under 19 ms for 150 frames) steps back up, with hold-offs so it does not flap. Tab-switch gaps are ignored. Devices reporting 2 GB or 3 cores or fewer start at level 1. The particle list is now compacted in place instead of re-allocated every frame. Not saved, no gameplay effect.
- **Appearance** setting (`settings.appearance`: dark default / light / auto): Light swaps the colour tokens (`src/css/18-appearance.css`); the board and the main menu keep their own look. System follows `prefers-color-scheme` live. `theme-color` meta follows, and a tiny head script plus the `pentrisBlastMode` key give the first paint the right mode.
- **Skin accent**: a rainbow swatch (`settings.theme = 'skin'`) takes the accent from the equipped skin's most colourful particle colour; Classic falls back to amber.
- The game was already dark only, so "Dark mode" is the existing look, kept as the default.
- Rework of the two Mythic skins into original designs (same ids, same unlocks): Verdant Regent is now **Solar Oracle** (golden sun on navy, `regent`) and Iron Sorcerer is now **Crimson Hourglass** (red and gold hourglass, `sorcerer`). New colours (`SKIN_FX`), words, painters, sound profiles (`SKIN_SND`) and challenge titles 'Sunrise' and 'Hourglass'.
- New skins **Blood Moon** (`bloodmoon`, challenge `bm1` Blood oath: x25 streak) and **Solar Dial** (`solardial`, challenge `sd1` Eternal noon: 45 minutes of active play in one game). Both Mythic. Painters, `SKIN_FX`, `SKIN_SND`, families (eclipse, cosmic).
- **Share score** (`src/js/35-share.js`, `api/share.js`, `public/share/banner.png`): the Share button sends a LINK to `https://pentris-blast-x.vercel.app/api/share?s=<score>` (optional `&n=<name>`). That page carries preview tags (title, description, a 1200x630 badge banner), so messaging apps show a card with the score. Visitors are sent on to the game with `?beat=<score>`. The function has no secrets and stores nothing; only whole scores 1 to 10,000,000 are accepted, the name is limited to 14 letters/digits/spaces and always escaped.
- **Save picture** (second button): a 720x960 PNG with your score, a NEW PERSONAL BEST pill when it applies, the board framed in your skin's rarity colour, skin name and rarity, best combo, lines and best score. Nothing is sent or stored. The share button no longer attaches a file, because some apps show an attached file instead of the link card.
- **Challenge badge**: opening `/?beat=N` shows "Beat N to win the challenge" on the menu (not saved), and the game-over card says "You beat the challenge" or how many more are needed. Accepted range 1 to 10 million.
- Tests: `tests/unit/share-api.js` (12 checks, run by `npm run test:unit`); `tests/e2e/t_share296.py` (19 checks, link and file behaviour, save picture download, share page tags, challenge badge). The older share test moved to `tests/e2e/legacy/t_share295.py`.
- **Share on the website:** the share page (`/api/share?s=...`) now has **Beat this score**, **Share this challenge** (system share sheet, with the page link) and **Copy link**, each reporting its result under the buttons. It no longer redirects by itself, so friends stay on the page until they tap. The badge banner loads from `/share/banner.png`. Check it on the live site after deploy: `https://pentris-blast-x.vercel.app/api/share?s=12345`.
- **vercel.json:** `"outputDirectory": "dist"` is back. The 2.9.5 zip had dropped it, which would bring back the "No Output Directory named public" deploy error.
- **Share and Save fixed.** Share score sends the link to the system share sheet. If there is no share sheet, or it is refused, or it does not answer within 8 seconds, the link is copied, and the card says which happened. Every result shows in a status line under the buttons (not only a toast). Save picture uses the phone's share sheet (save image) on phones and downloads the PNG on a computer. Double taps are ignored while one is running.
- **Game-over card redesigned:** a large score with the record tag, a 2-column stat grid (best, previous, lines, combo, survived, bombs, lightning, difficulty), one full-width Play again, Menu below, and a "Share your score" row. The "(−13,770)" gap text was removed from Previous best.
- Fix: the game-over screen could fail to open. The share script threw when a share button was missing from the page, which stopped the rest of the script, and the game-over code then read `challengeTo` before it was set up. `challengeTo` now lives in `03-state.js`, every button and element is optional, and `tests/e2e/t_gameover296.py` checks the game-over screen with those elements removed.
- Link cards: the share page also sends `og:image:secure_url`, `og:image:type` (PNG) and `og:locale`, which Facebook and Messenger use. Check a link with the Facebook Sharing Debugger after deploy.
- Banner uses only official pieces (line, square, T, L) in their official colours.
- Not verified: how each messaging app renders the card (WhatsApp, Messenger, Telegram and Viber each cache and crop previews differently; a card can take a few minutes to appear, and the first send may show none). Not tested on a real phone or in the Android app.
- Logo: the animated logo and the small logo mark now use only the game's official pieces (line, square, T, L, Z) with their official colours. The old logo used pentominoes the game does not have (U, F, V and a 5-block L).
- Not verified: a real phone (frame-rate behaviour of the budget, how Light looks on a real screen), how the new sound profiles sound (measured offline only, not heard), Material You / system accent colours (a web page cannot read them; the Skin accent is the replacement).

## 2.9.4 - New main menu
- Menu redesign (`src/css/17-menu-v294.css`, template, `showMenu()`): equipped-skin hero card with rarity badge, level/XP and sheen for rarity 3-4; Multiplayer/Challenges/Skins tiles (Challenges badge = completed/total); stats strip (best, best combo, games) = the Stats button; bigger Play button; star layer.
- All previous element ids kept. The daily-streak chip and a 'new' badge from the concept image were left out: they need new saved data.
- Stormcaller and Shogun Koi challenges are now tier 4, so they really are Legendary (they were Mythic by mistake in 2.9.3).
- Not verified on a real phone.

## 2.9.3 - Skins and board backgrounds
- Two Legendary skins: **Stormcaller** (family `storm`: forked lightning, shock ring, rain streaks, idle shimmer, crackle/thunder sounds) and **Shogun Koi** (family `koi`: ripples, swimming koi, plucked-string sounds). Unlock challenges `s1` (x15 streak) and `s2` (150 blocks in one game without a bomb).
- **Board background** setting (`settings.board`: auto/off/aurora/stars/embers/storm/waves, default auto = follows the skin family). A `#boardBg` div behind the transparent canvas, animated with CSS transform/opacity only; Reduce motion shows it still.
- Not verified: how it looks or runs on a real phone; sounds were not heard.

## 2.9.2 - Rewarded-ad revive
- **Watch ad to revive** on the solo game-over card (`src/js/34-ads.js`). Uses the `@capacitor-community/admob` plugin through `Capacitor.Plugins.AdMob` when running in the Android app; in a browser it only says rewarded ads are in the Android app.
- A revive is granted **only** by the plugin's reward event. Closing early, skipping, failing to load or show, timeouts, offline and consent problems all keep the player on the game-over card with a short message. Duplicate reward events give one revive; late events from an old ad are ignored; rapid taps make one request. One revive per run (`G.revived`), reset by a new game.
- A revive undoes the game-over counting (stats, history, records, XP, skill), keeps board and score, clears 12 blocks like the Rescue power-up, deals pieces that fit and resets the streak grace. Solo only: no button in versus.
- Settings in `public/ads-config.js` (`useTestAds`, `rewardedAdUnitId`). Test mode uses Google's sample unit. Production mode with an empty unit id shows "Ads are not set up yet" and never falls back to test ads. Google UMP consent is requested before the first ad.
- `tools/setup-admob.js` installs the plugin version matching your Capacitor major (6, 7 or 8), adds the AdMob App ID to the manifest (test ID unless `--app-id`), raises minSdk to 23 and sets versionName 2.9.2 / versionCode 20902. Signing is not touched. See docs/ADMOB.md.
- Not verified: real ads. Tested with a fake plugin in a desktop browser only; no Android build, device, real AdMob unit or consent form was run.

## 2.9.1 - Personal bests and game feel
- **Records (solo only)**: `prog.rec` inside the existing save (no new storage key): score, combo, lines, bombs, lightning, longest run (seconds) and a 10-entry high-score history `{t, s, p}` newest first. Saved through the normal save path, merged across tabs with max/union, included in backup export/import and reset with Statistics. Old saves load fine (score record starts at the saved best).
- **Detection**: runs once per finished solo game (inside the existing `countGame` guard). A record needs a strictly higher value, a tie does not count, zero never counts, the first ever score is shown as "First record set" without a made-up comparison. The previous record is the best as it was when the run began (`bestAtStart`, kept in the saved session).
- **Run stats**: new `G.nb` (bomb blocks), `G.nl` (lightning blocks) and `G.ms` (active play time; a gap between moves counts at most 60 s).
- **UI**: NEW PB tag by the Best box (once per run, no repeat flashing, solo only); game-over card with previous record, improvement, percent, survival, bombs, lightning and a "New records" line; records and history in Statistics.
- **Game feel**: combo milestones x2/x3/x5/x8/x10+ scale with the streak and fire once per streak, follow the Effects setting and reduced motion; bomb blasts highlight the cells they hit; floating texts no longer stack; score milestone notes; combo bonus shown apart from the base score; soft nudge and tone for a piece that does not fit; new personal-best chime.
- Not changed: multiplayer, scoring formulas, combo calculation, special block rules, settings defaults. There is no Revive feature in this project, so none was touched.

## 2.9.0 - Bomb variants, Block Blast scoring, Legend Cat, music
- **Settings**: Difficulty, Effects intensity, "Saved on this device", Backup and both relay rows are hidden but still in the page. Difficulty is forced to Auto (adaptive) and Effects to High (also for old saves). The Reset progress row was not touched.
- **Bomb variants**: Cross Bomb (its row and column), X Bomb (both diagonals), Mega Bomb (5 x 5) next to the 3 x 3 Bomb and Lightning. Points per kind: 500 / 700 / 700 / 1200, Lightning 1500. Own sprite, glow, blast effect and sound each. Shared pure `bombReach`. Frequency table in `SPECIAL.table` (balance not play-tested at scale).
- **Multiplayer protocol**: the `sx` special list changed from `cell*4+kind` to `cell*8+kind`. Players on different versions can disagree on special blocks until the next snapshot.
- **Scoring (Block Blast style)**: lines pay `50*n*(n+1)` (100/300/600/1000/1500/2100), perfect clear 2000, a streak survives 3 placements without a clear (shield saves it on the 3rd), HUD shows "N left". Block Blast publishes no official numbers, so this is a documented design in that spirit, not a copy.
- **Legend Cat**: one Legendary skin (crown, pixel shades, smirk) replaces Loaf/Box/Side-Eye/Spooked/Zoomies. Own clear animation (golden shockwave, crown, dropping shades, confetti), new particle shapes, meme captions, bass-drop meow, new sound set. Unlock: x10 streak (k1). Anyone who owned an old cat gets Legend Cat.
- **Music**: new 118 BPM A-minor loop (bass, kick, hats, arp, pad, lead hook). **Menu**: letters drop in, BLAST shimmers, glow behind the logo, pulsing Play.
- **Challenges**: six new special-block challenges (Boom, Variety pack, Mega boom, Storm chaser, Collector, Three-peat).
- Tests: unit 22/22; new `t_variants.py`; `t_cats.py` rewritten; score/streak/lightning/spec/persist/ui/dev tests updated for the new rules.
- Not verified: how it looks and sounds on a real phone, whether the music is to your taste, balance of bomb frequency and the new scoring over long play.

## 2.8.4 - Update prompt
- When a new version is deployed, a small bar ("Version X is ready", **Later** / **Reload**) appears on the menu or game-over screen. It is held back during a game and during a versus match, "Later" hides it for the visit (per build), and Reload saves first.
- How it works: `build.js` stamps each page with a build id (`<meta name="pb-build">`, a short hash of the page) and writes the same id to `dist/version.json` (`{"v": "2.8.4", "h": "<id>"}`). The page re-reads `/version.json` (no-store) 6 s after start, whenever the app returns to the foreground (at most once a minute) and every 30 minutes. If the id differs, the bar is offered. `version.json` is excluded from the service worker cache and served `no-store`; the service worker cache name moved to `pentris-blast-pwa-2`.
- Safety: the response is validated (id must be 6-64 hex characters, version text digits and dots only); anything else, a server error or being offline is ignored silently. No game logic, scoring or multiplayer code changed.
- Tests: new `t_update284.py` 20/20 (same build shows nothing; hidden while playing and in a match; appears at the menu; Later remembered; newer build re-offers; malformed/unsafe data ignored; errors and offline ignored; version.json not cached; Reload reloads). Existing suite re-run, see below.
- Test fix: `t_persist.py` failed once in the full run because the random deal contained a Lightning Block (score 1240 instead of ~130). The test now strips specials from the tray before placing; it passed 8 of 8 reruns. Full suite after the update prompt: all tests ran without errors; the only FAIL line is the expected Classic-skin item.
- Not verified: the prompt on a real phone or in a Play Store (TWA) install, and a real deploy-to-prompt round trip on Vercel (the first deploy that contains this feature cannot show it; the next deploy after it will).

## 2.8.3 - Lightning wipe
Gameplay change (requested): a Lightning Block that activates now clears the **entire** 8x8 board, not just its row and column.
- Rule: `specialPlan` adds every occupied cell for a Lightning (bombs on the board are swept away without exploding, no chaining). Friend's shadow board in versus uses the same function, so it stays in sync.
- Scoring: piece cells + line points + Lightning +1000 + number bonus for **every** number on the board. Perfect Clear (+1000, and the Perfect-Clear statistic) is deliberately **not** awarded for a Lightning wipe, so it cannot be farmed.
- Animation: darkened zoom and charge as before, then a screen-wide flash, cross bolts plus sky bolts onto blocks all over the board, a shockwave ring that travels in step with the destruction wave, an electric web that links every destroyed block to its nearest closer neighbour, sparks that follow the wave, a second shake, and the headline "LIGHTNING STRIKE!" with the line "WHOLE BOARD CLEARED". The "Good!" praise word is skipped for a wipe. Lite mode (versus, effects off, reduced motion) keeps the same rule with a shorter, lighter scene.
- Sound: new `sfx.megaStrike` (crack, sub boom, rolling thunder, echo, falling electric sweep, crackles) and `sfx.wipeChime`; the charge sound gained a sub swell. Offline render: strike peak 0.46 vs 0.39 for the old thunder, no clipping, lite version quieter.
- Version labels changed to 2.8.3. No build date was added or changed.
- Tests: unit tests 18/18; new `t_lightning283.py` 20/20 (board fully wiped, one destroy animation per block, outward order, score exact and counted once, no Perfect Clear, sounds once, input restored, lite mode, bomb swept without exploding); `t_spec281.py` Lightning checks updated to the new rule; the rest of the suite unchanged and passing. `t_perf_lightning283.py` (informational): at 6x CPU slowdown the scene averages 19-21 ms per frame with a few 66-83 ms frames.
- Not verified: how it looks and sounds on a real phone, and whether the strength of a full wipe suits your balance (chance is still 2% per dealt piece, at most 6 per game; change `SPECIAL.light` in `src/js/18-special-blocks.js` to tune it).

## PWA + analytics (post-reconstruction, game version still 2.8.2)
Deliberate, small additions after the reconstruction. Gameplay code is untouched; `dist/index.html` is no longer byte-identical to `original/index.html` because the page `<head>` gained these lines.
- Installable web app: `public/manifest.webmanifest` (name "Pentris Blast", short name "Pentris", standalone, portrait, colours `#0e1013`, id/start/scope `/`), original icons drawn by `tools/make-icons.py` (any + maskable, 192/512, apple-touch, favicon), and a service worker `public/sw.js` (page network-first with offline fallback; icons cache-first; `/api/*`, `/_vercel/*` and `/.well-known/*` never cached).
- Vercel Analytics script (the plain-HTML "Other" snippet, no npm package).
- `build.js` now copies `public/` into `dist/`; `vercel.json` sets `outputDirectory: "dist"` and header rules for `sw.js` and `assetlinks.json`.
- `public/.well-known/assetlinks.json` is an empty placeholder (`[]`); it must be replaced with the file PWABuilder/Play gives you before a Play Store (TWA) release.
- Replaced the PWABuilder-generated manifest, which had a white theme/background, the wrong name, an over-long short name, `orientation: any`, an invalid empty `share_target` and no icons.
- Tests: new `t_pwa.py` (17 checks: manifest, icon sizes, worker registers, page controlled, cache contents, no API/analytics cached, starts and plays offline) PASS; the rest of the suite and 15 unit tests unchanged. `syntax-check` now parses every inline script.
- Not verified: install prompt on a real phone, Play Store packaging, Digital Asset Links, Vercel Analytics data (needs the deployed site).

## Architectural reconstruction (game version unchanged: 2.8.2)

The uploaded `index.html` is v2.8.2 (the brief calls the baseline v2.8.0; the game version was **not** changed and not labelled 2.9.0).

### Existing functionality preserved
Everything. `dist/index.html` is **byte-identical** to the uploaded `index.html` (`cmp`, 409,906 bytes). Gameplay, scoring, skins, special blocks, animations, sounds, saves, versus, the developer console and the credit "Developed by Kian of PixelStudio" are unchanged. `api/turn.js`, `vercel.json` and `.env.example` are byte-identical to the uploads.

### Files reorganized
- Single 5,267-line `index.html` -> `src/template.html`, 12 CSS parts, 32 JS parts, assembled by `build.js` into `dist/index.html`.
- Added `original/` (rollback copies), `tools/`, `tests/`, `docs/`, `README.md`, `package.json`, `.gitignore`.
- Not done, on purpose: converting the parts into ES modules (see docs/ARCHITECTURE.md). The game shares ~475 top-level names in one closure; a conversion would be a rewrite and risks multiplayer and low-end Android behaviour. Nothing is "unmigrated"-broken; the code is organised but still one scope.

### Bugs found / fixed
- No gameplay bugs were found or changed (by rule: no behaviour changes during migration).
- Section comments inside the original file did not match their contents (e.g. "scoring" contained rendering); part names now describe the real contents.
- Test-suite problems fixed: tests depended on files from a scratch folder (`bot.js`, `run25net.py`), one on a removed server, three on a v2.4 page; the runner counted the line "FAILURES 0" as a failure; the harness hit the 2-minute TURN propagation hold on cold start (now pre-seeded, `PB_COLD=1` restores it).
- Known test expectation: `t_allskins` reports "classic spawns signature anim" as a FAIL on both builds. Classic intentionally has no signature animation; not a bug.

### Dependencies
Added: `acorn@8.14.0` (devDependency, audit and syntax check only). Runtime dependencies: none. Removed: none.

### Tests performed (sandbox: desktop Chromium via Playwright, Node 22)
| Check | Result |
|---|---|
| `cmp dist/index.html original/index.html` | PASS (identical) |
| `npm run check` (dist up to date, script parses) | PASS |
| Unit tests (scoring, combo, special-block plans) | PASS 15/15 |
| Static audit: 209 DOM ids defined, 160 referenced, 0 missing, 0 inline handlers | PASS |
| End-to-end suite, original build, run one test at a time | 28 tests ran, none errored; all PASS lines passed except the expected Classic item above |
| Same suite on `dist/index.html` | **Identical results to the original on every test** (pass counts and failures match) |
| Versus: sync, sequencing, duplicates, reconnect (two local browser pages) | PASS (t_vs281, t_vs281b) |
| `/api/turn` real handler with mocked Metered (rate limit, origin, errors) | PASS (harness) |

Several e2e tests are measurement scripts that print numbers (performance, loudness) rather than PASS lines; they ran with `errors: []` on both builds; their timing numbers vary run to run (sandbox CPU), so they are informational, not pass/fail.

**Not executed / unverified**: two UI-pairing tests needing a real TURN relay (`t_spec2`, `t_turn`); a real TURN relay; two different networks; real phones and low-end Android; Firefox/Safari; human judgement of sound and motion; reconnection on real flaky networks. Moved or retired tests are listed in `tests/e2e/legacy/README.md`.
