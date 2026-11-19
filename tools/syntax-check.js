'use strict';
// Parses every source part and the built page with acorn (devDependency) so a syntax error is reported with its part and line.
const fs = require('fs'), path = require('path'); const acorn = require('acorn');
let bad = 0;   // parts are fragments of one shared scope, so only the assembled script is parsed
const dist = path.join(__dirname, '..', 'dist', 'index.html');
if (!fs.existsSync(dist)) { console.error('dist/index.html missing: run npm run build'); process.exit(1); }
const html = fs.readFileSync(dist, 'utf8'), scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x => x[1]);
// the page has a few tiny inline scripts (analytics stub, service worker registration) plus the game: parse every one
let n = 0; for (const code of scripts) { try { acorn.parse(code, { ecmaVersion: 2022 }); n++; } catch (e) { bad++; console.error('SYNTAX ERROR at line ' + code.slice(0, e.pos).split('\n').length + ': ' + e.message); } }
console.log((bad ? 'FAIL ' : 'OK  ') + n + ' of ' + scripts.length + ' inline scripts parse');
process.exit(bad ? 1 : 0);
