// Test harness server: serves the game, a hooked test copy, and the REAL api/turn.js handler with a mocked Metered upstream.
const http = require('http'), fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
// Which build to test: PB_INDEX=original/index.html tests the untouched baseline; the default is the built dist/index.html.
const SRC = path.resolve(ROOT, process.env.PB_INDEX || 'dist/index.html');
const PORT = +(process.env.PB_PORT || 8790);
const ctl = { mode: 'ok', rewrite: true, expiry: null, calls: [], upstream: 0 };
global.fetch = async (url, opt) => {            // mocked Metered
  ctl.upstream++;
  if (ctl.mode === 'upstream500') return { ok: false, status: 500, json: async () => ({ message: 'boom' }) };
  return { ok: true, status: 200, json: async () => ({ username: 'pb', password: 'secret', expiryInSeconds: 172800, label: 'x', apiKey: 'AK' }) };
};
process.env.METERED_DOMAIN = 'demo.metered.live'; process.env.METERED_SECRET_KEY = 'SECRETKEY_TEST';
const handler = require(path.join(ROOT, 'api', 'turn.js'));
// turn.js deliberately withholds a freshly minted credential for 2 minutes (Metered propagation). Pre-seed an already-settled
// credential so tests do not wait; PB_COLD=1 keeps the real cold-start behaviour.
if (!process.env.PB_COLD) handler._state.current = { iceServers: [{ urls: 'stun:stun.relay.metered.ca:80' }, { urls: 'turn:global.relay.metered.ca:80', username: 'pb', credential: 'secret' }], born: Date.now() - 5 * 60 * 1000, expires: Date.now() + 172800 * 1000 };
function hooked() {
  let s = fs.readFileSync(SRC, 'utf8');
  s = s.replace("base: 'https://ntfy.sh'", "base: 'http://127.0.0.1:8787'");
  const hook = fs.readFileSync(__dirname + '/hook.js', 'utf8');
  const i = s.lastIndexOf('})();\n</script>'); if (i < 0) throw new Error('no iife end');
  return s.slice(0, i) + hook + '\n' + s.slice(i);
}
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__ctl') { Object.assign(ctl, JSON.parse(u.searchParams.get('v') || '{}')); res.end(JSON.stringify(ctl)); return; }
  if (u.pathname === '/__calls') { res.end(JSON.stringify(ctl)); return; }
  if (u.pathname === '/api/turn') {
    ctl.calls.push({ method: req.method, ct: req.headers['content-type'] || '', origin: req.headers.origin || '' });
    if (ctl.mode === 'down') { res.statusCode = 503; res.end('<html>down</html>'); return; }
    if (ctl.mode === 'garbage') { res.setHeader('Content-Type', 'application/json'); res.end('{"iceServers":[{"urls":["javascript:alert(1)"],"username":"a","credential":"b"}]}'); return; }
    if (ctl.mode === 'rl') { res.statusCode = 429; res.setHeader('Retry-After', '3'); res.end('{"error":"Too many requests."}'); return; }
    const end = res.end.bind(res);
    res.end = b => {
      if (b && res.statusCode === 200) { const j = JSON.parse(b); if (ctl.rewrite) j.iceServers.forEach(s => { if (s.username) s.urls = ctl.urls || ['turn:127.0.0.1:3478', 'turn:127.0.0.1:3478?transport=tcp']; else s.urls = ['stun:127.0.0.1:3478']; }); if (ctl.expiry) j.expiryInSeconds = ctl.expiry; if (ctl.cred) { j.iceServers.forEach(s => { if (s.username) s.credential = ctl.cred; }); } b = JSON.stringify(j); }
      end(b);
    };
    handler(req, res); return;
  }
  // Tests run with the SANDFALL event OFF unless PB_EVENT_LIVE=1 (the event test routes its own dates).
  if (u.pathname === '/event-config.js' && !process.env.PB_EVENT_LIVE) { res.setHeader('Content-Type', 'text/javascript'); res.end("window.PB_EVENT={id:'sandfall',name:'SANDFALL',start:'2020-01-01T00:00:00Z',end:'2020-02-01T00:00:00Z'};"); return; }
  if (u.pathname === '/api/share') { require(path.join(ROOT, 'api', 'share.js'))(req, res); return; }
  if (u.pathname === '/index.html' || u.pathname === '/') { res.setHeader('Content-Type', 'text/html'); res.end(fs.readFileSync(SRC)); return; }
  if (u.pathname === '/t.html') { res.setHeader('Content-Type', 'text/html'); res.end(hooked()); return; }
  if (u.pathname === '/_vercel/insights/script.js') { res.setHeader('Content-Type', 'text/javascript'); res.end('/* Vercel Analytics only exists on Vercel; empty stand-in for tests */'); return; }
  const rel = decodeURIComponent(u.pathname).replace(/^\/+/, ''), file = path.join(ROOT, 'dist', rel), TYPES = { '.png': 'image/png', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
  if (rel && file.startsWith(path.join(ROOT, 'dist') + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) { res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream'); res.end(fs.readFileSync(file)); return; }
  res.statusCode = 404; res.end('nf');
}).listen(PORT, () => console.log('test server on ' + PORT + ' serving ' + SRC));
