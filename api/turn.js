
'use strict';

/**
 * PENTRIS BLAST - METERED TURN RELAY
 * Vercel endpoint: POST /api/turn
 *
 * Uses an existing Metered dashboard credential.
 * No credential-generation API calls.
 *
 * Required Vercel environment variables:
 * METERED_TURN_USERNAME
 * METERED_TURN_PASSWORD
 */

function send(res, status, data, extra = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  for (const [key, value] of Object.entries(extra)) {
    res.setHeader(key, value);
  }

  res.end(JSON.stringify(data));
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return send(res, 405, {
      error: 'Method not allowed. Use POST.'
    }, { Allow: 'POST' });
  }

  // Same-origin protection.
  const host = String(req.headers.host || '').toLowerCase();
  const origin = String(req.headers.origin || '');

  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();

      if (originHost !== host) {
        return send(res, 403, {
          error: 'Origin not allowed.'
        });
      }
    } catch (_) {
      return send(res, 403, {
        error: 'Invalid origin.'
      });
    }
  }

  const contentType = String(
    req.headers['content-type'] || ''
  );

  if (!/^application\/json\b/i.test(contentType)) {
    return send(res, 415, {
      error: 'Content-Type must be application/json.'
    });
  }

  const username = String(
    process.env.METERED_TURN_USERNAME || ''
  ).trim();

  const password = String(
    process.env.METERED_TURN_PASSWORD || ''
  ).trim();

  if (!username || !password) {
    return send(res, 503, {
      error: 'TURN credentials are missing from Vercel environment variables.'
    });
  }

  const iceServers = [
    {
      urls: 'stun:stun.relay.metered.ca:80'
    },
    {
      urls: 'turn:global.relay.metered.ca:80',
      username,
      credential: password
    },
    {
      urls: 'turn:global.relay.metered.ca:80?transport=tcp',
      username,
      credential: password
    },
    {
      urls: 'turn:global.relay.metered.ca:443',
      username,
      credential: password
    },
    {
      urls: 'turns:global.relay.metered.ca:443?transport=tcp',
      username,
      credential: password
    }
  ];

  return send(res, 200, {
    iceServers,
    expiryInSeconds: 86400,
    provider: 'Metered',
    relayReady: true
  });
};
