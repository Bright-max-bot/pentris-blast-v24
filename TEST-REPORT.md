# Pentris Blast v2.5.0 - test report

Environment: headless Chromium (Playwright) on Linux, a local stand-in for ntfy.sh, a local TURN server (node-turn),
a local server running the real `api/turn.js` with a mocked Metered upstream. "6x CPU" = Chromium CPU throttling.

## Passed (genuinely run)

| Area | What was run | Result |
|---|---|---|
| api/turn.js | 19 handler checks with a mocked Metered upstream: POST only (GET 405), content-type/origin/cross-site checks, upstream request is POST with the expected body, secret and apiKey never in the response or logs, credential reuse, rotation at half life with settle delay, expiry re-mint, concurrent cold requests share one upstream call, rate limit 429 + Retry-After, upstream 401/429/500/bad JSON/network failure, missing env, invalid domain | all passed |
| TURN client | 19 browser checks: credentials requested by POST, strict validation (javascript: URLs rejected), STUN fallback kept, relay-only policy, session cache reuse after reload, refresh near expiry, API outage and 429 handled without breaking play, client back-off, status text | all passed (one real bug found and fixed: cached-credential path stuck the fetch promise) |
| Route display | Direct P2P verified from getStats on both sides; relay-only through the local TURN shows "TURN Relay" on both sides; wrong credential makes the Check button report failure | passed |
| Relay outage | Relay-only match, TURN server stopped: both sides "Reconnecting", local boards keep playing and accept moves, relay restarted: both reconnect (20-35 s in two runs), boards mirror exactly, outbox empty | passed |
| Network protocol (re-run on v2.5) | idle traffic is pings only; 14 placements = 14 events of about 71 bytes; duplicate + out-of-order delivery safe; loss recovered; +220 ms latency measured "Fair" and local moves unaffected; undo; independent game over; silence -> reconnect; grace expiry -> "Friend left" not defeat; closed tab detected | passed |
| Scoring | 11 pure-function cases (single/double/triple/quad, row+column, combo steps and x4 cap, reset, numbers, board cleared), 8 end-to-end placements through the real game code, determinism | passed |
| Persistence | v2.4-style save migrates; reload restores score/board/tray/combo and dealer state; no game counted or reward on restore; game over counted once across two reloads; best score and statistics kept; difficulty choice kept; versus does not touch solo best | passed |

## Dealer results (bots; 40 games per cell, cap 220 moves; v2.4 = the uploaded build)

Moves survived (average). Novice bot = random legal placement, casual = greedy with 45 % random moves, strong = planner.

| Dealer | novice | casual | strong |
|---|---|---|---|
| v2.4 | 16.0 | 22.1 | 52.5 |
| v2.5 Beginner | 23.3 | 97.0 | 152.6 |
| v2.5 Casual | 25.5 | 61.8 | 137.2 |
| v2.5 Intermediate | 22.3 | 50.0 | 117.6 |
| v2.5 Advanced | 14.3 | 45.9 | 91.4 |
| v2.5 Expert | 15.5 | 23.1 | 59.7 |

Expert is about as hard as the old v2.4; Beginner is several times more forgiving for planning players. A bot that places at random still loses quickly at every level, as it should.

Crowded boards (25 boards at 58-74 % full, 40 deals each, 1000 deals per row):

| Dealer | sets that can be solved | every piece fits right now | min placements | a piece can clear now |
|---|---|---|---|---|
| v2.4 | 94.8 % | 45.7 % | 0.6 | 85 % |
| Beginner | 100 % | 95.9 % | 1.9 | 99 % |
| Casual | 99.6 % | 94.7 % | 1.7 | 98 % |
| Intermediate | 99.9 % | 91.9 % | 1.5 | 97 % |
| Advanced | 99.7 % | 85.9 % | 1.2 | 95 % |
| Expert | 99.4 % | 70.9 % | 0.9 | 93 % |

Variety: 150 fresh-board deals use all 14 shape families and give 146-147 different sets at both Beginner and Expert.
Timing: about 1.4-1.9 ms per deal on desktop; at 6x CPU slowdown crowded boards average 5-10 ms, 95th percentile 13-26 ms, worst seen 61-75 ms (once per tray, never while dragging). The dealer trims its search automatically if deals get slow.

