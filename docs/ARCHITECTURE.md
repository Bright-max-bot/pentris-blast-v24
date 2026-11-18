# Architecture

Pentris Blast is a single-page, zero-framework browser game by **Kian of PixelStudio**. The shipped product is **one file**, `index.html` (HTML + CSS + JS), plus one serverless function, `api/turn.js`.

## Why the source is split but the game is still one script

The game is one `'use strict'` IIFE. The audit (`docs/generated/AUDIT.md`) shows 475 top-level names shared through one closure, with cross-part use in almost every direction (rendering <-> game flow <-> storage <-> networking). Converting that to ES modules would mean rewriting ~4,250 lines of wiring, and the migration brief forbids that ("a partially modular but fully functional game is better").

So the reconstruction does this instead:

1. `src/` holds the game as **named, ordered part files** (12 CSS, 32 JS) and an HTML template.
2. `node build.js` concatenates the parts, in filename order, into the **same single scope** and writes `dist/index.html`.
3. The build of the unmodified source is **byte-identical** to the original upload (`cmp dist/index.html original/index.html`), so nothing changed at runtime: same globals, DOM ids, storage keys, message formats, API endpoint and script order.

Trade-off: parts are not isolated modules. Part order matters, and a part may use any name defined earlier (or, inside functions, later). `docs/generated/AUDIT.md` lists the real cross-part dependencies. Turning individual parts into ES modules is possible later, one at a time, starting with leaf parts (01-03, 07, 12).

No dependencies are added to the game. `acorn` is a dev-only dependency used by the audit and syntax-check tools.

## Folder tree

```
Pentris-Blast/
  src/template.html          page shell with /*@@CSS@@*/ and /*@@JS@@*/ markers
  src/css/01..12-*.css       styles, one concern per file
  src/js/01..32-*.js         game code, one subsystem per file (see MODULES.md)
  public/                    static files copied into dist/: manifest, sw.js, icons, .well-known
  api/turn.js                POST /api/turn  (Metered TURN credentials, server-side secret)
  vercel.json  .env.example  deployment config
  build.js                   assembles dist/index.html  (--check fails if dist is stale)
  dist/index.html            the deployable game (generated, committed for convenience)
  original/                  untouched rollback copies of the uploaded files
  tools/                     split.js (one-time slicer), audit.js, syntax-check.js
  tests/unit, tests/e2e, tests/harness, tests/run-all.py
  docs/                      this documentation (+ generated/AUDIT.md|json)
```

## Runtime overview

- **Board**: 8x8, rows stored as bitmasks; a fair dealer plans piece sets with a solvability search so a deal is never unplayable. Same seeded generator on both sides in versus, so both players get the same pieces.
- **Rendering**: one canvas, one `requestAnimationFrame` loop; sprites cached per skin; particle cap `CFG.MAX_PARTICLES`.
- **Skins**: painters, signature animations (SIG) and sound sets (SND) per skin family.
- **Special blocks** (2.8.1): rare Bomb and Lightning cells held in a parallel grid `sp`; pure `specialPlan` decides what is destroyed; deterministic.
- **Scoring**: pure `scoreMove`.
- **Saves**: IndexedDB `pentrisBlast` with a localStorage mirror (`Store`), schema migrations.
- **Versus**: WebRTC data channel, signalling over an ntfy-style relay, TURN via `/api/turn` (see MULTIPLAYER.md).
- **Dev console**: `window.PB.dev` (testing only; refused during versus).

## Compatibility layer

Because nothing is moved out of the shared scope, the compatibility layer is the build itself. Preserved unchanged: global `window.PB`; every DOM id (209 defined, 160 referenced, 0 missing); 0 inline `on*` handlers; storage keys `pentrisBlastSettings`, `pentrisBlastProgress`, `pentrisBlastBest`, `pentrisBlastSave`, `pentrisBlastDevice`, `pb_metered_ice_v2`; IndexedDB `pentrisBlast`; endpoint `/api/turn`; all peer message types and fields.
