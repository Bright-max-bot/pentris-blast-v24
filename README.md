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
* Scores from older versions stay as they are; the point values are close to v2.4 (same n squared curve) so old high scores remain comparable.
* Android hides its own "exit full screen" notice only in the browser, not from web code.
