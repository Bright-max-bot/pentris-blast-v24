
'use strict';

const LIFETIME_S = 172800;
const ROTATE_AFTER_MS = 24 * 60 * 60 * 1000;
const SETTLE_MS = 2 * 60 * 1000;
const MIN_SERVE_S = 60 * 60;
const UPSTREAM_TIMEOUT_MS = 10000;
const RATE_WINDOW_MS = 60000;
const RATE_MAX = 20;
const MAX_RETRIES = 3;
const RETRY_BASE_MS = 400;
const MAX_RATE_ENTRIES = 2000;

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

  const secretKey = String(process.env.METERED_SECRET_KEY || '').trim();
  const username = String(process.env.METERED_TURN_USERNAME || '').trim();
  const password = String(process.env.METERED_TURN_PASSWORD || '').trim();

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

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function requestJSON(url, options, cfg, stage) {
  let lastError;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)
      });

      let data;

      try {
        data = await response.json();
      } catch (_) {
        data = null;
      }

      if (!response.ok) {
        const error = new Error(
          safeDetail(
            data && (data.message || data.error),
            cfg
          ) || 'Metered returned HTTP ' + response.status
        );

        error.kind = response.status === 429
          ? 'limited'
          : 'upstream';

        error.status = response.status;
        error.stage = stage;

        const retryable =
          response.status === 429 ||
          response.status >= 500;

        if (!retryable || attempt === MAX_RETRIES) {
          throw error;
        }

        lastError = error;

        const retryAfter = Number(
          response.headers.get('retry-after')
        );

        const delay = Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(retryAfter * 1000, 5000)
          : RETRY_BASE_MS * Math.pow(2, attempt);

        await sleep(delay);
        continue;
      }

      return data;

    } catch (error) {
      if (error.kind) throw error;

      lastError = new Error('Could not connect to Metered.');
      lastError.kind = 'network';
      lastError.stage = stage;

      if (attempt === MAX_RETRIES) {
        throw lastError;
      }

      await sleep(
        RETRY_BASE_MS * Math.pow(2, attempt)
      );
    }
  }

  throw lastError || new Error('Metered request failed.');
}

function normalizeIceServers(input) {
  if (!Array.isArray(input)) return [];

  const output = [];
  const seen = new Set();

  for (const server of input) {
    if (!server || typeof server !== 'object') continue;

    const urls = Array.isArray(server.urls)
      ? server.urls
      : [server.urls];

    const validUrls = urls.filter(url =>
      typeof url === 'string' &&
      /^(stun|stuns|turn|turns):/i.test(url.trim())
    );

    if (!validUrls.length) continue;

    const normalized = {
      urls: validUrls.length === 1
        ? validUrls[0]
        : validUrls
    };

    const hasTurn = validUrls.some(url =>
      /^turns?:/i.test(url)
    );

    if (hasTurn) {
      if (
        typeof server.username !== 'string' ||
        typeof server.credential !== 'string' ||
        !server.username ||
        !server.credential
      ) {
        continue;
      }

      normalized.username = server.username;
      normalized.credential = server.credential;
    }

    const key = JSON.stringify(normalized);

    if (!seen.has(key)) {
      seen.add(key);
      output.push(normalized);
    }
  }

  return output;
}

/**
 * Creates a temporary Metered credential
 * and obtains its ICE server configuration.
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

  const response = await requestJSON(
    getURL,
    {
      method: 'GET',
      headers: { Accept: 'application/json' }
    },
    cfg,
    'get-ice-servers'
  );

  const servers = normalizeIceServers(response);

  const hasTurn = servers.some(server => {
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
 * Prevents simultaneous credential-generation requests.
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

function promoteNext(now = Date.now()) {
  if (
    state.next &&
    now - state.next.born >= SETTLE_MS
  ) {
    state.current = state.next;
    state.next = null;
  }
}

function isUsable(credential, now = Date.now()) {
  return !!(
    credential &&
    credential.expires - now > MIN_SERVE_S * 1000
  );
}

function formatAutomatic(credential) {
  return {
    iceServers: credential.iceServers,
    expiryInSeconds: Math.max(
      0,
      Math.floor(
        (credential.expires - Date.now()) / 1000
      )
    ),
    provider: 'Metered',
    mode: 'automatic'
  };
}

async function getAutomaticServers(cfg) {
  promoteNext();

  let now = Date.now();

  if (isUsable(state.current, now)) {
    if (
      now - state.current.born >= ROTATE_AFTER_MS &&
      !state.pending &&
      !state.next
    ) {
      startMint(cfg).catch(() => {});
    }

    return formatAutomatic(state.current);
  }

  if (!state.pending && !state.next) {
    startMint(cfg).catch(() => {});
  }

  if (state.pending) {
    await state.pending;
  }

  now = Date.now();
  promoteNext(now);

  if (isUsable(state.current, now)) {
    return formatAutomatic(state.current);
  }

  if (isUsable(state.next, now)) {
    if (now - state.next.born < SETTLE_MS) {
      const error = new Error(
        'New automatic TURN credential is propagating.'
      );

      error.kind = 'warming';
      error.stage = 'propagation';
      throw error;
    }

    state.current = state.next;
    state.next = null;

    return formatAutomatic(state.current);
  }

  throw new Error('No usable automatic TURN credential.');
}

function rateLimit(ip, now) {
  const hits = (state.hits.get(ip) || [])
    .filter(time => now - time < RATE_WINDOW_MS);

  if (hits.length >= RATE_MAX) {
    state.hits.set(ip, hits);

    return Math.max(
      1,
      Math.ceil(
        (RATE_WINDOW_MS - (now - hits[0])) / 1000
      )
    );
  }

  hits.push(now);
  state.hits.set(ip, hits);

  if (state.hits.size > MAX_RATE_ENTRIES) {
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
      const parsed = new URL(origin);

      if (
        !['https:', 'http:'].includes(parsed.protocol) ||
        parsed.host.toLowerCase() !== host
      ) {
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

  const ip =
    String(req.headers['x-forwarded-for'] || '')
      .split(',')[0].trim() ||
    (req.socket && req.socket.remoteAddress) ||
    'unknown';

  const wait = rateLimit(ip, Date.now());

  if (wait) {
    return send(res, 429, {
      error: 'Too many requests. Try again shortly.'
    }, {
      'Retry-After': String(wait)
    });
  }

  let automaticError = null;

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

  if (cfg.fallbackEnabled) {
    return send(res, 200, {
      iceServers: fallbackServers(cfg),
      expiryInSeconds: 86400,
      provider: 'Metered',
      mode: 'manual-fallback',
      relayReady: true,
      fallbackAvailable: true,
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