## Not tested (could not be, from here)

* The real Metered service, a deployed Vercel function with real environment variables, real STUN/TURN across the internet.
* Two players on different Wi-Fi networks, Wi-Fi versus mobile data, international play, a real phone, Android Chrome, closing Chrome on a real phone.
* Real ntfy.sh (a local stand-in was used).
* TURN over TCP/TLS (the local TURN server only offers UDP; the Metered TCP/TLS URLs are included but untried).
* Playing by hand: all gameplay results come from bots, not people. Difficulty feel should be checked by you.

## Update: score popups
The itemised score card on the board was replaced by Block Blast-style popups (praise word, big "+N" and combo text where the lines cleared). The scoring tests were re-run after the change and pass. Tapping the SCORE box shows how the last move was scored. Checked by screenshot in desktop Chromium only, not on a phone.

## Update: v2.6.0
* **Leaderboard removed** (it was added in an interim build and then taken out again, as requested).
* **NEXT preview**: the set shown in NEXT is dealt by the full fair dealer and becomes the next tray unchanged. Bot games: 45 of 45 refills matched. Only the rescue bomb can alter a set, and only when no piece of it fits anywhere. Trade-off: a set is dealt about three moves before it arrives, so it is judged on the board as it was then (random-move bot, 228 refills: 86% fully fit on arrival, none dead). Versus keeps the shared seeded preview so both players see the same pieces.
* **Box blocks** (2x2, 3x2, 3x3) keep a minimum chance on boards under 60% full. Measured over 40 bot games: 2x2 about 5%, 3x2 about 10%, 3x3 about 5%. Bots reach higher scores than before at Beginner because boxes are easy to place.
* **New menu, Settings, About and Skins layout and animated logo.** Checked by screenshot in desktop Chromium only, not on a phone. The animation respects Reduce motion and the system setting.
* Existing scoring, persistence/migration, dealer fairness, recovery and low-end speed tests were re-run and pass.

## Update: menu redesign and relay always on
* **Main menu redesign**: glowing logo tile, glass profile card, raised Play button with a light sweep, coloured Multiplayer and Challenges cards, quieter Skins/Statistics/Settings row. Checked by screenshot in desktop Chromium only, not on a phone.
* **Relay always on**: the relay is now used for every multiplayer connection (the switch was removed; saves from older versions are switched on too). If the relay service is unreachable or gives no credentials, the game falls back to a direct connection instead of blocking play. This is deliberate, because forcing relay-only with no relay would make multiplayer impossible.
* TURN test results after the change: all pass except two checks that assumed the old default (relay off): "Google STUN fallback in default config" and "direct connection reported as Direct P2P". Both now show `TURN Relay` with relay on, which is the intended behaviour. Real Metered over the internet remains untested here.

## Update: flat menu and puzzle logo
* The main menu was redone without glow, glass cards or floating blocks: logo and wordmark side by side, a flat Play button, a hairline profile strip, and a plain list for Multiplayer, Challenges, Skins, Statistics and Settings.
* **Logo loop (7 s)**: four pentominoes slide in from the left, right and top and lock into a 5 x 4 board, then the finished board clears bottom row first, and it repeats. Checked frame by frame (seeking the animation) in desktop Chromium; 24 elements animate, and with Reduce motion on, none do and the finished logo stands still. Not seen on a real phone.
* Re-run and passing: NEXT-equals-next-tray, scoring, persistence/migration, no script errors.

## Update: block-based logo, new Multiplayer screen, what's new
* The logo, the menu icons, the About logo and the Multiplayer art are painted with the game's own block sprites, so they follow the equipped skin.
* Dates removed from the menu footer, About and the save status (now "Saved 2 min ago"). The backup file name still carries a date so several backups do not overwrite each other.
* New Multiplayer hub (Host / Join cards, VS art, bigger code box). Pairing still works: the relay test script pairs two browsers through the new screen. Same two expected failures as before (they assume relay off by default).
* "What's new" text added to Statistics (latest version) and Settings (last three). Checked by screenshot only, in desktop Chromium.

