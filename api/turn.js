'use strict';

/**
 * Vercel serverless endpoint: POST /api/turn
 *
 * Returns temporary Metered TURN credentials as { iceServers, expiryInSeconds }.
 * The Metered Secret Key exists only in this function's environment (METERED_SECRET_KEY)
 * and is never returned to the browser or written to logs.
 *
 * Metered API used (https://www.metered.ca/docs/turn-rest-api/post-create-credential):
 *   POST https://<METERED_DOMAIN>/api/v1/turn/credential?secretKey=<secret>
 *   body { expiryInSeconds, label }  ->  { username, password, expiryInSeconds, label, apiKey }
 *
 * Metered's guidance is followed: credentials are created on the back end ahead of time, reused
 * across calls, live 48 h, and are rotated at half their lifetime with an overlap. A brand-new
 * credential can take up to ~2 minutes to propagate, so a replacement is created early and is
 * only handed out once it is a few minutes old.
 *
 * Environment variables (Vercel -> Settings -> Environment Variables):
 *   METERED_DOMAIN       required, e.g. my-app.metered.live  (domain only)
 *   METERED_SECRET_KEY   required, Metered dashboard -> Developers -> Secret Key
 *   METERED_RELAY_HOST   optional, default global.relay.metered.ca
 */

const LIFETIME_S = 48 * 60 * 60;            // credential lifetime
const ROTATE_AFTER_MS = 24 * 60 * 60 * 1000; // issue a replacement at half the lifetime
const SETTLE_MS = 3 * 60 * 1000;             // a new credential is served only after Metered has propagated it
const MIN_SERVE_S = 60 * 60;                 // never hand out a credential with less than an hour left
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX = 12;                         // requests per IP per window (best effort, per instance)
const UPSTREAM_TIMEOUT_MS = 8000;

const state = { current: null, next: null, pending: null, hits: new Map() };

function relayHost() {
  const h = String(process.env.METERED_RELAY_HOST || 'global.relay.metered.ca').trim().toLowerCase();
  return /^[a-z0-9.-]+\.relay\.metered\.ca$/.test(h) ? h : 'global.relay.metered.ca';
}

function config() {
  const domain = String(process.env.METERED_DOMAIN || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase();
  const secretKey = String(process.env.METERED_SECRET_KEY || '').trim();
  if (!/^[a-z0-9-]+\.metered\.live$/.test(domain) || !secretKey) return null;
  return { domain, secretKey };
}

/** Creates one credential at Metered. Never logs or returns the secret key or the credential apiKey. */
async function mint(cfg) {
  const url = 'https://' + cfg.domain + '/api/v1/turn/credential?secretKey=' + encodeURIComponent(cfg.secretKey);
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ expiryInSeconds: LIFETIME_S, label: 'pentris-blast' }),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)
    });
  } catch (err) {
    const e = new Error('unreachable'); e.kind = 'network'; throw e;
  }
  let body = null;
  try { body = await res.json(); } catch (_) { /* handled below */ }
  const ok = res.ok && body && typeof body.username === 'string' && body.username && typeof body.password === 'string' && body.password &&
             body.username.length < 200 && body.password.length < 400;
  if (!ok) {
    const note = body && body.message ? ' - ' + String(body.message).split(cfg.secretKey).join('***').slice(0, 120) : '';
    console.error('Metered credential request failed: HTTP ' + res.status + note);
    const e = new Error('upstream'); e.kind = res.status === 429 ? 'limited' : 'upstream'; e.status = res.status; throw e;
  }
  const secs = Number.isFinite(+body.expiryInSeconds) && +body.expiryInSeconds > 0 ? Math.min(+body.expiryInSeconds, LIFETIME_S) : LIFETIME_S;
  const born = Date.now();
  return { username: body.username, password: body.password, born, expires: born + secs * 1000 };
}

