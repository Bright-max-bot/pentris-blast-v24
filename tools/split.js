#!/usr/bin/env node
'use strict';
/**
 * ONE-TIME migration tool (kept for the record): slices original/index.html into src/.
 * The ranges are line numbers of original/index.html (1-based, inclusive) and are contiguous, so concatenating the
 * parts (see build.js) reproduces the original byte for byte. Each part gets a one-line "//#" or "/*#" header that the
 * build strips again, so the header never reaches the shipped file.
 */
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), L = fs.readFileSync(path.join(ROOT, 'original/index.html'), 'utf8').split('\n');
const lines = (a, b) => L.slice(a - 1, b).join('\n') + '\n';
const CSS_AT = 11, CSS_END = 614, JS_AT = 1017, JS_END = 5267, STYLE_OPEN = 10, STYLE_CLOSE = 615, SCRIPT_OPEN = 1016, SCRIPT_CLOSE = 5268;
const CSS = [
  ['01-tokens', 11, 31, 'Design tokens: colours, spacing, fonts'],
  ['02-base', 32, 48, 'Base element styles'],
  ['03-layout', 49, 96, 'Game layout: portrait grid and landscape two-column'],
  ['04-screens', 97, 124, 'Main menu and game over screens'],
  ['05-modals', 125, 149, 'Modal sheets: settings, skins, about'],
  ['06-versus', 150, 224, 'Versus (multiplayer) panels, spectator view'],
  ['07-menu-powerups-stats', 225, 240, 'Menu, power-ups, statistics (v2.1)'],
  ['08-animation-polish', 241, 289, 'Animation polish (2.8.2): combo, tray special pulse, screen transitions'],
  ['09-save-data', 290, 323, 'Save data panel (v2.2)'],
  ['10-menu-settings-skins', 324, 545, 'Menu, settings, about and skins'],
  ['11-settings-about', 546, 605, 'Settings and about redesign (2.7.7)'],
  ['12-skin-preview', 606, 614, 'Skin preview dialog (2.8.0)']
];
const JS = [
  ['01-config', 1017, 1035, 'Configuration: APP identity and CFG constants'],
  ['02-utils', 1036, 1059, 'Small helpers: $, clamp, easing, hashing, safe localStorage wrapper'],
  ['03-state', 1060, 1081, 'Persistent state objects: settings, progress, best score'],
  ['04-storage', 1082, 1246, 'Save data: IndexedDB with a localStorage mirror (Store), migrations, session capture'],
  ['05-skins-tasks', 1247, 1357, 'Skin list, rarities and unlock tasks'],
  ['06-challenges', 1358, 1460, 'Per-game challenges and tiers'],
  ['07-shapes', 1461, 1513, 'Block shapes (pentominoes) and the colour palette'],
  ['08-audio', 1514, 1662, 'Audio: synthesized music and the classic sound effects (sfx)'],
  ['09-board-dealer', 1663, 1997, 'Board logic on row bitmasks and the fair block dealer (applies special blocks to dealt sets)'],
  ['10-sprites-skin-painters', 1998, 2637, 'Sprite cache, all skin painters, block/piece drawing helpers'],
  ['11-game-state-hud', 2638, 2696, 'Game state variables, landing table, tray refresh, streak tiers, HUD'],
  ['12-scoring', 2697, 2723, 'Scoring: the pure scoreMove function'],
  ['13-board-render-effects', 2724, 2965, 'perfect/combo effects, drawBoard, frame loop, particles, floating texts, toast'],
  ['14-skin-identity', 2966, 3143, 'Skin families: signature animations (SIG), place/clear/bomb effects, idle'],
  ['15-sound-identity', 3144, 3257, 'Sound identity: per-family sound sets (SND)'],
  ['16-skin-preview', 3258, 3324, 'Skin preview stage and demonstration beats'],
  ['17-number-tiles', 3325, 3336, 'Number-tile tick animation'],
  ['18-special-blocks', 3337, 3565, 'Special blocks: Bomb and Lightning rules, drawing, bomb blast, Lightning scene'],
  ['19-game-flow', 3566, 3785, 'placePiece, afterMove, game over, over screen, start/reset, session restore'],
  ['20-powerups', 3786, 3909, 'Power-ups (own board only): undo, shuffle, rescue, bomb'],
  ['21-input', 3910, 3966, 'Input: drag and drop from the tray'],
  ['22-layout', 3967, 4021, 'Responsive layout'],
  ['23-net-core', 4022, 4282, 'Versus core: pairing codes, TURN credentials, WebRTC connection, link state, ICE restart'],
  ['24-net-events', 4283, 4448, 'Reliable gameplay events (seq/ack), friend shadow board, connection quality'],
  ['25-match', 4449, 4629, 'Match flow, spectator, opponent panel, versus dialog'],
  ['26-matchmaking', 4630, 4757, '6-digit matchmaking over the signalling relay'],
  ['27-screens', 4758, 4850, 'Changelog data, menu, modals, game-over screen wiring'],
  ['28-dialogs', 4851, 5013, 'Skins, challenges, statistics and settings dialogs'],
  ['29-logo-save-about', 5014, 5145, 'Animated logo, save data panel, about dialog'],
  ['30-boot', 5146, 5151, 'Boot: first board and tray'],
  ['31-dev-console', 5152, 5245, 'PB.dev developer console (testing only)'],
  ['32-init', 5246, 5267, 'Init: version labels, save load, rAF start, lifecycle listeners']
];
function check(parts, a, b, name) {
  let n = a; parts.forEach(p => { if (p[1] !== n) throw new Error(name + ' gap/overlap at ' + p[0] + ': expected ' + n + ' got ' + p[1]); n = p[2] + 1; });
  if (n !== b + 1) throw new Error(name + ' does not end at ' + b + ' (ends ' + (n - 1) + ')');
}
check(CSS, CSS_AT, CSS_END, 'css'); check(JS, JS_AT, JS_END, 'js');
for (const d of ['src/css', 'src/js']) fs.rmSync(path.join(ROOT, d), { recursive: true, force: true });
fs.mkdirSync(path.join(ROOT, 'src/css'), { recursive: true }); fs.mkdirSync(path.join(ROOT, 'src/js'), { recursive: true });
CSS.forEach(([n, a, b, d]) => fs.writeFileSync(path.join(ROOT, 'src/css', n + '.css'), '/*# ' + n + '.css - ' + d + ' */\n' + lines(a, b)));
JS.forEach(([n, a, b, d]) => fs.writeFileSync(path.join(ROOT, 'src/js', n + '.js'), '//# ' + n + '.js - ' + d + '\n' + lines(a, b)));
fs.writeFileSync(path.join(ROOT, 'src/template.html'), lines(1, STYLE_OPEN) + '/*@@CSS@@*/\n' + lines(STYLE_CLOSE, SCRIPT_OPEN) + '/*@@JS@@*/\n' + lines(SCRIPT_CLOSE, L.length - 1) + (L[L.length - 1] === '' ? '' : L[L.length - 1]));
console.log('split into', CSS.length, 'css parts and', JS.length, 'js parts');
