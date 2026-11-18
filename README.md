# Pentris Blast v2.5.0


Files (all at the project root):

    index.html        the whole game (single file)
    api/turn.js       Vercel serverless function: POST /api/turn -> temporary Metered TURN credentials
    vercel.json       function settings + security headers
    .env.example      names of the environment variables (no secrets)
    .gitignore

## Environment variables (Vercel -> Project -> Settings -> Environment Variables)

| Name | Required | Example |
|---|---|---|
| METERED_DOMAIN | yes | `my-app.metered.live` (domain only: no https://, no slash) |
| METERED_SECRET_KEY | yes | Metered dashboard -> Developers -> Secret Key |
| METERED_RELAY_HOST | no | default `global.relay.metered.ca`; use `standard.relay.metered.ca` if your plan only includes the standard region |

Add them for Production (and Preview if you test preview deployments). Variables only apply to deployments built after you save them, so redeploy.
The secret key lives only in Vercel. It is never in `index.html`, never sent to the browser, never logged. Do not commit a `.env` file.

## Upload to GitHub

1. Create an empty repository on github.com (private is fine).
2. Either use the web page: **Add file -> Upload files**, drag in `index.html`, `vercel.json`, `.gitignore`, `.env.example`, `README.md` and the `api` folder (the folder must keep `api/turn.js`), then **Commit changes**.
3. Or from a terminal inside the project folder:

       git init
       git add .
       git commit -m "Pentris Blast v2.5.0"
       git branch -M main
       git remote add origin https://github.com/<you>/<repo>.git
       git push -u origin main

## Redeploy on Vercel

* Already connected to the repository: pushing to `main` redeploys automatically. After changing environment variables, open **Deployments -> latest -> Redeploy**.
* New project: **Add New -> Project -> import the repository**, framework preset **Other**, no build command, no output directory, then add the two environment variables and **Deploy**.
* Open the deployed game -> **Settings -> Multiplayer network**. The TURN row should say *Credentials ready*. Press **Check**: it asks the relay for a real address and reports *Relay works* or why not.
  A brand-new Metered credential can take up to two minutes to become usable; if Check fails right after the first deploy, wait and press it again.
* For a public game also enable Vercel Firewall rate limiting on `POST /api/turn` and watch your Metered usage. The function has its own best-effort limit (12 requests per minute per IP per instance) and reuses one credential instead of creating one per player.

## What `/api/turn` does

POST only (GET returns 405). Same-origin only. Calls `POST https://<METERED_DOMAIN>/api/v1/turn/credential?secretKey=...` with `{expiryInSeconds, label}`, keeps the credential in memory for reuse (48 h lifetime, a replacement is created at 24 h and handed out once it is 3 minutes old, matching Metered's propagation note) and returns only `{ iceServers: [stun, turn(+username/credential)], expiryInSeconds }`.

## Known limitations

* Metered itself, a real deployed Vercel function, different networks, mobile data and international play were **not** testable from the build environment. See the test report.
* Credentials are cached per serverless instance; each cold instance creates one new credential at Metered.
* A live match cannot survive closing the browser (WebRTC connections are not persistent). Each player's solo game does survive a reload.
* The 60 s reconnect grace period and 12 s silence detection are fixed values.
* Scoring changed in 2.7.7 (10 per block, 100/300/500/800 for 1-4 lines, +1000 perfect clear), so scores are roughly 8 times larger than in older versions. Old high scores stay as saved and are simply easy to beat; score challenge targets were rescaled.
* Android hides its own "exit full screen" notice only in the browser, not from web code.

## Developer console (testing only)

Open the browser console and type `PB.dev.help()`. Commands: `unlockAchievement(id)`, `unlockAllAchievements()`, `resetAchievement(id)`, `listAchievements()`, `unlockSkin(id)`, `unlockAllSkins()`, `lockSkin(id)`, `listSkins()`, `getGameState()`, `getPlayerStats()`. They change only this device's own save and are refused during a versus match. This is NOT security: anyone can open their own console, so never trust client data on a server.

## Special blocks (2.8.1)

Two rare special blocks can appear as one cell of a normal piece. They only act when a line they sit in is cleared.

* **Bomb Block** (about 0.5% of pieces): destroys the 3 x 3 area around it (board edges respected) and adds +500.
* **Lightning Block** (about 2% of pieces): destroys its whole row and column and adds +1000, with a short staged scene (activation, darkening and zoom, charging arcs, strike, destruction, recovery) and a "LIGHTNING STRIKE!" announcement.
* Rules: at most one special per dealt set, never in consecutive sets, at most 6 per game. Rates live in the `SPECIAL` object near the top of the special-block code (`bomb`, `light`, `maxPerGame`, `minGap`, `bombPts`, `lightPts`).
* A special swept up by another special's area is destroyed but does not chain, so results are deterministic. The player power-up bomb/rescue destroy specials without activating them. Undo and saved games restore them.
* Versus: both players are dealt the same specials (seeded dealer). The placement event carries the special as one compact number (`sx`), the friend's shadow board replays the same rule, and snapshots include pending specials. No animation data is sent. The scene is short and never blocks input in versus.
* Effects follow the Effects setting (Low/Normal/High) and reduced motion. Sounds use the normal sound volume and mute.

## Animation polish (2.8.2)

* Landing: placed blocks squash against the board, rebound and settle. Each skin family has its own feel (`LAND` table: soft and cat skins jiggle, stone and cyber skins snap).
* Line clears: completed cells glow, then twist and dissolve; an impact flash grows with the number of lines (multi-line clears add a ring), and neighbouring blocks ripple outward.
* Combo: the counter bounces harder at higher tiers; a new tier shows a banner, ring and coloured flash (no extra shake).
* Interface: screens and menu items ease in, game over counts the score up, skin equip and achievement toasts pop, special pieces pulse in the tray.
* Everything respects Effects (Low/Normal/High) and reduced motion; nothing blocks input.
