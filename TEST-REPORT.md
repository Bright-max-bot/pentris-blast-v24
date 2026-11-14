# Pentris Blast v2.5.0 - test report

Environment: headless Chromium (Playwright) on Linux, a local stand-in for ntfy.sh, a local TURN server (node-turn),
a local server running the real `api/turn.js` with a mocked Metered upstream. "6x CPU" = Chromium CPU throttling.

## Passed (genuinely run)

| Area | What was run | Result |
|---|---|---|
| api/turn.js | 19 handler checks with a mocked Metered upstream: POST only (GET 405), content-type/origin/cross-site checks, upstream request is POST with the expected body, secret and apiKey never in the response or logs, credential reuse, rotation at half life with settle delay, expiry re-mint, concurrent cold requests share one upstream call, rate limit 429 + Retry-After, upstream 401/429/500/bad JSON/network failure, missing env, invalid domain | all passed |
| TURN client | 19 browser checks: credentials requested by POST, strict validation (javascript: URLs rejected), STUN fallback kept, relay-only policy, session cache reuse after reload, refresh near expiry, API outage and 429 handled without breaking play, client back-off, status text | all passed (one real bug found and fixed: cached-credential path stuck the fetch promise) |
| Route display | Direct P2P verified from getStats on both sides; relay-only through the local TURN shows "TURN Relay" on both sides; wrong credential makes the Check button report failure | passed |
| Relay outage | Relay-only match, TURN server stopped: both sides "Reconnecting", local boards keep playing and accept moves, relay restarted: both reconnect (20-35 s in two runs), boards mirror exactly, outbox empty | passed |
| Network protocol (re-run on v2.5) | idle traffic is pings only; 14 placements = 14 events of about 71 bytes; duplicate + out-of-order delivery safe; loss recovered; +220 ms latency measured "Fair" and local moves unaffected; undo; independent game over; silence -> reconnect; grace expiry -> "Friend left" not defeat; closed tab detected | passed |
| Scoring | 11 pure-function cases (single/double/triple/quad, row+column, combo steps and x4 cap, reset, numbers, board cleared), 8 end-to-end placements through the real game code, determinism | passed |
| Persistence | v2.4-style save migrates; reload restores score/board/tray/combo and dealer state; no game counted or reward on restore; game over counted once across two reloads; best score and statistics kept; difficulty choice kept; versus does not touch solo best | passed |

## Dealer results (bots; 40 games per cell, cap 220 moves; v2.4 = the uploaded build)

Moves survived (average). Novice bot = random legal placement, casual = greedy with 45 % random moves, strong = planner.

| Dealer | novice | casual | strong |
|---|---|---|---|
| v2.4 | 16.0 | 22.1 | 52.5 |
| v2.5 Beginner | 23.3 | 97.0 | 152.6 |
| v2.5 Casual | 25.5 | 61.8 | 137.2 |
| v2.5 Intermediate | 22.3 | 50.0 | 117.6 |
| v2.5 Advanced | 14.3 | 45.9 | 91.4 |
| v2.5 Expert | 15.5 | 23.1 | 59.7 |

Expert is about as hard as the old v2.4; Beginner is several times more forgiving for planning players. A bot that places at random still loses quickly at every level, as it should.

Crowded boards (25 boards at 58-74 % full, 40 deals each, 1000 deals per row):

| Dealer | sets that can be solved | every piece fits right now | min placements | a piece can clear now |
|---|---|---|---|---|
| v2.4 | 94.8 % | 45.7 % | 0.6 | 85 % |
| Beginner | 100 % | 95.9 % | 1.9 | 99 % |
| Casual | 99.6 % | 94.7 % | 1.7 | 98 % |
| Intermediate | 99.9 % | 91.9 % | 1.5 | 97 % |
| Advanced | 99.7 % | 85.9 % | 1.2 | 95 % |
| Expert | 99.4 % | 70.9 % | 0.9 | 93 % |

Variety: 150 fresh-board deals use all 14 shape families and give 146-147 different sets at both Beginner and Expert.
Timing: about 1.4-1.9 ms per deal on desktop; at 6x CPU slowdown crowded boards average 5-10 ms, 95th percentile 13-26 ms, worst seen 61-75 ms (once per tray, never while dragging). The dealer trims its search automatically if deals get slow.

## Not tested (could not be, from here)

* The real Metered service, a deployed Vercel function with real environment variables, real STUN/TURN across the internet.
* Two players on different Wi-Fi networks, Wi-Fi versus mobile data, international play, a real phone, Android Chrome, closing Chrome on a real phone.
* Real ntfy.sh (a local stand-in was used).
* TURN over TCP/TLS (the local TURN server only offers UDP; the Metered TCP/TLS URLs are included but untried).
* Playing by hand: all gameplay results come from bots, not people. Difficulty feel should be checked by you.
