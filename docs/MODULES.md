# Module responsibilities

Order is load order. Descriptions come from the header line of each file in `src/js`.

| Part | Responsibility |
|---|---|
| 01-config | `APP` identity/version, `CFG`, `KEYS`, grid constants |
| 02-utils | Small helpers (`$`, clamp, easing, seeded RNG `mulberry32`, ...) |
| 03-state | Settings, progress and best-score objects |
| 04-storage | `Store`: IndexedDB + localStorage mirror, schema migration, session capture |
| 05-skins-tasks | Skin list, rarities, unlock tasks |
| 06-challenges | Challenges, tiers, progress |
| 07-shapes | Pentomino shapes and palette |
| 08-audio | Synthesized music and classic sfx |
| 09-board-dealer | Bitmask board logic, solvability search, fair dealer (applies specials to dealt sets) |
| 10-sprites-skin-painters | Sprite cache, every skin painter, piece drawing helpers |
| 11-game-state-hud | Game state, tray refresh, streak tiers, HUD |
| 12-scoring | Pure `scoreMove` |
| 13-board-render-effects | Perfect/combo effects, `drawBoard`, frame loop, particles, floating text, toast |
| 14-skin-identity | Per-family signature animations and effects |
| 15-sound-identity | Per-family sound sets (SND) |
| 16-skin-preview | Skin preview stage |
| 17-number-tiles | Number tile tick animation |
| 18-special-blocks | Bomb and Lightning rules, drawing, blast, Lightning scene |
| 19-game-flow | `placePiece`, `afterMove`, game over, start/reset, session restore |
| 20-powerups | Undo, shuffle, rescue, bomb (own board only) |
| 21-input | Drag and drop from the tray, touch and mouse |
| 22-layout | Responsive layout |
| 23-net-core | Pairing codes, TURN credentials, WebRTC, link state, ICE restart |
| 24-net-events | Sequenced/acked events, de-duplication, shadow board, quality |
| 25-match | Match flow, spectator, opponent panel |
| 26-matchmaking | 6-digit pairing over the signalling relay |
| 27-screens | Changelog data, menu, modals, game-over wiring |
| 28-dialogs | Skins, challenges, statistics, settings dialogs |
| 29-logo-save-about | Animated logo, save panel, About (credits "Developed by Kian of PixelStudio") |
| 30-boot | First board and tray |
| 31-dev-console | `PB.dev` |
| 32-init | Version labels, save load, rAF start, lifecycle listeners |

CSS parts: 01 tokens, 02 base, 03 layout, 04 screens, 05 modals, 06 versus, 07 menu/powerups/stats, 08 animation polish, 09 save data, 10 menu/settings/skins, 11 settings/about, 12 skin preview.

## Editing rules
- Edit `src/`, run `npm run build`, never edit `dist/index.html` by hand (`npm run check` fails if stale).
- Header lines starting `//# ` / `/*# ` are stripped by the build.
- A new part is just a new file with the right numeric prefix.
