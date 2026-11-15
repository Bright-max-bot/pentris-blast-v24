
'use strict';

/**
 * PENTRIS BLAST - METERED TURN BACKEND
 * Vercel serverless endpoint: POST /api/turn
 *
 * Required environment variables:
 * METERED_DOMAIN
 * METERED_SECRET_KEY
 *
 * The Metered Secret Key never reaches the browser.
 */

const LIFETIME_S = 48 * 60 * 60;
const ROTATE_AFTER_MS = 24 * 60 * 60 * 1000;
const SETTLE_MS = 2 * 60 * 1000;
const MIN_SERVE_S = 60 * 60;
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX = 12;
const UPSTREAM_TIMEOUT_MS = 10000;

const state = {
  current: null,
  next: null,
  pending: null,
  hits: new Map()
};

function config() {
  const domain = String(process.env.METERED_DOMAIN || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '')
    .toLowerCase();

  const secretKey = String(
    process.env.METERED_SECRET_KEY || ''
  ).trim();

  if (
    !/^[a-z0-9-]+\.metered\.live$/.test(domain) ||
    !secretKey
  ) {
    return null;
  }

  return { domain, secretKey };
}

function safeMessage(value, cfg) {
  let s = String(value || '').slice(0, 240);

  if (cfg && cfg.secretKey) {
    s = s.split(cfg.secretKey).join('[redacted]');
  }

  return s.replace(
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
    const e = new Error('Could not connect to Metered.');
    e.kind = 'network';
    e.stage = stage;
    throw e;
  }

  let data;

  try {
    data = await response.json();
  } catch (_) {
    data = null;
  }

  if (!response.ok) {
    const detail = safeMessage(
      data && (data.message || data.error),
      cfg
    );

    console.error('Metered API failure', {
      stage,
      status: response.status,
      detail
    });

    const e = new Error(
      detail || ('Metered returned HTTP ' + response.status)
    );

    e.kind = response.status === 429
      ? 'limited'
      : 'upstream';

    e.status = response.status;
    e.stage = stage;

    throw e;
  }

  return data;
}

async function mint(cfg) {
  // STEP 1: Create temporary TURN credentials.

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
    !created.username ||
    typeof created.password !== 'string' ||
    !created.password ||
    typeof created.apiKey !== 'string' ||
    !created.apiKey
  ) {
    console.error(
      'Metered create-credential response missing required fields.'
    );

    const e = new Error(
      'Metered did not return a complete TURN credential.'
    );

    e.kind = 'invalid-response';
    throw e;
  }

  // STEP 2: Retrieve the ICE server list.

  const getURL =
    'https://' + cfg.domain +
    '/api/v1/turn/credentials?apiKey=' +
    encodeURIComponent(created.apiKey);

  const iceServers = await requestJSON(
    getURL,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json'
      }
    },
    cfg,
    'get-ice-servers'
  );

  if (
    !Array.isArray(iceServers) ||
    !iceServers.some(server =>
      server &&
      server.urls &&
      (
        Array.isArray(server.urls)
          ? server.urls.some(url => /^turns?:/i.test(url))
          : /^turns?:/i.test(server.urls)
      )
    )
  ) {
    console.error(
      'Metered Get Credential response did not contain TURN ICE servers.'
    );

    const e = new Error(
      'Metered returned an invalid ICE server list.'
    );

    e.kind = 'invalid-response';
    throw e;
  }

  const secs =
    Number.isFinite(+created.expiryInSeconds) &&
    +created.expiryInSeconds > 0
      ? Math.min(+created.expiryInSeconds, LIFETIME_S)
      : LIFETIME_S;

  const born = Date.now();

  return {
    iceServers,
    born,
    expires: born + secs * 1000
  };
}

