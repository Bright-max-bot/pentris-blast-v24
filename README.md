# Pentris Blast

A browser block-puzzle game with skins, special blocks and online versus. **Developed by Kian of PixelStudio.** Version 2.8.6.

- Play: open `dist/index.html` (offline play works from a file).
- Build: `npm install && npm run build`
- Docs: `docs/` (ARCHITECTURE, MODULES, FEATURE-INVENTORY, MULTIPLAYER, INSTALL-AND-DEVELOPMENT, DEPLOYMENT, TESTING)
- The supplied update archive does not include the original `api/turn.js`; preserve the copy from your existing local project when applying this update.

The game source lives in `src/` as ordered parts that `build.js` joins into one script; the output is byte-identical to the original. Read `docs/ARCHITECTURE.md` for why it is not ES modules.

Environment variables (deployment only): `METERED_DOMAIN`, `METERED_SECRET_KEY`, optional `METERED_TURN_USERNAME`, `METERED_TURN_PASSWORD`. Never commit real values.

License: all rights reserved (UNLICENSED) unless the author chooses otherwise.


## Rewarded revive local test

See `docs/REWARDED-REVIVE-TEST.md` for the localhost-only test instructions. Real rewarded ads are not configured yet.
