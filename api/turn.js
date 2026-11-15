
'use strict';

/**
 * PENTRIS BLAST - METERED TURN BACKEND
 * Vercel serverless endpoint: POST /api/turn
 *
 * PRIMARY:
 * METERED_DOMAIN + METERED_SECRET_KEY
 *
 * FALLBACK:
 * METERED_TURN_USERNAME + METERED_TURN_PASSWORD
 *
 * Secret keys and TURN passwords remain server-side.
 */

const LIFETIME_S = 172800; // 48 hours
const ROTATE_AFTER_MS = 24 * 60 * 60 * 1000;
const SETTLE_MS = 2 * 60 * 1000;
const MIN_SERVE_S = 60 * 60;
const UPSTREAM_TIMEOUT_MS = 10000;
const RATE_WINDOW_MS = 60000;
const RATE_MAX = 20;

const state = {
  current: null,
  next: null,
  pending: null,
  hits: new Map()
};

function getConfig() {
  const domain = String(process.env.METERED_DOMAIN || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '')
    .toLowerCase();

  const secretKey = String(
    process.env.METERED_SECRET_KEY || ''
  ).trim();

  const username = String(
    process.env.METERED_TURN_USERNAME || ''
  ).trim();

  const password = String(
    process.env.METERED_TURN_PASSWORD || ''
  ).trim();

  const validDomain =
    /^[a-z0-9-]+\.metered\.live$/.test(domain);

  return {
    domain: validDomain ? domain : '',
    secretKey,
    username,
    password,
    automaticEnabled: !!(validDomain && secretKey),
    fallbackEnabled: !!(username && password)
  };
}

function fallbackServers(cfg) {
  if (!cfg.fallbackEnabled) return null;

  return [
    { urls: 'stun:stun.relay.metered.ca:80' },
    {
      urls: 'turn:global.relay.metered.ca:80',
      username: cfg.username,
      credential: cfg.password
    },
    {
      urls: 'turn:global.relay.metered.ca:80?transport=tcp',
      username: cfg.username,
      credential: cfg.password
    },
    {
      urls: 'turn:global.relay.metered.ca:443',
      username: cfg.username,
      credential: cfg.password
    },
    {
      urls: 'turns:global.relay.metered.ca:443?transport=tcp',
      username: cfg.username,
      credential: cfg.password
    }
  ];
}

function safeDetail(value, cfg) {
  let result = String(value || '').slice(0, 240);

  for (const secret of [
    cfg.secretKey,
    cfg.password,
    cfg.username
  ]) {
    if (secret) {
      result = result.split(secret).join('[redacted]');
    }
  }

  return result.replace(
    /(apiKey|password|secretKey)["'\s:=]+[^\s,"'}]+/gi,
    '$1=[redacted]'
  );
}

async function requestJSON(url, options, cfg, stage) {
  let response;

  try {
    response = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)
    });
  } catch (_) {
    const error = new Error('Could not connect to Metered.');
    error.kind = 'network';
    error.stage = stage;
    throw error;
  }

  let data;

  try {
    data = await response.json();
  } catch (_) {
    data = null;
  }

  if (!response.ok) {
    const detail = safeDetail(
      data && (data.message || data.error),
      cfg
    );

    const error = new Error(
      detail || 'Metered returned HTTP ' + response.status
    );

    error.kind = response.status === 429
      ? 'limited'
      : 'upstream';

    error.status = response.status;
    error.stage = stage;

    throw error;
  }

  return data;
}

/**
 * Creates a credential and obtains its Metered ICE server array.
 */