## Update: bright main menu
Candy-style menu (gradient background, glossy 3D buttons, rainbow block lettering, drifting block sprites, gear and About buttons in the corners). Layout checked at 360x640, 360x740, 390x800 and 412x915 in desktop Chromium: no scrolling and no overlap. Not seen on a real phone. Scoring, persistence and NEXT-preview tests pass; relay tests show the same two expected failures (they assume relay off); one run also showed a relay-only check failing once and passing on re-run, so that network test is somewhat flaky in this sandbox.

## Update 2.7.0: more challenges and skins
- 16 new challenges (34 total), 12 new skins (28 total); each reward skin unlocks when its challenge completes. Existing completed challenges retro-grant their new skins.
- Rarity groups (Common 6, Rare 7, Epic 9, Legendary 6); rarer skins use their own line-clear particle colours.
- Checked (desktop Chromium, not a real phone): syntax; all 28 painters rendered in a screenshot; setting G.sweeps/multi/nums and calling checkUnlocks completes h4/h5/h6 and unlocks aurora/steel/toxic; no console errors; score/persist/next-preview suites re-run.

## Update 2.7.1: streaks, skin effects, Mythic tier (built on v2.7.0; the profile system is not included)
Checked in desktop Chromium (not a real phone):
- Streak: reaching x4 earns a shield; the next move with no clear is absorbed (streak kept, saves counted); the one after ends it; shield does not apply in multiplayer. Scoring numbers are unchanged (score suite passes).
- Challenges and skins: 41 skins in 5 rarity groups (Common 6, Rare 11, Epic 12, Legendary 7, Mythic 5). Completing the Mythic challenges (counters set through a test hook, not by playing 20,000 points) unlocks Phoenix, Nebula, Eclipse, Singularity and Zenith.
- Effects: per-skin particle shapes confirmed (Phoenix dots and rings, Neon streaks, Classic squares only), line-clear sweeps created, particle count bounded. With the CPU throttled 6x, frames stayed at about 16 ms during a Nebula clear.
- Regression: score, persistence, NEXT-preview and dealer-performance suites pass; no script errors.
Not tested: real devices, and playing the very hard Mythic goals for real (their difficulty is untested).

