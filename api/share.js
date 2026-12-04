'use strict';
/* GET /api/share?s=<score>&n=<name>
 * A share page for a Pentris Blast score. Messaging apps (Messenger, WhatsApp, Telegram, Viber, ...) read the preview tags in this page
 * and show the badge banner with the score as a link card. People who tap the link are sent on to the game with ?beat=<score>, which
 * shows the score to beat. Nothing is stored and there are no secrets here. Only whole scores 1 to 10,000,000 are accepted; anything
 * else goes back to the home page. Name is optional, letters/digits/spaces only, at most 14 characters, and always escaped. */
const ORIGIN = 'https://pentris-blast-x.vercel.app';
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n).toLocaleString('en-US');
function parse(url) {
  let q; try { q = new URL(url, ORIGIN).searchParams; } catch (e) { q = new URLSearchParams(); }
  const raw = q.get('s') || '';
  const s = /^[0-9]{1,8}$/.test(raw) ? +raw : 0;
  const n = (q.get('n') || '').replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14);
  return { s, n };
}
function page(s, n) {
  const title = 'I scored ' + fmt(s) + ' in Pentris Blast';
  const desc = n ? n + ' is challenging you: can you beat ' + fmt(s) + '?' : 'Can you beat ' + fmt(s) + '? Play free in your browser.';
  const url = ORIGIN + '/api/share?s=' + s + (n ? '&n=' + encodeURIComponent(n) : '');
  const img = ORIGIN + '/share/banner.png';
  return '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + esc(title) + '</title>' +
    '<meta name="description" content="' + esc(desc) + '">' +
    '<meta property="og:type" content="website"><meta property="og:site_name" content="Pentris Blast"><meta property="og:locale" content="en_US">' +
    '<meta property="og:title" content="' + esc(title) + '"><meta property="og:description" content="' + esc(desc) + '">' +
    '<meta property="og:url" content="' + esc(url) + '"><meta property="og:image" content="' + img + '">' +
    '<meta property="og:image:secure_url" content="' + img + '"><meta property="og:image:type" content="image/png">' +
    '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">' +
    '<meta property="og:image:alt" content="Pentris Blast: can you beat my score?">' +
    '<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="' + esc(title) + '">' +
    '<meta name="twitter:description" content="' + esc(desc) + '"><meta name="twitter:image" content="' + img + '">' +
    '<meta name="theme-color" content="#0e1013">' +
    '<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0e1013;color:#e8ebf0;font:600 16px system-ui,sans-serif;text-align:center;padding:20px}' +
    'main{max-width:560px;width:100%}img{width:100%;height:auto;border-radius:16px;display:block;box-shadow:0 14px 34px #0008}' +
    'h1{font:800 26px system-ui,sans-serif;margin:18px 0 6px}p{color:#9aa3b2;margin:0 0 18px}' +
    'a.btn{display:inline-block;background:linear-gradient(#ffc93c,#f59a1c);color:#1a1405;text-decoration:none;font:800 18px system-ui,sans-serif;padding:14px 26px;border-radius:16px;box-shadow:0 5px 0 #b8670d}</style>' +
    '</head><body><main>' +
    '<img src="/share/banner.png" width="1200" height="630" alt="Pentris Blast">' +
    '<h1>' + esc(title) + '</h1><p>' + esc(desc) + '</p>' +
    '<a class="btn" href="/?beat=' + s + '">Beat this score</a>' +
    '</main><script>setTimeout(function(){location.replace("/?beat=' + s + '")},1500)</script></body></html>';
}
module.exports = function share(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.statusCode = 405; res.setHeader('Allow', 'GET, HEAD'); res.end(); return; }
  const { s, n } = parse(req.url || '/');
  if (!(s >= 1 && s <= 10000000)) { res.statusCode = 302; res.setHeader('Location', '/'); res.end(); return; }
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self' https:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'");
  res.end(req.method === 'HEAD' ? undefined : page(s, n));
};
module.exports.parse = parse;
module.exports.page = page;
