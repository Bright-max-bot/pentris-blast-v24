# Changelog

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
