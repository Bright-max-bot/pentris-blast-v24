# Deployment (Vercel)

Files needed: `index.html` (from `dist/`), `api/turn.js`, `vercel.json`. The Deployment ZIP is laid out exactly like that.

1. Create a Metered account/app; note its domain (`yourapp.metered.live`) and secret key.
2. Import the folder as a Vercel project (framework preset: Other, no build command, output = root).
3. Set environment variables (Project > Settings > Environment Variables):

| Variable | Required | Purpose |
|---|---|---|
| `METERED_DOMAIN` | yes (automatic mode) | e.g. `yourapp.metered.live` |
| `METERED_SECRET_KEY` | yes (automatic mode) | server-side only, never in the browser |
| `METERED_TURN_USERNAME` | optional | manual fallback credential |
| `METERED_TURN_PASSWORD` | optional | manual fallback credential |

4. Deploy. Check: `curl -X POST -H "Content-Type: application/json" https://YOUR-SITE/api/turn` returns `iceServers` (a request without an Origin header is allowed; browsers must be same-origin). A GET returns 405.
5. First credential after a cold start is held back ~2 minutes (Metered propagation); until then the endpoint serves the manual fallback if configured, otherwise the game falls back to STUN-only.

`vercel.json` sets `maxDuration: 10` for the function and security headers (nosniff, no-referrer, permissions policy). Offline play needs no server at all; any static host works for it.

## Vercel settings used by this repo
`vercel.json` contains `"outputDirectory": "dist"`; Vercel runs `npm run build` (which writes `dist/index.html` and copies `public/`). `api/turn.js` stays at the repo root. If you see `No Output Directory named "public"`, that setting is missing.

## PWA and Play Store (TWA)
The site is an installable PWA. For a Play Store app, package it with PWABuilder, then put the generated `assetlinks.json` in `public/.well-known/` (replace the `[]` placeholder), rebuild and deploy. Keep the manifest `id` as `/` forever. The signing key is yours to keep safe.

## Update prompt
`npm run build` writes `dist/version.json` next to `dist/index.html`; both carry the same build id. After you deploy, players who have the game open (or come back to it) see a "new version" bar. `vercel.json` serves `/version.json` with `Cache-Control: no-store`. Nothing to configure.


## v2.8.5 archive note
The v2.8.4 ZIP supplied for this update did not contain `api/turn.js` or `.env.example`, although `vercel.json` references the API function. The v2.8.5 source archive therefore cannot replace your entire deployment folder by itself. Keep your existing `api/turn.js` and Vercel environment variables when applying this update. A placeholder API implementation is intentionally not generated.