async function credentialFor(cfg, now) {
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
    if (now - state.current.born < SETTLE_MS) {
      const e = new Error(
        'A new TURN credential is propagating. Try Check again in about 2 minutes.'
      );

      e.kind = 'warming';
      throw e;
    }

    if (
      now - state.current.born >= ROTATE_AFTER_MS &&
      !state.next &&
      !state.pending
    ) {
      state.pending = mint(cfg)
        .then(credential => {
          state.next = credential;
        })
        .catch(err => {
          console.error(
            'Metered credential rotation failed:',
            err.stage || err.kind || 'unknown'
          );
        })
        .finally(() => {
          state.pending = null;
        });
    }

    return state.current;
  }

  if (!state.pending) {
    state.pending = mint(cfg)
      .then(credential => {
        state.current = credential;
        state.next = null;
      })
      .finally(() => {
        state.pending = null;
      });
  }

  await state.pending;

  if (!usable(state.current)) {
    const e = new Error(
      'Metered credential was not available after creation.'
    );

    e.kind = 'invalid-response';
    throw e;
  }

  const age = Date.now() - state.current.born;

  if (age < SETTLE_MS) {
    const e = new Error(
      'TURN credential created successfully, but Metered needs up to 2 minutes to propagate it. Try Check again shortly.'
    );

    e.kind = 'warming';
    throw e;
  }

  return state.current;
}

function limited(ip, now) {
  const arr = (
    state.hits.get(ip) || []
  ).filter(t => now - t < RATE_WINDOW_MS);

  if (arr.length >= RATE_MAX) {
    state.hits.set(ip, arr);

    return Math.ceil(
      (RATE_WINDOW_MS - (now - arr[0])) / 1000
    );
  }

  arr.push(now);
  state.hits.set(ip, arr);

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

function send(res, status, body, headers) {
  if (headers) {
    for (const key of Object.keys(headers)) {
      res.setHeader(key, headers[key]);
    }
  }

  res.statusCode = status;

  res.setHeader(
    'Content-Type',
    'application/json; charset=utf-8'
  );

  res.end(JSON.stringify(body));
}

async function handler(req, res) {
  res.setHeader(
    'Cache-Control',
    'no-store, no-cache, must-revalidate'
  );

  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Vary', 'Origin');

  if (req.method !== 'POST') {
    return send(
      res,
      405,
      { error: 'Use POST.' },
      { Allow: 'POST' }
    );
  }

  // Same-origin protection.

  const host = String(
    req.headers.host || ''
  ).toLowerCase();

  const origin = String(
    req.headers.origin || ''
  );

  if (origin) {
    let originHost = '';

    try {
      originHost = new URL(origin).host.toLowerCase();
    } catch (_) {
      return send(res, 403, {
        error: 'Invalid origin.'
      });
    }

    if (originHost !== host) {
      return send(res, 403, {
        error: 'Origin not allowed.'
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

  const cfg = config();

  if (!cfg) {
    return send(res, 503, {
      error:
        'TURN backend is not configured. Check METERED_DOMAIN and METERED_SECRET_KEY in Vercel.'
    });
  }

  const now = Date.now();

  const ip =
    String(req.headers['x-forwarded-for'] || '')
      .split(',')[0]
      .trim() ||
    (req.socket && req.socket.remoteAddress) ||
    'unknown';

  const retry = limited(ip, now);

  if (retry) {
    return send(
      res,
      429,
      { error: 'Too many requests. Try again shortly.' },
      { 'Retry-After': String(retry) }
    );
  }

  try {
    const credential = await credentialFor(cfg, now);

    const expiryInSeconds = Math.max(
      0,
      Math.floor(
        (credential.expires - Date.now()) / 1000
      )
    );

    return send(res, 200, {
      iceServers: credential.iceServers,
      expiryInSeconds
    });

  } catch (err) {
    if (err && err.kind === 'warming') {
      return send(
        res,
        503,
        {
          error: err.message,
          retryAfter: 120
        },
        { 'Retry-After': '120' }
      );
    }

    if (err && err.kind === 'limited') {
      return send(
        res,
        503,
        {
          error:
            'Metered is rate-limiting credential requests. Try again later.'
        },
        { 'Retry-After': '30' }
      );
    }

    if (err && err.kind === 'network') {
      return send(res, 502, {
        error:
          'Could not reach Metered. Check the domain and try again.',
        stage: err.stage
      });
    }

    const detail = safeMessage(
      err && err.message,
      cfg
    );

    const stage = err && err.stage
      ? err.stage
      : 'credential-validation';

    console.error('TURN setup failed:', {
      stage,
      kind: err && err.kind,
      status: err && err.status,
      detail
    });

    return send(res, 502, {
      error: 'Metered TURN setup failed.',
      stage,
      detail: detail || 'Unknown provider error.'
    });
  }
}

module.exports = handler;
module.exports._state = state;
