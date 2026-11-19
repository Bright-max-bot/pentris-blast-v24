# Feature inventory (what actually exists in v2.8.5)

Verified present in the source. Items the brief mentions that do **not** exist are listed at the end.

**Gameplay**: 8x8 block-puzzle with pentomino pieces dragged from a tray (a block-blast style game: no falling pieces, gravity, rotation or hold); line clearing (rows and columns together); fair dealer with solvability search; number-bonus tiles; streak/combo with multiplier up to 4x; perfect clear (+1000); game over with recovery of a saved session; best score.
**Special blocks**: rare Bomb (3x3) and Lightning (clears the ENTIRE board) cells that fire when their line clears, no chain reactions, cap per game, cinematic Lightning wipe scene; 500 / 1000 points (a Lightning wipe gets no Perfect Clear bonus).
**Power-ups** (own board only): undo, shuffle, rescue, bomb.
**Scoring**: pure `scoreMove`, explained breakdown shown after each move.
**Skins**: many skins across 11 families (classic, soft, gem, stone, fire, frost, cyber, cosmic, arcane, eclipse, cat), each with signature animations and its own sound set; unlock tasks; preview stage.
**Progress**: challenges and tiers, statistics, settings (including player name, block skin, relay-only connections), save panel (export/import).
**Profiles/developer**: About dialog credits "Developed by Kian of PixelStudio". There is no multi-user profile system; progress is per device.
**Versus (online)**: 6-digit pairing, WebRTC, TURN, shadow board of the friend, spectating, reconnect with resend, connection quality indicator.
**Updates**: installable web app (PWA) with offline play; an in-game "new version available" bar (Later / Reload) that never interrupts a game or match.
**Developer console**: `window.PB.dev`.
**Backend**: `api/turn.js`.

**Not present** (so not invented): hold piece, piece rotation, gravity, falling pieces, Achievements as a separate system (challenges/tiers exist), separate Profile page, server-authoritative scoring, room-manager server, offline-only vs online "mode" servers.


## v2.8.5 additions
- Cross Bomb and Mega Bomb special block variants.
- Hidden advanced settings controls with adaptive difficulty and High effects forced internally.
- Upbeat synthesized arcade-pop music loop.
- Legendary Cat Meme skin and Certified Cat Legend challenge.
- Perfect Clear reward increased to 1,500 points.
