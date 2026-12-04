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
/* Runs on the share page. Shares this page's own link (so the friend's friend gets the same card), copies it, and says what happened. */
const SHARE_SCRIPT = "(function(){var m=document.getElementById('msg');function say(t,bad){m.textContent=t;m.style.color=bad?'#ff6b6b':'#3fb59a'}" +
  "function copy(t){if(navigator.clipboard&&navigator.clipboard.writeText){return navigator.clipboard.writeText(t)}return Promise.reject(new Error('no clipboard'))}" +
  "var url=location.href.split('#')[0],text=document.querySelector('meta[name=\"description\"]').content;" +
  "document.getElementById('copyLink').onclick=function(){copy(url).then(function(){say('Link copied. Paste it into a chat.')}).catch(function(){say('Copy blocked here. Your link: '+url,true)})};" +
  "document.getElementById('shareLink').onclick=function(){if(!navigator.share){copy(url).then(function(){say('Link copied. Paste it into a chat.')}).catch(function(){say('Could not share here. Your link: '+url,true)});return}" +
  "navigator.share({title:document.title,text:text,url:url}).then(function(){say('Shared. Thank you!')}).catch(function(e){if(e&&e.name==='AbortError'){say('')}else{copy(url).then(function(){say('Link copied. Paste it into a chat.')}).catch(function(){say('Could not share here. Your link: '+url,true)})}})}})();";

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
    '.row{margin:0 0 12px}.two{display:grid;grid-template-columns:1fr 1fr;gap:10px}.ghost{font:700 15px system-ui,sans-serif;color:#e8ebf0;background:#1b2030;border:1px solid #2c3349;border-radius:14px;padding:12px 10px;cursor:pointer}.msg{min-height:20px;font-size:14px;color:#3fb59a;margin:6px 0}.small{font-size:13px;color:#9aa3b2}.small a{color:#ffd54a}' +
    'a.btn{display:block;background:linear-gradient(#ffc93c,#f59a1c);color:#1a1405;text-decoration:none;font:800 18px system-ui,sans-serif;padding:14px 26px;border-radius:16px;box-shadow:0 5px 0 #b8670d}</style>' +
    '</head><body><main>' +
    '<img src="/share/banner.png" width="1200" height="630" alt="Pentris Blast">' +
    '<h1>' + esc(title) + '</h1><p>' + esc(desc) + '</p>' +
    '<div class="row"><a class="btn" href="/?beat=' + s + '">Beat this score</a></div>' +
    '<div class="row two"><button class="ghost" id="shareLink" type="button">Share this challenge</button>' +
    '<button class="ghost" id="copyLink" type="button">Copy link</button></div>' +
    '<p class="msg" id="msg" role="status" aria-live="polite"></p>' +
    '<p class="small"><a href="/">Play Pentris Blast</a> &middot; free in your browser</p>' +
    '</main><script>' + SHARE_SCRIPT + '</script></body></html>';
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
