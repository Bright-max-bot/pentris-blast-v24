Pentris Blast v2.8.0

Project files

All project files should be organized like this:

Pentris Blast/
├── index.html
├── api/
│   └── turn.js
├── vercel.json
├── .env.example
└── .gitignore

- "index.html" - The entire game. Everything is inside one HTML file.
- "api/turn.js" - Vercel serverless function that handles Metered TURN credentials.
- "vercel.json" - Vercel function settings and security headers.
- ".env.example" - List of required environment variables. No actual secrets here.
- ".gitignore" - Files Git should ignore.

1. Set up your environment variables

Go to:

Vercel → Your Project → Settings → Environment Variables

Add these variables:

Variable| Required| Example
"METERED_DOMAIN"| Yes| "my-app.metered.live"
"METERED_SECRET_KEY"| Yes| Your Metered Secret Key
"METERED_RELAY_HOST"| No| "global.relay.metered.ca"

A few things to remember:

- "METERED_DOMAIN" should only contain your domain. Don't include "https://" or a trailing slash.
- Get your secret key from Metered Dashboard → Developers → Secret Key.
- If your plan only supports the standard region, use "standard.relay.metered.ca" for "METERED_RELAY_HOST".
- Add the variables to Production. Also add them to Preview if you're testing preview deployments.

Important: After adding or changing environment variables, redeploy your project. They only apply to new deployments.

Your Metered secret key stays on Vercel. It should never appear in "index.html", be sent to players' browsers, or be written to logs.

Never upload your actual ".env" file to GitHub.

2. Upload the project to GitHub

First, create a new repository at "GitHub" (https://github.com). You can make it private if you want.

You have two ways to upload the project.

Option A: Upload through GitHub

1. Open your new repository.
2. Click Add file → Upload files.
3. Upload "index.html", "vercel.json", ".gitignore", ".env.example", "README.md", and the "api" folder.
4. Make sure "api/turn.js" stays inside the "api" folder.
5. Click Commit changes.

Option B: Use the terminal

Open your terminal inside the project folder and run:

git init
git add .
git commit -m "Pentris Blast v2.8.0"
git branch -M main
git remote add origin https://github.com/<you>/<repo>.git
git push -u origin main

Replace "<you>" and "<repo>" with your GitHub username and repository name.

3. Deploy the game on Vercel

If your GitHub repository is already connected to Vercel, pushing changes to "main" will automatically trigger a new deployment.

If you just changed your environment variables:

1. Open Vercel → Deployments.
2. Select your latest deployment.
3. Click Redeploy.

If this is your first deployment:

1. Open Vercel.
2. Click Add New → Project.
3. Import your GitHub repository.
4. Set the Framework Preset to Other.
5. Leave the Build Command empty.
6. Leave the Output Directory empty.
7. Add your two required Metered environment variables.
8. Click Deploy.

Once deployment is complete, open your game.

4. Check if multiplayer networking works

Inside Pentris Blast:

1. Open Settings.
2. Find Multiplayer Network.
3. Check the TURN status.

The TURN row should display:

"Credentials ready"

Press Check to test the relay connection.

It should report either:

- "Relay works" - The relay successfully returned a working address.
- An error message explaining what went wrong.

A newly created Metered credential can take up to two minutes before it becomes usable. If the test fails immediately after deployment, wait a little and try again.

For public deployments: It's also a good idea to enable Vercel Firewall rate limiting for "POST /api/turn" and keep an eye on your Metered usage.

The function also has its own best-effort rate limit of 12 requests per minute per IP per serverless instance. It reuses credentials instead of creating a new one for every player.

5. How the TURN API works

The "/api/turn" endpoint accepts POST requests only. GET requests return "405 Method Not Allowed".

Here's what happens behind the scenes:

1. The endpoint checks that the request comes from the same origin.
2. It contacts Metered using your secret key.
3. Metered creates temporary TURN credentials.
4. The function keeps the credentials in memory for reuse.
5. The browser receives the ICE server configuration.

The Metered request looks like this:

POST https://<METERED_DOMAIN>/api/v1/turn/credential?secretKey=...

It sends:

{
  "expiryInSeconds": "...",
  "label": "..."
}

The function then returns only the required connection information:

{
  "iceServers": [
    "STUN and TURN server configuration"
  ],
  "expiryInSeconds": "..."
}

The credential is cached for a 48-hour lifetime. A replacement is created after 24 hours and is only handed out once it is at least 3 minutes old, following Metered's propagation note.

The secret key itself is never returned to the browser.

6. Current limitations

There are still a few things to keep in mind:

- Real network testing: Metered, a live Vercel deployment, different internet connections, mobile data, and international multiplayer were not testable from the build environment. Check the actual test report before considering these verified.
- Credential caching: Credentials are cached separately for each serverless instance. A new instance may create another credential.
- Live match recovery: A multiplayer match cannot survive closing the browser because WebRTC connections aren't persistent. However, each player's solo game can survive a reload.
- Reconnect settings: The 60-second reconnect grace period and 12-second silence detection are currently fixed values.
- Older high scores: Scores from previous versions are preserved. The scoring formula uses a similar n-squared curve to v2.4, so older high scores remain comparable.
- Fullscreen notice: Android may still show its own exit-fullscreen notification. Web code cannot completely hide that browser-level notice.

---

Pentris Blast v2.8.0

Developed by Kian of PixelStudio.

Thanks for playing and supporting the project!
