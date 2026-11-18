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
