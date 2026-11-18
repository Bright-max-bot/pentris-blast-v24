// Minimal stand-in for ntfy.sh: POST /<topic> stores a message, GET /<topic>/sse replays recent ones then streams new ones.
const http = require('http'); const topics = new Map(); let n = 0;
const T = t => topics.get(t) || (topics.set(t, { msgs: [], clients: new Set() }), topics.get(t));
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'); const parts = u.pathname.split('/').filter(Boolean); const topic = parts[0];
  res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  if (req.method === 'POST') { let b = ''; req.on('data', d => b += d); req.on('end', () => {
    const m = { id: 'm' + (++n), time: Math.floor(Date.now()/1000), event: 'message', topic, message: b }; const t = T(topic); t.msgs.push(m);
    t.clients.forEach(c => c.write('data: ' + JSON.stringify(m) + '\n\n')); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(m)); }); return; }
  if (parts[1] === 'sse') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    res.write('event: open\ndata: ' + JSON.stringify({ id: 'o' + (++n), event: 'open', topic }) + '\n\n');
    const t = T(topic); t.msgs.forEach(m => res.write('data: ' + JSON.stringify(m) + '\n\n')); t.clients.add(res);
    const ka = setInterval(() => res.write('event: keepalive\ndata: {"event":"keepalive"}\n\n'), 5000);
    req.on('close', () => { clearInterval(ka); t.clients.delete(res); }); return; }
  res.writeHead(404); res.end();
}).listen(8787, () => console.log('mock up'));
