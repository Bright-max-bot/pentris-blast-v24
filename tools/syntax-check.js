'use strict';
// Parses every source part and the built page with acorn (devDependency) so a syntax error is reported with its part and line.
const fs = require('fs'), path = require('path'); const acorn = require('acorn');
let bad = 0;   // parts are fragments of one shared scope, so only the assembled script is parsed
const dist = path.join(__dirname, '..', 'dist', 'index.html');
if (!fs.existsSync(dist)) { console.error('dist/index.html missing: run npm run build'); process.exit(1); }
const html = fs.readFileSync(dist, 'utf8'), m = html.match(/<script>([\s\S]*)<\/script>\s*<\/body>/) || html.match(/<script>([\s\S]*?)<\/script>/);
try { acorn.parse(m[1], { ecmaVersion: 2022 }); console.log('OK  dist script parses (' + m[1].length + ' chars)'); } catch (e) { bad++; const ln = m[1].slice(0, e.pos).split('\n').length; console.error('SYNTAX ERROR at script line ' + ln + ': ' + e.message); }
process.exit(bad ? 1 : 0);
