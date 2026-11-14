PENTRIS BLAST v2.4.0 - VERCEL DEPLOYMENT

FILES
- index.html       Main game (single-file frontend)
- api/turn.js      Secure Metered TURN credential endpoint
- vercel.json      Vercel serverless function settings

VERCEL SETUP
1. Upload/extract this project so index.html, api/turn.js, and vercel.json are at the project root.
2. Open Vercel Dashboard -> your Pentris Blast project -> Settings -> Environment Variables.
3. Add these variables for Production (and Preview too if you test Preview deployments):
   METERED_DOMAIN = your-app-name.metered.live
   METERED_SECRET_KEY = your Metered Dashboard -> Developers -> Secret Key
   Enter the domain only, without https:// or a trailing slash.
4. Save the variables, then redeploy the project. Environment variable changes do not affect an already-built deployment until redeployed.
5. Open the deployed game, open Settings -> Multiplayer network, and check that TURN relay says credentials ready.
6. Test two devices on different networks (for example, one on Wi-Fi and one on mobile data). The connection panel should report Direct P2P or TURN relay according to the selected ICE candidate pair.

SECURITY
- Never put METERED_SECRET_KEY in index.html, frontend JavaScript, GitHub public files, or chat messages.
- The browser calls only /api/turn. The Vercel function calls Metered using the server-side secret and returns temporary TURN credentials.
- The returned TURN username/password are temporary and cached in sessionStorage, not in the game's profile save or exported backup.
- The API function includes a small best-effort per-instance rate guard. For a public production deployment, also enable Vercel Firewall/rate limiting on POST /api/turn and monitor Metered usage.

IMPORTANT METERED NOTE
Metered documents that a newly created TURN credential can take up to two minutes to propagate globally. The game requests credentials when it loads (before matchmaking) to give them time to become usable. If you immediately start a match after a fresh deployment or cleared browser session, direct P2P may work first while relay credentials are still propagating; retry after a short wait if TURN allocation fails.

SAVE / RECOVERY
- Existing IndexedDB + localStorage progress storage is retained and migrated to schema 3.
- Solo game board, numbers, tray, next pieces, score, combo, challenge counters and power-up counts are autosaved after moves and restored after a reload.
- A live multiplayer connection cannot be resumed after a full browser restart because WebRTC peer connections are not persistent. Multiplayer boards remain independent while the live connection exists.
- IndexedDB remains device/browser-specific; this is not cloud sync.

VALIDATION PERFORMED
- Frontend JavaScript syntax checked with Node.js.
- Vercel function JavaScript syntax checked with Node.js.
- Live Metered/Vercel credentials and cross-country network behavior still require deployment testing using your own Vercel environment variables.