## Update 2.7.2: cat skins
- Five original cartoon cat skins (Loaf, Box, Side-Eye, Spooked, Zoomies), 46 skins in total. Each has its own particles (hearts and z's, paws and fish, question marks, exclamation bursts, speed streaks), captions and a synthesised meow, hiss or chirp (Web Audio, no audio files).
- Checked in desktop Chromium: all five unlock from their challenges (including a real x10 streak), the sounds synthesise without errors, effects spawn the expected particle shapes, painters render at several sizes, score/persistence/streak suites pass.
- Not checked: how the sounds actually sound on a phone speaker.

## 2.7.3 – Spectator mode and a menu that no longer scrolls

Tested on desktop Chromium (Playwright), not on a physical phone.

- Two real browser pages connected through the relay: after page A ran out of moves it switched to the spectator screen on its own; page B kept playing and A's copy of B's board matched B's actual board exactly, with B's score updating live.
- A queued "Play again" while waiting; when B finished, both got the result card (Victory/Defeat) and the rematch started once B also tapped Rematch.
- Spectator screen checked at 390x800, 360x640, 412x915, 360x480 and 800x500: no scrolling, the board and buttons fit.
- Main menu: no scrolling at those sizes; it scales down slightly on short screens. The "next skin goal" card is hidden below 640px height.
- Leave and new-match paths hide the spectator screen; no page errors.
- Regression: scoring, streak, cat skins, NEXT tray and 6x-CPU-throttle performance suites pass.
- Not included: playing a solo practice game while waiting (it would risk the match sync). "Play again" queues a rematch instead.

## 2.7.5 – New scoring and the Iron Sorcerer skin

Tested on desktop Chromium (Playwright), not on a physical phone.

- Scoring is still the single pure `scoreMove()`; only its numbers changed. 10 per block; 100/300/500/800 for 1-4 lines (rows and columns counted together, so a row plus a column is one double clear); 800 + 200 per extra line from 5; combo multiplier (+50% per step, max x4) applies to the line points only; +1000 perfect clear (not multiplied); number bonus unchanged; bomb 10 per destroyed cell, and a bomb that empties the board also earns the perfect clear.
- t_score updated and passing: single/double/triple/quad/5/6 lines, combo 2/4/cap, non-clearing move resets combo, chained clears, perfect clear, number bonus, bomb (incl. bomb perfect clear), determinism, and the breakdown card total equals the score awarded.
- Offline and versus use the same function; the versus score is sent as before. The opponent-board and spectator tests still pass.
- Score challenge targets and the Gold stat skin were rescaled (about x8) because scores are about 8x larger.
- PERFECT CLEAR animation: gold text, two rings and sparks, board flash. Verified in a screenshot.
- Iron Sorcerer (Mythic): lightning bolts and sigil particles, a sigil and radiating bolts on every line clear. Unlock: empty the board 3 times in one game without a bomb (verified it unlocks, and stays locked if a bomb was used). Frame time at 6x CPU throttle is similar to the Nebula skin.

## 2.7.6 – PB.dev console commands

Desktop Chromium (Playwright). Passing: unlocking d2 records it and grants the Iron Sorcerer skin; unlock survives a page refresh; repeat unlocks are harmless; invalid achievement and skin ids give an error listing the valid ids; resetting d2 removes only d2 and its reward (other achievements, statistics and other skins untouched) and stays reset after a refresh; unlock/lock of individual skins, unlock all skins, unlock all achievements; Classic cannot be locked; a locked achievement skin is not handed back by the game; commands are refused during a versus match; list/state/stat commands return data; no page errors. Scoring, streak, cat-skin and spectator suites still pass.

## 2.7.7 – About and Settings redesign

Desktop Chromium (Playwright) at 390x800, 360x640 and 1100x800; not a physical phone.

- Settings are grouped into Audio, Gameplay, Appearance, Accessibility, Player, Multiplayer, Your data. New settings are real: effects volume (sound-effects gain), screen shake switch (gates the board shake), effects intensity Low/Normal/High (scales particle counts 0.5x / 1x / 1.6x; verified 60 / 120 / 170 particles in a test burst), plus a Mute-everything button. There is no colour-blind option because the game has none, so none is shown.
- Every change shows a "Saved" confirmation, slider readouts update live, the effects slider plays a sample on release.
- All new settings are saved through the existing save system and verified after a page refresh; older saves load with defaults.
- About page: logo, title, version and build read from the version configuration, description, core features, offline/online modes, special blocks, scoring, credits, copyright and acknowledgements. Developer name is one constant (`ABOUT.developer`); it currently says "Pentris Blast" because no name was provided.
- No horizontal overflow at the three sizes; no page errors.
- The only visible "Developer console" text was the 2.7.6 entry in the What's new list; it is removed. PB.dev is untouched and still works (its test passes).
- Scoring, streak, cat-skin, spectator and PB.dev suites pass.

## 2.8.0 - Skin identity, signature animations, per-skin sounds

Tested on desktop Chromium (Playwright), not on a physical phone. Sounds were verified by offline rendering (peak/length/silence/clipping), not by listening.

- 48 skins map to 11 families (eclipse, arcane, fire, cyber, frost, gem, cosmic, stone, soft, cat, classic). Each family has its own idle animation, placement, line-clear, bomb and perfect-clear treatment and its own sound set; each skin gets its own root note/scale/variant, so 42 of 48 sound profiles are unique. Classic deliberately keeps the original look and sounds as the baseline.
- Eclipse: bright light source, dark disc slowly covering it, corona, subtle flares, outward light particles, controlled finish.
- No page errors across all 48 skins (t_allskins); every non-classic, non-cat skin spawns a signature animation; cats keep captions/paws/meows.
- Sound: skin voices use a separate gain bus (no compressor makeup gain); loudness measured offline: max peak 0.39, no clipping, versus classic 0.22-0.61. Fixed a click bug (gain node sat at 1.0 before its first scheduled event). Voice budget and place throttle limit overlap. Mute and sound volume respected.
- Preview: skin screen preview plays animation and, only when the player taps it, sound; nothing plays on opening settings or the skin menu.
- Reduced motion/effects intensity respected; 6x CPU throttle frame times acceptable (see perf suites).
- Regression: scoring, streaks, cats, PB.dev, UI, spectator, persistence and perf suites pass.
- Known limits: opponent's skin is not transmitted in versus (opponent board uses the viewer's skin); skin effects are cosmetic only.

