#!/usr/bin/env node
'use strict';
/**
 * Build: src/template.html + src/css/*.css + src/js/*.js  ->  dist/index.html (a single self-contained file).
 * Zero dependencies, deterministic. Parts are concatenated in file-name order into ONE scope (the same single IIFE the
 * game always had), so runtime behaviour is exactly the original's. Lines starting with "//#" or "/*#" are part headers
 * (documentation only) and are removed from the output.
 *   node build.js            build dist/index.html and copy public/ into dist/
 *   node build.js --check    build and fail if dist/index.html is not up to date
 */
const fs = require('fs'), path = require('path');
const ROOT = __dirname, SRC = path.join(ROOT, 'src');
const strip = s => s.split('\n').filter(l => !(l.startsWith('//# ') || l.startsWith('/*# '))).join('\n');
const cat = dir => fs.readdirSync(path.join(SRC, dir)).filter(f => /\.(js|css)$/.test(f)).sort().map(f => strip(fs.readFileSync(path.join(SRC, dir, f), 'utf8'))).join('');
function build() {
  const t = fs.readFileSync(path.join(SRC, 'template.html'), 'utf8');
  if (!t.includes('/*@@CSS@@*/\n') || !t.includes('/*@@JS@@*/\n')) throw new Error('template markers missing');
  return t.replace('/*@@CSS@@*/\n', () => cat('css')).replace('/*@@JS@@*/\n', () => cat('js'));
}
const crypto = require('crypto');
const raw = build(), BUILD_ID = crypto.createHash('sha256').update(raw).digest('hex').slice(0, 12);      // id of the page itself; changes whenever any source changes
const out = raw.replace('@@BUILD@@', BUILD_ID), dest = path.join(ROOT, 'dist', 'index.html');
if (process.argv.includes('--check')) {
  const cur = fs.existsSync(dest) ? fs.readFileSync(dest, 'utf8') : '';
  if (cur !== out) { console.error('dist/index.html is out of date: run node build.js'); process.exit(1); }
  console.log('dist/index.html is up to date'); process.exit(0);
}
fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, out);
// static files (manifest, service worker, icons, .well-known) are copied as they are
const PUB = path.join(ROOT, 'public'); if (fs.existsSync(PUB)) fs.cpSync(PUB, path.join(ROOT, 'dist'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'dist', 'version.json'), JSON.stringify({ v: require('./package.json').version, h: BUILD_ID }) + '\n');   // read by the page's update prompt
console.log('built dist/index.html (' + out.length + ' bytes)');
