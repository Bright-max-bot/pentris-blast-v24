# Pentris Blast v2.8.1

Pentris Blast is a classic block puzzle game featuring offline gameplay, online multiplayer, special blocks, player profiles, achievements, unlockable skins, and visual effects.

**Developer:** Kian of PixelStudio

## Project files

The current deployment structure:

```text
Pentris-Blast/
│
├── index.html          Main game application
├── api/
│   └── turn.js         Vercel endpoint for temporary TURN credentials
├── vercel.json         Vercel function configuration and security headers
├── .env.example        Environment variable names only
├── .gitignore
└── README.md
```

Keep any additional assets, stylesheets, scripts, and folders used by your actual project. Do not remove files required by the game.

## 1. Environment variables

Configure these in:

**Vercel → Project → Settings → Environment Variables**

| Variable | Required | Description |
|---|---|---|
| `METERED_DOMAIN` | Yes | Your Metered domain, without `https://` or a trailing slash |
| `METERED_SECRET_KEY` | Yes | Your private Metered API secret key |
| `METERED_RELAY_HOST` | No | Defaults to `global.relay.metered.ca`; use `standard.relay.metered.ca` if required by your plan |

Example format for the domain:

```env
METERED_DOMAIN=your-domain.metered.live
```

**Security rules:**

- Never place your actual Metered secret key in `index.html`.
- Never expose the secret key in client-side JavaScript.
- Never include the actual key in GitHub commits, screenshots, documentation, or public repositories.
- Never share your `.env` file.
- Keep `.env.example` limited to variable names and safe placeholder values.
- The actual secret key must remain exclusively in Vercel's server-side environment variables.

Add the variables to Production and Preview if you use preview deployments.

After changing environment variables, redeploy the application so the new configuration takes effect.

## 2. Uploading the project to GitHub

1. Create a repository on GitHub. A private repository is recommended for development.
2. Upload the complete project, including the `api` folder.
3. Make sure `api/turn.js` retains its exact location.
4. Include `.env.example`, `.gitignore`, and `README.md`.
5. Never upload your real `.env` file or private credentials.

Alternatively, use the VS Code terminal from your project directory:

```bash
git init
git add .
git commit -m "Pentris Blast v2.8.1"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
git push -u origin main
```

Replace the repository URL with your own GitHub repository.

For subsequent updates:

```bash
git add .
git commit -m "Describe your update"
git push
```

## 3. Deploying with Vercel

### Existing Vercel project

If your GitHub repository is already connected to Vercel:

- Push changes to the connected branch.
- Vercel automatically starts a deployment.
- After changing environment variables, manually redeploy the latest deployment if necessary.

### Creating a new Vercel project

1. Open Vercel.
2. Select **Add New → Project**.
3. Import your GitHub repository.
4. Select **Other** as the framework preset.
5. Leave the build command empty if the project does not require one.
6. Configure the output directory according to the actual project structure. For a static project at the repository root, leave it empty if Vercel's default is appropriate.
7. Add the required environment variables.
8. Deploy.

Do not expose environment variable values in your frontend or deployment logs.

## 4. Testing multiplayer connectivity

After deployment:

1. Open Pentris Blast.
2. Navigate to **Settings → Multiplayer Network**.
3. Check the TURN credential status.
4. The status should report `Credentials ready` when credentials have been retrieved successfully.
5. Press **Check** to test relay connectivity.

A newly generated Metered credential may require up to two minutes to become usable. If the initial relay test fails, wait and try again.

For a publicly accessible game, consider enabling Vercel Firewall rate limiting for:

```text
POST /api/turn
```

Monitor your Metered usage and Vercel function activity.

The API includes best-effort rate limiting of 12 requests per minute per IP per serverless instance and reuses cached credentials rather than generating new credentials for every player.

## 5. How `/api/turn` works

The endpoint provides temporary TURN credentials for online multiplayer.

**Endpoint:**

```text
POST /api/turn
```

Behavior:

- Accepts POST requests only.
- GET requests return HTTP 405.
- Applies same-origin request checks.
- Uses the server-side Metered API secret.
- Requests temporary TURN credentials from Metered.
- Keeps credentials in server-side memory for reuse.
- Uses a 48-hour credential lifetime.
- Creates a replacement around the 24-hour point.
- Delays distributing a newly created credential for approximately three minutes to account for Metered propagation.
- Returns the ICE server configuration required by the browser.

The response contains the ICE server information, including the temporary TURN username and credential where applicable.

**Important:** The Metered secret key is never supposed to be returned to the browser.

