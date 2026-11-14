'use strict';

// Vercel serverless endpoint. Keep METERED_SECRET_KEY server-side only.
const TURN_URLS = [
  'turn:global.relay.metered.ca:80',
  'turn:global.relay.metered.ca:80?transport=tcp',
  'turn:global.relay.metered.ca:443',
  'turns:global.relay.metered.ca:443?transport=tcp'
];
const EXPIRY_SECONDS = 4 * 60 * 60;
const recent = new Map(); // best-effort per-instance abuse guard; not a substitute for an edge rate limiter

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Vary', 'Origin');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const host = String(req.headers.host || '').toLowerCase();
  const origin = String(req.headers.origin || '');
  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (originHost !== host) return res.status(403).json({ error: 'Origin not allowed' });
    } catch (_) {
      return res.status(403).json({ error: 'Invalid origin' });
    }
  }

  const domain = String(process.env.METERED_DOMAIN || '').trim().replace(/^https?:\/\//i, '').replace(/\/$/, '');
  const secretKey = String(process.env.METERED_SECRET_KEY || '').trim();
  if (!/^[a-z0-9-]+\.metered\.live$/i.test(domain) || !secretKey) {
    return res.status(503).json({ error: 'TURN backend is not configured. Set METERED_DOMAIN and METERED_SECRET_KEY in Vercel.' });
  }

  const forwarded = String(req.headers['x-forwarded-for'] || '');
  const ip = (forwarded.split(',')[0] || req.socket?.remoteAddress || 'unknown').trim();
  const now = Date.now();
  const prior = recent.get(ip) || 0;
  if (now - prior < 8000) return res.status(429).json({ error: 'Please wait a few seconds before requesting relay credentials again.' });
  recent.set(ip, now);
  if (recent.size > 500) {
    for (const [key, stamp] of recent) if (now - stamp > 60000) recent.delete(key);
  }

  try {
    const endpoint = `https://${domain}/api/v1/turn/credential?secretKey=${encodeURIComponent(secretKey)}`;
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ expiryInSeconds: EXPIRY_SECONDS, label: 'pentris-blast-session' }),
      signal: AbortSignal.timeout(9000)
    });
    const payload = await upstream.json().catch(() => ({}));
    if (!upstream.ok || !payload.username || !payload.password) {
      console.error('Metered credential request failed:', upstream.status, payload.message || payload.error || 'invalid response');
      return res.status(502).json({ error: 'Metered could not issue relay credentials. Check your Metered plan and server settings.' });
    }

    const credential = {
      urls: TURN_URLS,
      username: String(payload.username),
      credential: String(payload.password)
    };
    return res.status(200).json({ iceServers: [credential], expiryInSeconds: EXPIRY_SECONDS });
  } catch (error) {
    console.error('Metered TURN backend error:', error?.message || error);
    return res.status(502).json({ error: 'Could not reach Metered. Direct peer-to-peer will still work when available.' });
  }
};
