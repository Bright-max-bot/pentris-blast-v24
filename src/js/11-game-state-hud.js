//# 11-game-state-hud.js - Game state variables, landing table, tray refresh, streak tiers, HUD
/* ---------- game state ---------- */
let tray, nextSet, score = 0, shown = 0, combo = 0, state = 'menu';   // state: menu | play | paused | over
/** NEW PB tag: solo only, shown once the previous best (as it was when the run started) is passed and kept until the run ends. */
let pbOn = false;
function pbSync(quiet) {
  const on = !mp.match && bestAtStart > 0 && score > bestAtStart, tag = $('pbTag');
  if (on === pbOn && !quiet) return;
  pbOn = on; tag.hidden = !on;
  if (on && !quiet && !calm()) { tag.classList.remove('pop'); void tag.offsetWidth; tag.classList.add('pop'); if (settings.fx > 0) toast('New personal best!'); }
}
let gameLines = 0, gameBestCombo = 0, bestAtStart = 0, gameCounted = false;
let drag = null, particles = [], waves = [], texts = [], clears = [], flyers = [], bd = null, lastMove = null;
const pops = new Array(N * N).fill(0), ripT = new Array(N * N).fill(0);
/** Landing feel per skin family: a = squash strength, d = ms, b = extra rebounds. Soft skins jiggle, stone and cyber snap. */
const LAND = { classic: { a: 1, d: 260, b: 0.9 }, soft: { a: 1.5, d: 380, b: 1.2 }, cat: { a: 1.5, d: 380, b: 1.2 }, stone: { a: 0.6, d: 210, b: 0.3 }, gem: { a: 0.7, d: 240, b: 0.5 },
  cyber: { a: 0.5, d: 200, b: 0 }, fire: { a: 1.1, d: 260, b: 0.8 }, frost: { a: 0.8, d: 300, b: 0.5 }, eclipse: { a: 0.8, d: 340, b: 0.7 }, arcane: { a: 0.9, d: 320, b: 0.8 }, cosmic: { a: 0.9, d: 330, b: 0.7 } };
const hexRgb = h => { const v = parseInt(h.slice(1), 16); return ((v >> 16) & 255) + ',' + ((v >> 8) & 255) + ',' + (v & 255); };

function refreshTray() {
  view.slots.forEach((slot, i) => {
    drawCentered(slot.querySelector('canvas'), tray[i], 5.4);
    slot.classList.toggle('dim', !!tray[i] && !canFitAnywhere(tray[i]));
    if (tray[i] && tray[i].spK) slot.dataset.sp = tray[i].spK; else delete slot.dataset.sp;
  });
}
const drawNext = () => view.nextCanvases.forEach((cv, i) => drawCentered(cv, nextSet[i], 5.4));
const comboMult = c => Math.min(4, 1 + (c - 1) * 0.5);       
const STREAK_TIERS = [{ at: 0, name: '', col: '#8a93a2' }, { at: 2, name: 'Nice', col: '#3fb59a' }, { at: 3, name: 'Hot', col: '#f2b441' }, { at: 5, name: 'Blazing', col: '#ff8a3d' },
  { at: 8, name: 'Inferno', col: '#e8604c' }, { at: 12, name: 'Mythic', col: '#ff4fa3' }, { at: 16, name: 'Godlike', col: '#b57bee' }];
const streakTier = c => { let t = 0; STREAK_TIERS.forEach((x, i) => { if (c >= x.at) t = i; }); return t; };
const FX_CACHE = {};
/** The equipped skin's effect settings (see SKIN_FX), with its rarity. */
function curFx() {
  const id = fxId || skin; let f = FX_CACHE[id]; if (f) return f;
  const d = SKIN_FX[id] || {}, sk = SKINS.find(k => k.id === id);
  return (FX_CACHE[id] = { c: d.c || null, k: d.k || 'sq', g: d.g === undefined ? 1 : d.g, big: d.big || 1, inward: !!d.inward, ch: d.ch || ['!'], spd: d.spd || 1, words: d.words || null, meow: d.meow || '', sig: d.sig || 0, rar: sk ? skinRarity(sk) : 0 });
}
/** Board glow: a hot streak colours it, otherwise Epic and better skins keep a soft aura in their own colour. */
function setGlow(t) {
  const b = view.board; if (!b) return;
  const f = curFx(); let col = '', size = 0, mode = 'static';
  if (state === 'play' && t >= 2) { col = STREAK_TIERS[t].col; size = 8 + t * 5; mode = t >= 3 ? 'pulse' : 'static'; }
  else if (f.rar >= 2 && f.c) { col = f.c[0]; size = 4 + f.rar * 4; mode = f.rar >= 3 ? 'pulse' : 'static'; }
  if (col) { b.dataset.glow = mode; b.style.setProperty('--gc', col); b.style.setProperty('--gs', size + 'px'); } else delete b.dataset.glow;
}
function updateHud() {
  pbSync();
  const t = streakTier(combo), T = STREAK_TIERS[t], nx = STREAK_TIERS[t + 1], box = $('streakBox');
  $('best').textContent = best; $('combo').textContent = combo > 1 ? 'x' + combo : '-';
  $('comboK').textContent = combo > 1 ? T.name + ' ' + comboMult(combo).toFixed(1) + 'x' + (G.missed ? ' \u00b7 ' + (3 - G.missed) + ' left' : '') : 'Streak';
  box.dataset.st = t; box.style.setProperty('--sc', T.col); box.style.setProperty('--p', combo > 1 ? (nx ? (combo - T.at) / (nx.at - T.at) : 1) : 0);
  $('shield').hidden = !(G.shield > 0);
  setGlow(t);
  box.style.setProperty('--ti', t);
  if (combo > 1 && !calm()) { box.classList.remove('pulse'); void box.offsetWidth; box.classList.add('pulse'); }
  if (combo > 1 && t > lastTier) tierFx(t, box);
  lastTier = combo > 1 ? t : 0;
}
let lastTier = 0, tierTimer = 0;
/** A new streak tier: banner, ring and a coloured flash on the board, and a glow on the counter. No screen shake. */
function tierFx(t, box) {
  const T = STREAK_TIERS[t]; if (!T.name || state !== 'play' || !view.size) return;
  floatText(T.name.toUpperCase() + '!', view.size / 2, view.size * 0.4, T.col, 30 + Math.min(t, 5) * 2);
  if (calm()) return;
  box.classList.remove('tierUp'); void box.offsetWidth; box.classList.add('tierUp'); clearTimeout(tierTimer); tierTimer = setTimeout(() => box.classList.remove('tierUp'), 850);
  flashes.push({ t0: performance.now(), dur: 420, x: view.size / 2, y: view.size / 2, r: view.size * 0.7, rgb: hexRgb(T.col) });
  ringFx(view.size / 2, view.size / 2, view.size * (0.45 + t * 0.04), T.col);
}