## 2.8.1 - Special blocks (Bomb Block, Lightning Block, Lightning scene)

Desktop Chromium via Playwright only. Not tested on a physical Android phone, and not tested across two real networks (no direct P2P / TURN run in this session); the two-player tests below feed one page's real outgoing messages into a second page's real receive code.

Passed:
- Plan logic (pure function): bomb 3x3 with edge/corner clipping, lightning row+column, two specials in one line each fire once, nothing fires without a cleared line.
- Real placements: bomb row clear = 10 + 100 + 500, 3x3 cleared; lightning = 10 + 100 + 1000, column cleared and unrelated blocks kept; no activation and special stays when no line clears; undo restores state; saved game keeps specials.
- Spawn: 3000 simulated games x 120 sets: never more than 6 specials per game, never in consecutive sets, never two in one set; raw per-piece rates 0.45% bomb and 2.1% lightning (targets 0.5% / 2%).
- Lightning scene: solo ~2.35 s, input blocked until the recovery stage, zoom/veil fully reset afterwards; versus uses a 1.3 s scene that never blocks input; reduced motion / Low effects use the short version.
- Versus (two pages, real message path): friend shadow board equals the sender's board after lightning and bomb clears, pending special tracked and fired on a later clear, snapshots carry specials, duplicated packets apply once, both players are dealt identical specials, independent Game Over unaffected.
- Soak: 12 random games / 334 moves with high special rates: no page errors, no special on an empty cell, score never decreased.
- Performance with 6x CPU throttling: scene frames avg 17-20 ms, p95 17-33 ms (Normal/High/Low/reduced motion).
- Sound (offline render, not listened to): peaks charge 0.30, thunder 0.41, blast 0.33, zap 0.14, fuse 0.05; no clipping.
- Regression suites (scoring, streaks, cat skins, PB.dev, UI, spectator, persistence, perf) pass; the skin-coverage suite still reports only the intentional Classic exception.

Found and fixed during testing: the special-cell list field collided with the protocol's sequence number (renamed `sx`); a negative-radius gradient when a frame timestamp preceded the event time.

Not tested / limits: real phones, real two-network P2P and TURN relay, reconnection mid-scene (reconnect uses the existing snapshot path, which now includes specials, but was only exercised through the snapshot message); spectator view does not draw special markers; the friend's special effect is a flash plus toast, not the full scene.

## 2.8.2 - Animation polish

Desktop Chromium via Playwright only; not a physical phone, and no real two-network online match.

Passed:
- Landing animation present for every placement and settles back to the exact resting size; the soft skin (Candy) moves more than the stone skin (Brick), measured by screenshot differences.
- Line clear: impact flash created, glow/twist/dissolve and neighbour ripple confirmed in screenshots.
- Tray flags special pieces; game-over score counts up to the exact score; reduced motion skips the count-up and the new effects.
- 6x CPU-throttled run of a triple clear for all 48 skins on Normal effects plus 8 on High: average frame 17-20 ms, 95th percentile at most 33 ms, worst single frame 67 ms; no page errors.
- Regression: special-block tests (15), two-player sync tests (14), scoring, streaks, cat skins, PB.dev, UI, spectator, persistence and the random-play soak all pass; the skin-coverage suite still reports only the intentional Classic exception.

Not tested: real Android devices, real online play, and a human judgement of how the motion feels. Per-skin tuning is by family (11 families), not individually per skin. The friend's board in versus uses the existing simple effects.