/** Picks the credential to hand out, creating or rotating as needed. */
async function credentialFor(cfg, now) {
  const cur = state.current;
  const usable = c => c && c.expires - now > MIN_SERVE_S * 1000;
  // pre-create the replacement once the current credential is half way through its life
  if (usable(cur) && now - cur.born > ROTATE_AFTER_MS && !state.next && !state.pending) {
    state.pending = mint(cfg).then(c => { state.next = c; }).catch(() => {}).finally(() => { state.pending = null; });
  }
  if (state.next && now - state.next.born > SETTLE_MS) { state.current = state.next; state.next = null; }
  if (usable(state.current)) return state.current;
  // nothing usable (cold start or expired): create one now and share the in-flight request between callers
  if (!state.pending) state.pending = mint(cfg).then(c => { state.current = c; state.next = null; }).finally(() => { state.pending = null; });
  await state.pending;
  return state.current;
}

function limited(ip, now) {
  const arr = (state.hits.get(ip) || []).filter(t => now - t < RATE_WINDOW_MS);
  if (arr.length >= RATE_MAX) { state.hits.set(ip, arr); return Math.ceil((RATE_WINDOW_MS - (now - arr[0])) / 1000); }
  arr.push(now); state.hits.set(ip, arr);
  if (state.hits.size > 2000) for (const [k, v] of state.hits) if (!v.length || now - v[v.length - 1] > RATE_WINDOW_MS) state.hits.delete(k);
  return 0;
}

function send(res, code, body, extra) {
  if (extra) Object.keys(extra).forEach(k => res.setHeader(k, extra[k]));
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Vary', 'Origin');

  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' }, { Allow: 'POST' });

  // same-origin only: the game page and this function are served from one Vercel deployment
  const host = String(req.headers.host || '').toLowerCase();
  const origin = String(req.headers.origin || '');
  if (origin) {
    let oh = '';
    try { oh = new URL(origin).host.toLowerCase(); } catch (_) { return send(res, 403, { error: 'Invalid origin.' }); }
    if (oh !== host) return send(res, 403, { error: 'Origin not allowed.' });
  }
  const site = String(req.headers['sec-fetch-site'] || '');
  if (site && site !== 'same-origin' && site !== 'none') return send(res, 403, { error: 'Cross-site requests are not allowed.' });
  if (!/^application\/json\b/i.test(String(req.headers['content-type'] || ''))) return send(res, 415, { error: 'Content-Type must be application/json.' });

  const cfg = config();
  if (!cfg) return send(res, 503, { error: 'TURN backend is not configured. Set METERED_DOMAIN and METERED_SECRET_KEY in Vercel and redeploy.' });

  const now = Date.now();
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const ip = fwd || (req.socket && req.socket.remoteAddress) || 'unknown';
  const wait = limited(ip, now);
  if (wait) return send(res, 429, { error: 'Too many requests. Try again shortly.', retryAfter: wait }, { 'Retry-After': String(wait) });

  try {
    const c = await credentialFor(cfg, now);
    const host2 = relayHost();
    const left = Math.max(0, Math.floor((c.expires - Date.now()) / 1000));
    return send(res, 200, {
      iceServers: [
        { urls: ['stun:stun.relay.metered.ca:80'] },
        { urls: ['turn:' + host2 + ':80', 'turn:' + host2 + ':80?transport=tcp', 'turn:' + host2 + ':443', 'turns:' + host2 + ':443?transport=tcp'], username: c.username, credential: c.password }
      ],
      expiryInSeconds: left
    });
  } catch (err) {
    if (err && err.kind === 'limited') return send(res, 503, { error: 'Relay provider is rate limiting. Try again shortly.' }, { 'Retry-After': '30' });
    if (err && err.kind === 'network') return send(res, 502, { error: 'Could not reach the relay provider. Direct peer-to-peer still works when available.' });
    return send(res, 502, { error: 'The relay provider did not issue credentials. Check the Metered domain, secret key and plan.' });
  }
}

module.exports = handler;
module.exports._state = state;   // exposed for tests only