The endpoint must remain in:

```text
api/turn.js
```

## 6. Special Blocks — v2.8.1

Pentris Blast features two rare special blocks that can appear as individual cells within normal pieces.

They activate when a line containing the special block is successfully cleared.

### Bomb Block

<badge color="warning">Rare special block</badge>

- Approximate appearance rate: 0.5% of pieces.
- Destroys the surrounding 3 × 3 area.
- Respects board boundaries.
- Awards an additional 500 points.

### Lightning Block

<badge color="info">Rare special block</badge>

- Approximate appearance rate: 2% of pieces.
- Destroys its entire row and column.
- Awards an additional 1,000 points.
- Features a staged visual sequence:
  - Activation.
  - Screen darkening and zoom.
  - Electrical charging and arcs.
  - Lightning strike.
  - Block destruction.
  - Recovery.
  - "LIGHTNING STRIKE!" announcement.

### Special Block Rules

- Maximum of one special block per dealt set.
- Special blocks cannot appear in consecutive sets.
- Maximum of six special blocks per game.
- Appearance rates and scoring values are configured in the `SPECIAL` configuration object.
- A special block destroyed by another special block does not trigger a chain reaction.
- Player power-up bomb and rescue actions destroy special blocks without activating them.
- Undo and saved-game restoration preserve special-block information.

### Multiplayer Synchronization

- Both players receive matching special-block distributions through the seeded dealer.
- Placement events carry the special-block information using a compact `sx` value.
- The opponent's shadow board reproduces the same special-block rules.
- Multiplayer snapshots include pending special-block information.
- Animation data is not transmitted through multiplayer networking.
- Special-block animations must not interfere with the opponent's gameplay.

### Visual Effects and Accessibility

Special-block effects respect:

- Low, Normal, and High Effects settings.
- Reduced-motion preferences.
- Existing sound volume settings.
- Global mute settings.

## 7. Scoring System

The scoring system introduced in v2.7.7 uses the following values:

| Action | Points |
|---|---:|
| Single-line clear | 100 |
| Double-line clear | 300 |
| Triple-line clear | 500 |
| Four-line clear | 800 |
| Perfect Clear | +1,000 |
| Bomb Block bonus | +500 |
| Lightning Block bonus | +1,000 |

Normal block placement awards 10 points per block.

Older saved high scores are preserved. Because the scoring system changed, previous scores may be considerably smaller than scores earned under the newer system.

## 8. Developer Console

The developer console provides local testing commands, if available in the current build.

Open the browser developer console and enter:

```javascript
PB.dev.help()
```

Available commands in the documented developer interface:

```javascript
unlockAchievement(id)
unlockAllAchievements()
resetAchievement(id)
listAchievements()

unlockSkin(id)
unlockAllSkins()
lockSkin(id)
listSkins()

getGameState()
getPlayerStats()
```

These commands modify the current device's local save data and are refused during a versus match.

**Security notice:** These are client-side development tools, not server-side authorization. Anyone with access to their own browser console may be able to modify local game data. Never trust client-side scores, achievements, unlocks, or other player data as authoritative server information.

Only include commands that are actually implemented in the deployed build.

## 9. Known Limitations

The following limitations should be considered when testing and maintaining the game:

- Live Metered, Vercel deployment, mobile-data, and international multiplayer tests must be performed in real environments. Do not assume they passed just because the local game works.
- TURN credentials are cached per serverless instance. Different instances may create separate credentials.
- A live multiplayer match cannot survive closing the browser because WebRTC connections are not persistent.
- Solo game progress and saved data depend on the existing local save implementation.
- The reconnect grace period is 60 seconds.
- The multiplayer silence detection interval is 12 seconds.
- Android browser fullscreen exit notifications are controlled by the browser and cannot be removed through ordinary webpage code.
- Multiplayer performance and connection reliability depend on the players' networks, browser support, and available relay connectivity.

## 10. Security and Maintenance

Before publishing an update:

- Check that no secret keys are included in the repository.
- Verify that `.gitignore` excludes sensitive environment files.
- Keep the Metered secret exclusively in Vercel.
- Check that `/api/turn` is working.
- Verify that existing Vercel security headers remain intact.
- Test offline gameplay separately from online multiplayer.
- Confirm that saved player data remains compatible.
- Test on both desktop and Android devices.
- Keep a backup of the previous working release.

Never publish private credentials, passwords, API secrets, or authentication tokens in source code, screenshots, or documentation.

---

**Pentris Blast v2.8.1**

Developed by **Kian of PixelStudio**.