async function mint(cfg) {
  const createURL =
    'https://' + cfg.domain +
    '/api/v1/turn/credential?secretKey=' +
    encodeURIComponent(cfg.secretKey);

  const created = await requestJSON(
    createURL,
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        expiryInSeconds: LIFETIME_S,
        label: 'pentris-blast'
      })
    },
    cfg,
    'create-credential'
  );

  if (
    !created ||
    typeof created.username !== 'string' ||
    typeof created.password !== 'string' ||
    typeof created.apiKey !== 'string' ||
    !created.username ||
    !created.password ||
    !created.apiKey
  ) {
    const error = new Error(
      'Metered did not return complete credential information.'
    );
    error.kind = 'invalid-response';
    error.stage = 'create-credential';
    throw error;
  }

  const getURL =
    'https://' + cfg.domain +
    '/api/v1/turn/credentials?apiKey=' +
    encodeURIComponent(created.apiKey);

  const servers = await requestJSON(
    getURL,
    {
      method: 'GET',
      headers: { Accept: 'application/json' }
    },
    cfg,
    'get-ice-servers'
  );

  const hasTurn = Array.isArray(servers) &&
    servers.some(server => {
      if (!server || !server.urls) return false;

      const urls = Array.isArray(server.urls)
        ? server.urls
        : [server.urls];

      return urls.some(url => /^turns?:/i.test(url));
    });

  if (!hasTurn) {
    const error = new Error(
      'Metered did not return usable TURN server URLs.'
    );
    error.kind = 'invalid-response';
    error.stage = 'get-ice-servers';
    throw error;
  }

  const seconds =
    Number.isInteger(+created.expiryInSeconds) &&
    +created.expiryInSeconds > 0
      ? Math.min(+created.expiryInSeconds, LIFETIME_S)
      : LIFETIME_S;

  const now = Date.now();

  return {
    iceServers: servers,
    born: now,
    expires: now + seconds * 1000
  };
}

/**
 * Starts automatic credential creation only once per instance.
 */
function startMint(cfg) {
  if (state.pending) return state.pending;

  state.pending = mint(cfg)
    .then(credential => {
      state.next = credential;
      return credential;
    })
    .finally(() => {
      state.pending = null;
    });

  return state.pending;
}

async function getAutomaticServers(cfg) {
  const now = Date.now();

  if (
    state.next &&
    now - state.next.born >= SETTLE_MS
  ) {
    state.current = state.next;
    state.next = null;
  }

  const usable = credential =>
    credential &&
    credential.expires - now > MIN_SERVE_S * 1000;

  if (usable(state.current)) {
    if (now - state.current.born >= ROTATE_AFTER_MS) {
      if (!state.pending && !state.next) {
        startMint(cfg).catch(() => {});
      }
    }

    return {
      iceServers: state.current.iceServers,
      expiryInSeconds: Math.max(
        0,
        Math.floor(
          (state.current.expires - Date.now()) / 1000
        )
      ),
      provider: 'Metered',
      mode: 'automatic'
    };
  }

  if (!state.pending && !state.next) {
    startMint(cfg).catch(() => {});
  }

  if (state.pending) {
    await state.pending;
  }

  const latest = state.next || state.current;

  if (!latest || !usable(latest)) {
    throw new Error('No usable automatic TURN credential.');
  }

  if (Date.now() - latest.born < SETTLE_MS) {
    const error = new Error(
      'New automatic TURN credential is propagating.'
    );
    error.kind = 'warming';
    error.stage = 'propagation';
    throw error;
  }

  if (latest === state.next) {
    state.current = state.next;
    state.next = null;
  }

  return {
    iceServers: state.current.iceServers,
    expiryInSeconds: Math.max(
      0,
      Math.floor(
        (state.current.expires - Date.now()) / 1000
      )
    ),
    provider: 'Metered',
    mode: 'automatic'
  };
}

function rateLimit(ip, now) {
  const hits = (state.hits.get(ip) || [])
    .filter(time => now - time < RATE_WINDOW_MS);

  if (hits.length >= RATE_MAX) {
    state.hits.set(ip, hits);

    return Math.ceil(
      (RATE_WINDOW_MS - (now - hits[0])) / 1000
    );
  }

  hits.push(now);
  state.hits.set(ip, hits);

  if (state.hits.size > 2000) {
    for (const [key, values] of state.hits) {
      if (
        !values.length ||
        now - values[values.length - 1] > RATE_WINDOW_MS
      ) {
        state.hits.delete(key);
      }
    }
  }

  return 0;
}

