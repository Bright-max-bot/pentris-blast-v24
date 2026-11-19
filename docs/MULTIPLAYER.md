# Multiplayer architecture

Two players, peer to peer. There is no game server.

1. **Pairing**: the host builds a WebRTC offer, publishes it to an ntfy-style relay topic derived from a random 6-digit code (shown as `123 456`); the guest enters the code, fetches the offer, publishes an answer; the host applies it. The relay only carries the signalling blobs (default `https://ntfy.sh`, see `SIGNAL` in 26-matchmaking). The code expires (`SIGNAL.expiry`).
2. **ICE**: Google STUN plus TURN. The browser calls `POST /api/turn`; the function mints Metered credentials with the **server-side** `METERED_SECRET_KEY` and returns only ICE servers. Credentials are cached in sessionStorage (`pb_metered_ice_v2`) until near expiry. The endpoint enforces POST, same-origin, JSON content type, 20 requests/minute/IP, a 10 s upstream timeout, and redacts secrets from errors. If automatic minting fails, optional manual credentials (`METERED_TURN_USERNAME/PASSWORD`) are used. "Relay only" can be forced in Settings.
3. **Data channel**: JSON messages. Gameplay events carry `q` (sequence) and `a` (ack). Receiver ignores duplicates (`q <= rx`), buffers gaps (max 200) and sends `nk` to request resend; unacked events stay in an outbox and are resent after reconnect; on outbox overflow a snapshot (`sn`) resyncs. Ping/pong `pi`/`po` measure quality; `bye` ends cleanly; ICE restart handles brief network loss ("reconnecting" state).
4. **Messages seen**: `hi, o, a, go, ack, nk, rq, pi, po, bye, b, p, pb, pr, pu, ov, rm, sn` (see `docs/generated/AUDIT.md`). v2.8.5 adds the optional `sxv: 3` marker for 3-bit special-cell encoding; receivers still accept legacy unversioned 2-bit `sx` entries for Standard Bomb and Lightning. Special metadata uses `sx` (not `q`, the sequence).
5. **Fair pieces**: both sides use the same seeded generator, so both get the same pieces and specials.

## Security limits (honest)
- Scoring is **client-side and peer-reported**. There is no authoritative server; a modified client can send any score. Do not use versus scores for prizes or ranking.
- Messages are shape-checked (JSON, object, string type, integer sequence), but the opponent is trusted for values such as score.
- Signalling relay topics are guessable by brute force of 6 digits during their short lifetime; a stranger who guesses a live code could join. Treat codes as private, short-lived invitations.
- The TURN endpoint protects the secret key, but any visitor of your site can obtain relay credentials (rate-limited); this is inherent to browser TURN.
- `PB.dev` is available in production (it is refused during versus); it cannot affect the opponent but is not a security boundary.


## Special block variant encoding (v2.8.5)
Special-cell metadata in `sx` uses a versioned 3-bit cell encoding (`sxv: 3`) so the board index and special kind can represent Standard Bomb (1), Lightning (2), Cross Bomb (3), and Mega Bomb (4). Receivers continue to decode legacy unversioned 2-bit entries for Standard Bomb and Lightning. The same deterministic special-plan rules are used to reconstruct the opponent shadow board.
