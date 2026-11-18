#!/usr/bin/env node
'use strict';
/**
 * Source audit (Stage 1): reads src/, parses the game script with acorn, and writes docs/generated/AUDIT.md and AUDIT.json.
 * It reports, per part: top-level declarations; cross-part dependencies (which parts use identifiers declared elsewhere);
 * DOM ids referenced vs defined; storage keys; network message types; globals exposed on window; inline handlers.
 * Identifier matching ignores shadowing, so dependency counts are an upper bound.
 */
const fs = require('fs'), path = require('path'), acorn = require('acorn');
const ROOT = path.resolve(__dirname, '..'), SRC = path.join(ROOT, 'src');
const strip = s => s.split('\n').filter(l => !(l.startsWith('//# ') || l.startsWith('/*# '))).join('\n');
const parts = fs.readdirSync(path.join(SRC, 'js')).sort().map(f => ({ name: f.replace(/\.js$/, ''), file: 'src/js/' + f, code: strip(fs.readFileSync(path.join(SRC, 'js', f), 'utf8')) }));
const tmpl = fs.readFileSync(path.join(SRC, 'template.html'), 'utf8'), css = fs.readdirSync(path.join(SRC, 'css')).map(f => fs.readFileSync(path.join(SRC, 'css', f), 'utf8')).join('\n');
// One script = IIFE wrapper + parts, so line numbers map to parts.
let script = "'use strict';\n(() => {\n", at = script.split('\n').length - 1; const ranges = [];
parts.forEach(p => { const n = p.code.split('\n').length - 1; ranges.push([at + 1, at + n, p.name]); script += p.code; at += n; });
script += '\n})();\n';
const ast = acorn.parse(script, { ecmaVersion: 'latest', locations: true });
const iife = ast.body.find(n => n.type === 'ExpressionStatement' && n.expression.type === 'CallExpression').expression.callee.body.body;
const partOf = line => (ranges.find(r => line >= r[0] && line <= r[1]) || [0, 0, '?'])[2];
const decl = new Map(), perPart = {}; parts.forEach(p => { perPart[p.name] = { functions: [], vars: [], classes: [] }; });
function names(pat, out) { if (!pat) return; if (pat.type === 'Identifier') out.push(pat.name); else if (pat.type === 'ObjectPattern') pat.properties.forEach(q => names(q.value || q.argument, out)); else if (pat.type === 'ArrayPattern') pat.elements.forEach(e => names(e, out)); else if (pat.type === 'AssignmentPattern') names(pat.left, out); else if (pat.type === 'RestElement') names(pat.argument, out); }
iife.forEach(n => {
  const part = partOf(n.loc.start.line); if (!perPart[part]) return;
  if (n.type === 'FunctionDeclaration') { perPart[part].functions.push(n.id.name); decl.set(n.id.name, part); }
  else if (n.type === 'ClassDeclaration') { perPart[part].classes.push(n.id.name); decl.set(n.id.name, part); }
  else if (n.type === 'VariableDeclaration') n.declarations.forEach(d => { const o = []; names(d.id, o); o.forEach(x => { perPart[part].vars.push(x); decl.set(x, part); }); });
});
// identifier references per part (every top-level statement walked)
const refs = {}; parts.forEach(p => { refs[p.name] = new Map(); });
(function walk(n, parent, key) {
  if (!n || typeof n.type !== 'string') return;
  if (n.type === 'Identifier' && !(parent && ((parent.type === 'MemberExpression' && key === 'property' && !parent.computed) || (parent.type === 'Property' && key === 'key' && !parent.computed && !parent.shorthand)))) {
    const home = decl.get(n.name); const here = partOf(n.loc.start.line);
    if (home && here !== home && refs[here]) refs[here].set(home, (refs[here].get(home) || 0) + 1);
  }
  for (const k in n) { const v = n[k]; if (Array.isArray(v)) v.forEach(c => walk(c, n, k)); else if (v && typeof v.type === 'string') walk(v, n, k); }
})({ type: 'Program', body: iife }, null, '');
const deps = {}; for (const p of parts) deps[p.name] = [...refs[p.name].entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => k + '(' + v + ')');
// DOM ids
const defined = new Set([...tmpl.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
const dyn = new Set(); parts.forEach(p => [...p.code.matchAll(/\bid="([A-Za-z0-9_-]+)"|\.id = '([A-Za-z0-9_-]+)'/g)].forEach(m => dyn.add(m[1] || m[2])));
const used = new Map(); parts.forEach(p => [...p.code.matchAll(/\$\('([A-Za-z0-9_-]+)'\)|getElementById\('([A-Za-z0-9_-]+)'\)/g)].forEach(m => { const id = m[1] || m[2]; if (!used.has(id)) used.set(id, new Set()); used.get(id).add(p.name); }));
const missing = [...used.keys()].filter(i => !defined.has(i) && !dyn.has(i));
// storage keys, IDB, network message types, window globals, inline handlers
const all = parts.map(p => p.code).join('\n');
const storage = [...new Set([...all.matchAll(/(?:localStorage|sessionStorage)\.\w+Item\(\s*([A-Za-z_.'"`-][^,)]*)/g)].map(m => m[1].trim()))];
const storageConsts = [...all.matchAll(/(?:const|let)\s+([A-Z_]*(?:KEY|MIRROR|STORE)[A-Z_]*)\s*=\s*'([^']+)'/g)].map(m => m[1] + " = '" + m[2] + "'");
const idb = [...new Set([...all.matchAll(/indexedDB\.open\(\s*([^,)]+)/g)].map(m => m[1].trim()))];
const msgs = {}; ['23-net-core', '24-net-events', '25-match', '26-matchmaking'].forEach(n => { const code = parts.find(p => p.name === n).code; msgs[n] = [...new Set([...code.matchAll(/\bt:\s*'([a-zA-Z]{1,4})'|\.t === '([a-zA-Z]{1,4})'|case '([a-zA-Z]{1,4})'/g)].map(m => m[1] || m[2] || m[3]))].sort(); });
const globals = [...new Set([...all.matchAll(/\bwindow\.([A-Za-z_]+)\s*=|defineProperty\(window,\s*'([A-Za-z_]+)'/g)].map(m => m[1] || m[2]))];
const inline = [...tmpl.matchAll(/\son([a-z]+)="/g)].length;
const listeners = {}; parts.forEach(p => { listeners[p.name] = (p.code.match(/addEventListener\(/g) || []).length + (p.code.match(/\.on[a-z]+ = /g) || []).length; });
const timers = {}; parts.forEach(p => { timers[p.name] = { setTimeout: (p.code.match(/setTimeout\(/g) || []).length, setInterval: (p.code.match(/setInterval\(/g) || []).length, raf: (p.code.match(/requestAnimationFrame\(/g) || []).length }; });
const json = { parts: perPart, dependencies: deps, domIdsDefinedInTemplate: defined.size, domIdsReferenced: used.size, domIdsReferencedButNotStatic: missing, storage, storageConsts, indexedDB: idb, networkMessageTypes: msgs, windowGlobals: globals, inlineHandlersInTemplate: inline, listeners, timers };
fs.mkdirSync(path.join(ROOT, 'docs/generated'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'docs/generated/AUDIT.json'), JSON.stringify(json, null, 1));
let md = '# Source audit (generated by `node tools/audit.js`)\n\nGenerated from `src/`. Dependency counts ignore variable shadowing, so they are an upper bound. Do not edit by hand.\n\n';
md += '## Summary\n\n- Parts: ' + parts.length + ' JavaScript, ' + fs.readdirSync(path.join(SRC, 'css')).length + ' CSS\n- DOM ids defined in the template: ' + defined.size + '; referenced from code: ' + used.size + '\n- Referenced but not defined in the static template (created dynamically or missing): ' + (missing.join(', ') || 'none') + '\n- Inline `on*=` handlers in the template: ' + inline + '\n- Globals exposed on `window`: ' + (globals.join(', ') || 'none') + '\n- IndexedDB opens: ' + (idb.join(', ') || 'none') + '\n- Storage constants: ' + (storageConsts.join('; ') || 'none') + '\n- Storage calls: ' + (storage.join('; ') || 'none') + '\n\n';
md += '## Network message types seen per networking part\n\n' + Object.entries(msgs).map(([k, v]) => '- `' + k + '`: ' + v.join(', ')).join('\n') + '\n\n';
md += '## Parts\n\n| Part | Functions | Other top-level names | Listeners | Timers (timeout/interval/raf) |\n|---|---|---|---|---|\n';
parts.forEach(p => { const d = perPart[p.name], t = timers[p.name]; md += '| ' + p.name + ' | ' + d.functions.length + ' | ' + (d.vars.length + d.classes.length) + ' | ' + listeners[p.name] + ' | ' + t.setTimeout + '/' + t.setInterval + '/' + t.raf + ' |\n'; });
md += '\n## Cross-part dependencies (part -> parts whose names it uses)\n\n';
parts.forEach(p => { md += '- **' + p.name + '** -> ' + (deps[p.name].join(', ') || '(none)') + '\n'; });
md += '\n## Top-level declarations per part\n\n';
parts.forEach(p => { const d = perPart[p.name]; md += '### ' + p.name + '\n\nFunctions: ' + (d.functions.map(x => '`' + x + '`').join(', ') || '-') + '\n\nOther: ' + ([...d.vars, ...d.classes].map(x => '`' + x + '`').join(', ') || '-') + '\n\n'; });
fs.writeFileSync(path.join(ROOT, 'docs/generated/AUDIT.md'), md);
console.log('audit written: ' + parts.length + ' parts, ' + decl.size + ' top-level names, missing DOM ids: ' + missing.length);