function send(res, status, data, headers = {}) {
  res.statusCode = status;

  res.setHeader(
    'Content-Type',
    'application/json; charset=utf-8'
  );

  res.setHeader(
    'Cache-Control',
    'no-store, no-cache, must-revalidate'
  );

  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  for (const [key, value] of Object.entries(headers)) {
    res.setHeader(key, value);
  }

  res.end(JSON.stringify(data));
}

async function handler(req, res) {
  res.setHeader('Vary', 'Origin');

  if (req.method !== 'POST') {
    return send(res, 405, {
      error: 'Use POST.'
    }, { Allow: 'POST' });
  }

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

  const fetchSite = String(
    req.headers['sec-fetch-site'] || ''
  );

  if (
    fetchSite &&
    fetchSite !== 'same-origin' &&
    fetchSite !== 'none'
  ) {
    return send(res, 403, {
      error: 'Cross-site requests are not allowed.'
    });
  }

  if (
    !/^application\/json\b/i.test(
      String(req.headers['content-type'] || '')
    )
  ) {
    return send(res, 415, {
      error: 'Content-Type must be application/json.'
    });
  }

  const cfg = getConfig();

  if (!cfg.automaticEnabled && !cfg.fallbackEnabled) {
    return send(res, 503, {
      error: 'No Metered TURN credentials are configured.',
      required: [
        'METERED_DOMAIN',
        'METERED_SECRET_KEY',
        'METERED_TURN_USERNAME',
        'METERED_TURN_PASSWORD'
      ]
    });
  }

  const now = Date.now();

  const ip =
    String(req.headers['x-forwarded-for'] || '')
      .split(',')[0].trim() ||
    (req.socket && req.socket.remoteAddress) ||
    'unknown';

  const wait = rateLimit(ip, now);

  if (wait) {
    return send(res, 429, {
      error: 'Too many requests. Try again shortly.'
    }, { 'Retry-After': String(wait) });
  }

  let automaticError = null;

  // PRIMARY: Automatically generated Metered credentials.
  if (cfg.automaticEnabled) {
    try {
      const result = await getAutomaticServers(cfg);

      return send(res, 200, {
        ...result,
        relayReady: true,
        fallbackAvailable: cfg.fallbackEnabled
      });

    } catch (error) {
      automaticError = error;

      console.error('Metered automatic TURN failed:', {
        stage: error.stage || 'unknown',
        kind: error.kind || 'unknown',
        status: error.status || null,
        detail: safeDetail(error.message, cfg)
      });
    }
  }

  // FALLBACK: Manually generated dashboard credentials.
  if (cfg.fallbackEnabled) {
    return send(res, 200, {
      iceServers: fallbackServers(cfg),
      expiryInSeconds: 86400,
      provider: 'Metered',
      mode: 'manual-fallback',
      relayReady: true,
      automaticError: automaticError
        ? {
            stage: automaticError.stage || 'unknown',
            kind: automaticError.kind || 'unknown',
            status: automaticError.status || null,
            detail: safeDetail(automaticError.message, cfg)
          }
        : null
    });
  }

  return send(res, 502, {
    error: 'Metered automatic TURN setup failed.',
    stage: automaticError
      ? automaticError.stage || 'unknown'
      : 'unknown',
    kind: automaticError
      ? automaticError.kind || 'unknown'
      : 'unknown',
    status: automaticError
      ? automaticError.status || null
      : null,
    detail: automaticError
      ? safeDetail(automaticError.message, cfg)
      : 'No usable credentials.'
  });
}

module.exports = handler;
module.exports._state = state;
