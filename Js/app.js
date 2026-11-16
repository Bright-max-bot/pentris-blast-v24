'use strict';
(() => {

const APP = Object.freeze({ name: 'Pentris Blast', version: '2.8.1', build: '2026-11-16' });
const CFG = Object.freeze({
  GRID: 8,               // board is GRID x GRID
  DRAG_LIFT: 46,         // px the dragged block floats above the finger
  NUM_CHANCE: 0.5,       // chance that a block carries a number bonus
  BOMB_CHANCE: 0.05,     // chance per dealt set that one block is a bomb
  SOLVER_BUDGET: 6000,   // node budget for the exact solvability search
  DEAL_ATTEMPTS: 8,      // candidate sets scored per deal
  BEAM: 3,              // placements kept per piece when planning a set
  MAX_PARTICLES: 160
});
const KEYS = Object.freeze({ settings: 'pentrisBlastSettings', progress: 'pentrisBlastProgress', best: 'pentrisBlastBest' });
const N = CFG.GRID;
const FULL = (1 << N) - 1;

/* ==========================================================================
   Utilities
   ========================================================================== */
const $ = id => document.getElementById(id);
const easeOut = u => 1 - Math.pow(1 - u, 3);
const storage = {
  read(key, fallback) { try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); } catch (e) { return fallback; } },
  write(key, value)   { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage unavailable */ } },
  remove(key)         { try { localStorage.removeItem(key); } catch (e) { /* storage unavailable */ } }
};
const popcount = v => { let c = 0; while (v) { v &= v - 1; c++; } return c; };
const clamp01 = v => Math.max(0, Math.min(1, v));
/** Small seeded PRNG so both phones in a versus match deal the same blocks. */
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const seedFor = (seed, n) => mulberry32((seed ^ Math.imul(n + 1, 0x9E3779B1)) >>> 0);
let rnd = Math.random;     // swapped for a seeded generator while dealing a versus round

/* ==========================================================================
   Persistent state: settings, progress, best score
   ========================================================================== */
const DEFAULT_SETTINGS = Object.freeze({ music: true, volume: 0.5, sfx: true, vibration: true, name: '', calm: false, theme: 'amber', relay: true, diff: 'auto', detail: true, sfxVol: 0.9, shake: true, fx: 1 });
/** Difficulty profiles are bands of one continuous 0..1 level, so difficulty can only drift, never jump. */
const PROFILES = Object.freeze([
  { id: 'beginner',     name: 'Beginner',     lo: 0,   hi: 0.2 },
  { id: 'casual',       name: 'Casual',       lo: 0.2, hi: 0.4 },
  { id: 'intermediate', name: 'Intermediate', lo: 0.4, hi: 0.6 },
  { id: 'advanced',     name: 'Advanced',     lo: 0.6, hi: 0.8 },
  { id: 'expert',       name: 'Expert',       lo: 0.8, hi: 1 }
]);
const THEMES = { amber: ['#f2b441', '#1a1405'], teal: ['#3fb59a', '#04140f'], blue: ['#5b8def', '#050d1f'], coral: ['#e8604c', '#1f0905'] };
const defaultProgress = () => ({
  stats: { games: 0, lines: 0, bonus: 0, bombs: 0, bestCombo: 0, bestScore: 0, wins: 0, losses: 0, draws: 0, disc: 0, blocks: 0, longest: 0,
           sGames: 0, sScore: 0, sN: 0, mGames: 0, mBest: 0, mMargin: 0, pw: { bomb: 0, undo: 0, shuffle: 0, rescue: 0 } },
  hist: [], xp: 0,
  unlocked: { classic: true },
  chal: {}, cbest: {},
  skin: 'classic', skill: { r: 0.06 }
});

/* ==========================================================================
   Save data. Primary store: IndexedDB. A synchronous localStorage copy is kept
   as a mirror (last-resort recovery and instant first paint).
   Record shape (schema 2): { schema, rev, epoch, updated, device, profile, best,
   settings, stats, hist, unlocked, chal, cbest, skin }
     rev    increases on every save; decides which copy is newer
     epoch  increases on reset or restore, so an old tab can never resurrect wiped data
   Cloud sync can be added by assigning Store.remote = { pull(), push(record) }
   (see Store.init and Store.commit). It needs a real backend; no keys belong here.
   ========================================================================== */
const TURN_RE = /^turns?:[\w.\-\[\]:]+(\?transport=(udp|tcp))?$/i;
const SCHEMA = 4, LS_SAVE = 'pentrisBlastSave', ID_RE = /^[a-z0-9_]{1,24}$/;
const nn = (v, d = 0) => (Number.isFinite(+v) && +v >= 0 ? Math.floor(+v) : d);
const flags = o => { const r = {}; if (o && typeof o === 'object') Object.keys(o).forEach(k => { if (ID_RE.test(k) && o[k] === true) r[k] = true; }); return r; };

function migrate(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const v = nn(raw.schema, 1), d = defaultProgress(), D = DEFAULT_SETTINGS;
  if (v >= 2 && v <= SCHEMA && !(raw.stats && typeof raw.stats === 'object' && raw.unlocked && typeof raw.unlocked === 'object' && raw.settings && typeof raw.settings === 'object' && Number.isFinite(+raw.rev))) return null;
  const st = raw.stats && typeof raw.stats === 'object' ? raw.stats : {}, se = raw.settings && typeof raw.settings === 'object' ? raw.settings : {}, pf = raw.profile || {};
  const out = { schema: SCHEMA, future: v > SCHEMA, rev: nn(raw.rev), epoch: nn(raw.epoch), updated: nn(raw.updated), device: String(raw.device || '').slice(0, 24), stats: {} };
  Object.keys(d.stats).forEach(k => { if (k !== 'pw') out.stats[k] = nn(st[k], d.stats[k]); });
  if (st.sGames === undefined) out.stats.sGames = nn(st.games);         
  out.stats.pw = {}; Object.keys(d.stats.pw).forEach(k => { out.stats.pw[k] = nn(st.pw && st.pw[k]); });
  out.hist = Array.isArray(raw.hist) ? raw.hist.map(x => nn(x)).slice(-12) : [];
  out.xp = nn(raw.xp !== undefined ? raw.xp : pf.xp); out.best = nn(raw.best);
  out.unlocked = Object.assign({ classic: true }, flags(raw.unlocked)); out.chal = flags(raw.chal);
  out.cbest = {}; if (raw.cbest && typeof raw.cbest === 'object') Object.keys(raw.cbest).forEach(k => { if (ID_RE.test(k)) out.cbest[k] = nn(raw.cbest[k]); });
  out.skin = typeof raw.skin === 'string' && out.unlocked[raw.skin] ? raw.skin : 'classic';
  const bool = (k) => (typeof se[k] === 'boolean' ? se[k] : D[k]);
  out.settings = { music: bool('music'), sfx: bool('sfx'), vibration: bool('vibration'), calm: bool('calm'),
    volume: Number.isFinite(+se.volume) && se.volume !== null ? Math.max(0, Math.min(1, +se.volume)) : D.volume,
    name: String(se.name || pf.name || '').slice(0, 14), theme: THEMES[se.theme] ? se.theme : D.theme,
    sfxVol: Number.isFinite(+se.sfxVol) && se.sfxVol !== null ? Math.max(0, Math.min(1, +se.sfxVol)) : D.sfxVol, shake: bool('shake'),
    fx: [0, 1, 2].includes(se.fx) ? se.fx : D.fx,
    relay: true, detail: bool('detail'), diff: se.diff === 'auto' || PROFILES.some(q => q.id === se.diff) ? se.diff : 'auto' };
  if (raw.skill && Number.isFinite(+raw.skill.r)) out.skill = { r: Math.max(0, Math.min(1, +raw.skill.r)) };
  else { const h = out.hist, avg = h.length ? h.reduce((a, b) => a + b, 0) / h.length : 0; out.skill = { r: h.length >= 3 ? Math.max(0.06, Math.min(0.45, Math.sqrt(Math.max(0, avg - 250) / 3500) * 0.8)) : 0.06 }; }
  out.session = validateSession(raw.session);
  return out;
}

function mergeSaves(a, b) {
  const newer = a.updated > b.updated ? a : b, r = JSON.parse(JSON.stringify(newer));
  Object.keys(r.stats).forEach(k => { if (k !== 'pw') r.stats[k] = Math.max(a.stats[k], b.stats[k]); });
  Object.keys(r.stats.pw).forEach(k => { r.stats.pw[k] = Math.max(a.stats.pw[k], b.stats.pw[k]); });
  r.xp = Math.max(a.xp, b.xp); r.best = Math.max(a.best, b.best);
  r.unlocked = Object.assign({}, a.unlocked, b.unlocked); r.chal = Object.assign({}, a.chal, b.chal);
  Object.keys(Object.assign({}, a.cbest, b.cbest)).forEach(k => { r.cbest[k] = Math.max(a.cbest[k] || 0, b.cbest[k] || 0); });
  if (!r.unlocked[r.skin]) r.skin = 'classic';
  r.epoch = a.epoch; r.rev = Math.max(a.rev, b.rev) + 1; r.updated = Date.now();
  return r;
}
const newest = (a, b) => (b.epoch - a.epoch) || (b.rev - a.rev) || (b.updated - a.updated);
function readMirror() {
  const cur = storage.read(LS_SAVE, null); if (migrate(cur)) return cur;
  const p = storage.read(KEYS.progress, null), se = storage.read(KEYS.settings, null), b = storage.read(KEYS.best, null);   // keys used up to v2.1
  return p || se || b ? Object.assign({ schema: 1, settings: se || {}, best: b }, p || {}) : null;
}
const idbReq = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const Store = {
  db: null, ready: false, canWrite: false, status: 'loading', last: 0, rev: 0, epoch: 0, known: 0, device: '', timer: 0, dirty: false, bkAt: 0,
  chain: Promise.resolve(), puts: 0, persisted: null, remote: null, onChange() {}, onForeign() {},
  setStatus(st) { this.status = st; this.onChange(); },
  open() {
    return new Promise(res => {
      let done = false; const fin = v => { if (!done) { done = true; res(v); } };
      try {
        if (!window.indexedDB) return fin(null);
        const r = indexedDB.open('pentrisBlast', 1);
        r.onupgradeneeded = () => { r.result.createObjectStore('kv'); };      // future versions migrate their stores here
        r.onsuccess = () => fin(r.result); r.onerror = r.onblocked = () => fin(null);
        setTimeout(() => fin(null), 3000);
      } catch (e) { fin(null); }
    });
  },
  /** Reads IndexedDB and the mirror and returns the newest valid save (or null for a brand new player). Never writes defaults over data. */
  async init() {
    try { this.device = localStorage.getItem('pentrisBlastDevice') || ''; if (!this.device) { this.device = Math.random().toString(36).slice(2, 10) + Date.now().toString(36); localStorage.setItem('pentrisBlastDevice', this.device); } } catch (e) { this.device = this.device || 'nodevice'; }
    this.db = await this.open();
    let main = null, rawMain = null, bak = null, failed = false;
    if (this.db) {
      this.db.onversionchange = () => { this.db.close(); this.db = null; this.canWrite = false; };
      try {
        rawMain = await idbReq(this.db.transaction('kv').objectStore('kv').get('save')); main = migrate(rawMain);
        if (rawMain && !main) bak = migrate(await idbReq(this.db.transaction('kv').objectStore('kv').get('backup')));
      } catch (e) { failed = true; }
    }
    const local = migrate(readMirror());
    const chosen = [main, bak, local].filter(Boolean).sort(newest)[0] || null;
    this.canWrite = !!this.db && !failed && !(main && main.future) && !(chosen && chosen.future);
    this.status = !this.db ? 'fallback' : failed ? 'error' : (main && main.future) ? 'readonly' : (rawMain && !main && chosen) ? 'recovered' : 'saved';
    this.needsWrite = this.canWrite && (!main || chosen !== main);
    try { if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(p => p || navigator.storage.persist()).then(p => { this.persisted = !!p; this.onChange(); }).catch(() => {}); } catch (e) { /* optional */ }
    if (this.remote) { try { const far = migrate(await this.remote.pull()); if (far && (!chosen || far.epoch >= chosen.epoch)) return { save: chosen ? mergeSaves(far, chosen) : far, main, chosen }; } catch (e) { /* offline: keep local */ } }
    return { save: chosen, main, chosen };
  },
  adopt(sv, applied) { this.rev = sv ? sv.rev : 0; this.epoch = sv ? sv.epoch : 0; this.last = sv ? sv.updated : 0; this.known = applied || !sv ? this.rev : Math.max(0, sv.rev - 1); },
  touch(now) { this.dirty = true; if (now) this.flush(); else if (!this.timer) this.timer = setTimeout(() => this.flush(), 700); },   // bursts coalesce into one write
  flush() {
    clearTimeout(this.timer); this.timer = 0;
    if (!this.dirty) return; this.dirty = false;
    const rec = snapshot(); rec.rev = ++this.rev; rec.epoch = this.epoch;
    storage.write(LS_SAVE, rec);                                           // synchronous mirror, survives a killed tab
    if (!this.ready || !this.canWrite) { if (this.ready) this.setStatus(this.db ? this.status : 'fallback'); return; }
    this.setStatus('saving');
    this.chain = this.chain.then(() => this.commit(rec)).then(() => { this.last = Date.now(); this.setStatus('saved'); },
      () => { this.dirty = true; this.setStatus('error'); setTimeout(() => this.touch(), 5000); });
  },
  /** One atomic read-modify-write: if another tab saved meanwhile, merge instead of overwriting. */
  async commit(rec) {
    const db = this.db; if (!db) throw new Error('storage closed');
    const out = await new Promise((res, rej) => {
      const tx = db.transaction('kv', 'readwrite'), os = tx.objectStore('kv'), g = os.get('save'); let result = rec;
      g.onsuccess = () => {
        const cur = migrate(g.result);
        if (cur && !cur.future) {
          if (cur.epoch > rec.epoch) result = cur;                                           // another tab reset or restored: theirs wins
          else if (cur.epoch === rec.epoch && cur.rev > this.known) result = mergeSaves(cur, rec);   // another tab saved since we looked
          if (Date.now() - this.bkAt > 300000) { os.put(g.result, 'backup'); this.bkAt = Date.now(); }
        }
        if (result !== cur) { os.put(result, 'save'); this.puts++; }
      };
      tx.oncomplete = () => res(result); tx.onerror = tx.onabort = () => rej(tx.error);
    });
    this.rev = this.known = out.rev; this.epoch = out.epoch;
    if (out !== rec) { storage.write(LS_SAVE, out); this.onForeign(out); }
    if (this.remote) this.remote.push(out).catch(() => {});
  }
};
/** Only solo sessions are recoverable; WebRTC peer connections cannot survive a browser restart. */
function captureSession() {
  if (typeof state === 'undefined' || (state !== 'play' && state !== 'paused') || (typeof mp !== 'undefined' && mp.match) || !grid || !tray || !nextSet) return null;
  const clone = v => JSON.parse(JSON.stringify(v));
  return { v: 1, savedAt: Date.now(), grid: clone(grid), nums: clone(nums), sp: clone(sp), spawn: { n: spawn.n, last: spawn.last }, tray: clone(tray), nextSet: clone(nextSet),
    score, combo, gameLines, gameBestCombo, bestAtStart, G: clone(G), pw: clone(pw), trayRound, movesSinceClear,
    recentClears: clone(recentClears), pace: { D: pace.D, assist: pace.assist, perf: pace.perf }, gameCounted: false };
}
function validateSession(raw) {
  if (!raw || typeof raw !== 'object' || raw.v !== 1 || !Array.isArray(raw.grid) || raw.grid.length !== N ||
      !Array.isArray(raw.nums) || raw.nums.length !== N || !Array.isArray(raw.tray) || raw.tray.length !== 3 ||
      !Array.isArray(raw.nextSet) || raw.nextSet.length !== 3) return null;
  const gridOk = a => a.every(row => Array.isArray(row) && row.length === N && row.every(v => v === 0 || typeof v === 'string'));
  const numsOk = a => a.every(row => Array.isArray(row) && row.length === N && row.every(v => Number.isFinite(+v) && +v >= 0));
  const piece = p => p === null || (p && typeof p === 'object' && Array.isArray(p.cells) && p.cells.length <= 25 &&
    p.cells.every(c => Array.isArray(c) && c.length === 2 && Number.isInteger(c[0]) && Number.isInteger(c[1]) && c[0] >= 0 && c[1] >= 0));
  if (!gridOk(raw.grid) || !numsOk(raw.nums) || !raw.tray.every(piece) || !raw.nextSet.every(piece)) return null;
  try { return JSON.parse(JSON.stringify(raw)); } catch (e) { return null; }
}
/** Live game state to a save record. */
const snapshot = () => ({ schema: SCHEMA, rev: Store.rev, epoch: Store.epoch, updated: Date.now(), device: Store.device,
  profile: { name: settings.name, xp: prog.xp, level: levelInfo(prog.xp).lv }, best, settings: Object.assign({}, settings),
  stats: prog.stats, hist: prog.hist, unlocked: prog.unlocked, chal: prog.chal, cbest: prog.cbest, skin: prog.skin, skill: prog.skill, session: captureSession() });

const boot0 = migrate(readMirror()) || migrate({});
const settings = Object.assign({}, boot0.settings);
const prog = { stats: boot0.stats, hist: boot0.hist, xp: boot0.xp, unlocked: boot0.unlocked, chal: boot0.chal, cbest: boot0.cbest, skin: boot0.skin, skill: boot0.skill };
const saveSettings = () => Store.touch(true);
const saveProgress = () => Store.touch();
let best = boot0.best;
let skin = boot0.skin;
Store.adopt(boot0.rev || boot0.updated ? boot0 : null, true);

/* ==========================================================================
   Skins and tasks
   ========================================================================== */
const SKINS = [
  { id: 'classic', name: 'Classic', task: '',                              need: 1,    get: () => 1 },
  { id: 'candy',   name: 'Candy',   task: 'Reach 300 points in one game',  need: 300,  get: () => prog.stats.bestScore },
  { id: 'wood',    name: 'Wood',    task: 'Finish 5 games',                need: 5,    get: () => prog.stats.games },
  { id: 'glass',   name: 'Glass',   task: 'Clear 25 lines in total',       need: 25,   get: () => prog.stats.lines },
  { id: 'neon',    name: 'Neon',    task: 'Reach a x3 combo',              need: 3,    get: () => prog.stats.bestCombo },
  { id: 'pixel',   name: 'Pixel',   task: 'Collect 5 number bonuses',      need: 5,    get: () => prog.stats.bonus },
  { id: 'galaxy',  name: 'Galaxy',  task: 'Detonate 3 bombs',              need: 3,    get: () => prog.stats.bombs },
  { id: 'gold',    name: 'Gold',    task: 'Reach 12000 points in one game', need: 12000, get: () => prog.stats.bestScore },
  { id: 'ice', name: 'Ice', chal: 'e1' },
  { id: 'brick', name: 'Brick', chal: 'e2' },
  { id: 'circuit', name: 'Circuit', chal: 'n1' },
  { id: 'bubble', name: 'Bubble', chal: 'n3' },
  { id: 'lava', name: 'Lava', chal: 'h2' },
  { id: 'sunset', name: 'Sunset', chal: 'h3' },
  { id: 'obsidian', name: 'Obsidian', chal: 'x2' },
  { id: 'prism', name: 'Prism', chal: 'x1' },
  { id: 'jade', name: 'Jade', chal: 'n2' },
  { id: 'marble', name: 'Marble', chal: 'h1' },
  { id: 'steel', name: 'Steel', chal: 'h5' },
  { id: 'aurora', name: 'Aurora', chal: 'h4' },
  { id: 'toxic', name: 'Toxic', chal: 'h6' },
  { id: 'royal', name: 'Royal', chal: 'v1' },
  { id: 'facet', name: 'Facet', chal: 'v3' },
  { id: 'crystal', name: 'Crystal', chal: 'v4' },
  { id: 'inferno', name: 'Inferno', chal: 'x3' },
  { id: 'void', name: 'Void', chal: 'x6' },
  { id: 'diamond', name: 'Diamond', chal: 'x7' },
  { id: 'celestial', name: 'Celestial', chal: 'x9' },
  { id: 'mint', name: 'Mint', chal: 'e5' },
  { id: 'amber', name: 'Amber', chal: 'e6' },
  { id: 'sakura', name: 'Sakura', chal: 'n4' },
  { id: 'carbon', name: 'Carbon', chal: 'n5' },
  { id: 'ruby', name: 'Ruby', chal: 'h7' },
  { id: 'emerald', name: 'Emerald', chal: 'v5' },
  { id: 'sapphire', name: 'Sapphire', chal: 'v6' },
  { id: 'dragon', name: 'Dragon', chal: 'x8' },
  { id: 'phoenix', name: 'Phoenix', chal: 'm1' },
  { id: 'nebula', name: 'Nebula', chal: 'm2' },
  { id: 'eclipse', name: 'Eclipse', chal: 'm3' },
  { id: 'singularity', name: 'Singularity', chal: 'm4' },
  { id: 'zenith', name: 'Zenith', chal: 'm5' },
  { id: 'loaf', name: 'Loaf Cat', chal: 'k1' },
  { id: 'catbox', name: 'Box Cat', chal: 'k2' },
  { id: 'judgy', name: 'Side-Eye Cat', chal: 'k3' },
  { id: 'spooked', name: 'Spooked Cat', chal: 'k4' },
  { id: 'zoomies', name: 'Zoomies Cat', chal: 'k5' },
  { id: 'regent', name: 'Verdant Regent', chal: 'd1' },
  { id: 'sorcerer', name: 'Iron Sorcerer', chal: 'd2' }
];
/** Rarity follows how hard the unlock is. Rarer skins also burst in their own colours when lines clear. */
const RARITIES = ['Common', 'Rare', 'Epic', 'Legendary', 'Mythic'];
function skinRarity(sk) {
  if (sk.chal) { const t = CH[sk.chal].tier; return t >= 5 ? 4 : t >= 4 ? 3 : t >= 2 ? 2 : 1; }
  return sk.id === 'galaxy' || sk.id === 'gold' ? 1 : 0;
}
/** Effect style per skin. c: particle colours, k: shape (sq, dot, star, shard, streak, ring), g: gravity (negative rises), big: size, inward: rings that collapse. */
const SKIN_FX = {
  candy: { c: ['#ff9ec4', '#ffffff', '#ffd1e3'], k: 'dot' }, wood: { c: ['#c9955f', '#8b5e34', '#e0b98a'], k: 'shard', g: 1.7 },
  glass: { c: ['#e6f6ff', '#9fd3ff', '#ffffff'], k: 'shard', g: 0.8 }, neon: { c: ['#7dfbff', '#ff4fd8', '#ffffff'], k: 'streak', g: 0.2 },
  pixel: { c: ['#ffffff', '#ffd86b', '#6cd4ff'], k: 'sq', g: 0.7, big: 1.5 }, galaxy: { c: ['#ffffff', '#b9a6ff', '#6c8cff'], k: 'star', g: 0.12 },
  gold: { c: ['#fff1a8', '#f5c542', '#ffffff'], k: 'star', g: 0.3 }, ice: { c: ['#eaf8ff', '#a9dcff', '#ffffff'], k: 'shard', g: 0.35 },
  brick: { c: ['#c75b3a', '#8a3a22', '#e8a07a'], k: 'sq', g: 1.9, big: 1.3 }, circuit: { c: ['#7affc2', '#2ee6a0', '#ffffff'], k: 'streak', g: 0 },
  bubble: { c: ['#cfefff', '#ffffff', '#9fd3ff'], k: 'ring', g: -0.4 }, jade: { c: ['#8fe3b5', '#d9ffe9', '#3fb59a'], k: 'dot', g: 0.5 },
  mint: { c: ['#e2fff3', '#7fe0bf', '#ffffff'], k: 'dot', g: -0.2 }, amber: { c: ['#ffd27a', '#f0951c', '#fff0c8'], k: 'dot', g: -0.3 },
  sakura: { c: ['#ffe3ee', '#ff9fc3', '#ffffff'], k: 'shard', g: 0.25 }, carbon: { c: ['#9aa3b2', '#e8ecf2', '#5b6472'], k: 'streak', g: 0 },
  lava: { c: ['#ffb347', '#ff5a1f', '#ffe08a'], k: 'dot', g: -0.5, big: 1.25 }, sunset: { c: ['#ffd1a0', '#ff8a5c', '#ff5d8f'], k: 'dot', g: -0.25 },
  marble: { c: ['#ffffff', '#cfd3da', '#9aa1ad'], k: 'shard', g: 1.1 }, steel: { c: ['#e3e8ee', '#9aa5b3', '#ffffff'], k: 'streak', g: 0.3 },
  aurora: { c: ['#5fffc6', '#7a9bff', '#d28bff'], k: 'star', g: -0.12 }, toxic: { c: ['#b8ff3d', '#6dff7a', '#e9ff9c'], k: 'dot', g: -0.45 },
  royal: { c: ['#f5c542', '#fff1a8', '#8a5cff'], k: 'star', g: 0.2 }, facet: { c: ['#ffffff', '#ffd6e0', '#bfe9ff'], k: 'shard', g: 0.6 },
  crystal: { c: ['#d8fff6', '#7affd9', '#ffffff'], k: 'shard', g: 0.45 }, ruby: { c: ['#ff7a8f', '#c4143a', '#ffffff'], k: 'shard', g: 0.7 },
  emerald: { c: ['#74f0b0', '#0f9a5a', '#ffffff'], k: 'shard', g: 0.7 }, sapphire: { c: ['#9fc4ff', '#2457d6', '#ffffff'], k: 'shard', g: 0.7 },
  obsidian: { c: ['#cfd6ff', '#7a86ff', '#3a3f6b'], k: 'shard', g: 0.8 }, prism: { c: ['#ff5d73', '#ffb347', '#f6f06a', '#5fe3a1', '#5bb8ff', '#b57bee'], k: 'star', g: 0.1 },
  dragon: { c: ['#f5c542', '#2bbf6f', '#ffe08a'], k: 'dot', g: -0.3, big: 1.2 }, inferno: { c: ['#ffd54a', '#ff7a1a', '#ff3d1a'], k: 'dot', g: -0.6, big: 1.35 },
  void: { c: ['#b78bff', '#6a3dd1', '#e9d8ff'], k: 'ring', g: 0, inward: true }, diamond: { c: ['#ffffff', '#bfe9ff', '#ffd6f5'], k: 'star', g: 0.2, big: 1.2 },
  celestial: { c: ['#fff1a8', '#ffffff', '#ffd36b'], k: 'star', g: -0.1, big: 1.3 }, phoenix: { c: ['#ffd54a', '#ff5a1f', '#ffffff', '#ff3d1a'], k: 'dot', g: -0.7, big: 1.5 },
  nebula: { c: ['#ff4fa3', '#4f8cff', '#ffffff', '#b478ff'], k: 'star', g: 0.05, big: 1.4 }, eclipse: { c: ['#ffd666', '#ffaa3c', '#ffffff'], k: 'ring', g: 0, big: 1.2 },
  singularity: { c: ['#9664ff', '#ffffff', '#5ac8ff'], k: 'ring', g: 0, inward: true }, zenith: { c: ['#ffffff', '#ffd36b', '#ff5d73', '#5bb8ff', '#5fe3a1'], k: 'star', g: 0.1, big: 1.5 },
  loaf: { c: ['#ff9db8', '#ffffff', '#ffd9a8'], k: ['heart', 'glyph'], ch: ['z', 'Z', 'mrrp'], g: -0.35, big: 1.5, meow: 'mrrp', words: ['purr...', 'nap time', 'mrrp', 'loaf mode'] },
  catbox: { c: ['#c99a5b', '#7be3b0', '#ffffff'], k: ['paw', 'fish'], g: 0.8, big: 1.45, meow: 'meow', words: ['if it fits...', 'I sits.', 'mine now', 'box good'] },
  judgy: { c: ['#ffe27a', '#ffffff', '#c9ccd6'], k: 'glyph', ch: ['?', '...', 'hm', '?!'], g: 0.15, big: 1.5, meow: 'mrow', words: ['hmm.', 'really?', 'sus.', '*stare*'] },
  spooked: { c: ['#ff5d73', '#ffe27a', '#ffffff'], k: ['glyph', 'star'], ch: ['!', '!!', 'AH'], g: 0.1, spd: 1.6, big: 1.6, meow: 'hiss', words: ['HISS!', 'AAAA!', 'NOPE!', 'WHAT WAS THAT'] },
  sorcerer: { c: ['#39ff7a', '#b8ffd2', '#ffffff', '#12c45a', '#c8ff3a'], k: ['bolt', 'rune', 'bolt', 'streak', 'shard'], g: -0.04, spd: 1.7, big: 1.3, inward: false, sig: 1, ch: ['A', 'X', 'P'], words: ['ARCANE', 'SIGIL', 'SORCERY', 'BY STEEL AND SPELL'] },
  regent: { c: ['#3dff8a', '#b6ffd0', '#0fa85a', '#ffffff'], k: ['streak', 'glyph', 'ring', 'shard'], g: 0.1, spd: 1.5, big: 1.35, inward: true, ch: ['◆', '✦', '+'], words: ['KNEEL', 'OBEY', 'ALL ACCORDING TO PLAN', 'BOW'] },
  zoomies: { c: ['#ffd54a', '#7be3ff', '#ff8fb1', '#ffffff'], k: ['streak', 'paw', 'star'], g: 0, spd: 2, big: 1.4, meow: 'zoom', words: ['ZOOM!', 'NYOOM', '3 AM', '*thump thump*'] }
};

/** Skins attached to challenges that were already completed (including before those skins existed). */
function grantEarned(quiet) {
  CHALLENGES.forEach(c => {
    if (c.reward && prog.chal[c.id] && !prog.unlocked[c.reward]) {
      prog.unlocked[c.reward] = true; Store.touch(true);
      if (!quiet) toast('Skin unlocked: ' + SKINS.find(k => k.id === c.reward).name);
    }
  });
}
function checkUnlocks() {
  checkChallenges(); grantEarned();
  SKINS.forEach(sk => {
    if (!sk.chal && !prog.unlocked[sk.id] && sk.get() >= sk.need) {
      prog.unlocked[sk.id] = true;
      toast('Skin unlocked: ' + sk.name);
      vibrate([30, 40, 30]); Store.touch(true);
    }
  });
  saveProgress();
}

/* ==========================================================================
   Challenges: per-game objectives in five tiers. Each pays out once.
   ========================================================================== */
const TIERS = ['Easy', 'Normal', 'Hard', 'Very hard', 'Extremely hard', 'Mythic'];
const newG = () => ({ moves: 0, lines: 0, bombs: 0, crowded: 0, line5: 0, sq3: 0, early: 0, multi: 0, nums: 0, sweeps: 0, shield: 0, saves: 0 });
let G = newG();   // live statistics of the current game
const CHALLENGES = [
  { id: 'e1', tier: 0, title: 'Warm up',        goal: 'Clear 5 lines in one game',                       need: 5,    val: () => G.lines,                     reward: 'ice' },
  { id: 'e2', tier: 0, title: 'Steady hands',   goal: 'Place 20 blocks in one game',                     need: 20,   val: () => G.moves,                     reward: 'brick' },
  { id: 'e3', tier: 0, title: 'Long shot',      goal: 'Clear a line using a 5-block bar',                need: 1,    val: () => G.line5 },
  { id: 'e4', tier: 0, title: 'Square deal',    goal: 'Clear a line using a 3 x 3 block',                need: 1,    val: () => G.sq3 },
  { id: 'n1', tier: 1, title: 'Climbing',       goal: 'Score 6500 points in one game',                    need: 6500,  val: () => score,                       reward: 'circuit' },
  { id: 'n2', tier: 1, title: 'Line cook',      goal: 'Clear 12 lines in one game',                      need: 12,   val: () => G.lines,                     reward: 'jade' },
  { id: 'n3', tier: 1, title: 'Clean run',      goal: 'Score 4000 points without using a bomb',           need: 4000,  val: () => G.bombs ? 0 : score,         reward: 'bubble' },
  { id: 'h1', tier: 2, title: 'High roller',    goal: 'Score 16000 points in one game',                   need: 16000, val: () => score,                       reward: 'marble' },
  { id: 'h2', tier: 2, title: 'On a roll',      goal: 'Clear lines on 4 moves in a row',                 need: 4,    val: () => gameBestCombo,               reward: 'lava' },
  { id: 'h3', tier: 2, title: 'Tight squeeze',  goal: 'Place 10 blocks while the board is 60% full',     need: 10,   val: () => G.crowded,                   reward: 'sunset' },
  { id: 'v1', tier: 3, title: 'Chain reaction', goal: 'Reach a x6 combo',                                need: 6,    val: () => gameBestCombo,               reward: 'royal' },
  { id: 'v2', tier: 3, title: 'Sprint',         goal: 'Clear 6 lines within your first 15 blocks',       need: 6,    val: () => G.early },
  { id: 'v3', tier: 3, title: 'Master',         goal: 'Score 32000 points in one game',                   need: 32000, val: () => score,                       reward: 'facet' },
  { id: 'x1', tier: 4, title: 'Legend',         goal: 'Score 56000 points in one game',                   need: 56000, val: () => score,                       reward: 'prism' },
  { id: 'x2', tier: 4, title: 'Unbroken',       goal: 'Reach a x9 combo',                                need: 9,    val: () => gameBestCombo,               reward: 'obsidian' },
  { id: 'x3', tier: 4, title: 'Pressure',       goal: 'Place 25 blocks while the board is 60% full',     need: 25,   val: () => G.crowded,                   reward: 'inferno' },
  { id: 'x4', tier: 4, title: 'Marathon',       goal: 'Clear 40 lines in one game',                      need: 40,   val: () => G.lines },
  { id: 'e5', tier: 0, title: 'Double trouble', goal: 'Clear 2 lines with one block', need: 2, val: () => G.multi, reward: 'mint' },
  { id: 'e6', tier: 0, title: 'Number crunch', goal: 'Collect 2 number bonuses in one game', need: 2, val: () => G.nums, reward: 'amber' },
  { id: 'n4', tier: 1, title: 'Triple threat', goal: 'Clear 3 lines with one block', need: 3, val: () => G.multi, reward: 'sakura' },
  { id: 'n5', tier: 1, title: 'Bomb squad', goal: 'Detonate 2 bombs in one game', need: 2, val: () => G.bombs, reward: 'carbon' },
  { id: 'n6', tier: 1, title: 'Rising star', goal: 'Score 9500 points in one game', need: 9500, val: () => score },
  { id: 'h4', tier: 2, title: 'Quad clear', goal: 'Clear 4 lines with one block', need: 4, val: () => G.multi, reward: 'aurora' },
  { id: 'h5', tier: 2, title: 'Clean sweep', goal: 'Empty the whole board once', need: 1, val: () => G.sweeps, reward: 'steel' },
  { id: 'h6', tier: 2, title: 'Bonus hunter', goal: 'Collect 6 number bonuses in one game', need: 6, val: () => G.nums, reward: 'toxic' },
  { id: 'h7', tier: 2, title: 'Three grand', goal: 'Score 24000 points in one game', need: 24000, val: () => score, reward: 'ruby' },
  { id: 'v4', tier: 3, title: 'Double sweep', goal: 'Empty the whole board twice in one game', need: 2, val: () => G.sweeps, reward: 'crystal' },
  { id: 'v5', tier: 3, title: 'Combo king', goal: 'Reach a x8 combo', need: 8, val: () => gameBestCombo, reward: 'emerald' },
  { id: 'v6', tier: 3, title: 'Heavy hitter', goal: 'Score 44000 points in one game', need: 44000, val: () => score, reward: 'sapphire' },
  { id: 'x6', tier: 4, title: 'Perfectionist', goal: 'Empty the whole board 3 times in one game', need: 3, val: () => G.sweeps, reward: 'void' },
  { id: 'x7', tier: 4, title: 'Ten thousand', goal: 'Score 80000 points in one game', need: 80000, val: () => score, reward: 'diamond' },
  { id: 'x8', tier: 4, title: 'Five at once', goal: 'Clear 5 lines with one block', need: 5, val: () => G.multi, reward: 'dragon' },
  { id: 'x9', tier: 4, title: 'Unstoppable', goal: 'Reach a x12 combo', need: 12, val: () => gameBestCombo, reward: 'celestial' },
  { id: 'e7', tier: 0, title: 'Getting hot', goal: 'Reach a x3 streak', need: 3, val: () => gameBestCombo },
  { id: 'n7', tier: 1, title: 'Shield up', goal: 'Save a streak with your shield', need: 1, val: () => G.saves },
  { id: 'h8', tier: 2, title: 'Blazing', goal: 'Reach a x6 streak', need: 6, val: () => gameBestCombo },
  { id: 'x10', tier: 4, title: 'Shield master', goal: 'Save streaks twice in one game', need: 2, val: () => G.saves },
  { id: 'm1', tier: 5, title: 'Twenty thousand', goal: 'Score 160000 points in one game', need: 160000, val: () => score, reward: 'phoenix' },
  { id: 'm2', tier: 5, title: 'Eternal streak', goal: 'Reach a x20 streak', need: 20, val: () => gameBestCombo, reward: 'nebula' },
  { id: 'm3', tier: 5, title: 'Shield bearer', goal: 'Save streaks 4 times in one game', need: 4, val: () => G.saves, reward: 'eclipse' },
  { id: 'm4', tier: 5, title: 'Perfect run', goal: 'Empty the whole board 5 times in one game', need: 5, val: () => G.sweeps, reward: 'singularity' },
  { id: 'm5', tier: 5, title: 'Marathon', goal: 'Place 300 blocks in one game', need: 300, val: () => G.moves, reward: 'zenith' },
  { id: 'k1', tier: 1, title: 'Nap time', goal: 'Place 60 blocks in one game', need: 60, val: () => G.moves, reward: 'loaf' },
  { id: 'k2', tier: 1, title: 'If it fits', goal: 'Collect 4 number bonuses in one game', need: 4, val: () => G.nums, reward: 'catbox' },
  { id: 'k3', tier: 2, title: 'Judging you', goal: 'Reach a x5 streak', need: 5, val: () => gameBestCombo, reward: 'judgy' },
  { id: 'k4', tier: 3, title: 'Cucumber!', goal: 'Place 120 blocks in one game', need: 120, val: () => G.moves, reward: 'spooked' },
  { id: 'k5', tier: 4, title: 'Zoomies at 3 AM', goal: 'Reach a x10 streak', need: 10, val: () => gameBestCombo, reward: 'zoomies' },
  { id: 'd1', tier: 5, title: 'Iron will', goal: 'Score 48000 points in one game', need: 48000, val: () => score, reward: 'regent' },
  { id: 'd2', tier: 5, title: 'Iron and sorcery', goal: 'Empty the whole board 3 times without a bomb', need: 3, val: () => G.bombs ? 0 : G.sweeps, reward: 'sorcerer' },
  { id: 'x5', tier: 4, title: 'Pure',           goal: 'Score 20000 points without using a bomb',          need: 20000, val: () => G.bombs ? 0 : score }
];
const CH = Object.fromEntries(CHALLENGES.map(c => [c.id, c]));
const chalProgress = c => prog.chal[c.id] ? c.need : Math.min(c.need, prog.cbest[c.id] || 0);
/** Updates per-game counters after a block is placed (call once the board is synced). */
function trackGame(p, lines) {
  if (p.bomb) { G.bombs++; return; }
  G.moves++; G.lines += lines; prog.stats.blocks++;
  if (lines) {
    G.multi = Math.max(G.multi || 0, lines);
    if (p.cells.length === 5 && (p.w === 1 || p.h === 1)) G.line5++;
    if (p.cells.length === 9 && p.w === 3 && p.h === 3) G.sq3++;
    if (G.moves <= 15) G.early += lines;
  }
  if (fillRatio() >= 0.6) G.crowded++;
}
function checkChallenges() {
  CHALLENGES.forEach(c => {
    if (prog.chal[c.id]) return;
    const v = Math.min(c.need, c.val() || 0);
    if (v > (prog.cbest[c.id] || 0)) prog.cbest[c.id] = v;
    if (v >= c.need) completeChallenge(c);
  });
}
function completeChallenge(c) {
  if (prog.chal[c.id]) return;          // never pay out twice
  prog.chal[c.id] = true; Store.touch(true);
  if (c.reward) prog.unlocked[c.reward] = true;
  vibrate([30, 40, 30, 40, 60]);
  rewardQueue.push(c); if (!rewardBusy) nextReward();
}
const rewardQueue = []; let rewardBusy = false;
function nextReward() {
  const c = rewardQueue.shift(), box = $('reward');
  if (!c) { rewardBusy = false; return; }
  rewardBusy = true;
  box.dataset.tier = c.tier;
  $('rwT').textContent = c.title;
  $('rwS').textContent = c.reward ? 'Skin unlocked: ' + SKINS.find(k => k.id === c.reward).name : TIERS[c.tier] + ' challenge';
  const cv = $('rwCv'), g = cv.getContext('2d'); g.clearRect(0, 0, 96, 96);
  if (c.reward) ['#e8604c', '#5b8def', '#f2b441', '#3fb59a'].forEach((col, i) => { g.save(); g.translate(4 + (i % 2) * 44, 4 + (i >> 1) * 44); paintSkin(c.reward, g, 44, col); g.restore(); });
  else { g.strokeStyle = getComputedStyle(box).getPropertyValue('--tc') || '#fff'; g.lineWidth = 8; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(24, 50); g.lineTo(42, 68); g.lineTo(72, 30); g.stroke(); }
  sfx.clear(4);
  box.classList.add('show');
  setTimeout(() => { box.classList.remove('show'); setTimeout(nextReward, 450); }, 2600);
}

/* ==========================================================================
   Block shapes
   ========================================================================== */
const rect = (w, h) => { const c = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) c.push([x, y]); return c; };
const parseShape = rows => { const c = []; rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '#') c.push([x, y]); })); return c; };
const normalize = c => { const mx = Math.min(...c.map(a => a[0])), my = Math.min(...c.map(a => a[1])); return c.map(a => [a[0] - mx, a[1] - my]); };
const rotate90 = c => normalize(c.map(([x, y]) => [-y, x]));
const mirror = c => normalize(c.map(([x, y]) => [-x, y]));
const shapeKey = c => c.map(a => a.join(',')).sort().join(';');

const SHAPES = [];
let famCount = 0;
/** 0 (trivial) .. 1 (hardest): grows with block count, long spans and ragged outlines. Drives the dealer. */
function shapeTough(c) {
  const n = c.length, w = Math.max(...c.map(a => a[0])) + 1, h = Math.max(...c.map(a => a[1])) + 1;
  return clamp01((n - 1) / 8 + (Math.max(w, h) >= 4 ? 0.15 : 0) + (n / (w * h) < 0.7 ? 0.15 : 0));
}
/** Registers every unique rotation of a shape (all rotations share one family id). */
function addShape(cells, color, weight) {
  let c = normalize(cells); const seen = new Set(), fam = famCount++;
  for (let i = 0; i < 4; i++) {
    const k = shapeKey(c);
    if (!seen.has(k)) { seen.add(k); SHAPES.push({ cells: c, color, weight, id: SHAPES.length, fam, n: c.length, tough: shapeTough(c), solid: c.length >= 4 && c.length === (Math.max(...c.map(q => q[0])) + 1) * (Math.max(...c.map(q => q[1])) + 1) }); }
    c = rotate90(c);
  }
}
const L_SHAPE = parseShape(['#.', '#.', '##']), Z_SHAPE = parseShape(['##.', '.##']);
addShape(rect(2, 2), '#f2b441', 1.2);
addShape(rect(3, 3), '#e8604c', 0.4);
addShape(rect(3, 2), '#3fb59a', 0.9);
addShape(rect(4, 1), '#5b8def', 0.8);
addShape(rect(5, 1), '#b07ee0', 0.6);
addShape(L_SHAPE, '#8fbf5a', 0.5);
addShape(mirror(L_SHAPE), '#8fbf5a', 0.5);
addShape(Z_SHAPE, '#e87fa8', 0.7);
addShape(mirror(Z_SHAPE), '#e87fa8', 0.7);
addShape(parseShape(['###', '.#.']), '#52b7d9', 0.6);
/* small, flexible blocks: the backbone of beginner games and of every board recovery */
addShape(rect(1, 1), '#e87fa8', 0.55);
addShape(rect(2, 1), '#52b7d9', 0.8);
addShape(rect(3, 1), '#5b8def', 0.9);
addShape(parseShape(['#.', '##']), '#3fb59a', 0.9);

function makePiece(shape) {
  const numbered = rnd() < CFG.NUM_CHANCE;
  return {
    cells: shape.cells, color: shape.color, bomb: false, sid: shape.id, spI: -1, spK: 0,
    w: Math.max(...shape.cells.map(a => a[0])) + 1, h: Math.max(...shape.cells.map(a => a[1])) + 1,
    numI: numbered ? rnd() * shape.cells.length | 0 : -1, numV: 1 + (rnd() * 10 | 0)
  };
}
const makeBomb = () => ({ cells: [[0, 0]], color: 'bomb', bomb: true, sid: -1, w: 1, h: 1, numI: -1, numV: 0, spI: -1, spK: 0 });

/* ==========================================================================
   Audio (all sounds are synthesized, no asset files)
   ========================================================================== */
const audio = { ctx: null, music: null, sfx: null, timer: null, nextT: 0, step: 0 };
const midiToHz = m => 440 * Math.pow(2, (m - 69) / 12);
const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
const ARPEGGIO = [0, 1, 2, 1, 2, 1, 2, 1];

function initAudio() {
  if (audio.ctx) { if (audio.ctx.state === 'suspended') audio.ctx.resume(); return; }
  try {
    audio.ctx = new (window.AudioContext || window.webkitAudioContext)();
    audio.music = audio.ctx.createGain(); audio.sfx = audio.ctx.createGain();
    const comp = audio.ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.001; comp.release.value = 0.2;   // keeps stacked effects from getting loud
    audio.music.connect(audio.ctx.destination); audio.sfx.connect(comp); comp.connect(audio.ctx.destination);
    audio.sfx.gain.value = 0.9;
    audio.skin = audio.ctx.createGain();   // skin voices skip the compressor (its makeup gain re-inflates quiet sounds); levels are set by sndTrim + the voice budget
    audio.skin.connect(audio.ctx.destination); applyVolume();
  } catch (e) { audio.ctx = null; }
}
function applyVolume() {
  if (!audio.music) return;
  audio.music.gain.cancelScheduledValues(0);
  audio.music.gain.value = settings.volume * 0.7;
  if (audio.sfx) audio.sfx.gain.value = settings.sfxVol;
  if (audio.skin) audio.skin.gain.value = settings.sfxVol * 0.9;
}
function tone(freq, t, dur, type, vol, dest) {
  const o = audio.ctx.createOscillator(), g = audio.ctx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
}
function scheduleMusic() {
  const a = audio; if (!a.ctx) return;
  const beat = 60 / 92 / 2;
  while (a.nextT < a.ctx.currentTime + 0.45) {
    const bar = Math.floor(a.step / 8) % 4, i = a.step % 8, ch = CHORDS[bar];
    tone(midiToHz(ch[ARPEGGIO[i]] + 12), a.nextT, beat * 1.7, 'triangle', 0.22, a.music);
    if (i === 0) tone(midiToHz(ch[0] - 12), a.nextT, beat * 7.5, 'sine', 0.34, a.music);
    if (i === 4) tone(midiToHz(ch[0] - 5), a.nextT, beat * 3, 'sine', 0.18, a.music);
    if (i % 2 === 0 && Math.random() < 0.35) tone(midiToHz(ch[Math.random() * 3 | 0] + 24), a.nextT, beat * 2.5, 'sine', 0.1, a.music);
    a.step++; a.nextT += beat;
  }
}
function startMusic() {
  const a = audio;
  if (!a.ctx || a.timer || !settings.music) return;
  if (a.ctx.state === 'suspended') a.ctx.resume();
  applyVolume(); a.nextT = a.ctx.currentTime + 0.1; scheduleMusic();
  a.timer = setInterval(scheduleMusic, 120);
}
function stopMusic() {
  const a = audio;
  clearInterval(a.timer); a.timer = null;
  if (a.ctx && a.music) { a.music.gain.cancelScheduledValues(a.ctx.currentTime); a.music.gain.setTargetAtTime(0, a.ctx.currentTime, 0.04); }
}
const sfxReady = () => audio.ctx && settings.sfx && audio.ctx.state === 'running';
/** Cartoon cat voices made with the Web Audio API (no audio files). */
function catSound(kind) {
  if (!sfxReady()) return;
  const a = audio.ctx, out = audio.sfx, t = a.currentTime + 0.01;
  if (kind === 'hiss') {
    const n = Math.floor(a.sampleRate * 0.5), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = a.createBufferSource(), hp = a.createBiquadFilter(), g = a.createGain(); src.buffer = buf; hp.type = 'highpass'; hp.frequency.value = 3500;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.28, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.48); src.connect(hp); hp.connect(g); g.connect(out); src.start(t); return;
  }
  const one = (when, f0, f1, f2, dur, vol) => {
    const o = a.createOscillator(), bp = a.createBiquadFilter(), g = a.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, when); o.frequency.linearRampToValueAtTime(f1, when + dur * 0.35); o.frequency.exponentialRampToValueAtTime(f2, when + dur);
    bp.type = 'bandpass'; bp.Q.value = 3; bp.frequency.setValueAtTime(800, when); bp.frequency.linearRampToValueAtTime(1900, when + dur * 0.4); bp.frequency.linearRampToValueAtTime(900, when + dur);
    g.gain.setValueAtTime(0.0001, when); g.gain.linearRampToValueAtTime(vol, when + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(bp); bp.connect(g); g.connect(out); o.start(when); o.stop(when + dur + 0.05);
  };
  if (kind === 'mrrp') one(t, 380, 640, 520, 0.22, 0.5);
  else if (kind === 'mrow') one(t, 330, 300, 190, 0.75, 0.5);
  else if (kind === 'zoom') { one(t, 520, 900, 700, 0.15, 0.45); one(t + 0.17, 560, 980, 760, 0.15, 0.45); }
  else one(t, 500, 900, 400, 0.5, 0.5);
}
let catT = 0;
/** Cat skins sometimes meow and shout a caption when lines clear. */
function catVoice(lines, cx, cy) {
  const f = curFx(); if (!f.meow || calm() && !f.meow) return;
  const now = performance.now(); if (now - catT < 1400 && lines < 3) return;
  if (lines < 2 && Math.random() > 0.55) return;
  catT = now; catSound(f.meow);
  if (f.words && !calm()) floatText(f.words[(Math.random() * f.words.length) | 0], cx, cy + view.cell * 1.7, f.c[0], 22);
}
const sfx = {
  pick()  { if (sfxReady()) tone(620, audio.ctx.currentTime, 0.05, 'sine', 0.12, audio.sfx); },
  place() { if (!sfxReady() || SND.play('place')) return; const t = audio.ctx.currentTime; tone(220, t, 0.09, 'triangle', 0.3, audio.sfx); tone(330, t + 0.03, 0.08, 'sine', 0.18, audio.sfx); },
  clear(n) {
    if (!sfxReady() || SND.play('clear', n)) return; const t = audio.ctx.currentTime, notes = [72, 74, 76, 79, 81, 84, 88];
    for (let i = 0; i < Math.min(n + 3, 7); i++) tone(midiToHz(notes[i]), t + i * 0.06, 0.22, 'triangle', 0.24, audio.sfx);
  },
  perfect() { if (sfxReady() && !SND.play('perfect')) this.clear(6); },
  combo(c) { if (sfxReady() && !SND.play('combo', c)) this.clear(6); },
  bomb() {
    if (!sfxReady() || SND.play('special')) return;
    const c = audio.ctx, t = c.currentTime, len = c.sampleRate * 0.45, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(1400, t); f.frequency.exponentialRampToValueAtTime(90, t + 0.4);
    const g = c.createGain(); g.gain.value = 0.7;
    src.connect(f); f.connect(g); g.connect(audio.sfx); src.start(t);
    const o = c.createOscillator(), og = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.35);
    og.gain.setValueAtTime(0.5, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    o.connect(og); og.connect(audio.sfx); o.start(t); o.stop(t + 0.45);
  },
  over() { if (!sfxReady()) return; const t = audio.ctx.currentTime; [67, 64, 60, 55].forEach((m, i) => tone(midiToHz(m), t + i * 0.18, 0.3, 'triangle', 0.28, audio.sfx)); }
};
/** One-shot filtered noise for the special-block sounds. */
function sfxNoise(t, dur, vol, type, f0, f1, q) {
  const a = audio.ctx;
  if (!noiseBuf || noiseBuf.sampleRate !== a.sampleRate) { noiseBuf = a.createBuffer(1, Math.floor(a.sampleRate * 1.6), a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = noiseBuf; f.type = type; f.Q.value = q || 1; f.frequency.setValueAtTime(f0, t);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.value = 0.0001; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.02, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(audio.sfx); s.start(t, Math.random() * 0.4); s.stop(t + dur + 0.05);
}
function sfxOsc(t, dur, f0, f1, type, vol, lp, att) {
  const a = audio.ctx, o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  let n = o; if (lp) { const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(lp[0], t); f.frequency.exponentialRampToValueAtTime(lp[1], t + dur); o.connect(f); n = f; }
  g.gain.value = 0.0001; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (att || Math.min(0.03, dur / 3))); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(g); g.connect(audio.sfx); o.start(t); o.stop(t + dur + 0.05);
}
Object.assign(sfx, {
  fuse() { if (!sfxReady()) return; sfxNoise(audio.ctx.currentTime + 0.01, 0.32, 0.07, 'highpass', 5200, 7000); },
  blast() {
    if (!sfxReady()) return; const t = audio.ctx.currentTime + 0.01;
    sfxNoise(t, 0.7, 0.55, 'lowpass', 2000, 70); sfxOsc(t, 0.6, 130, 34, 'sine', 0.55); sfxNoise(t, 0.06, 0.3, 'highpass', 2500);
  },
  /** Rising electric charge. k scales the level (the short versus version is quieter). */
  charge(k) {
    if (!sfxReady()) return; const t = audio.ctx.currentTime + 0.01, d = k < 1 ? 0.55 : 1.0;
    sfxOsc(t, d, 70, 760, 'sawtooth', 0.15 * k, [250, 3200], d * 0.9); sfxNoise(t, d, 0.08 * k, 'bandpass', 400, 5200, 1.2);
    for (let i = 0; i < 7; i++) sfxNoise(t + d * (0.2 + 0.75 * Math.random()), 0.02, 0.1 * k, 'highpass', 4500);
  },
  thunder() {
    if (!sfxReady()) return; const t = audio.ctx.currentTime + 0.01;
    sfxNoise(t, 0.09, 0.5, 'highpass', 2200); sfxNoise(t, 1.2, 0.5, 'lowpass', 2800, 70); sfxOsc(t, 0.9, 95, 30, 'sine', 0.6); sfxNoise(t + 0.18, 0.5, 0.2, 'lowpass', 900, 120);
  },
  zap() { if (!sfxReady()) return; const t = audio.ctx.currentTime + 0.01; sfxNoise(t, 0.2, 0.25, 'highpass', 3000, 9000); sfxOsc(t, 0.16, 1800, 300, 'square', 0.1); }
});
const canVibrate = typeof navigator.vibrate === 'function';
function vibrate(pattern) { if (settings.vibration && canVibrate) { try { navigator.vibrate(pattern); } catch (e) { /* ignore */ } } }

/* ==========================================================================
   Board logic on row bitmasks + block dealer
   ========================================================================== */
let grid, nums, sp;                       // grid: colour per cell (0 = empty), nums: number bonus per cell
const occ = new Array(N).fill(0);     // occupancy mask per row, mirrors `grid`

function newBoard() {
  grid = Array.from({ length: N }, () => Array(N).fill(0));
  nums = Array.from({ length: N }, () => Array(N).fill(0));
  sp = Array.from({ length: N }, () => Array(N).fill(0));
  syncOccupancy();
}
let hasSpecial = false;
function syncOccupancy() {
  hasSpecial = !!sp && sp.some(r => r.some(Boolean));
  for (let y = 0; y < N; y++) { let m = 0; for (let x = 0; x < N; x++) if (grid[y][x]) m |= 1 << x; occ[y] = m; }
}
function rowMasks(p) {
  if (p.rows) return p.rows;
  const r = new Array(p.h).fill(0);
  p.cells.forEach(([x, y]) => { r[y] |= 1 << x; });
  return (p.rows = r);
}
function fitsOn(p, gx, gy, masks) {
  if (gx < 0 || gy < 0 || gx + p.w > N || gy + p.h > N) return false;
  const r = rowMasks(p);
  for (let i = 0; i < r.length; i++) if ((r[i] << gx) & masks[gy + i]) return false;
  return true;
}
function fits(p, gx, gy) {
  if (p.bomb) return gx >= 0 && gy >= 0 && gx < N && gy < N;
  return fitsOn(p, gx, gy, occ);
}
function canFitAnywhere(p) {
  if (p.bomb) return true;
  for (let y = 0; y <= N - p.h; y++) for (let x = 0; x <= N - p.w; x++) if (fitsOn(p, x, y, occ)) return true;
  return false;
}
/** Places a piece on a copy of the masks and applies line clears. */
function simulate(masks, p, gx, gy) {
  const g = masks.slice(), r = rowMasks(p);
  for (let i = 0; i < r.length; i++) g[gy + i] |= r[i] << gx;
  let cols = FULL, cleared = 0;
  for (let y = 0; y < N; y++) cols &= g[y];
  for (let y = 0; y < N; y++) if (g[y] === FULL) { cleared++; g[y] = 0; }
  if (cols) { cleared += popcount(cols); for (let y = 0; y < N; y++) g[y] &= ~cols; }
  return { masks: g, cleared };
}
/** Rows and columns that would complete if the piece were dropped here. */
function linesIf(p, gx, gy) {
  const g = occ.slice(), r = rowMasks(p);
  for (let i = 0; i < r.length; i++) g[gy + i] |= r[i] << gx;
  let cols = FULL; const rows = [], colsList = [];
  for (let y = 0; y < N; y++) { cols &= g[y]; if (g[y] === FULL) rows.push(y); }
  for (let x = 0; x < N; x++) if ((cols >> x) & 1) colsList.push(x);
  return { fr: rows, fc: colsList };
}
/** Depth-first search: can every piece be placed one after another, in any order? */
function solve(pieces, masks, budget) {
  if (!pieces.length) return true;
  for (let k = 0; k < pieces.length; k++) {
    if (pieces.findIndex(q => q.sid === pieces[k].sid) !== k) continue;   // identical shape already tried
    const p = pieces[k], rest = pieces.filter((_, j) => j !== k);
    for (let gy = 0; gy <= N - p.h; gy++) for (let gx = 0; gx <= N - p.w; gx++) {
      if (--budget.n < 0) return false;
      if (fitsOn(p, gx, gy, masks) && solve(rest, simulate(masks, p, gx, gy).masks, budget)) return true;
    }
  }
  return false;
}
const isSolvable = set => solve(set.filter(p => !p.bomb), occ.slice(), { n: CFG.SOLVER_BUDGET });
const isDealable = set => set.some(p => p.bomb) || isSolvable(set);
function canClearNow(set) {
  return set.some(p => {
    if (p.bomb) return false;
    for (let y = 0; y <= N - p.h; y++) for (let x = 0; x <= N - p.w; x++)
      if (fitsOn(p, x, y, occ) && simulate(occ, p, x, y).cleared > 0) return true;
    return false;
  });
}
const fillRatio = () => occ.reduce((a, m) => a + popcount(m), 0) / (N * N);

/* ---------- dealer: player-aware, fairness-first block generation ---------- */
let movesSinceClear = 0;    // how long the player has gone without clearing a line
let recentClears = [];      // 1/0 per recent move: did it clear anything? (skill estimate)
let trayRound = 0;          // index of the current tray; seeds the dealer in versus matches
let recentFam = [];         // shape families dealt lately, so awkward blocks are not repeated
let dealAvg = 0;            // moving average of one deal in ms; the dealer trims its search on slow phones
/** Live read of how the player is doing. Everything here moves in small, rate-limited steps. */
const pace = { D: 0.06, assist: 0, perf: 0.5, fails: 0, near: 0 };
const lerp = (a, b, t) => a + (b - a) * t;
const stepTo = (cur, target, max) => cur + Math.max(-max, Math.min(max, target - cur));
const profileOf = d => PROFILES.find(q => d < q.hi) || PROFILES[PROFILES.length - 1];

/** Remembers whether recent moves cleared lines; this is the dealer's estimate of player skill. */
function noteMove(cleared) { recentClears.push(cleared ? 1 : 0); if (recentClears.length > 10) recentClears.shift(); }

/** The band of difficulty the current game may use. Versus is fixed so both players face the same rules. */
function levelBounds() {
  if (mp.match) return [0.35, 0.35];
  const sel = PROFILES.find(q => q.id === settings.diff);
  if (sel) return [sel.lo, sel.hi];
  const g = prog.stats.sGames;                                   // the first games are always forgiving
  return [0, g < 3 ? 0.18 : g < 6 ? 0.3 : g < 10 ? 0.45 : 1];
}
/** Where the dealer starts: a chosen profile's middle, else the player's long-term rating. */
function anchorLevel() {
  if (mp.match) return 0.35;
  const sel = PROFILES.find(q => q.id === settings.diff);
  return sel ? (sel.lo + sel.hi) / 2 : prog.skill.r;
}
function resetPace() {
  const [lo, hi] = levelBounds();
  pace.D = Math.max(lo, Math.min(hi, anchorLevel())); pace.assist = 0; pace.perf = 0.5; pace.fails = 0; pace.near = 0; recentFam = [];
}
/** Called once per real deal: folds board pressure and recent play into smoothed assist and difficulty. */
function updatePace(fill, roomy) {
  const [lo, hi] = levelBounds();
  const dry = Math.min(movesSinceClear, 6) / 6;
  const raw = clamp01(0.40 * clamp01((fill - 0.42) / 0.33) + 0.20 * clamp01((3 - roomy) / 3) + 0.15 * dry + 0.10 * clamp01(pace.fails / 4) + 0.15 * clamp01(pace.near / 2));
  pace.assist = clamp01(stepTo(pace.assist, raw * (combo >= 3 ? 0.6 : 1), 0.12));   // a hot streak needs less help
  pace.fails *= 0.5; pace.near = Math.max(0, pace.near - 0.5);
  const adj = Math.max(-0.12, Math.min(0.12, (pace.perf - 0.45) * 0.5));              // thriving: harder, struggling: easier
  pace.D = stepTo(pace.D, Math.max(lo, Math.min(hi, anchorLevel() + adj)), 0.03);      // never more than 0.03 per deal
}
/** Called after every move with what just happened. */
function notePerf(cleared, fill) {
  pace.perf += ((cleared ? 0.55 : 0) + 0.45 * (1 - clamp01((fill - 0.2) / 0.6)) - pace.perf) * 0.15;
  pace.fails = Math.max(0, pace.fails - 1);
}
/** Long-term rating, moved a little after every finished solo game (auto difficulty only). */
const parScore = r => 250 + 3500 * r * r;
function updateRating() {
  if (mp.match || settings.diff !== 'auto') return;
  const r0 = prog.skill.r, ratio = score / parScore(r0);
  let d = 0;
  if (ratio > 1.1) d = Math.min(0.04, (ratio - 1.1) * 0.05);
  else if (ratio < 0.75) d = -Math.min(0.03, (0.75 - ratio) * 0.06);
  if (G.moves < 12) d -= 0.015;                                  // lost very quickly: ease off
  prog.skill.r = Math.max(0, Math.min(1, r0 + d));
}
const diffName = () => (settings.diff === 'auto' ? profileOf(Math.min(prog.skill.r, levelBounds()[1])).name + ' (auto)' : PROFILES.find(q => q.id === settings.diff).name);

/** Representative shapes used to measure how roomy a board still is. */
const PROBES = [[2, 2], [3, 2], [2, 3], [3, 3], [5, 1], [1, 5]].map(([w, h]) =>
  makePiece(SHAPES.find(sh => sh.cells.length === w * h && Math.max(...sh.cells.map(c => c[0])) === w - 1 && Math.max(...sh.cells.map(c => c[1])) === h - 1)));
function roominess(m) {
  let ok = 0;
  for (const p of PROBES) {
    let fit = false;
    for (let y = 0; y <= N - p.h && !fit; y++) for (let x = 0; x <= N - p.w; x++) if (fitsOn(p, x, y, m)) { fit = true; break; }
    if (fit) ok++;
  }
  return ok;
}
/** Board health, lower is better: sealed pockets, ragged rows, near-complete rows and total fill. */
function boardCost(m) {
  let filled = 0, pockets = 0, transitions = 0, nearFull = 0;
  for (let y = 0; y < N; y++) {
    const row = m[y], n = popcount(row);
    filled += n; if (n >= 6) nearFull++;
    const up = y > 0 ? m[y - 1] : FULL, down = y < N - 1 ? m[y + 1] : FULL;
    const leftBlocked = ((row << 1) | 1) & FULL, rightBlocked = (row >> 1) | (1 << (N - 1));
    pockets += popcount(~row & FULL & leftBlocked & rightBlocked & up & down);
    transitions += popcount((row ^ (row >> 1)) & (FULL >> 1));
  }
  return pockets * 5 + transitions * 0.35 + filled * 0.5 - nearFull * 0.5;
}
const SEEN = new Uint8Array(N * N), STK = new Uint8Array(N * N);
/** Fragmentation: empty cells stuck in pockets of one or two cells, which nothing but a dot or a domino can use. */
function deadCells(m) {
  SEEN.fill(0); let dead = 0;
  for (let s0 = 0; s0 < N * N; s0++) {
    if (SEEN[s0] || (m[(s0 / N) | 0] >> (s0 % N)) & 1) continue;
    let sp = 0, size = 0; STK[sp++] = s0; SEEN[s0] = 1;
    while (sp) {
      const c = STK[--sp], cy = (c / N) | 0, cx = c % N; size++;
      if (cx > 0 && !SEEN[c - 1] && !((m[cy] >> (cx - 1)) & 1)) { SEEN[c - 1] = 1; STK[sp++] = c - 1; }
      if (cx < N - 1 && !SEEN[c + 1] && !((m[cy] >> (cx + 1)) & 1)) { SEEN[c + 1] = 1; STK[sp++] = c + 1; }
      if (cy > 0 && !SEEN[c - N] && !((m[cy - 1] >> cx) & 1)) { SEEN[c - N] = 1; STK[sp++] = c - N; }
      if (cy < N - 1 && !SEEN[c + N] && !((m[cy + 1] >> cx) & 1)) { SEEN[c + N] = 1; STK[sp++] = c + N; }
    }
    if (size <= 2) dead += size;
  }
  return dead;
}
function placements(p, masks) {
  let n = 0;
  for (let y = 0; y <= N - p.h; y++) for (let x = 0; x <= N - p.w; x++) if (fitsOn(p, x, y, masks)) n++;
  return n;
}
/**
 * Bounded look-ahead over one set: tries every piece order and keeps the best few placements per piece
 * (beam search). Reports how flexible the set is on this board and how good the best resulting board is.
 */
function analyzeSet(set) {
  const pieces = set.filter(p => !p.bomb), mob = pieces.map(p => placements(p, occ));
  let cost = Infinity, cleared = 0, room = 0, clearNow = false;
  const walk = (rest, masks, done, depth) => {
    if (!rest.length) {
      const rm = roominess(masks), c = boardCost(masks) + deadCells(masks) * 2.2 - done * 6 + (PROBES.length - rm) * 3;
      if (c < cost) { cost = c; room = rm; }
      if (done > cleared) cleared = done;
      return;
    }
    for (let k = 0; k < rest.length; k++) {
      if (rest.findIndex(q => q.sid === rest[k].sid) !== k) continue;
      const p = rest[k], others = rest.filter((_, j) => j !== k), options = [];
      for (let gy = 0; gy <= N - p.h; gy++) for (let gx = 0; gx <= N - p.w; gx++) {
        if (!fitsOn(p, gx, gy, masks)) continue;
        const sim = simulate(masks, p, gx, gy);
        if (depth === 0 && sim.cleared > 0) clearNow = true;
        options.push({ masks: sim.masks, cleared: sim.cleared, cost: boardCost(sim.masks) - sim.cleared * 6 });
      }
      options.sort((a, b) => a.cost - b.cost);
      for (let i = 0; i < Math.min(CFG.BEAM, options.length); i++) walk(others, options[i].masks, done + options[i].cleared, depth + 1);
    }
  };
  walk(pieces, occ.slice(), 0, 0);
  let big = 0, tough = 0;
  pieces.forEach(p => { const sh = SHAPES[p.sid]; if (sh.n >= 6) big++; tough += sh.tough; });
  return { set, mob, minMob: mob.length ? Math.min(...mob) : 99, cost: isFinite(cost) ? cost : 99, cleared, room, clearNow, big, tough: pieces.length ? tough / pieces.length : 0 };
}
/** 0..1: how comfortable a set is to play on this board (flexibility, board after the best plan, clear chances). */
function playability(c, lo, span) {
  const costN = 1 - clamp01((c.cost - lo) / span), clearN = clamp01(c.cleared / 2) * 0.7 + (c.clearNow ? 0.3 : 0);
  return 0.28 * clamp01(c.minMob / 8) + 0.27 * costN + 0.20 * clearN + 0.15 * (c.room / PROBES.length) + 0.10 * (1 - c.tough);
}
/** Hard fairness rules. `lvl` relaxes them step by step on very crowded boards; level 3 only demands solvability. */
function passes(c, lvl, D, fill) {
  if (lvl >= 3) return true;
  const floor = fill > 0.55 ? 1 : Math.max(1, Math.round(lerp(6, 2, D)) - lvl * 2);
  const bigCap = (fill < 0.35 ? (D < 0.4 ? 2 : 3) : fill < 0.5 ? (D < 0.4 ? 1 : 2) : (D < 0.6 ? 0 : 1)) + lvl;
  if (c.minMob < (lvl >= 2 ? 1 : floor)) return false;
  return lvl >= 2 || c.big <= bigCap;
}
/** Sampling weight of a shape for the current difficulty and board; small blocks dominate at low D, variety at high D. */
function shapeWeight(sh, D, fill, set) {
  const t = sh.tough, f = 1 - D;
  let w = sh.weight * (1 + f * (2.2 * (1 - t) - 0.7 * t)) * (1 + D * 0.5 * t);
  if (sh.n <= 3) w *= 1 - 0.75 * clamp01((D - 0.45) / 0.55);              // experts rarely get trivial blocks
  w *= 1 - clamp01((fill - 0.45) / 0.3) * t * (0.6 - 0.3 * D);             // fewer big blocks on crowded boards
  for (const f2 of recentFam) if (f2 === sh.fam) w *= 0.45;                // do not repeat what was just dealt
  if (set.some(q => !q.bomb && SHAPES[q.sid].fam === sh.fam)) w *= 0.3;    // or repeat inside one set
  // the solid boxes (2x2, 3x2, 3x3) are the signature blocks: every level keeps seeing them unless the board is nearly full
  if (sh.solid && fill < 0.6) w = Math.max(w, sh.weight * (sh.n >= 9 ? 10 : 3));
  return Math.max(w, 0.01);
}
function pickShape(fill, set, D) {
  let total = 0; const ws = SHAPES.map(sh => { const w = shapeWeight(sh, D, fill, set); total += w; return w; });
  let r = rnd() * total;
  for (let i = 0; i < SHAPES.length; i++) { r -= ws[i]; if (r <= 0) return SHAPES[i]; }
  return SHAPES[0];
}
/** Shapes that would complete a row or column somewhere on the current board. */
function findClearers(D) {
  const out = [], maxT = lerp(0.7, 1, D);
  for (const sh of SHAPES) {
    if (sh.tough > maxT) continue;
    const pr = sh.probe || (sh.probe = { cells: sh.cells, w: Math.max(...sh.cells.map(c => c[0])) + 1, h: Math.max(...sh.cells.map(c => c[1])) + 1 });
    let hit = false;
    for (let y = 0; y <= N - pr.h && !hit; y++) for (let x = 0; x <= N - pr.w; x++) if (fitsOn(pr, x, y, occ) && simulate(occ, pr, x, y).cleared > 0) { hit = true; break; }
    if (hit) out.push(sh);
  }
  return out;
}
/** Generates several candidate sets, discards unfair ones, and picks the one closest to the comfort target. */
function dealFair(fill) {
  const D = pace.D, assist = pace.assist;
  let attempts = Math.min(dealAvg > 35 ? 3 : dealAvg > 18 ? 5 : 99, Math.round(lerp(10, 8, D)) + (assist > 0.4 ? 4 : 0));
  if (fill < 0.2) attempts = Math.min(attempts, 4);
  const clearers = fill > 0.25 ? findClearers(D) : [], helpP = clearers.length ? clamp01(0.5 * (1 - D) + 0.7 * assist) : 0;
  const cands = [];
  for (let t = 0; t < attempts; t++) {
    const cand = [], inject = helpP > 0 && rnd() < helpP;
    if (inject) cand.push(makePiece(clearers[rnd() * clearers.length | 0]));
    while (cand.length < 3) cand.push(makePiece(pickShape(fill, cand, D)));
    if (inject) { const j = rnd() * 3 | 0, tmp = cand[0]; cand[0] = cand[j]; cand[j] = tmp; }
    if (isSolvable(cand)) cands.push(analyzeSet(cand));
  }
  if (!cands.length) {                                             // crowded board: fall back to the smallest blocks
    const small = SHAPES.filter(sh => sh.n <= 3);
    for (let t = 0; t < 30; t++) {
      const cand = [0, 1, 2].map(() => makePiece(small[rnd() * small.length | 0]));
      if (isSolvable(cand)) return cand;
    }
    return [0, 1, 2].map(() => makePiece(small[rnd() * small.length | 0]));
  }
  let lo = Infinity, hiC = -Infinity;
  cands.forEach(c => { lo = Math.min(lo, c.cost); hiC = Math.max(hiC, c.cost); });
  const span = Math.max(hiC - lo, 1);
  cands.forEach(c => { c.P = playability(c, lo, span); });
  let pool = cands;
  for (let lvl = 0; lvl <= 3; lvl++) { pool = cands.filter(c => passes(c, lvl, D, fill)); if (pool.length) break; }
  const T = clamp01(lerp(0.85, 0.45, D) + assist * 0.3 * (1 - 0.5 * D));      // comfort target; closer to 1 means gentler
  const ws = pool.map(c => 0.02 + Math.exp(-Math.pow((c.P - T) / 0.13, 2)));  // soft pick keeps variety and randomness
  let r = rnd() * ws.reduce((a, b) => a + b, 0), pick = pool[pool.length - 1];
  for (let i = 0; i < pool.length; i++) { r -= ws[i]; if (r <= 0) { pick = pool[i]; break; } }
  if (pick.minMob <= 1 || fill > 0.8) pace.near++;
  return pick.set;
}
/** Cheap check that a pre-dealt (NEXT) set is still fair on the board as it is now. */
function quickVet(set) {
  const ps = set.filter(p => !p.bomb);
  if (!ps.length) return true;
  if (!isSolvable(set)) return false;
  let big = 0, minMob = 99;
  ps.forEach(p => { minMob = Math.min(minMob, placements(p, occ)); if (SHAPES[p.sid].n >= 6) big++; });
  return passes({ minMob, big }, 1, pace.D, fillRatio());
}
/**
 * Deals three blocks. With `preview` the set is a quick, difficulty-weighted guess (used for NEXT);
 * otherwise the board is analysed and the fairest of several candidate sets is chosen.
 * `round` seeds the generator in versus matches so both players draw from the same stream.
 */
function dealSet(preview, round) {
  rnd = mp.match && round !== undefined ? seedFor(mp.seed, round * 2 + (preview ? 1 : 0)) : Math.random;
  const t0 = performance.now(), fill = fillRatio();
  let set;
  if (preview && mp.match) {          // versus: both players must see identical, board-independent pieces
    set = [];
    for (let i = 0; i < 3; i++) set.push(makePiece(pickShape(fill, set, pace.D)));
  } else {
    updatePace(fill, roominess(occ));
    set = dealFair(fill);
    set.forEach(p => { if (!p.bomb) recentFam.push(SHAPES[p.sid].fam); });
    while (recentFam.length > 6) recentFam.shift();
  }
  if (rnd() < lerp(0.07, 0.04, pace.D)) set[rnd() * 3 | 0] = makeBomb();
  applySpecials(set, round !== undefined ? round : 0);
  rnd = Math.random;
  if (!preview || !mp.match) dealAvg = dealAvg ? dealAvg * 0.7 + (performance.now() - t0) * 0.3 : performance.now() - t0;
  return set;
}

/* ==========================================================================
   Rendering: sprites, skins, board
   ========================================================================== */
const view = {
  board: $('board'), ctx: $('board').getContext('2d'), app: $('app'),
  slots: [...document.querySelectorAll('.slot')], nextCanvases: [...document.querySelectorAll('.nbox canvas')],
  size: 300, cell: 37, dpr: 1, bg: null, rect: null
};
const bctx = view.ctx;
const sprites = new Map();
let dirty = true, animUntil = 0;
const kick = (ms = 0) => { dirty = true; if (ms) animUntil = Math.max(animUntil, performance.now() + ms); };

function roundRect(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function shade(hex, a) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = Math.abs(a), f = a < 0 ? 0 : 255;
  r = Math.round(r + (f - r) * t); g = Math.round(g + (f - g) * t); b = Math.round(b + (f - b) * t);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

/** Shared parts for the cat skins (original cartoon cats). c is the fur colour, so each block shape keeps its own colour. */
function catHead(g, s, c, spiky) {
  const dk = shade(c, -0.5), lw = Math.max(1.2, s * 0.045);
  g.lineJoin = 'round'; g.lineWidth = lw; g.strokeStyle = dk;
  const ear = (a, fill) => { g.beginPath(); g.moveTo(s * a[0], s * a[1]); g.lineTo(s * a[2], s * a[3]); g.lineTo(s * a[4], s * a[5]); g.closePath(); g.fillStyle = fill; g.fill(); if (fill !== '#ffb3c7') g.stroke(); };
  const e1 = spiky ? [[0.08, 0.4, 0.06, 0.02, 0.4, 0.22], [0.92, 0.4, 0.94, 0.02, 0.6, 0.22]] : [[0.1, 0.38, 0.14, 0.04, 0.4, 0.2], [0.9, 0.38, 0.86, 0.04, 0.6, 0.2]];
  e1.forEach(a => ear(a, shade(c, -0.1)));
  [[0.18, 0.31, 0.2, 0.12, 0.34, 0.22], [0.82, 0.31, 0.8, 0.12, 0.66, 0.22]].forEach(a => ear(a, '#ffb3c7'));
  const gr = g.createLinearGradient(0, s * 0.15, 0, s);
  gr.addColorStop(0, shade(c, 0.3)); gr.addColorStop(0.5, c); gr.addColorStop(1, shade(c, -0.18));
  if (spiky) {
    g.beginPath(); for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, r = i % 2 ? 0.43 : 0.52; g.lineTo(s * 0.5 + Math.cos(a) * r * s * 1.02, s * 0.58 + Math.sin(a) * r * s * 0.84); } g.closePath();
  } else roundRect(g, 1.5, s * 0.17, s - 3, s * 0.8, s * 0.3);
  g.fillStyle = gr; g.fill(); g.stroke();
}
function catNose(g, s) {
  g.fillStyle = '#ff7fa6'; g.beginPath(); g.moveTo(s * 0.46, s * 0.58); g.lineTo(s * 0.54, s * 0.58); g.lineTo(s * 0.5, s * 0.63); g.closePath(); g.fill();
}
function catWhiskers(g, s, a) {
  g.strokeStyle = 'rgba(255,255,255,' + (a || 0.75) + ')'; g.lineWidth = Math.max(1, s * 0.025); g.lineCap = 'round';
  [[0.3, 0.64, 0.06, 0.58], [0.3, 0.68, 0.06, 0.7], [0.7, 0.64, 0.94, 0.58], [0.7, 0.68, 0.94, 0.7]].forEach(w => { g.beginPath(); g.moveTo(s * w[0], s * w[1]); g.lineTo(s * w[2], s * w[3]); g.stroke(); });
}
const SKIN_PAINTERS = {
  classic(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.16); g.fillStyle = c; g.fill();
    const gr = g.createLinearGradient(0, 0, 0, s);
    gr.addColorStop(0, 'rgba(255,255,255,.18)'); gr.addColorStop(0.55, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,.18)');
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.16); g.fillStyle = gr; g.fill();
    roundRect(g, 1.5, 1.5, s - 3, s - 3, s * 0.15); g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 1; g.stroke();
  },
  candy(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.32);
    const gr = g.createRadialGradient(s * 0.38, s * 0.3, s * 0.05, s * 0.5, s * 0.5, s * 0.72);
    gr.addColorStop(0, shade(c, 0.6)); gr.addColorStop(0.45, c); gr.addColorStop(1, shade(c, -0.3));
    g.fillStyle = gr; g.fill(); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = Math.max(1.5, s * 0.05); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.ellipse(s * 0.3, s * 0.26, s * 0.13, s * 0.07, -0.6, 0, 7); g.fill();
  },
  neon(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.18); g.fillStyle = 'rgba(10,12,18,.94)'; g.fill();
    g.shadowColor = c; g.shadowBlur = s * 0.22; g.strokeStyle = c; g.lineWidth = Math.max(2, s * 0.07);
    roundRect(g, s * 0.12, s * 0.12, s * 0.76, s * 0.76, s * 0.14); g.stroke(); g.shadowBlur = 0;
    roundRect(g, s * 0.28, s * 0.28, s * 0.44, s * 0.44, s * 0.08); g.globalAlpha = 0.55; g.fillStyle = c; g.fill(); g.globalAlpha = 1;
  },
  glass(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.22); g.globalAlpha = 0.55; g.fillStyle = c; g.fill(); g.globalAlpha = 1;
    const gr = g.createLinearGradient(0, 0, s, s);
    gr.addColorStop(0, 'rgba(255,255,255,.65)'); gr.addColorStop(0.5, 'rgba(255,255,255,.05)'); gr.addColorStop(1, 'rgba(255,255,255,.25)');
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.22); g.fillStyle = gr; g.fill();
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = Math.max(1.5, s * 0.045); g.stroke();
  },
  pixel(g, s, c) {
    const p = Math.max(2, Math.round(s / 8));
    g.fillStyle = shade(c, -0.5); g.fillRect(1, 1, s - 2, s - 2);
    g.fillStyle = c; g.fillRect(1 + p, 1 + p, s - 2 - p * 2, s - 2 - p * 2);
    g.fillStyle = shade(c, 0.55); g.fillRect(1 + p, 1 + p, p * 2, p); g.fillRect(1 + p, 1 + p, p, p * 2);
    g.fillStyle = shade(c, -0.3); g.fillRect(s - 1 - p * 3, s - 1 - p * 2, p * 2, p); g.fillRect(s - 1 - p * 2, s - 1 - p * 3, p, p * 2);
    g.clearRect(1, 1, p, p); g.clearRect(s - 1 - p, 1, p, p); g.clearRect(1, s - 1 - p, p, p); g.clearRect(s - 1 - p, s - 1 - p, p, p);
  },
  wood(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.1); g.fillStyle = '#b9824a'; g.fill();
    g.globalAlpha = 0.3; g.fillStyle = c; g.fill(); g.globalAlpha = 1;
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.1); g.clip();
    g.strokeStyle = 'rgba(70,38,12,.38)'; g.lineWidth = Math.max(1, s * 0.03);
    for (let i = 1; i < 5; i++) { const y = s * i / 5; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(s * 0.3, y - s * 0.06, s * 0.65, y + s * 0.06, s, y); g.stroke(); }
    g.restore();
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.1); g.strokeStyle = 'rgba(60,30,10,.75)'; g.lineWidth = Math.max(1.5, s * 0.06); g.stroke();
    g.fillStyle = 'rgba(40,20,5,.55)';
    [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]].forEach(([x, y]) => { g.beginPath(); g.arc(s * x, s * y, s * 0.04, 0, 7); g.fill(); });
  },
  gold(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.16);
    const gr = g.createLinearGradient(0, 0, s, s);
    gr.addColorStop(0, '#fff1a8'); gr.addColorStop(0.35, '#f5c542'); gr.addColorStop(0.7, '#b8860b'); gr.addColorStop(1, '#f5c542');
    g.fillStyle = gr; g.fill(); g.strokeStyle = '#8a6508'; g.lineWidth = Math.max(1.5, s * 0.05); g.stroke();
    roundRect(g, s * 0.16, s * 0.16, s * 0.68, s * 0.68, s * 0.1); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = Math.max(1, s * 0.035); g.stroke();
    g.beginPath(); g.arc(s / 2, s / 2, s * 0.14, 0, 7); g.fillStyle = c; g.fill();
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = Math.max(1, s * 0.03); g.stroke();
  },
  ice(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.12);
    const gr = g.createLinearGradient(0, 0, s, s);
    gr.addColorStop(0, shade(c, 0.75)); gr.addColorStop(1, shade(c, 0.15));
    g.fillStyle = gr; g.fill();
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.12); g.clip();
    g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(s, 0); g.lineTo(s * 0.5, s * 0.5); g.closePath(); g.fill();
    g.fillStyle = 'rgba(10,40,90,.16)'; g.beginPath(); g.moveTo(0, s); g.lineTo(s, s); g.lineTo(s * 0.5, s * 0.5); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = Math.max(1, s * 0.03);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(s * 0.5, s * 0.5); g.lineTo(s, 0); g.moveTo(s * 0.5, s * 0.5); g.lineTo(s * 0.5, s); g.stroke();
    g.restore();
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.12); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = Math.max(1.5, s * 0.045); g.stroke();
  },
  lava(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.14); g.clip();
    const bg = g.createLinearGradient(0, 0, 0, s); bg.addColorStop(0, '#2a1c1a'); bg.addColorStop(1, '#140c0b');
    g.fillStyle = bg; g.fillRect(0, 0, s, s);
    g.shadowColor = c; g.shadowBlur = s * 0.2; g.strokeStyle = c; g.lineWidth = Math.max(1.5, s * 0.07); g.lineJoin = 'round'; g.lineCap = 'round';
    g.beginPath(); g.moveTo(s * 0.1, s * 0.3); g.lineTo(s * 0.38, s * 0.42); g.lineTo(s * 0.3, s * 0.7); g.lineTo(s * 0.62, s * 0.78); g.lineTo(s * 0.9, s * 0.6);
    g.moveTo(s * 0.38, s * 0.42); g.lineTo(s * 0.7, s * 0.22); g.stroke(); g.shadowBlur = 0;
    g.restore();
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.14); g.strokeStyle = shade(c, -0.35); g.lineWidth = Math.max(1.5, s * 0.05); g.stroke();
  },
  circuit(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.1); g.fillStyle = '#0d241c'; g.fill();
    g.strokeStyle = c; g.lineWidth = Math.max(1.5, s * 0.055); g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(s * 0.12, s * 0.3); g.lineTo(s * 0.4, s * 0.3); g.lineTo(s * 0.4, s * 0.62); g.lineTo(s * 0.78, s * 0.62);
    g.moveTo(s * 0.62, s * 0.12); g.lineTo(s * 0.62, s * 0.4); g.lineTo(s * 0.88, s * 0.4);
    g.moveTo(s * 0.22, s * 0.88); g.lineTo(s * 0.22, s * 0.62); g.stroke();
    g.fillStyle = c;
    [[0.4, 0.3], [0.78, 0.62], [0.88, 0.4], [0.62, 0.12], [0.22, 0.88]].forEach(([x, y]) => { g.beginPath(); g.arc(s * x, s * y, s * 0.06, 0, 7); g.fill(); });
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.1); g.strokeStyle = shade(c, -0.4); g.lineWidth = Math.max(1.5, s * 0.045); g.stroke();
  },
  brick(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.08); g.clip();
    g.fillStyle = shade(c, -0.3); g.fillRect(0, 0, s, s);
    const rows = 3, h = s / rows;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? s * 0.25 : 0;
      for (let x = -off; x < s; x += s * 0.5) { g.fillStyle = shade(c, r % 2 ? -0.1 : 0.05); g.fillRect(x + 1.5, r * h + 1.5, s * 0.5 - 3, h - 3); }
    }
    g.restore();
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.08); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = Math.max(1.5, s * 0.05); g.stroke();
  },
  bubble(g, s, c) {
    const r = s * 0.46;
    g.beginPath(); g.arc(s / 2, s / 2, r, 0, 7);
    const gr = g.createRadialGradient(s * 0.4, s * 0.36, s * 0.04, s / 2, s / 2, r);
    gr.addColorStop(0, shade(c, 0.7)); gr.addColorStop(0.55, c); gr.addColorStop(1, shade(c, -0.35));
    g.fillStyle = gr; g.fill();
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(1.2, s * 0.035); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(s * 0.36, s * 0.3, s * 0.12, s * 0.07, -0.7, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.ellipse(s * 0.62, s * 0.72, s * 0.1, s * 0.05, -0.7, 0, 7); g.fill();
  },
  sunset(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.14); g.clip();
    const gr = g.createLinearGradient(0, 0, 0, s);
    gr.addColorStop(0, shade(c, 0.55)); gr.addColorStop(0.5, c); gr.addColorStop(1, shade(c, -0.5));
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.arc(s * 0.5, s * 0.52, s * 0.2, 0, 7); g.fill();
    g.fillStyle = 'rgba(0,0,0,.28)';
    for (let i = 0; i < 4; i++) g.fillRect(0, s * (0.58 + i * 0.1), s, s * (0.02 + i * 0.012));
    g.restore();
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.14); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = Math.max(1.2, s * 0.04); g.stroke();
  },
  obsidian(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.1);
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#2b2f38'); gr.addColorStop(1, '#0a0b0e');
    g.fillStyle = gr; g.fill();
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.1); g.clip();
    g.fillStyle = shade(c, 0.1); g.globalAlpha = 0.28; g.beginPath(); g.moveTo(0, s); g.lineTo(s * 0.55, 0); g.lineTo(s, 0); g.lineTo(s * 0.45, s); g.closePath(); g.fill(); g.globalAlpha = 1;
    g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = Math.max(1, s * 0.03); g.beginPath(); g.moveTo(0, s * 0.62); g.lineTo(s * 0.62, 0); g.stroke();
    g.restore();
    roundRect(g, 1.5, 1.5, s - 3, s - 3, s * 0.1); g.strokeStyle = c; g.lineWidth = Math.max(1.5, s * 0.06); g.stroke();
    roundRect(g, s * 0.2, s * 0.2, s * 0.6, s * 0.6, s * 0.06); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = Math.max(1, s * 0.025); g.stroke();
  },
  prism(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.1); g.clip();
    const gr = g.createLinearGradient(0, 0, s, s);
    ['#ff5d73', '#ffb347', '#f6f06a', '#5fe3a1', '#5bb8ff', '#b57bee'].forEach((col, i, a) => gr.addColorStop(i / (a.length - 1), col));
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(255,255,255,.34)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(s, 0); g.lineTo(s * 0.5, s * 0.5); g.closePath(); g.fill();
    g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.moveTo(0, s); g.lineTo(s, s); g.lineTo(s * 0.5, s * 0.5); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = Math.max(1, s * 0.03); g.beginPath(); g.moveTo(0, 0); g.lineTo(s, s); g.moveTo(s, 0); g.lineTo(0, s); g.stroke();
    g.restore();
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.1); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = Math.max(1.5, s * 0.045); g.stroke();
  },
  galaxy(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.16); g.clip();
    const bg = g.createRadialGradient(s * 0.4, s * 0.4, 0, s * 0.5, s * 0.5, s * 0.8);
    bg.addColorStop(0, '#2a1d6e'); bg.addColorStop(1, '#05030f'); g.fillStyle = bg; g.fillRect(0, 0, s, s);
    const nb = g.createRadialGradient(s * 0.68, s * 0.34, 0, s * 0.68, s * 0.34, s * 0.55);
    nb.addColorStop(0, c); nb.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = 0.65; g.fillStyle = nb; g.fillRect(0, 0, s, s); g.globalAlpha = 1;
    g.fillStyle = '#ffffff';
    [[0.2, 0.25, 0.035], [0.72, 0.2, 0.025], [0.45, 0.62, 0.03], [0.82, 0.78, 0.035], [0.24, 0.8, 0.025], [0.6, 0.45, 0.02]]
      .forEach(([x, y, r]) => { g.beginPath(); g.arc(s * x, s * y, s * r, 0, 7); g.fill(); });
    g.restore();
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.16); g.strokeStyle = c; g.globalAlpha = 0.7; g.lineWidth = Math.max(1.5, s * 0.045); g.stroke(); g.globalAlpha = 1;
  },
  jade(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.2); g.clip();
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, shade(c, 0.45)); gr.addColorStop(0.5, shade(c, -0.05)); gr.addColorStop(1, shade(c, -0.42));
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    g.globalAlpha = 0.24; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(s * 0.35, s * 0.3, s * 0.34, s * 0.16, -0.5, 0, 7); g.fill();
    g.globalAlpha = 0.2; g.fillStyle = shade(c, -0.65); g.beginPath(); g.ellipse(s * 0.68, s * 0.72, s * 0.3, s * 0.14, -0.4, 0, 7); g.fill(); g.globalAlpha = 1;
    g.strokeStyle = 'rgba(255,255,255,.38)'; g.lineWidth = Math.max(1, s * 0.025); g.lineCap = 'round';
    g.beginPath(); g.moveTo(s * 0.1, s * 0.72); g.bezierCurveTo(s * 0.3, s * 0.5, s * 0.5, s * 0.82, s * 0.9, s * 0.4); g.stroke();
    g.restore();
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.2); g.strokeStyle = shade(c, -0.58); g.lineWidth = Math.max(1.5, s * 0.06); g.stroke();
    roundRect(g, s * 0.1, s * 0.1, s * 0.8, s * 0.8, s * 0.14); g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = Math.max(1, s * 0.03); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(s * 0.27, s * 0.22, s * 0.1, s * 0.05, -0.6, 0, 7); g.fill();
  },
  marble(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.1); g.clip();
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#fbfbfd'); gr.addColorStop(1, '#d6d9e1'); g.fillStyle = gr; g.fillRect(0, 0, s, s);
    g.globalAlpha = 0.26; g.fillStyle = c; g.fillRect(0, 0, s, s); g.globalAlpha = 1;
    g.strokeStyle = 'rgba(80,86,102,.55)'; g.lineWidth = Math.max(1, s * 0.03); g.lineCap = 'round';
    g.beginPath(); g.moveTo(s * 0.05, s * 0.35); g.bezierCurveTo(s * 0.3, s * 0.2, s * 0.45, s * 0.6, s * 0.7, s * 0.45); g.bezierCurveTo(s * 0.82, s * 0.38, s * 0.9, s * 0.5, s, s * 0.42); g.stroke();
    g.lineWidth = Math.max(0.8, s * 0.018); g.globalAlpha = 0.7;
    g.beginPath(); g.moveTo(s * 0.4, s * 0.55); g.lineTo(s * 0.32, s * 0.86); g.moveTo(s * 0.62, s * 0.46); g.lineTo(s * 0.7, s * 0.12); g.stroke(); g.globalAlpha = 1;
    g.restore();
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.1); g.strokeStyle = shade(c, -0.15); g.lineWidth = Math.max(1.5, s * 0.07); g.stroke();
    roundRect(g, s * 0.1, s * 0.1, s * 0.8, s * 0.8, s * 0.06); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = Math.max(1, s * 0.03); g.stroke();
  },
  steel(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.12); g.clip();
    const gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, '#e6eaf0'); gr.addColorStop(0.5, '#9aa3b0'); gr.addColorStop(1, '#656e7d'); g.fillStyle = gr; g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 1;
    for (let y = s * 0.08; y < s; y += Math.max(2, s * 0.07)) { g.beginPath(); g.moveTo(0, y); g.lineTo(s, y); g.stroke(); }
    g.fillStyle = c; g.fillRect(0, s * 0.4, s, s * 0.2);
    g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(0, s * 0.4, s, s * 0.04); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, s * 0.56, s, s * 0.04);
    g.restore();
    [[0.17, 0.17], [0.83, 0.17], [0.17, 0.83], [0.83, 0.83]].forEach(([x, y]) => {
      const r = s * 0.065, rg = g.createRadialGradient(s * x - r * 0.3, s * y - r * 0.3, 0, s * x, s * y, r);
      rg.addColorStop(0, '#fff'); rg.addColorStop(1, '#6b7482'); g.fillStyle = rg; g.beginPath(); g.arc(s * x, s * y, r, 0, 7); g.fill();
    });
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.12); g.strokeStyle = 'rgba(28,34,44,.85)'; g.lineWidth = Math.max(1.5, s * 0.055); g.stroke();
  },
  aurora(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.16); g.clip();
    const bg = g.createLinearGradient(0, 0, 0, s); bg.addColorStop(0, '#071428'); bg.addColorStop(1, '#14103f'); g.fillStyle = bg; g.fillRect(0, 0, s, s);
    [['#34f5b0', 0.3], [c, 0.55], ['#a779ff', 0.78]].forEach(([col, y], i) => {
      const gr = g.createLinearGradient(0, y * s - s * 0.2, 0, y * s + s * 0.3); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = 0.72; g.fillStyle = gr; g.beginPath(); g.moveTo(0, y * s);
      g.bezierCurveTo(s * 0.3, y * s - s * 0.2 + i * s * 0.05, s * 0.6, y * s + s * 0.2, s, y * s - s * 0.05); g.lineTo(s, y * s + s * 0.25);
      g.bezierCurveTo(s * 0.6, y * s + s * 0.4, s * 0.3, y * s + s * 0.1, 0, y * s + s * 0.25); g.closePath(); g.fill();
    });
    g.globalAlpha = 1; g.fillStyle = '#fff';
    [[0.15, 0.2, 0.025], [0.8, 0.14, 0.03], [0.55, 0.9, 0.02], [0.9, 0.7, 0.02], [0.3, 0.85, 0.025]].forEach(([x, y, r]) => { g.beginPath(); g.arc(s * x, s * y, s * r, 0, 7); g.fill(); });
    g.restore();
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.16); g.strokeStyle = 'rgba(130,255,220,.75)'; g.lineWidth = Math.max(1.5, s * 0.045); g.stroke();
  },
  toxic(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.14); g.clip();
    const bg = g.createLinearGradient(0, 0, 0, s); bg.addColorStop(0, '#12240f'); bg.addColorStop(1, '#050a05'); g.fillStyle = bg; g.fillRect(0, 0, s, s);
    const sl = g.createLinearGradient(0, 0, 0, s * 0.7); sl.addColorStop(0, '#d6ff5a'); sl.addColorStop(1, '#6fe024');
    g.fillStyle = sl; g.beginPath(); g.moveTo(0, 0); g.lineTo(s, 0); g.lineTo(s, s * 0.28);
    g.quadraticCurveTo(s * 0.88, s * 0.34, s * 0.82, s * 0.28); g.lineTo(s * 0.78, s * 0.56); g.quadraticCurveTo(s * 0.72, s * 0.64, s * 0.66, s * 0.56); g.lineTo(s * 0.62, s * 0.3);
    g.quadraticCurveTo(s * 0.45, s * 0.4, s * 0.36, s * 0.3); g.lineTo(s * 0.32, s * 0.44); g.quadraticCurveTo(s * 0.26, s * 0.5, s * 0.2, s * 0.44); g.lineTo(s * 0.17, s * 0.28);
    g.quadraticCurveTo(s * 0.08, s * 0.34, 0, s * 0.28); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(s * 0.06, s * 0.05, s * 0.5, s * 0.04);
    g.strokeStyle = 'rgba(190,255,90,.8)'; g.lineWidth = Math.max(1, s * 0.03);
    [[0.3, 0.78, 0.09], [0.6, 0.86, 0.06], [0.74, 0.72, 0.075]].forEach(([x, y, r]) => { g.beginPath(); g.arc(s * x, s * y, s * r, 0, 7); g.stroke(); });
    g.restore();
    g.save(); g.shadowColor = c; g.shadowBlur = s * 0.16; roundRect(g, 1.5, 1.5, s - 3, s - 3, s * 0.14); g.strokeStyle = c; g.lineWidth = Math.max(1.5, s * 0.06); g.stroke(); g.restore();
  },
  royal(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.12); g.clip();
    const bg = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s * 0.75); bg.addColorStop(0, shade(c, -0.25)); bg.addColorStop(1, shade(c, -0.7)); g.fillStyle = bg; g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(245,197,66,.18)'; g.lineWidth = 1;
    for (let i = -2; i < 6; i++) { g.beginPath(); g.moveTo(i * s * 0.25, 0); g.lineTo(i * s * 0.25 + s, s); g.moveTo(i * s * 0.25 + s, 0); g.lineTo(i * s * 0.25, s); g.stroke(); }
    g.restore();
    const gold = g.createLinearGradient(0, 0, s, s); gold.addColorStop(0, '#fff1a8'); gold.addColorStop(0.5, '#d4a017'); gold.addColorStop(1, '#fff1a8');
    roundRect(g, 1.5, 1.5, s - 3, s - 3, s * 0.12); g.strokeStyle = gold; g.lineWidth = Math.max(2, s * 0.08); g.stroke();
    roundRect(g, s * 0.17, s * 0.17, s * 0.66, s * 0.66, s * 0.05); g.strokeStyle = 'rgba(245,197,66,.7)'; g.lineWidth = Math.max(1, s * 0.025); g.stroke();
    g.fillStyle = gold;
    [[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]].forEach(([x, y]) => { g.beginPath(); g.arc(s * x, s * y, s * 0.045, 0, 7); g.fill(); });
    g.beginPath(); g.moveTo(s * 0.5, s * 0.27); g.lineTo(s * 0.73, s * 0.5); g.lineTo(s * 0.5, s * 0.73); g.lineTo(s * 0.27, s * 0.5); g.closePath();
    const gem = g.createLinearGradient(s * 0.3, s * 0.3, s * 0.7, s * 0.7); gem.addColorStop(0, shade(c, 0.7)); gem.addColorStop(1, shade(c, -0.1)); g.fillStyle = gem; g.fill();
    g.strokeStyle = gold; g.lineWidth = Math.max(1.2, s * 0.035); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.moveTo(s * 0.5, s * 0.33); g.lineTo(s * 0.58, s * 0.45); g.lineTo(s * 0.42, s * 0.45); g.closePath(); g.fill();
  },
  facet(g, s, c) {
    const m = s * 0.2, o = 1, t = s * 0.3;
    const oct = [[m, o], [s - m, o], [s - o, m], [s - o, s - m], [s - m, s - o], [m, s - o], [o, s - m], [o, m]];
    const tab = [[t, t], [s - t, t], [s - t, s - t], [t, s - t]];
    const poly = (pts, fill) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fillStyle = fill; g.fill(); };
    poly(oct, c);
    poly([oct[0], oct[1], tab[1], tab[0]], shade(c, 0.55)); poly([oct[1], oct[2], oct[3], tab[2], tab[1]], shade(c, -0.05));
    poly([oct[3], oct[4], oct[5], tab[3], tab[2]], shade(c, -0.45)); poly([oct[5], oct[6], oct[7], oct[0], tab[0], tab[3]], shade(c, 0.2));
    const tg = g.createLinearGradient(t, t, s - t, s - t); tg.addColorStop(0, shade(c, 0.75)); tg.addColorStop(1, shade(c, 0.1)); poly(tab, tg);
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(1, s * 0.03); g.lineJoin = 'round';
    g.beginPath(); oct.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.stroke();
    g.beginPath(); tab.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.stroke();
    tab.forEach((p, i) => { const q = [oct[(i * 2 + 1) % 8], oct[(i * 2 + 2) % 8]][0]; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); });
    g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(s * 0.4, s * 0.38, s * 0.04, 0, 7); g.fill();
  },
  crystal(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.14); g.clip();
    const P = [[0, 0], [s / 2, 0], [s, 0], [s, s / 2], [s, s], [s / 2, s], [0, s], [0, s / 2]];
    for (let i = 0; i < 8; i++) {
      const a = P[i], b = P[(i + 1) % 8];
      g.beginPath(); g.moveTo(s / 2, s / 2); g.lineTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.closePath();
      g.fillStyle = shade(c, [0.55, 0.1, -0.2, 0.3, -0.4, -0.05, 0.4, 0.15][i]); g.fill();
    }
    const gl = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s * 0.4); gl.addColorStop(0, 'rgba(255,255,255,.85)'); gl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = Math.max(1, s * 0.025);
    P.forEach(p => { g.beginPath(); g.moveTo(s / 2, s / 2); g.lineTo(p[0], p[1]); g.stroke(); });
    g.restore();
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.14); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = Math.max(1.5, s * 0.05); g.stroke();
  },
  diamond(g, s, c) {
    const m = s * 0.22, o = 1, t = s * 0.3;
    const oct = [[m, o], [s - m, o], [s - o, m], [s - o, s - m], [s - m, s - o], [m, s - o], [o, s - m], [o, m]];
    const tab = [[t, t], [s - t, t], [s - t, s - t], [t, s - t]];
    const poly = (pts, fill) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fillStyle = fill; g.fill(); };
    const tint = (a) => shade(c, a);
    poly(oct, '#e9f6ff');
    poly([oct[0], oct[1], tab[1], tab[0]], '#ffffff'); poly([oct[1], oct[2], oct[3], tab[2], tab[1]], '#c9e6ff');
    poly([oct[3], oct[4], oct[5], tab[3], tab[2]], '#9fc8ee'); poly([oct[5], oct[6], oct[7], oct[0], tab[0], tab[3]], '#dff0ff');
    g.globalAlpha = 0.28; poly([oct[1], oct[2], oct[3], tab[2], tab[1]], tint(0.2)); poly([oct[5], oct[6], oct[7], oct[0], tab[0], tab[3]], tint(0.5)); g.globalAlpha = 1;
    const tg = g.createLinearGradient(t, t, s - t, s - t); tg.addColorStop(0, '#ffffff'); tg.addColorStop(1, '#bfe3ff'); poly(tab, tg);
    const rb = g.createLinearGradient(0, 0, s, s); ['#ff7aa8', '#ffd36b', '#7affc2', '#6fc3ff', '#c08bff'].forEach((col, i, a) => rb.addColorStop(i / (a.length - 1), col));
    g.strokeStyle = rb; g.lineWidth = Math.max(1.4, s * 0.05); g.lineJoin = 'round';
    g.beginPath(); oct.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.stroke();
    g.strokeStyle = 'rgba(120,170,220,.7)'; g.lineWidth = Math.max(1, s * 0.025);
    g.beginPath(); tab.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.stroke();
    const sx = s * 0.34, sy = s * 0.34, r = s * 0.17; g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath();
    g.moveTo(sx, sy - r); g.quadraticCurveTo(sx, sy, sx + r, sy); g.quadraticCurveTo(sx, sy, sx, sy + r); g.quadraticCurveTo(sx, sy, sx - r, sy); g.quadraticCurveTo(sx, sy, sx, sy - r); g.fill();
  },
  inferno(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.14); g.clip();
    const bg = g.createLinearGradient(0, 0, 0, s); bg.addColorStop(0, '#1a0806'); bg.addColorStop(1, '#5a1405'); g.fillStyle = bg; g.fillRect(0, 0, s, s);
    const flame = (x, w, h, col) => { g.beginPath(); g.moveTo(x - w, s); g.bezierCurveTo(x - w, s - h * 0.5, x - w * 0.2, s - h * 0.55, x, s - h); g.bezierCurveTo(x + w * 0.2, s - h * 0.55, x + w, s - h * 0.5, x + w, s); g.closePath(); g.fillStyle = col; g.fill(); };
    const fg = g.createLinearGradient(0, s * 0.2, 0, s); fg.addColorStop(0, c); fg.addColorStop(0.5, '#ff5a1f'); fg.addColorStop(1, '#ffb02e');
    flame(s * 0.25, s * 0.2, s * 0.62, fg); flame(s * 0.72, s * 0.22, s * 0.7, fg); flame(s * 0.5, s * 0.26, s * 0.88, fg);
    const ig = g.createLinearGradient(0, s * 0.3, 0, s); ig.addColorStop(0, '#ffe27a'); ig.addColorStop(1, '#fff6c8');
    flame(s * 0.5, s * 0.13, s * 0.5, ig); flame(s * 0.25, s * 0.09, s * 0.3, ig); flame(s * 0.72, s * 0.1, s * 0.34, ig);
    g.fillStyle = '#ffd54a'; [[0.16, 0.25, 0.02], [0.84, 0.3, 0.025], [0.6, 0.12, 0.018]].forEach(([x, y, r]) => { g.beginPath(); g.arc(s * x, s * y, s * r, 0, 7); g.fill(); });
    g.restore();
    g.save(); g.shadowColor = '#ff6a1a'; g.shadowBlur = s * 0.14; roundRect(g, 1.5, 1.5, s - 3, s - 3, s * 0.14); g.strokeStyle = '#ff8a2e'; g.lineWidth = Math.max(1.5, s * 0.055); g.stroke(); g.restore();
  },
  void(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.16); g.clip();
    const bg = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s * 0.75); bg.addColorStop(0, '#000'); bg.addColorStop(0.5, '#0b0420'); bg.addColorStop(1, '#17083a'); g.fillStyle = bg; g.fillRect(0, 0, s, s);
    g.translate(s / 2, s / 2); g.rotate(-0.5);
    [[0.44, 0.15, c, 0.85], [0.36, 0.11, '#b07cff', 0.8], [0.28, 0.08, '#f1e4ff', 0.9]].forEach(([rx, ry, col, a]) => {
      g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = Math.max(1.2, s * 0.045); g.beginPath(); g.ellipse(0, 0, s * rx, s * ry, 0, 0, 7); g.stroke();
    });
    g.globalAlpha = 1; g.rotate(0.5); g.translate(-s / 2, -s / 2);
    g.fillStyle = '#000'; g.beginPath(); g.arc(s / 2, s / 2, s * 0.17, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = Math.max(1, s * 0.025); g.beginPath(); g.arc(s / 2, s / 2, s * 0.17, 0, 7); g.stroke();
    g.fillStyle = '#fff'; [[0.15, 0.2, 0.02], [0.85, 0.82, 0.025], [0.8, 0.15, 0.015], [0.2, 0.85, 0.018]].forEach(([x, y, r]) => { g.beginPath(); g.arc(s * x, s * y, s * r, 0, 7); g.fill(); });
    g.restore();
    g.save(); g.shadowColor = c; g.shadowBlur = s * 0.14; roundRect(g, 1.5, 1.5, s - 3, s - 3, s * 0.16); g.strokeStyle = '#a56cff'; g.lineWidth = Math.max(1.5, s * 0.05); g.stroke(); g.restore();
  },
  celestial(g, s, c) {
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.14); g.clip();
    const bg = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s * 0.75); bg.addColorStop(0, '#4b3aa8'); bg.addColorStop(1, '#0b0724'); g.fillStyle = bg; g.fillRect(0, 0, s, s);
    g.translate(s / 2, s / 2);
    for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.fillStyle = 'rgba(255,214,107,.3)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-s * 0.07, -s * 0.7); g.lineTo(s * 0.07, -s * 0.7); g.closePath(); g.fill(); }
    g.translate(-s / 2, -s / 2);
    g.strokeStyle = c; g.globalAlpha = 0.8; g.lineWidth = Math.max(1.5, s * 0.05); g.beginPath(); g.arc(s / 2, s / 2, s * 0.27, 0, 7); g.stroke(); g.globalAlpha = 1;
    const gold = g.createLinearGradient(0, 0, s, s); gold.addColorStop(0, '#fff7c2'); gold.addColorStop(1, '#e0a91c');
    const star = (r, ir) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + i * Math.PI / 4, rr = i % 2 ? ir : r; g.lineTo(s / 2 + Math.cos(a) * rr, s / 2 + Math.sin(a) * rr); } g.closePath(); };
    star(s * 0.24, s * 0.08); g.fillStyle = gold; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = Math.max(1, s * 0.02); g.stroke();
    g.fillStyle = '#fff'; [[0.14, 0.2, 0.022], [0.86, 0.18, 0.018], [0.8, 0.86, 0.024], [0.18, 0.82, 0.018]].forEach(([x, y, r]) => { g.beginPath(); g.arc(s * x, s * y, s * r, 0, 7); g.fill(); });
    g.restore();
    roundRect(g, 1.5, 1.5, s - 3, s - 3, s * 0.14); g.strokeStyle = gold; g.lineWidth = Math.max(2, s * 0.06); g.stroke();
  },
  mint(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.28);
    const gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, '#e2fff3'); gr.addColorStop(1, '#7fe0bf');
    g.fillStyle = gr; g.fill(); g.strokeStyle = '#4fb896'; g.lineWidth = Math.max(1.5, s * 0.05); g.stroke();
    roundRect(g, s * 0.22, s * 0.22, s * 0.56, s * 0.56, s * 0.2); g.globalAlpha = 0.9; g.fillStyle = c; g.fill(); g.globalAlpha = 1;
    g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(s * 0.34, s * 0.3, s * 0.13, s * 0.065, -0.6, 0, 7); g.fill();
  },
  amber(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.2);
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#ffd27a'); gr.addColorStop(0.55, '#f0951c'); gr.addColorStop(1, '#a8590a');
    g.fillStyle = gr; g.fill(); g.strokeStyle = '#7a3f06'; g.lineWidth = Math.max(1.5, s * 0.05); g.stroke();
    g.fillStyle = 'rgba(255,240,200,.55)'; [[0.3, 0.3, 0.07], [0.7, 0.62, 0.05], [0.6, 0.25, 0.035], [0.28, 0.72, 0.04]].forEach(b => { g.beginPath(); g.arc(s * b[0], s * b[1], s * b[2], 0, 7); g.fill(); });
    g.beginPath(); g.arc(s / 2, s / 2, s * 0.15, 0, 7); g.fillStyle = shade(c, -0.15); g.fill(); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(1, s * 0.03); g.stroke();
  },
  sakura(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.2);
    const gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, '#ffe3ee'); gr.addColorStop(1, '#ff9fc3');
    g.fillStyle = gr; g.fill(); g.strokeStyle = '#d96a96'; g.lineWidth = Math.max(1.5, s * 0.05); g.stroke();
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 2 / 5 - Math.PI / 2; g.beginPath(); g.ellipse(s / 2 + Math.cos(a) * s * 0.17, s / 2 + Math.sin(a) * s * 0.17, s * 0.13, s * 0.085, a, 0, 7);
      g.fillStyle = 'rgba(255,255,255,.92)'; g.fill(); g.strokeStyle = 'rgba(217,106,150,.55)'; g.lineWidth = Math.max(1, s * 0.025); g.stroke();
    }
    g.beginPath(); g.arc(s / 2, s / 2, s * 0.07, 0, 7); g.fillStyle = c; g.fill();
  },
  carbon(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.14);
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#3a3f49'); gr.addColorStop(1, '#14161b'); g.fillStyle = gr; g.fill();
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.14); g.clip(); g.lineWidth = Math.max(1, s * 0.06);
    const k = s / 5; for (let i = -5; i < 10; i++) { g.strokeStyle = i % 2 ? 'rgba(255,255,255,.1)' : 'rgba(0,0,0,.35)'; g.beginPath(); g.moveTo(i * k, 0); g.lineTo(i * k + s, s); g.stroke(); }
    g.restore();
    g.strokeStyle = c; g.lineWidth = Math.max(2, s * 0.07); roundRect(g, s * 0.1, s * 0.1, s * 0.8, s * 0.8, s * 0.1); g.stroke();
  },
  ruby(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.14);
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#ff7a8f'); gr.addColorStop(0.5, '#c4143a'); gr.addColorStop(1, '#6d0720'); g.fillStyle = gr; g.fill();
    g.strokeStyle = '#4a0414'; g.lineWidth = Math.max(1.5, s * 0.05); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.moveTo(s * 0.12, s * 0.12); g.lineTo(s * 0.88, s * 0.12); g.lineTo(s * 0.7, s * 0.3); g.lineTo(s * 0.3, s * 0.3); g.closePath(); g.fill();
    g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.moveTo(s * 0.88, s * 0.88); g.lineTo(s * 0.12, s * 0.88); g.lineTo(s * 0.3, s * 0.7); g.lineTo(s * 0.7, s * 0.7); g.closePath(); g.fill();
    g.fillStyle = c; g.globalAlpha = 0.85; roundRect(g, s * 0.36, s * 0.36, s * 0.28, s * 0.28, s * 0.05); g.fill(); g.globalAlpha = 1;
    g.fillStyle = '#fff'; g.beginPath(); g.arc(s * 0.27, s * 0.22, s * 0.035, 0, 7); g.fill();
  },
  emerald(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.14);
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#74f0b0'); gr.addColorStop(0.5, '#0f9a5a'); gr.addColorStop(1, '#055a35'); g.fillStyle = gr; g.fill();
    g.strokeStyle = '#033d24'; g.lineWidth = Math.max(1.5, s * 0.05); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = Math.max(1, s * 0.03);
    [0.2, 0.34].forEach(m => { g.beginPath(); g.moveTo(s * (m + 0.08), s * m); g.lineTo(s * (1 - m - 0.08), s * m); g.lineTo(s * (1 - m), s * (m + 0.08)); g.lineTo(s * (1 - m), s * (1 - m - 0.08)); g.lineTo(s * (1 - m - 0.08), s * (1 - m)); g.lineTo(s * (m + 0.08), s * (1 - m)); g.lineTo(s * m, s * (1 - m - 0.08)); g.lineTo(s * m, s * (m + 0.08)); g.closePath(); g.stroke(); });
    g.fillStyle = c; g.globalAlpha = 0.8; g.fillRect(s * 0.42, s * 0.42, s * 0.16, s * 0.16); g.globalAlpha = 1;
    g.fillStyle = '#fff'; g.beginPath(); g.arc(s * 0.26, s * 0.22, s * 0.035, 0, 7); g.fill();
  },
  sapphire(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.3);
    const gr = g.createRadialGradient(s * 0.35, s * 0.3, s * 0.05, s / 2, s / 2, s * 0.7); gr.addColorStop(0, '#9fc4ff'); gr.addColorStop(0.5, '#2457d6'); gr.addColorStop(1, '#0a1f66'); g.fillStyle = gr; g.fill();
    g.strokeStyle = '#08184d'; g.lineWidth = Math.max(1.5, s * 0.05); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = Math.max(1, s * 0.03);
    g.beginPath(); g.moveTo(s / 2, s * 0.14); g.lineTo(s * 0.86, s / 2); g.lineTo(s / 2, s * 0.86); g.lineTo(s * 0.14, s / 2); g.closePath(); g.stroke();
    g.beginPath(); g.moveTo(s * 0.14, s / 2); g.lineTo(s * 0.86, s / 2); g.moveTo(s / 2, s * 0.14); g.lineTo(s / 2, s * 0.86); g.stroke();
    g.beginPath(); g.arc(s / 2, s / 2, s * 0.1, 0, 7); g.fillStyle = c; g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(s * 0.3, s * 0.26, s * 0.04, 0, 7); g.fill();
  },
  dragon(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.16);
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#2bbf6f'); gr.addColorStop(1, '#0b5a34'); g.fillStyle = gr; g.fill();
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.16); g.clip();
    const k = s / 4; g.lineWidth = Math.max(1, s * 0.035);
    for (let r = 0; r < 5; r++) for (let q = -1; q < 5; q++) {
      const x = q * k + (r % 2 ? k / 2 : 0), y = r * k * 0.7; g.beginPath(); g.arc(x + k / 2, y + k * 0.15, k * 0.5, 0, Math.PI);
      g.fillStyle = r % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.1)'; g.fill(); g.strokeStyle = 'rgba(255,225,120,.55)'; g.stroke();
    }
    g.restore();
    g.strokeStyle = '#f5c542'; g.lineWidth = Math.max(1.5, s * 0.06); roundRect(g, 1, 1, s - 2, s - 2, s * 0.16); g.stroke();
    g.beginPath(); g.ellipse(s / 2, s / 2, s * 0.1, s * 0.17, 0, 0, 7); g.fillStyle = c; g.fill(); g.strokeStyle = '#2a1a00'; g.lineWidth = Math.max(1, s * 0.03); g.stroke();
    g.fillStyle = '#1a1000'; g.fillRect(s / 2 - s * 0.018, s * 0.36, s * 0.036, s * 0.28);
  },
  phoenix(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.18);
    const gr = g.createLinearGradient(0, s, s, 0); gr.addColorStop(0, '#8a0f10'); gr.addColorStop(0.45, '#ff5a1f'); gr.addColorStop(1, '#ffd54a'); g.fillStyle = gr; g.fill();
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.18); g.clip();
    [[0.22, 'rgba(255,220,120,.5)'], [0.5, 'rgba(255,245,200,.6)'], [0.78, 'rgba(255,200,90,.5)']].forEach(f => {
      g.beginPath(); g.moveTo(s * f[0], s * 1.02); g.bezierCurveTo(s * (f[0] - 0.2), s * 0.6, s * (f[0] + 0.12), s * 0.45, s * f[0], s * 0.06); g.bezierCurveTo(s * (f[0] + 0.26), s * 0.45, s * (f[0] + 0.12), s * 0.7, s * (f[0] + 0.1), s * 1.02); g.closePath(); g.fillStyle = f[1]; g.fill();
    });
    g.restore();
    g.strokeStyle = '#ffe6a0'; g.lineWidth = Math.max(1.5, s * 0.06); roundRect(g, 1, 1, s - 2, s - 2, s * 0.18); g.stroke();
    g.beginPath(); g.arc(s / 2, s * 0.55, s * 0.1, 0, 7); g.fillStyle = c; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = Math.max(1, s * 0.035); g.stroke();
  },
  nebula(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.18);
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#12062e'); gr.addColorStop(1, '#050a2a'); g.fillStyle = gr; g.fill();
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.18); g.clip();
    [[0.3, 0.35, 0.5, 'rgba(255,79,163,.55)'], [0.72, 0.65, 0.5, 'rgba(79,140,255,.55)'], [0.6, 0.25, 0.3, 'rgba(180,120,255,.45)']].forEach(n => {
      const r = g.createRadialGradient(s * n[0], s * n[1], 0, s * n[0], s * n[1], s * n[2]); r.addColorStop(0, n[3]); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s);
    });
    g.fillStyle = '#fff'; [[0.2, 0.2, 0.025], [0.8, 0.3, 0.02], [0.45, 0.8, 0.025], [0.88, 0.82, 0.018], [0.12, 0.62, 0.018], [0.62, 0.12, 0.016]].forEach(p => { g.beginPath(); g.arc(s * p[0], s * p[1], s * p[2], 0, 7); g.fill(); });
    g.restore();
    g.strokeStyle = 'rgba(190,170,255,.8)'; g.lineWidth = Math.max(1.5, s * 0.05); roundRect(g, 1, 1, s - 2, s - 2, s * 0.18); g.stroke();
    g.beginPath(); g.arc(s / 2, s / 2, s * 0.13, 0, 7); g.fillStyle = c; g.fill(); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = Math.max(1, s * 0.03); g.stroke();
  },
  eclipse(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.18);
    const gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, '#1b1530'); gr.addColorStop(1, '#07060f'); g.fillStyle = gr; g.fill();
    const corona = g.createRadialGradient(s / 2, s / 2, s * 0.2, s / 2, s / 2, s * 0.5); corona.addColorStop(0, 'rgba(255,214,102,.95)'); corona.addColorStop(0.5, 'rgba(255,170,60,.35)'); corona.addColorStop(1, 'rgba(255,170,60,0)');
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.18); g.clip(); g.fillStyle = corona; g.fillRect(0, 0, s, s); g.restore();
    g.beginPath(); g.arc(s / 2, s / 2, s * 0.24, 0, 7); g.fillStyle = '#050409'; g.fill(); g.strokeStyle = '#ffe08a'; g.lineWidth = Math.max(1.5, s * 0.045); g.stroke();
    g.beginPath(); g.arc(s * 0.73, s * 0.27, s * 0.05, 0, 7); g.fillStyle = c; g.fill();
    g.strokeStyle = 'rgba(255,214,102,.7)'; g.lineWidth = Math.max(1.5, s * 0.05); roundRect(g, 1, 1, s - 2, s - 2, s * 0.18); g.stroke();
  },
  singularity(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.18); g.fillStyle = '#04030a'; g.fill();
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.18); g.clip(); g.translate(s / 2, s / 2); g.lineWidth = Math.max(1.5, s * 0.045); g.lineCap = 'round';
    for (let i = 0; i < 3; i++) { g.rotate(Math.PI * 2 / 3); g.strokeStyle = ['rgba(150,100,255,.9)', 'rgba(255,255,255,.75)', 'rgba(90,200,255,.8)'][i]; g.beginPath(); g.arc(s * 0.12, 0, s * 0.3, -2.4, 1.2); g.stroke(); }
    g.restore();
    g.beginPath(); g.arc(s / 2, s / 2, s * 0.1, 0, 7); g.fillStyle = '#000'; g.fill(); g.strokeStyle = c; g.lineWidth = Math.max(1.5, s * 0.04); g.stroke();
    g.strokeStyle = 'rgba(170,130,255,.85)'; g.lineWidth = Math.max(1.5, s * 0.05); roundRect(g, 1, 1, s - 2, s - 2, s * 0.18); g.stroke();
  },
  zenith(g, s, c) {
    roundRect(g, 1, 1, s - 2, s - 2, s * 0.18);
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s * 0.75); gr.addColorStop(0, '#fffbe6'); gr.addColorStop(0.55, '#ffd36b'); gr.addColorStop(1, '#c47a10'); g.fillStyle = gr; g.fill();
    g.save(); roundRect(g, 1, 1, s - 2, s - 2, s * 0.18); g.clip(); g.translate(s / 2, s / 2); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(1, s * 0.04);
    for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.beginPath(); g.moveTo(s * 0.14, 0); g.lineTo(s * 0.7, 0); g.stroke(); }
    g.restore();
    const rb = g.createLinearGradient(0, 0, s, s); ['#ff5d73', '#ffb347', '#f6f06a', '#5fe3a1', '#5bb8ff', '#b57bee'].forEach((col, i) => rb.addColorStop(i / 5, col));
    g.strokeStyle = rb; g.lineWidth = Math.max(2, s * 0.07); roundRect(g, 1.5, 1.5, s - 3, s - 3, s * 0.18); g.stroke();
    g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? s * 0.07 : s * 0.17; g.lineTo(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r); } g.closePath(); g.fillStyle = c; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = Math.max(1, s * 0.03); g.stroke();
  },
  loaf(g, s, c) {
    catHead(g, s, c);
    g.strokeStyle = '#2a1a10'; g.lineWidth = Math.max(1.5, s * 0.05); g.lineCap = 'round';
    [0.32, 0.68].forEach(x => { g.beginPath(); g.arc(s * x, s * 0.52, s * 0.075, Math.PI, 0); g.stroke(); });
    g.fillStyle = 'rgba(255,120,150,.4)'; [0.2, 0.8].forEach(x => { g.beginPath(); g.ellipse(s * x, s * 0.62, s * 0.07, s * 0.04, 0, 0, 7); g.fill(); });
    catNose(g, s); g.beginPath(); g.arc(s * 0.46, s * 0.66, s * 0.04, 0, Math.PI); g.arc(s * 0.54, s * 0.66, s * 0.04, 0, Math.PI); g.stroke();
    catWhiskers(g, s, 0.5);
    g.fillStyle = shade(c, 0.35); g.strokeStyle = shade(c, -0.5); g.lineWidth = Math.max(1, s * 0.035);
    [0.32, 0.68].forEach(x => { g.beginPath(); g.ellipse(s * x, s * 0.93, s * 0.13, s * 0.06, 0, Math.PI, 0); g.fill(); g.stroke(); });
  },
  judgy(g, s, c) {
    catHead(g, s, c);
    [0.33, 0.67].forEach(x => {
      g.beginPath(); g.ellipse(s * x, s * 0.52, s * 0.12, s * 0.1, 0, 0, 7); g.fillStyle = '#fffbe0'; g.fill(); g.strokeStyle = '#2a1a10'; g.lineWidth = Math.max(1, s * 0.035); g.stroke();
      g.beginPath(); g.ellipse(s * (x + 0.055), s * 0.55, s * 0.04, s * 0.06, 0, 0, 7); g.fillStyle = '#111'; g.fill();
      g.beginPath(); g.ellipse(s * x, s * 0.52, s * 0.125, s * 0.105, 0, Math.PI, 0); g.closePath(); g.fillStyle = shade(c, 0.05); g.fill(); g.stroke();
    });
    g.strokeStyle = '#2a1a10'; g.lineWidth = Math.max(1.5, s * 0.045); g.lineCap = 'round';
    g.beginPath(); g.moveTo(s * 0.56, s * 0.36); g.lineTo(s * 0.8, s * 0.31); g.stroke();
    catNose(g, s); g.beginPath(); g.moveTo(s * 0.43, s * 0.7); g.lineTo(s * 0.57, s * 0.7); g.stroke(); catWhiskers(g, s, 0.6);
  },
  sorcerer(g, s, c) {
    const r = s * 0.12, m = Math.max(1, s * 0.035), cx = s / 2, cy = s / 2;
    roundRect(g, s * 0.02, s * 0.02, s * 0.96, s * 0.96, r); const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#7b8a92'); gr.addColorStop(0.45, '#39454b'); gr.addColorStop(1, '#171d21'); g.fillStyle = gr; g.fill();
    g.strokeStyle = '#a9bac2'; g.lineWidth = m; g.stroke();
    roundRect(g, s * 0.11, s * 0.11, s * 0.78, s * 0.78, r * 0.6); g.fillStyle = 'rgba(8,14,12,.55)'; g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = m; g.stroke();
    g.strokeStyle = 'rgba(57,255,122,.5)'; g.lineWidth = Math.max(1, s * 0.025); g.lineCap = 'round'; g.beginPath();
    g.moveTo(s * 0.04, s * 0.3); g.lineTo(s * 0.13, s * 0.36); g.lineTo(s * 0.1, s * 0.46); g.moveTo(s * 0.96, s * 0.7); g.lineTo(s * 0.87, s * 0.63); g.lineTo(s * 0.91, s * 0.54); g.stroke();
    const glow = g.createRadialGradient(cx, cy, 0, cx, cy, s * 0.4); glow.addColorStop(0, 'rgba(57,255,122,.6)'); glow.addColorStop(1, 'rgba(57,255,122,0)'); g.fillStyle = glow; g.fillRect(0, 0, s, s);
    g.strokeStyle = '#39ff7a'; g.lineWidth = Math.max(1.2, s * 0.04); g.beginPath(); g.arc(cx, cy, s * 0.27, 0, 7); g.stroke();
    g.lineWidth = Math.max(1, s * 0.028); g.lineJoin = 'round'; g.beginPath();
    for (let t = 0; t < 2; t++) for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * 2.0944 + t * Math.PI, x = cx + Math.cos(a) * s * 0.27, y = cy + Math.sin(a) * s * 0.27; if (!i) g.moveTo(x, y); else g.lineTo(x, y); if (i === 2) g.closePath(); }
    g.stroke();
    g.beginPath(); g.arc(cx, cy, s * 0.07, 0, 7); g.fillStyle = '#c8ffd9'; g.fill();
    g.fillStyle = '#aebdc4'; [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]].forEach(q => { g.beginPath(); g.arc(s * q[0], s * q[1], s * 0.03, 0, 7); g.fill(); });
  },
  regent(g, s, c) {
    const r = s * 0.14, base = shade('#2b3a38', 0), m = Math.max(1, s * 0.035);
    roundRect(g, s * 0.02, s * 0.02, s * 0.96, s * 0.96, r); const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#52645f'); gr.addColorStop(0.5, '#2c3a38'); gr.addColorStop(1, '#161f1f'); g.fillStyle = gr; g.fill();
    g.strokeStyle = '#8fa39c'; g.lineWidth = m; g.stroke();
    roundRect(g, s * 0.12, s * 0.12, s * 0.76, s * 0.76, r * 0.6); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = m; g.stroke();
    g.fillStyle = '#9fb3ab'; [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]].forEach(q => { g.beginPath(); g.arc(s * q[0], s * q[1], s * 0.032, 0, 7); g.fill(); });
    const cx = s / 2, cy = s / 2, d = s * 0.2, glow = g.createRadialGradient(cx, cy, 0, cx, cy, s * 0.36); glow.addColorStop(0, 'rgba(61,255,138,.55)'); glow.addColorStop(1, 'rgba(61,255,138,0)');
    g.fillStyle = glow; g.fillRect(0, 0, s, s);
    g.beginPath(); g.moveTo(cx, cy - d); g.lineTo(cx + d, cy); g.lineTo(cx, cy + d); g.lineTo(cx - d, cy); g.closePath(); g.fillStyle = '#0c3b22'; g.fill(); g.strokeStyle = '#3dff8a'; g.lineWidth = Math.max(1.2, s * 0.045); g.lineJoin = 'round'; g.stroke();
    g.beginPath(); g.moveTo(cx, cy - d * 0.45); g.lineTo(cx + d * 0.45, cy); g.lineTo(cx, cy + d * 0.45); g.lineTo(cx - d * 0.45, cy); g.closePath(); g.fillStyle = '#b6ffd0'; g.fill();
  },
  zoomies(g, s, c) {
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(1.2, s * 0.04); g.lineCap = 'round';
    [0.35, 0.5, 0.65].forEach(y => { g.beginPath(); g.moveTo(s * 0.0, s * y); g.lineTo(s * 0.18, s * y); g.stroke(); });
    catHead(g, s, c);
    [0.34, 0.66].forEach(x => {
      g.beginPath(); g.arc(s * x, s * 0.47, s * 0.13, 0, 7); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#2a1a10'; g.lineWidth = Math.max(1, s * 0.035); g.stroke();
      g.beginPath(); g.arc(s * (x + 0.01), s * 0.47, s * 0.04, 0, 7); g.fillStyle = '#111'; g.fill();
    });
    catNose(g, s);
    g.beginPath(); g.ellipse(s * 0.5, s * 0.75, s * 0.12, s * 0.09, 0, 0, Math.PI); g.fillStyle = '#4a0f1e'; g.fill(); g.strokeStyle = '#2a1a10'; g.stroke();
    g.beginPath(); g.ellipse(s * 0.5, s * 0.8, s * 0.06, s * 0.035, 0, 0, Math.PI); g.fillStyle = '#ff7fa6'; g.fill();
    catWhiskers(g, s, 0.7);
  },
  spooked(g, s, c) {
    catHead(g, s, c, true);
    [0.34, 0.66].forEach(x => {
      g.beginPath(); g.arc(s * x, s * 0.5, s * 0.14, 0, 7); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#2a1a10'; g.lineWidth = Math.max(1, s * 0.035); g.stroke();
      g.beginPath(); g.arc(s * x, s * 0.5, s * 0.032, 0, 7); g.fillStyle = '#111'; g.fill();
    });
    catNose(g, s);
    g.beginPath(); g.ellipse(s * 0.5, s * 0.77, s * 0.07, s * 0.1, 0, 0, 7); g.fillStyle = '#4a0f1e'; g.fill(); g.stroke();
    g.fillStyle = '#fff'; [-1, 1].forEach(d => { g.beginPath(); g.moveTo(s * (0.5 + d * 0.035), s * 0.7); g.lineTo(s * (0.5 + d * 0.065), s * 0.7); g.lineTo(s * (0.5 + d * 0.05), s * 0.75); g.closePath(); g.fill(); });
    g.fillStyle = '#7be3ff'; g.beginPath(); g.moveTo(s * 0.86, s * 0.2); g.quadraticCurveTo(s * 0.93, s * 0.32, s * 0.86, s * 0.36); g.quadraticCurveTo(s * 0.79, s * 0.32, s * 0.86, s * 0.2); g.fill();
    catWhiskers(g, s, 0.7);
  },
  catbox(g, s, c) {
    g.lineJoin = 'round';
    g.fillStyle = shade(c, -0.1); g.strokeStyle = shade(c, -0.5); g.lineWidth = Math.max(1.2, s * 0.045);
    [[0.16, 0.34, 0.2, 0.05, 0.42, 0.24], [0.84, 0.34, 0.8, 0.05, 0.58, 0.24]].forEach(e => { g.beginPath(); g.moveTo(s * e[0], s * e[1]); g.lineTo(s * e[2], s * e[3]); g.lineTo(s * e[4], s * e[5]); g.closePath(); g.fill(); g.stroke(); });
    roundRect(g, 1, s * 0.24, s - 2, s * 0.74, s * 0.1);
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#d9ad6c'); gr.addColorStop(1, '#a8773a'); g.fillStyle = gr; g.fill(); g.strokeStyle = '#6d4a22'; g.stroke();
    g.fillStyle = '#2a1a10'; roundRect(g, s * 0.1, s * 0.34, s * 0.8, s * 0.2, s * 0.06); g.fill();
    [0.32, 0.68].forEach(x => { g.beginPath(); g.ellipse(s * x, s * 0.44, s * 0.09, s * 0.07, 0, 0, 7); g.fillStyle = '#ffe27a'; g.fill(); g.fillStyle = '#111'; g.fillRect(s * x - s * 0.015, s * 0.38, s * 0.03, s * 0.12); });
    g.fillStyle = 'rgba(245,225,170,.55)'; g.fillRect(s * 0.42, s * 0.24, s * 0.16, s * 0.74);
    g.strokeStyle = 'rgba(80,50,20,.35)'; g.lineWidth = Math.max(1, s * 0.03); [0.7, 0.8, 0.9].forEach(y => { g.beginPath(); g.moveTo(s * 0.12, s * y); g.lineTo(s * 0.38, s * y); g.stroke(); });
    g.fillStyle = shade(c, 0.1); g.strokeStyle = shade(c, -0.5); g.lineWidth = Math.max(1.2, s * 0.04);
    g.beginPath(); g.ellipse(s * 0.74, s * 0.83, s * 0.13, s * 0.1, 0, 0, 7); g.fill(); g.stroke();
    g.beginPath(); [0.69, 0.74, 0.79].forEach(x => { g.moveTo(s * x, s * 0.8); g.lineTo(s * x, s * 0.88); }); g.stroke();
  },
};
function paintSkin(id, g, s, c) { (SKIN_PAINTERS[id] || SKIN_PAINTERS.classic)(g, s, c); }
function paintBomb(g, s, fx) {
  const acc = fx && fx.c ? fx.c[0] : '#e8604c', spark = fx && fx.c ? (fx.c[1] || '#f2b441') : '#f2b441';      // the bomb takes the skin's accent colours
  roundRect(g, 1, 1, s - 2, s - 2, s * 0.16); g.fillStyle = '#262b34'; g.fill();
  g.strokeStyle = acc; g.lineWidth = Math.max(1.5, s * 0.05); g.stroke();
  g.fillStyle = '#0b0d10'; g.beginPath(); g.arc(s * 0.48, s * 0.57, s * 0.24, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(s * 0.4, s * 0.49, s * 0.06, 0, 7); g.fill();
  g.strokeStyle = '#c9a46a'; g.lineWidth = Math.max(1.5, s * 0.05); g.lineCap = 'round';
  g.beginPath(); g.moveTo(s * 0.58, s * 0.4); g.quadraticCurveTo(s * 0.66, s * 0.3, s * 0.74, s * 0.3); g.stroke();
  g.fillStyle = spark; g.beginPath(); g.arc(s * 0.76, s * 0.3, s * 0.06, 0, 7); g.fill();
}
function paintBadge(g, s, v) {
  g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(s / 2, s / 2, s * 0.31, 0, 7); g.fill();
  g.font = '700 ' + (s * 0.44) + 'px ui-monospace, Menlo, Consolas, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = v <= 3 ? '#e8604c' : '#ffffff'; g.fillText(v, s / 2, s / 2 + 1);
}
/** Returns a cached sprite for (kind, size, skin). */
function sprite(kind, s) {
  const px = Math.max(1, Math.round(s * view.dpr)), key = kind + '|' + px + '|' + skin;
  let c = sprites.get(key); if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = px;
  const g = c.getContext('2d'); g.setTransform(px / s, 0, 0, px / s, 0, 0);
  if (kind === 'bomb') paintBomb(g, s, SKIN_FX[skin]);
  else if (kind === 'sb' || kind === 'sl') paintSpecial(g, s, kind);
  else if (kind.charAt(0) === 'n') paintBadge(g, s, +kind.slice(1));
  else paintSkin(skin, g, s, kind);
  sprites.set(key, c); return c;
}
function drawBlock(c, x, y, s, color, alpha = 1, scale = 1) {
  const img = sprite(color, s);
  if (alpha !== 1) c.globalAlpha = alpha;
  if (scale === 1) c.drawImage(img, x, y, s, s);
  else { const d = s * scale; c.drawImage(img, x + (s - d) / 2, y + (s - d) / 2, d, d); }
  if (alpha !== 1) c.globalAlpha = 1;
}
const drawBadge = (c, x, y, s, v, alpha = 1) => drawBlock(c, x, y, s, 'n' + v, alpha);
function drawPiece(c, p, ox, oy, s, alpha = 1) {
  p.cells.forEach(([x, y], i) => {
    drawBlock(c, ox + x * s, oy + y * s, s, i === p.spI ? (p.spK === 1 ? 'sb' : 'sl') : p.color, alpha);
    if (i === p.numI) drawBadge(c, ox + x * s, oy + y * s, s, p.numV, alpha);
  });
}
function fitCanvas(cv) {
  const w = cv.clientWidth, h = cv.clientHeight;
  const pw = Math.max(1, Math.round(w * view.dpr)), ph = Math.max(1, Math.round(h * view.dpr));
  if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
  const c = cv.getContext('2d'); c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); c.clearRect(0, 0, w, h);
  return { c, w, h };
}
function drawCentered(cv, p, k) {
  const { c, w, h } = fitCanvas(cv);
  if (!p) return;
  const s = Math.min(w, h) / k;
  drawPiece(c, p, (w - p.w * s) / 2, (h - p.h * s) / 2, s);
}

/* ---------- game state ---------- */
let tray, nextSet, score = 0, shown = 0, combo = 0, state = 'menu';   // state: menu | play | paused | over
let gameLines = 0, gameBestCombo = 0, bestAtStart = 0, gameCounted = false;
let drag = null, particles = [], waves = [], texts = [], clears = [], flyers = [], bd = null, lastMove = null;
const pops = new Array(N * N).fill(0);

function refreshTray() {
  view.slots.forEach((slot, i) => {
    drawCentered(slot.querySelector('canvas'), tray[i], 5.4);
    slot.classList.toggle('dim', !!tray[i] && !canFitAnywhere(tray[i]));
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
  const t = streakTier(combo), T = STREAK_TIERS[t], nx = STREAK_TIERS[t + 1], box = $('streakBox');
  $('best').textContent = best; $('combo').textContent = combo > 1 ? 'x' + combo : '-';
  $('comboK').textContent = combo > 1 ? T.name + ' ' + comboMult(combo).toFixed(1) + 'x' : 'Streak';
  box.dataset.st = t; box.style.setProperty('--sc', T.col); box.style.setProperty('--p', combo > 1 ? (nx ? (combo - T.at) / (nx.at - T.at) : 1) : 0);
  $('shield').hidden = !(G.shield > 0);
  setGlow(t);
  if (combo > 1 && !calm()) { const e = $('combo').parentNode; e.classList.remove('pulse'); void e.offsetWidth; e.classList.add('pulse'); }
}
/* ---------- scoring: one pure function, so every award is explainable and repeatable ---------- */
const SC = Object.freeze({ CELL: 10, NUM: 10, BOMB_CELL: 10, BOARD: 1000 });
const LINE_PTS = [0, 100, 300, 500, 800];                       // 1, 2, 3 and 4 lines cleared by one piece (rows + columns together)
const linePts = n => n <= 0 ? 0 : n < LINE_PTS.length ? LINE_PTS[n] : 800 + 200 * (n - 4);   // 5 lines = 1000, 6 = 1200, ...
const CLEAR_NAME = ['', 'Single', 'Double', 'Triple', 'Quad', 'Penta', 'Hexa'];
/**
 * Score for one placement. in: { cells, rows, cols, combo (streak before this move), numbers (sum of collected
 * number values), board (true when the board ended empty) }. out: { parts: [{label, v}], total, combo }.
 * 10 per block, 100/300/500/800 for 1-4 lines (+200 per extra line), a combo multiplier on the line points,
 * +1000 for a perfect clear. Same input always gives the same output; nothing here touches game state.
 */
function scoreMove(m) {
  const parts = [{ label: 'Piece placed', v: m.cells * SC.CELL }], lines = m.rows + m.cols;
  let combo = 0;
  if (lines) {
    const base = linePts(lines);
    parts.push({ label: (lines <= 6 ? CLEAR_NAME[lines] : lines + '-line') + ' clear', v: base });
    combo = m.combo + 1;
    if (combo > 1) { const x = comboMult(combo); parts.push({ label: 'Combo x' + combo + ' (' + x.toFixed(1) + 'x)', v: Math.round(base * (x - 1)) }); }
  }
  if (m.bombs) parts.push({ label: m.bombs > 1 ? 'Bomb Blocks x' + m.bombs : 'Bomb Block', v: m.bombs * SPECIAL.bombPts });
  if (m.lights) parts.push({ label: m.lights > 1 ? 'Lightning x' + m.lights : 'Lightning Strike', v: m.lights * SPECIAL.lightPts });
  if (m.numbers) parts.push({ label: 'Number bonus', v: m.numbers * SC.NUM });
  if (m.board) parts.push({ label: 'Perfect clear', v: SC.BOARD });
  return { parts, total: parts.reduce((a, p) => a + p.v, 0), combo };
}
/** The PERFECT CLEAR celebration: gold text, two shockwaves and a spray of sparks. Cheap enough for a phone. */
function perfectFx() {
  const S = view.size, c = S / 2;
  floatText('PERFECT CLEAR', c, S * 0.3, '#ffd36a', 34); floatText('+' + SC.BOARD, c, S * 0.3 + view.cell * 1.4, '#ffffff', 30);
  if (calm()) return;
  ringFx(c, c, S * 0.55, '#ffd36a'); ringFx(c, c, S * 0.36, '#ffffff', true);
  for (let k = 0; k < 14; k++) burst(Math.random() * N, Math.random() * N, '#ffd36a', 3);
  view.board.classList.remove('flash'); void view.board.offsetWidth; view.board.classList.add('flash');
  famClear(c, c, 7, [], true); sfx.perfect(); vibrate([40, 30, 80, 30, 120]);
}
const MILESTONES = { 3: 'GREAT', 5: 'AMAZING', 8: 'INCREDIBLE', 12: 'UNSTOPPABLE', 16: 'GODLIKE', 20: 'LEGENDARY' };
/** Announces the combo; milestones get extra particles, a board flash and a louder chime. */
function comboFx(cx, cy) {
  const hue = STREAK_TIERS[streakTier(combo)].col;
  floatText('Streak x' + combo, cx, cy, hue, 24);
  const m = MILESTONES[combo];
  if (!m) return;
  floatText(m, view.size / 2, view.size / 2 - view.cell * 2.2, '#ffffff', 34);
  for (let i = 0; i < 4; i++) burst(Math.random() * N, Math.random() * N, hue, 8);
  ringFx(view.size / 2, view.size / 2, view.size * 0.6, hue);
  if (!calm()) { view.board.classList.remove('flash'); void view.board.offsetWidth; view.board.classList.add('flash'); }
  sfx.combo(combo); vibrate([20, 30, 20, 30, 60]);
}
function animateTrayIn() {
  view.slots.forEach(s => { s.classList.remove('enter'); void s.offsetWidth; s.classList.add('enter'); });
  setTimeout(() => view.slots.forEach(s => s.classList.remove('enter')), 400);
}
const calm = () => settings.calm || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
function shakeBoard() {
  if (calm() || !settings.shake) return; view.board.classList.remove('shake'); void view.board.offsetWidth; view.board.classList.add('shake'); }

function drawBoard(t) {
  const c = bctx, s = view.cell, size = view.size;
  c.clearRect(0, 0, size, size);
  const fam = famOf(), idle = IDLE_FAMS.has(fam) && settings.fx > 0 && state === 'play' && !calm(), breathe = (fam === 'soft' || fam === 'cat') && settings.fx > 0 && state === 'play' && !calm(), ic = idle ? (curFx().c || ['#fff'])[0] : '#fff';
  const pl = 0.5 + 0.5 * Math.sin(t / 110), hr = drag && drag.valid && !drag.p.bomb ? drag.fr : null, hc = hr ? drag.fc : null;
  if (view.bg) c.drawImage(view.bg, 0, 0, size, size);
  if (drag && drag.valid) {
    if (!drag.p.bomb) {
      c.fillStyle = 'rgba(255,236,170,' + (0.1 + 0.1 * pl) + ')'; c.strokeStyle = 'rgba(255,214,102,' + (0.65 + 0.3 * pl) + ')'; c.lineWidth = 2.5;
      drag.fr.forEach(y => { c.fillRect(0, y * s, size, s); c.strokeRect(1, y * s + 1, size - 2, s - 2); });
      drag.fc.forEach(x => { c.fillRect(x * s, 0, s, size); c.strokeRect(x * s + 1, 1, s - 2, size - 2); });
    } else {
      c.fillStyle = 'rgba(232,96,76,.28)';
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = drag.gx + dx, y = drag.gy + dy;
        if (x >= 0 && y >= 0 && x < N && y < N) c.fillRect(x * s, y * s, s, s);
      }
    }
  }
  if (aim && aim.gx >= 0) {
    c.fillStyle = aim.set ? 'rgba(232,96,76,.42)' : 'rgba(232,96,76,.22)'; c.strokeStyle = 'rgba(232,96,76,.95)'; c.lineWidth = 2;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = aim.gx + dx, y = aim.gy + dy;
      if (x >= 0 && y >= 0 && x < N && y < N) { c.fillRect(x * s, y * s, s, s); if (grid[y][x]) c.strokeRect(x * s + 2, y * s + 2, s - 4, s - 4); }
    }
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const col = grid[y][x]; if (!col) continue;
    let sc = 1, glow = 0; const pt = pops[y * N + x];
    if (pt) { const u = (t - pt) / 230; if (u < 1) { const e = Math.max(u, 0); sc = 1 + 0.24 * (1 - easeOut(e)) - 0.05 * Math.sin(e * Math.PI * 2) * (1 - e); glow = 0.5 * (1 - e) * (1 - e); } else pops[y * N + x] = 0; }
    const sk = sp[y][x];
    drawBlock(c, x * s, y * s, s, sk ? (sk === 1 ? 'sb' : 'sl') : col, 1, breathe ? sc * (1 + 0.014 * Math.sin(t / 650 + CELL_H[y * N + x] * 6.28)) : sc);
    if (sk) specialAnim(c, x, y, s, t, sk); else if (idle) idleCell(c, fam, x, y, s, t, CELL_H[y * N + x], ic);
    if (glow > 0.01) { c.globalAlpha = glow; c.fillStyle = '#fff'; roundRect(c, x * s + 1.5, y * s + 1.5, s - 3, s - 3, s * 0.2); c.fill(); c.globalAlpha = 1; }
    if (hr && (hr.includes(y) || hc.includes(x))) { c.fillStyle = 'rgba(255,240,180,' + (0.2 + 0.2 * pl) + ')'; roundRect(c, x * s + 1.5, y * s + 1.5, s - 3, s - 3, s * 0.2); c.fill(); }
    if (nums[y][x]) drawBadge(c, x * s, y * s, s, nums[y][x]);
  }
  if (drag && drag.valid) drag.p.cells.forEach(([x, y], i) => {
    c.globalAlpha = 0.26 + 0.12 * pl; c.fillStyle = drag.p.color; roundRect(c, (drag.gx + x) * s - 2, (drag.gy + y) * s - 2, s + 4, s + 4, s * 0.28); c.fill(); c.globalAlpha = 1;
    drawBlock(c, (drag.gx + x) * s, (drag.gy + y) * s, s, i === drag.p.spI ? (drag.p.spK === 1 ? 'sb' : 'sl') : drag.p.color, 0.55);
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1.5; roundRect(c, (drag.gx + x) * s + 1.5, (drag.gy + y) * s + 1.5, s - 3, s - 3, s * 0.18); c.stroke();
    if (i === drag.p.numI) drawBadge(c, (drag.gx + x) * s, (drag.gy + y) * s, s, drag.p.numV, 0.6);
  });
  else if (drag && !drag.p.bomb) {            // invalid drop: show which cells collide or fall outside
    c.fillStyle = 'rgba(232,96,76,.3)'; c.strokeStyle = 'rgba(232,96,76,.9)'; c.lineWidth = 1.5;
    drag.p.cells.forEach(([x, y]) => {
      const gx = drag.gx + x, gy = drag.gy + y;
      if (gx < 0 || gy < 0 || gx >= N || gy >= N) return;
      roundRect(c, gx * s + 1.5, gy * s + 1.5, s - 3, s - 3, s * 0.18); c.fill(); c.stroke();
    });
  }
  clears.forEach(it => {
    const u = t - it.t0;
    if (u < 0) { drawBlock(c, it.x * s, it.y * s, s, it.color); return; }
    if (!it.burst) { it.burst = true; burst(it.x, it.y, it.color, 4); }
    const k = Math.min(u / 280, 1);
    drawBlock(c, it.x * s, it.y * s, s, it.color, 1 - k * 0.3, Math.max(0, 1 - k * k));
    if (u < 70) { c.globalAlpha = 0.6 * (1 - u / 70); c.fillStyle = '#fff'; roundRect(c, it.x * s + 2, it.y * s + 2, s - 4, s - 4, s * 0.2); c.fill(); c.globalAlpha = 1; }
  });
  clears = clears.filter(it => t - it.t0 < 280);
  if (waves.length) {
    const wc = curFx().c ? curFx().c[0] : '#ffffff', bw = s * 3.2;
    waves.forEach(w => {
      const u = (t - w.t0) / 340; if (u < 0 || u > 1) return;
      const pos = -bw + u * (size + bw * 2), gr = w.k === 'r' ? c.createLinearGradient(pos, 0, pos + bw, 0) : c.createLinearGradient(0, pos, 0, pos + bw);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.4, wc); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(0.6, wc); gr.addColorStop(1, 'rgba(255,255,255,0)');
      c.globalAlpha = 0.7 * (1 - u * 0.6); c.fillStyle = gr;
      if (w.k === 'r') c.fillRect(0, w.i * s, size, s); else c.fillRect(w.i * s, 0, s, size);
    });
    c.globalAlpha = 1; waves = waves.filter(w => t - w.t0 < 340);
  }
  if (fxAnims.length) fxAnims = fxAnims.filter(a => drawSig(c, a, t, particles));
  particles.forEach(p => drawParticle(c, p));
  c.globalAlpha = 1;
  texts.forEach(tx => {
    c.globalAlpha = Math.min(1, tx.life * 1.5);
    c.font = '700 ' + tx.size + 'px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,.65)'; c.strokeText(tx.t, tx.x, tx.y);
    c.fillStyle = tx.color; c.fillText(tx.t, tx.x, tx.y);
  });
  c.globalAlpha = 1;
  if (flashes.length) drawFlashes(c, t);
  if (cine.on) drawCine(c, t);
}
let lastT = 0, twT = 0, idleT = 0, spT = 0;
function frame(t) {
  const dt = Math.min(50, t - (lastT || t)); lastT = t;
  const sdt = cine.on && t < cine.slowUntil ? dt * 0.25 : dt, f = sdt / 16.67;      // brief slow-motion at the lightning strike
  if (cine.on) cineTick(t);
  if (particles.length) {
    particles.forEach(p => { p.x += p.vx * f; p.y += p.vy * f; p.vy += view.cell * 0.012 * f * (p.g === undefined ? 1 : p.g); p.r += (p.vr || 0) * f; p.life -= sdt / 1000 * (p.d || 1.8); });
    particles = particles.filter(p => p.life > 0);
  }
  if (texts.length) { texts.forEach(x => { x.y -= dt * 0.03; x.life -= dt / 1000 * 0.9; }); texts = texts.filter(x => x.life > 0); }
  if (drag) {
    drag.sc += (1 - drag.sc) * (1 - Math.exp(-dt / 55));
    drag.el.style.transform = 'translate3d(' + drag.x + 'px,' + drag.y + 'px,0) scale(' + drag.sc + ')';
  }
  if (flyers.length) flyers = flyers.filter(fl => {
    const u = Math.min((t - fl.t0) / fl.dur, 1), e = easeOut(u);
    fl.el.style.transform = 'translate3d(' + (fl.x0 + (fl.x1 - fl.x0) * e) + 'px,' + (fl.y0 + (fl.y1 - fl.y0) * e) + 'px,0) scale(' + (fl.s0 + (fl.s1 - fl.s0) * e) + ')';
    if (u >= 1) { fl.el.remove(); fl.slot.classList.remove('lifted'); fl.slot.flying = false; return false; }
    return true;
  });
  if (shown !== score) {
    shown += (score - shown) * Math.min(1, dt / 110);
    if (Math.abs(score - shown) < 1) shown = score;
    $('score').textContent = Math.round(shown);
  }
  if (state === 'play' && t - twT > 900) { twT = t; const fx = curFx(); if (fx.rar >= 3 && fx.c && !calm() && particles.length < 30) twinkle(fx); }
  if (state === 'play' && t - idleT > 80 && settings.fx > 0 && (IDLE_FAMS.has(famOf()) || famOf() === 'soft' || famOf() === 'cat') && !calm()) { idleT = t; dirty = true; }
  if (state === 'play' && !calm() && settings.fx > 0 && hasSpecial && t - spT > 70) { spT = t; dirty = true; }
  if (grid && (dirty || drag || flashes.length || cine.on || fxAnims.length || clears.length || waves.length || particles.length || texts.length || t < animUntil)) { drawBoard(t); dirty = false; }
  requestAnimationFrame(frame);
}
function ringFx(px, py, R, color, inward, into) {
  const arr = into || particles;
  if (calm() || arr.length > CFG.MAX_PARTICLES + 24) return;
  arr.push({ x: px, y: py, vx: 0, vy: 0, g: 0, d: 2.1, r: 0, vr: 0, life: 1, color, sz: 2, k: 'ring', R, inward: !!inward });
}
const FX_MUL = [0.5, 1, 1.6];                                  // particle amount for Low / Normal / High effects
/** A short jagged lightning bolt (pts are relative to x, y). */
function boltParticle(arr, x, y, ang, len, color, sz) {
  const pts = [[0, 0]], seg = 4; let px = 0, py = 0;
  for (let i = 1; i <= seg; i++) { const a = ang + (Math.random() - 0.5) * 1.1, l = len / seg; px += Math.cos(a) * l; py += Math.sin(a) * l; pts.push([px, py]); }
  arr.push({ x, y, vx: 0, vy: 0, g: 0, d: 3.2, r: 0, vr: 0, life: 1, color, sz, k: 'bolt', pts });
}
/** Line-clear and placement particles in the equipped skin's own shapes and colours; Legendary and Mythic skins throw more. */
function burst(x, y, color, n = 6, soft, into, cellPx) {
  const arr = into || particles;
  if (arr.length > CFG.MAX_PARTICLES || calm()) return;
  n = Math.max(1, Math.round(n * FX_MUL[settings.fx]));
  if (color === 'bomb' || color === 'sb') color = '#e8604c'; else if (color === 'sl') color = '#7be3ff';
  const f = curFx(), cell = cellPx || view.cell, sp = (soft ? 0.12 : 0.2) * f.spd;
  if (f.rar >= 3 && !soft) n = Math.round(n * (f.rar >= 4 ? 1.8 : 1.5));
  for (let i = 0; i < n; i++) {
    if (f.c && Math.random() < 0.18 && (Array.isArray(f.k) ? f.k.includes('bolt') : f.k === 'bolt')) { boltParticle(arr, (x + 0.5) * cell, (y + 0.5) * cell, Math.random() * 6.283, cell * (soft ? 0.7 : 1.3) * (0.6 + Math.random() * 0.8), f.c[(Math.random() * f.c.length) | 0], cell * 0.14); continue; }
    const fx = f.c && Math.random() < 0.78, pk = Array.isArray(f.k) ? f.k[(Math.random() * f.k.length) | 0] : f.k, k = fx && Math.random() < 0.85 ? (pk === 'bolt' ? 'streak' : pk === 'rune' ? 'dot' : pk) : 'sq', rise = f.g < 0;
    arr.push({
      x: (x + 0.5) * cell + (Math.random() - 0.5) * cell * 0.4, y: (y + 0.5) * cell + (Math.random() - 0.5) * cell * 0.4,
      vx: (Math.random() - 0.5) * cell * sp * (k === 'streak' ? 2.4 : 1), vy: rise ? -(0.25 + Math.random() * 0.6) * cell * sp : (Math.random() - 0.8) * cell * sp * (k === 'streak' ? 2 : 1),
      g: k === 'sq' && !fx ? 1 : f.g, d: k === 'star' ? 1.15 : k === 'glyph' ? 1.1 : rise ? 1.3 : 1.8, ch: k === 'glyph' ? f.ch[(Math.random() * f.ch.length) | 0] : '', r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 0.3,
      life: 1, color: fx ? f.c[(Math.random() * f.c.length) | 0] : color, sz: cell * (0.1 + Math.random() * 0.12) * (fx ? f.big : 1), k,
      R: k === 'ring' ? cell * (0.35 + Math.random() * 0.45) : 0, inward: f.inward });
  }
}
/** A small effect where a block lands. Better skins add more of it, Epic and above add a shockwave ring. */
function placeFx(p, gx, gy) {
  if (calm()) return;
  const f = curFx(), chance = f.rar >= 3 ? 0.9 : f.rar >= 1 ? 0.5 : 0.25;
  p.cells.forEach(([x, y]) => { if (Math.random() < chance) burst(gx + x, gy + y, p.color, f.rar >= 2 ? 2 : 1, true); });
  if (f.rar >= 2) ringFx((gx + p.w / 2) * view.cell, (gy + p.h / 2) * view.cell, view.cell * (1.5 + p.w * 0.4), f.c ? f.c[0] : p.color, f.inward);
  famPlace(p.cells.map(([x, y]) => [gx + x, gy + y]));
}
function drawParticle(c, p) {
  c.globalAlpha = Math.max(0, Math.min(1, p.life * (p.k === 'star' ? 1.3 : 1)));
  c.fillStyle = c.strokeStyle = p.color;
  switch (p.k) {
    case 'heart': { const r = p.sz * 1.1; c.save(); c.translate(p.x, p.y); c.rotate(p.r * 0.12); c.beginPath(); c.moveTo(0, r * 0.9); c.bezierCurveTo(-r * 1.6, -r * 0.1, -r * 0.7, -r * 1.2, 0, -r * 0.4); c.bezierCurveTo(r * 0.7, -r * 1.2, r * 1.6, -r * 0.1, 0, r * 0.9); c.fill(); c.restore(); break; }
    case 'paw': { const r = p.sz * 1.2; c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.beginPath(); c.ellipse(0, r * 0.35, r * 0.75, r * 0.6, 0, 0, 6.3); c.fill(); [[-0.85, -0.3], [-0.3, -0.85], [0.3, -0.85], [0.85, -0.3]].forEach(q => { c.beginPath(); c.ellipse(q[0] * r, q[1] * r, r * 0.28, r * 0.36, 0, 0, 6.3); c.fill(); }); c.restore(); break; }
    case 'fish': { const r = p.sz * 1.5; c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.beginPath(); c.ellipse(0, 0, r, r * 0.5, 0, 0, 6.3); c.fill(); c.beginPath(); c.moveTo(r * 0.8, 0); c.lineTo(r * 1.6, -r * 0.55); c.lineTo(r * 1.6, r * 0.55); c.closePath(); c.fill(); c.restore(); break; }
    case 'glyph': c.font = '800 ' + Math.round(p.sz * 3.4) + 'px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.55)'; c.strokeText(p.ch, p.x, p.y); c.fillText(p.ch, p.x, p.y); break;
    case 'bolt': { const a = c.globalAlpha, w = Math.max(1.5, p.sz * 0.5); c.save(); c.translate(p.x, p.y); c.lineJoin = 'round'; c.lineCap = 'round';
      c.beginPath(); p.pts.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.lineWidth = w * 2.6; c.globalAlpha = a * 0.35; c.stroke();
      c.globalAlpha = a; c.lineWidth = w; c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = w * 0.4; c.stroke(); c.restore(); break; }
    case 'rune': { const r = p.sz * 2.4; c.save(); c.translate(p.x, p.y); c.rotate(p.r * 0.35); c.lineWidth = Math.max(1.2, p.sz * 0.28); c.beginPath(); c.arc(0, 0, r, 0, 6.3);
      for (let t = 0; t < 2; t++) for (let i = 0; i < 3; i++) { const a = i * 2.0944 + t * Math.PI, x = Math.cos(a) * r, y = Math.sin(a) * r; if (!i) c.moveTo(x, y); else c.lineTo(x, y); if (i === 2) c.closePath(); } c.stroke(); c.restore(); break; }
    case 'glow': { const r = p.sz * (0.55 + 0.7 * (1 - p.life)), g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); g.addColorStop(0, p.color); g.addColorStop(1, 'rgba(0,0,0,0)'); c.globalCompositeOperation = 'lighter'; c.globalAlpha = p.life * 0.55; c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, r, 0, 6.3); c.fill(); c.globalCompositeOperation = 'source-over'; break; }
    case 'ecl': { const u = 1 - p.life; c.globalAlpha = p.life * 0.85; c.fillStyle = '#04040a'; c.beginPath(); c.arc(p.x, p.y, p.sz * 0.5 * (1 - 0.25 * u), 0, 6.3); c.fill(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = p.life; c.strokeStyle = p.color; c.lineWidth = 2.5 * p.life + 0.5; c.beginPath(); c.arc(p.x, p.y, p.sz * (0.52 + 0.45 * u), 0, 6.3); c.stroke(); c.globalCompositeOperation = 'source-over'; break; }
    case 'glitch': { const w = p.sz, o = Math.sin(p.r * 9) * w * 0.3; c.globalCompositeOperation = 'lighter'; c.fillStyle = p.color; c.fillRect(p.x - w / 2 + o, p.y - w * 0.3, w, w * 0.16); c.fillStyle = '#ff2bd6'; c.fillRect(p.x - w / 2 - o, p.y + w * 0.08, w, w * 0.14); c.fillStyle = '#ffffff'; c.fillRect(p.x - w * 0.2 + o, p.y - w * 0.04, w * 0.4, w * 0.08); c.globalCompositeOperation = 'source-over'; break; }
    case 'flake': { const L = p.sz * (0.3 + 0.5 * (1 - p.life)); c.lineWidth = 1.3; c.lineCap = 'round'; c.beginPath(); for (let i = 0; i < 3; i++) { const a = i * 1.0472 + p.r; c.moveTo(p.x - Math.cos(a) * L, p.y - Math.sin(a) * L); c.lineTo(p.x + Math.cos(a) * L, p.y + Math.sin(a) * L); } c.stroke(); break; }
    case 'glint': { const k = Math.sin((1 - p.life) * Math.PI), L = p.sz * 0.7 * k; c.globalCompositeOperation = 'lighter'; c.globalAlpha = k; c.lineWidth = 1.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(p.x - L, p.y); c.lineTo(p.x + L, p.y); c.moveTo(p.x, p.y - L); c.lineTo(p.x, p.y + L); c.stroke(); c.globalCompositeOperation = 'source-over'; break; }
    case 'dot': c.beginPath(); c.arc(p.x, p.y, p.sz * 0.65, 0, 6.3); c.fill(); break;
    case 'star': { const r = p.sz * 1.7 * (0.55 + 0.45 * Math.abs(Math.sin(p.life * 8 + p.r))); c.beginPath(); for (let i = 0; i < 8; i++) { const a = p.r + i * Math.PI / 4, rr = i % 2 ? r * 0.28 : r; c.lineTo(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr); } c.closePath(); c.fill(); break; }
    case 'shard': c.beginPath(); for (let i = 0; i < 3; i++) { const a = p.r + i * 2.1, rr = p.sz * (i ? 1 : 1.5); c.lineTo(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr); } c.closePath(); c.fill(); break;
    case 'streak': c.lineWidth = Math.max(1.5, p.sz * 0.45); c.lineCap = 'round'; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 3.2, p.y - p.vy * 3.2); c.stroke(); break;
    case 'ring': { const u = 1 - p.life, r = p.R * (p.inward ? p.life : 0.15 + 0.85 * (1 - (1 - u) * (1 - u))); c.lineWidth = 2 + 3 * p.life; c.beginPath(); c.arc(p.x, p.y, Math.max(1, r), 0, 6.3); c.stroke(); break; }
    default: c.fillRect(p.x, p.y, p.sz, p.sz);
  }
}
/** Epic-plus skins twinkle now and then on an occupied cell, so the board feels alive without a constant redraw. */
function twinkle(f) {
  for (let i = 0; i < 12; i++) {
    const x = (Math.random() * N) | 0, y = (Math.random() * N) | 0; if (!grid[y][x]) continue;
    particles.push({ x: (x + 0.2 + Math.random() * 0.6) * view.cell, y: (y + 0.2 + Math.random() * 0.6) * view.cell, vx: 0, vy: 0, g: 0, d: 1.5, r: Math.random() * 6.3, vr: 0, life: 1, color: f.c[(Math.random() * f.c.length) | 0], sz: view.cell * 0.11, k: 'star' });
    return;
  }
}
const floatText = (t, x, y, color = '#fff', size = 20) => texts.push({ t, x: Math.max(view.size * 0.2, Math.min(view.size * 0.8, x)), y, life: 1, color, size });
let toastTimer;
function toast(msg) {
  const e = $('toast'); e.textContent = msg; e.style.opacity = 1;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { e.style.opacity = 0; }, 1700);
}

/* ==========================================================================
   Skin identity. Every skin belongs to an effect family (signature clear animation, placement effect, idle
   animation and sound set) and adds its own colours, particles and pitch. All of it is cosmetic: nothing here
   touches the board, the score, the dealer or the network.
   ========================================================================== */
const FAMILY_OF = {};
[['eclipse', 'eclipse'], ['arcane', 'sorcerer regent'], ['fire', 'inferno lava phoenix dragon ruby sunset'], ['cyber', 'neon circuit pixel carbon'],
 ['frost', 'ice glass crystal diamond facet prism sapphire'], ['cosmic', 'galaxy nebula celestial singularity zenith aurora void'],
 ['gem', 'gold royal emerald jade'], ['stone', 'wood brick marble steel obsidian amber'], ['soft', 'candy bubble sakura toxic mint'],
 ['cat', 'loaf catbox judgy spooked zoomies']].forEach(([f, ids]) => ids.split(' ').forEach(id => { FAMILY_OF[id] = f; }));
let fxId = null;                                               // set while the preview draws, so the effect helpers use the previewed skin
const curId = () => fxId || skin, famOf = id => FAMILY_OF[id || curId()] || 'classic';
const withSkin = (id, fn) => { const o = fxId; fxId = id; try { return fn(); } finally { fxId = o; } };
const CELL_H = Array.from({ length: N * N }, (_, i) => ((((i % N) * 73856093) ^ (((i / N) | 0) * 19349663)) >>> 0) % 997 / 997);
const easeIO = u => u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
let fxAnims = [];                                              // board-level signature animations in progress

/* ---------- signature clear animations ---------- */
const OVERLAY = { eclipse: 'eclipse', arcane: 'arcane', fire: 'fire', cyber: 'cyber', frost: 'frost', cosmic: 'cosmic', gem: 'gem', stone: 'puff', soft: 'pop' };
const SIG_DUR = { eclipse: 1150, arcane: 820, fire: 880, cyber: 780, frost: 920, cosmic: 720, gem: 720, puff: 540, pop: 620 };
/** Pushes a plain particle (respecting the particle cap and the effects-intensity setting). */
function pPush(arr, o) { if (arr.length > CFG.MAX_PARTICLES + 30) return; arr.push(Object.assign({ vx: 0, vy: 0, g: 0, d: 1.8, r: 0, vr: 0, life: 1, sz: 3, k: 'dot' }, o)); }
const fxN = n => Math.max(1, Math.round(n * FX_MUL[settings.fx]));
function famClear(cx, cy, lines, cells, perfect, stage) {
  const id = curId(), ov = OVERLAY[famOf(id)]; if (!ov || calm()) return;
  const arr = stage ? stage.anims : fxAnims, cell = stage ? stage.cell : view.cell, size = stage ? stage.size : view.size, parts = stage ? stage.parts : particles;
  if (arr.length >= 3) arr.shift();
  const f = curFx(), R = perfect ? size * 0.44 : cell * (1.5 + 0.45 * Math.min(lines, 4));
  const a = { ov, id, x: cx, y: cy, t0: performance.now() + 40, dur: SIG_DUR[ov] * (perfect ? 1.15 : 1), lines, perfect: !!perfect, cell, size, R, c0: f.c ? f.c[0] : '#fff', c1: f.c ? (f.c[1] || '#fff') : '#fff', c2: f.c ? (f.c[2] || '#fff') : '#fff', seed: Math.random() * 100, spawned: 0, cells: (cells || []).slice(0, 8), inward: f.inward };
  const rj = () => (Math.random() - 0.5);
  if (ov === 'fire') {
    a.cracks = []; const n = perfect ? 9 : 5 + Math.min(lines, 3);
    for (let k = 0; k < n; k++) { let ang = k / n * 6.283 + rj() * 0.6, px = 0, py = 0; const pts = [[0, 0]], L = R * (1.3 + Math.random() * 0.7) / 5; for (let i = 0; i < 5; i++) { ang += rj() * 0.9; px += Math.cos(ang) * L; py += Math.sin(ang) * L; pts.push([px, py]); } a.cracks.push(pts); }
  } else if (ov === 'frost') {
    a.arms = []; for (let k = 0; k < 6; k++) { const ang = k * Math.PI / 3 + rj() * 0.15, L = R * 1.7, br = []; [0.35, 0.6, 0.8].forEach(p => { const l = L * 0.3 * (1 - p * 0.45); br.push([p, ang + 1.05, l], [p, ang - 1.05, l]); }); a.arms.push({ ang, L, br }); }
  } else if (ov === 'arcane') {
    a.runes = []; for (let k = 0; k < 6; k++) { const pts = [[0, -1], [0, 1]]; for (let i = 0; i < 2; i++) { const y = Math.random() * 1.6 - 0.8, s = Math.random() < 0.5 ? -1 : 1; pts.push([0, y], [s * (0.5 + Math.random() * 0.5), y + (Math.random() - 0.3) * 0.8]); } a.runes.push({ ang: k / 6 * 6.283, pts }); }
    pPush(parts, { x: cx, y: cy, d: 1.3, r: Math.random() * 6, vr: 0.12, color: f.c[0], sz: cell * (0.7 + lines * 0.25), k: 'rune' });
    const nb = Math.min(12, 4 + lines * 2); for (let i = 0; i < fxN(nb); i++) boltParticle(parts, cx, cy, i / nb * 6.283 + Math.random() * 0.5, cell * (1.6 + Math.random() * 1.8 + lines * 0.3), f.c[i % 3], cell * 0.16);
  }
  arr.push(a);
}
const SIG = {
  eclipse(c, a, u, parts) {
    const R = a.R, x = a.x, y = a.y, fade = u > 0.82 ? 1 - (u - 0.82) / 0.18 : 1, cover = u < 0.5 ? easeIO(u / 0.5) : 1, bloom = clamp01((u - 0.44) / 0.14);
    const off = (1 - cover) * R * 1.8, mx = x - off * 0.86, my = y - off * 0.5;
    c.globalAlpha = clamp01(u / 0.1) * fade;                                       // the bright light source
    let g = c.createRadialGradient(x, y, 0, x, y, R * 1.05); g.addColorStop(0, '#fffbe8'); g.addColorStop(0.7, '#ffe49a'); g.addColorStop(1, 'rgba(255,200,90,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, R * 1.05, 0, 6.3); c.fill();
    c.globalAlpha = 0.97 * fade; c.fillStyle = '#04040a'; c.beginPath(); c.arc(mx, my, R, 0, 6.3); c.fill();   // the moon slides over it
    c.globalCompositeOperation = 'lighter';
    if (bloom > 0) {                                                               // corona around the dark disc
      c.globalAlpha = bloom * fade; g = c.createRadialGradient(mx, my, R * 0.96, mx, my, R * 2.15); g.addColorStop(0, 'rgba(255,238,196,.9)'); g.addColorStop(0.22, 'rgba(255,192,104,.4)'); g.addColorStop(1, 'rgba(255,150,60,0)');
      c.fillStyle = g; c.beginPath(); c.arc(mx, my, R * 2.15, 0, 6.3); c.fill();
      c.strokeStyle = 'rgba(255,232,170,.55)'; c.lineWidth = 1.2; c.beginPath();
      for (let i = 0; i < 26; i++) { const ang = i / 26 * 6.283 + a.seed, len = R * (1.14 + 0.5 * (0.5 + 0.5 * Math.sin(i * 12.9 + a.seed + u * 6))); c.moveTo(mx + Math.cos(ang) * R * 1.02, my + Math.sin(ang) * R * 1.02); c.lineTo(mx + Math.cos(ang) * len, my + Math.sin(ang) * len); }
      c.stroke();
      const gr = clamp01((u - 0.5) / 0.26) * fade; c.globalAlpha = gr; c.strokeStyle = 'rgba(255,140,60,.85)'; c.lineWidth = 2.4; c.lineCap = 'round';      // solar flares
      for (let k = 0; k < 4; k++) { const ang = a.seed + k * 1.6, r0 = R * 1.02, r1 = R * (1.05 + 0.5 * gr * (0.6 + 0.4 * Math.sin(k * 3 + u * 5))); c.beginPath(); c.moveTo(mx + Math.cos(ang - 0.13) * r0, my + Math.sin(ang - 0.13) * r0); c.quadraticCurveTo(mx + Math.cos(ang) * r1, my + Math.sin(ang) * r1, mx + Math.cos(ang + 0.13) * r0, my + Math.sin(ang + 0.13) * r0); c.stroke(); }
    }
    const bead = Math.max(0, 1 - Math.abs(u - 0.5) / 0.06) + 0.8 * Math.max(0, 1 - Math.abs(u - 0.8) / 0.05);       // diamond ring at both contacts
    if (bead > 0) { const th = -0.85 + u * 0.5, bx = mx + Math.cos(th) * R, by = my + Math.sin(th) * R; c.globalAlpha = Math.min(1, bead) * fade; g = c.createRadialGradient(bx, by, 0, bx, by, R * 0.45); g.addColorStop(0, '#fff'); g.addColorStop(0.3, 'rgba(255,230,160,.6)'); g.addColorStop(1, 'rgba(255,200,100,0)'); c.fillStyle = g; c.beginPath(); c.arc(bx, by, R * 0.45, 0, 6.3); c.fill(); }
    if (u > 0.78) {                                                                // controlled burst of light
      const b = (u - 0.78) / 0.22; c.globalAlpha = (1 - b) * 0.9; c.strokeStyle = '#fff3d0'; c.lineWidth = 1 + 3 * (1 - b); c.beginPath(); c.arc(x, y, R * (1.05 + 1.7 * easeOut(b)), 0, 6.3); c.stroke();
      c.lineWidth = 2; c.beginPath(); for (let i = 0; i < 14; i++) { const ang = i / 14 * 6.283 + a.seed, r0 = R * (1.1 + 1.6 * easeOut(b)), r1 = r0 + R * 0.35 * (1 - b); c.moveTo(x + Math.cos(ang) * r0, y + Math.sin(ang) * r0); c.lineTo(x + Math.cos(ang) * r1, y + Math.sin(ang) * r1); } c.stroke();
      if (!a.spawned) { a.spawned = 1; for (let i = 0; i < fxN(a.perfect ? 26 : 14); i++) { const ang = Math.random() * 6.283, sp = a.cell * (0.1 + Math.random() * 0.22); pPush(parts, { x: x + Math.cos(ang) * R, y: y + Math.sin(ang) * R, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, d: 1.5, color: i % 3 ? a.c0 : '#fff', sz: a.cell * (0.07 + Math.random() * 0.08), k: i % 4 ? 'dot' : 'streak' }); } }
    }
  },
  arcane(c, a, u, parts) {
    const r1 = a.R * (0.5 + 0.9 * easeOut(u)), al = 1 - u * u; c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    c.globalAlpha = al * 0.9; c.strokeStyle = a.c0; c.lineWidth = 2; c.beginPath(); c.arc(a.x, a.y, r1, 0, 6.3); c.stroke();
    c.globalAlpha = al * 0.7; c.strokeStyle = a.c1; c.lineWidth = 1.2; c.beginPath(); c.arc(a.x, a.y, r1 * 0.72, 0, 6.3); c.stroke();
    c.beginPath(); for (let i = 0; i < 18; i++) { const ang = i / 18 * 6.283 + u * 3; c.moveTo(a.x + Math.cos(ang) * (r1 - 5), a.y + Math.sin(ang) * (r1 - 5)); c.lineTo(a.x + Math.cos(ang) * (r1 + 3), a.y + Math.sin(ang) * (r1 + 3)); } c.stroke();
    c.globalAlpha = al * 0.8; c.strokeStyle = a.c0; c.beginPath();
    for (let t = 0; t < 2; t++) for (let i = 0; i < 3; i++) { const ang = i * 2.0944 + t * Math.PI - u * 2.2, x = a.x + Math.cos(ang) * r1 * 0.72, y = a.y + Math.sin(ang) * r1 * 0.72; if (!i) c.moveTo(x, y); else c.lineTo(x, y); if (i === 2) c.closePath(); }
    c.stroke(); c.globalAlpha = al * clamp01(u * 4); c.lineWidth = 1.6; c.strokeStyle = a.c2;
    const sc = a.cell * 0.2; a.runes.forEach(r => { const ang = r.ang + u * 0.8, px = a.x + Math.cos(ang) * r1 * 1.12, py = a.y + Math.sin(ang) * r1 * 1.12; c.beginPath(); for (let i = 0; i < r.pts.length; i += 2) { c.moveTo(px + r.pts[i][0] * sc, py + r.pts[i][1] * sc); c.lineTo(px + r.pts[i + 1][0] * sc, py + r.pts[i + 1][1] * sc); } c.stroke(); });
  },
  fire(c, a, u, parts) {
    const g = easeOut(clamp01(u / 0.45)), fade = u > 0.6 ? clamp01((1 - u) / 0.4) : 1; c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'; c.lineJoin = 'round';
    [[7, 0.28, a.c0], [2.4, 0.95, '#ffe08a']].forEach(([w, al, col]) => {
      c.lineWidth = w; c.strokeStyle = col; c.globalAlpha = al * fade; c.beginPath();
      a.cracks.forEach(pts => { const n = pts.length - 1, upto = g * n; c.moveTo(a.x + pts[0][0], a.y + pts[0][1]); for (let i = 1; i <= n; i++) { const k = Math.min(1, upto - (i - 1)); if (k <= 0) break; const px = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, py = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k; c.lineTo(a.x + px, a.y + py); } });
      c.stroke();
    });
    if (u > 0.3 && u < 0.88) { const k = (u - 0.3) / 0.58, r = a.R * (0.4 + 0.9 * easeOut(k)), gr = c.createRadialGradient(a.x, a.y, 0, a.x, a.y, r); gr.addColorStop(0, 'rgba(255,240,180,.85)'); gr.addColorStop(0.45, a.c0); gr.addColorStop(1, 'rgba(255,80,20,0)'); c.globalAlpha = 0.6 * (1 - k); c.fillStyle = gr; c.beginPath(); c.arc(a.x, a.y, r, 0, 6.3); c.fill(); }
    if (u > 0.32 && !a.spawned) { a.spawned = 1; for (let i = 0; i < fxN(12 + a.lines * 2); i++) pPush(parts, { x: a.x + (Math.random() - 0.5) * a.R, y: a.y + (Math.random() - 0.5) * a.R * 0.6, vx: (Math.random() - 0.5) * a.cell * 0.09, vy: -(0.05 + Math.random() * 0.14) * a.cell, g: -0.05, d: 1.1 + Math.random() * 0.5, color: i % 2 ? a.c0 : a.c1, sz: a.cell * (0.06 + Math.random() * 0.07) }); }
  },
  cyber(c, a, u, parts) {
    const W = a.perfect || a.lines >= 3 ? a.size : Math.min(a.size, a.R * 3.4), H = Math.min(a.size, a.cell * 3.4), rx = Math.max(0, Math.min(a.size - W, a.x - W / 2)), ry = Math.max(0, Math.min(a.size - H, a.y - H / 2));
    const fade = u > 0.7 ? clamp01((1 - u) / 0.3) : 1; c.globalCompositeOperation = 'lighter';
    c.globalAlpha = 0.09 * fade; c.fillStyle = a.c0; for (let yy = ry; yy < ry + H; yy += 4) c.fillRect(rx, yy, W, 1.2);
    c.globalAlpha = 0.85 * fade; c.strokeStyle = a.c0; c.lineWidth = 2; const L = a.cell * 0.5;
    c.beginPath(); [[rx, ry, 1, 1], [rx + W, ry, -1, 1], [rx, ry + H, 1, -1], [rx + W, ry + H, -1, -1]].forEach(([px, py, dx, dy]) => { c.moveTo(px + dx * L, py); c.lineTo(px, py); c.lineTo(px, py + dy * L); }); c.stroke();
    if (u < 0.6) { const bx = rx + W * easeIO(u / 0.6), bw = a.cell * 1.1, gr = c.createLinearGradient(bx - bw, 0, bx + 3, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.85, a.c0); gr.addColorStop(1, '#fff'); c.globalAlpha = 0.85 * fade; c.fillStyle = gr; c.fillRect(bx - bw, ry, bw + 3, H); }
    if (u > 0.4 && u < 0.64) {                                                    // glitch: shifted slices of the board itself
      const k = c.canvas.width / a.size, step = Math.floor(u * 40); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 0.9;
      for (let i = 0; i < 3; i++) { const h = ((Math.sin(step * 7.3 + i * 3.1 + a.seed) * 0.5 + 0.5)), sy = ry + h * (H - a.cell * 0.5), sh = a.cell * (0.25 + 0.15 * i), dx = (h - 0.5) * a.cell * 1.1; c.drawImage(c.canvas, rx * k, sy * k, W * k, sh * k, rx + dx, sy, W, sh); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.18; c.fillStyle = i % 2 ? '#ff2bd6' : a.c0; c.fillRect(rx + dx, sy, W, sh); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 0.9; }
    }
    if (u > 0.5 && !a.spawned) { a.spawned = 1; const src = a.cells.length ? a.cells : [[a.x / a.cell | 0, a.y / a.cell | 0]]; src.forEach(([cx, cy]) => { for (let i = 0; i < fxN(4); i++) pPush(parts, { x: (cx + Math.random()) * a.cell, y: (cy + Math.random()) * a.cell, vx: (Math.random() - 0.5) * a.cell * 0.12, vy: (Math.random() - 0.7) * a.cell * 0.1, g: 0.3, d: 2.2, color: i % 2 ? a.c0 : a.c1, sz: a.cell * 0.1, k: 'sq' }); }); }
  },
  frost(c, a, u, parts) {
    const g = easeOut(clamp01(u / 0.5)), fade = u > 0.62 ? clamp01(1 - (u - 0.62) / 0.16) : 1;
    c.globalCompositeOperation = 'lighter'; const vg = c.createRadialGradient(a.x, a.y, 0, a.x, a.y, a.R * (0.5 + 1.4 * g)); vg.addColorStop(0, 'rgba(200,238,255,.32)'); vg.addColorStop(1, 'rgba(160,215,255,0)');
    c.globalAlpha = fade; c.fillStyle = vg; c.beginPath(); c.arc(a.x, a.y, a.R * (0.5 + 1.4 * g), 0, 6.3); c.fill();
    c.lineCap = 'round'; [[4.5, 0.2], [1.5, 0.95]].forEach(([w, al]) => {
      c.lineWidth = w; c.strokeStyle = w > 2 ? a.c0 : '#f2fbff'; c.globalAlpha = al * fade; c.beginPath();
      a.arms.forEach(m => { const L = m.L * g, ex = a.x + Math.cos(m.ang) * L, ey = a.y + Math.sin(m.ang) * L; c.moveTo(a.x, a.y); c.lineTo(ex, ey); m.br.forEach(([p, ang, l]) => { if (g < p / 1.1) return; const bx = a.x + Math.cos(m.ang) * m.L * p * g, by = a.y + Math.sin(m.ang) * m.L * p * g, k = clamp01((g - p / 1.1) * 3); c.moveTo(bx, by); c.lineTo(bx + Math.cos(ang) * l * k, by + Math.sin(ang) * l * k); }); });
      c.stroke();
    });
    if (u >= 0.62 && !a.spawned) { a.spawned = 1; for (let i = 0; i < fxN(a.perfect ? 30 : 16); i++) { const ang = Math.random() * 6.283, sp = a.cell * (0.05 + Math.random() * 0.18); pPush(parts, { x: a.x + Math.cos(ang) * a.R * Math.random() * 1.2, y: a.y + Math.sin(ang) * a.R * Math.random() * 1.2, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - a.cell * 0.04, g: 0.9, d: 1.4, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, color: i % 3 ? a.c0 : '#ffffff', sz: a.cell * (0.1 + Math.random() * 0.1), k: 'shard' }); } }
    if (u > 0.6 && u < 0.72) { c.globalAlpha = 0.35 * (1 - (u - 0.6) / 0.12); c.fillStyle = '#e8f8ff'; c.beginPath(); c.arc(a.x, a.y, a.R * 1.2, 0, 6.3); c.fill(); }
  },
  cosmic(c, a, u) {
    const r = a.inward ? a.R * (0.2 + 1.6 * (1 - easeOut(u))) : a.R * (0.3 + 1.5 * easeOut(u)), al = a.inward ? Math.sin(u * Math.PI) : 1 - u; c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    c.globalAlpha = al * 0.85; c.strokeStyle = a.c0; c.lineWidth = 1 + 4 * al; c.beginPath(); c.arc(a.x, a.y, r, 0, 6.3); c.stroke();
    c.globalAlpha = al * 0.5; c.strokeStyle = a.c1; c.lineWidth = 2; c.beginPath(); c.arc(a.x, a.y, r * 0.68, 0, 6.3); c.stroke();
    c.globalAlpha = al * 0.7; c.strokeStyle = a.c2; c.lineWidth = 1.4; c.beginPath();
    for (let i = 0; i < 16; i++) { const ang = i / 16 * 6.283 + a.seed, r0 = r * 0.8, r1 = r * (a.inward ? 1.35 : 1.18); c.moveTo(a.x + Math.cos(ang) * r0, a.y + Math.sin(ang) * r0); c.lineTo(a.x + Math.cos(ang) * r1, a.y + Math.sin(ang) * r1); }
    c.stroke();
  },
  gem(c, a, u) {
    c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    const src = a.cells.length ? a.cells.map(([x, y]) => [(x + 0.5) * a.cell, (y + 0.5) * a.cell]) : [[a.x - a.R, a.y], [a.x, a.y - a.R * 0.4], [a.x + a.R, a.y], [a.x, a.y + a.R * 0.5]];
    src.forEach(([px, py], i) => { const g = (u - (i % 4) * 0.08) / 0.38; if (g < 0 || g > 1) return; const k = Math.sin(g * Math.PI), L = a.cell * 0.95 * k; c.globalAlpha = k; c.strokeStyle = '#fff'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(px - L, py); c.lineTo(px + L, py); c.moveTo(px, py - L); c.lineTo(px, py + L); c.stroke(); c.globalAlpha = k * 0.5; c.fillStyle = a.c0; c.beginPath(); c.arc(px, py, a.cell * 0.2 * k, 0, 6.3); c.fill(); });
    const pos = a.x - a.R * 1.6 + u * a.R * 3.2, gr = c.createLinearGradient(pos - a.R * 0.5, a.y - a.R * 0.5, pos + a.R * 0.5, a.y + a.R * 0.5); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.globalAlpha = Math.sin(u * Math.PI) * 0.6; c.fillStyle = gr; c.fillRect(a.x - a.R * 1.8, a.y - a.R, a.R * 3.6, a.R * 2);
  },
  puff(c, a, u) {
    const r = a.R * (0.5 + 1.1 * easeOut(u)), g = c.createRadialGradient(a.x, a.y, r * 0.2, a.x, a.y, r); g.addColorStop(0, a.c0); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalAlpha = 0.3 * (1 - u); c.fillStyle = g; c.beginPath(); c.arc(a.x, a.y, r, 0, 6.3); c.fill();
  },
  pop(c, a, u) {
    for (let j = 0; j < 4; j++) { const p = (u - j * 0.12) / 0.5; if (p < 0 || p > 1) continue; const ang = a.seed + j * 1.9, px = a.x + Math.cos(ang) * a.R * 0.8 * (j % 2 ? 1 : 0.5), py = a.y + Math.sin(ang) * a.R * 0.6; c.globalAlpha = 1 - p; c.strokeStyle = j % 2 ? a.c0 : a.c1; c.lineWidth = 2.5 * (1 - p) + 0.8; c.beginPath(); c.arc(px, py, a.cell * (0.15 + 0.75 * easeOut(p)), 0, 6.3); c.stroke(); c.fillStyle = '#fff'; c.globalAlpha = (1 - p) * 0.8; c.beginPath(); c.arc(px - a.cell * 0.1, py - a.cell * 0.1, a.cell * 0.05, 0, 6.3); c.fill(); }
  }
};
/** Draws one signature animation; returns false when it has finished. */
function drawSig(c, a, t, parts) {
  const u = (t - a.t0) / a.dur; if (u < 0) return true; if (u >= 1) return false;
  c.save(); withSkin(a.id, () => SIG[a.ov](c, a, u, parts)); c.restore(); return true;
}
/** A bomb or similar special block going off: the skin's clear animation, centred on the blast. */
function famBomb(gx, gy, stage) {
  const cell = stage ? stage.cell : view.cell, cells = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) cells.push([gx + dx, gy + dy]);
  famClear((gx + 0.5) * cell, (gy + 0.5) * cell, 3, cells, false, stage);
}
/** Placement animation per family; small, quick and only on the cells that were just filled. */
function famPlace(cells, stage) {
  if (calm()) return; const fam = famOf(), parts = stage ? stage.parts : particles, cell = stage ? stage.cell : view.cell, f = curFx(), fc = f.c || ['#fff', '#fff', '#fff'], col = fc[0];
  const kind = { eclipse: 'ecl', arcane: 'rune', fire: 'glow', cyber: 'glitch', frost: 'flake', cosmic: 'glow', gem: 'glint', stone: 'glow', soft: 'ring' }[fam]; if (!kind) return;
  cells.forEach(([x, y]) => {
    if (settings.fx === 0 && Math.random() < 0.5) return;
    const o = { x: (x + 0.5) * cell, y: (y + 0.5) * cell, color: col, sz: cell, k: kind, d: 2.4 };
    if (kind === 'rune') { o.sz = cell * 0.2; o.r = Math.random() * 6; o.vr = 0.15; o.d = 2.2; }
    else if (kind === 'glow') { o.color = fam === 'stone' ? '#d9c3a0' : fam === 'cosmic' ? (fc[2] || col) : (fc[1] || col); o.d = fam === 'stone' ? 3.4 : 2.8; }
    else if (kind === 'glitch') { o.d = 4.2; o.r = Math.random() * 6; o.color = col; }
    else if (kind === 'flake') { o.d = 2.1; o.r = Math.random(); }
    else if (kind === 'glint') { o.d = 2.4; o.color = '#ffffff'; }
    else if (kind === 'ring') { o.R = cell * 0.7; o.sz = 2; o.d = 2.6; o.inward = false; }
    pPush(parts, o);
  });
}
/** Subtle always-on animation per family, drawn over occupied cells a few times a second. */
function idleCell(c, fam, x, y, s, t, h, ic) {
  const px = x * s, py = y * s;
  switch (fam) {
    case 'eclipse': { const p = ((t / 2800 + h) % 1) * 4, side = p | 0, q = p - side, ex = side === 0 ? q : side === 1 ? 1 : side === 2 ? 1 - q : 0, ey = side === 0 ? 0 : side === 1 ? q : side === 2 ? 1 : 1 - q, bx = px + 2 + ex * (s - 4), by = py + 2 + ey * (s - 4);
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.28; c.fillStyle = '#ffb45a'; c.beginPath(); c.arc(bx, by, s * 0.17, 0, 6.3); c.fill(); c.globalAlpha = 0.8; c.fillStyle = '#ffe9a8'; c.beginPath(); c.arc(bx, by, s * 0.07, 0, 6.3); c.fill(); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; break; }
    case 'arcane': { const k = 0.5 + 0.5 * Math.sin(t / 700 + h * 6.28); c.globalAlpha = 0.05 + 0.11 * k; c.fillStyle = ic; c.beginPath(); c.arc(px + s / 2, py + s / 2, s * 0.27, 0, 6.3); c.fill(); c.globalAlpha = 1; break; }
    case 'fire': { const k = 0.5 + 0.5 * Math.sin(t / 85 + h * 40) * Math.sin(t / 230 + h * 9); c.globalAlpha = 0.04 + 0.13 * k; c.fillStyle = ic; c.fillRect(px + 3, py + s * 0.5, s - 6, s * 0.42); c.globalAlpha = 1; break; }
    case 'cyber': { const row = ((t / 1500) % 1) * N * s, d = Math.abs(py + s / 2 - row); if (d < s * 0.6) { c.globalAlpha = 0.55 * (1 - d / (s * 0.6)); c.fillStyle = ic; c.fillRect(px + 1, Math.max(py + 1, Math.min(py + s - 3, row)), s - 2, 2); c.globalAlpha = 1; } break; }
    case 'frost': { const ph = (t / 2400 + h) % 1; if (ph < 0.14) { const k = Math.sin(ph / 0.14 * Math.PI), sx = px + s * (0.22 + 0.56 * ((h * 7) % 1)), sy = py + s * (0.22 + 0.56 * ((h * 13) % 1)), L = s * 0.17 * k; c.globalAlpha = k; c.fillStyle = '#ffffff'; c.fillRect(sx - L, sy - 0.7, L * 2, 1.4); c.fillRect(sx - 0.7, sy - L, 1.4, L * 2); c.globalAlpha = 1; } break; }
    case 'cosmic': { if (h < 0.6) { const k = 0.5 + 0.5 * Math.sin(t / 420 + h * 40); c.globalAlpha = 0.1 + 0.6 * k; c.fillStyle = '#fff'; c.beginPath(); c.arc(px + s * (0.2 + 0.6 * ((h * 9) % 1)), py + s * (0.2 + 0.6 * ((h * 17) % 1)), s * 0.035, 0, 6.3); c.fill(); c.globalAlpha = 1; } break; }
    case 'gem': case 'stone': { const bc = ((t / (fam === 'gem' ? 5200 : 8000)) % 1.7 - 0.3) * N * s * 2, d = Math.abs(px + py + s - bc), w = s * 1.6; if (d < w) { c.globalAlpha = (1 - d / w) * (fam === 'gem' ? 0.32 : 0.14); c.fillStyle = fam === 'gem' ? '#fff' : ic; c.fillRect(px + 2, py + 2, s - 4, s - 4); c.globalAlpha = 1; } break; }
  }
}
const IDLE_FAMS = new Set(['eclipse', 'arcane', 'fire', 'cyber', 'frost', 'cosmic', 'gem', 'stone']);

/* ---------- sound identity: eleven synthesized sound sets, tuned per skin by root note and scale ---------- */
const SCALES = { maj: [0, 2, 4, 7, 9, 12, 16], min: [0, 3, 5, 7, 10, 12, 15], pent: [0, 2, 4, 7, 9, 12, 14], whole: [0, 2, 4, 6, 8, 10, 12], phr: [0, 1, 5, 7, 8, 12, 13], dor: [0, 2, 3, 7, 9, 12, 14] };
const SND_BASE = { eclipse: [38, ['phr', 'dor']], arcane: [62, ['pent', 'maj']], fire: [36, ['min', 'phr']], cyber: [60, ['min', 'pent']], frost: [72, ['maj', 'whole']], cosmic: [45, ['whole', 'dor']], gem: [60, ['maj', 'pent']], stone: [46, ['pent', 'min']], soft: [64, ['pent', 'maj']], cat: [67, ['pent']] };
const sndCache = {};
function sndProfile(id) {
  if (sndCache[id]) return sndCache[id];
  const fam = famOf(id), b = SND_BASE[fam] || SND_BASE.soft, h = [...id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  return (sndCache[id] = { fam, root: id === 'eclipse' ? 38 : b[0] + (h % 9) - 4, sc: SCALES[b[1][h % b[1].length]], v: (h >> 3) % 3 });
}
let sndVoices = 0, sndLastPlace = -1, noiseBuf = null, sndTrim = 0.8;      // per-family loudness balance: bright chimes read louder than low thuds
function vc(f, t, dur, type, vol, o) {
  o = o || {}; const a = audio.ctx, os = a.createOscillator(), g = a.createGain(); os.type = type; os.frequency.setValueAtTime(f, t);
  if (o.to) os.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
  let n = os; if (o.lp || o.hp) { const b = a.createBiquadFilter(); b.type = o.lp ? 'lowpass' : 'highpass'; b.frequency.value = o.lp || o.hp; os.connect(b); n = b; }
  g.gain.value = 0.0001; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * sndTrim, t + (o.att || 0.012)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(g); g.connect(audio.skin || audio.sfx); os.start(t); os.stop(t + dur + 0.05); sndVoices++; os.onended = () => { sndVoices--; };
}
function nz(t, dur, vol, o) {
  o = o || {}; const a = audio.ctx;
  if (!noiseBuf || noiseBuf.sampleRate !== a.sampleRate) { noiseBuf = a.createBuffer(1, Math.floor(a.sampleRate * 1.6), a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = a.createBufferSource(), b = a.createBiquadFilter(), g = a.createGain(); s.buffer = noiseBuf; b.type = o.type || 'bandpass'; b.Q.value = o.q || 1; b.frequency.setValueAtTime(o.f0 || 1000, t);
  if (o.f1) b.frequency.exponentialRampToValueAtTime(o.f1, t + dur);
  g.gain.value = 0.0001; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * sndTrim, t + (o.att || 0.008)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(b); b.connect(g); g.connect(audio.skin || audio.sfx); s.start(t, Math.random() * 0.4); s.stop(t + dur + 0.05); sndVoices++; s.onended = () => { sndVoices--; };
}
const SND = (() => {
  let P = null, t0 = 0;
  const hz = d => midiToHz(P.root + P.sc[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7));
  const T = (d, dt, dur, type, vol, o) => vc(hz(d), t0 + dt, dur, type, vol, o), N = (dt, dur, vol, o) => nz(t0 + dt, dur, vol, o);
  const R = {
    eclipse: {
      place() { T(0, 0, .6, 'sine', .2, { lp: 420 }); T(7, .02, .3, 'sine', .05); N(0, .2, .035, { type: 'lowpass', f0: 700, f1: 140 }); },
      clear(n) { N(0, .55, .07, { type: 'bandpass', f0: 160, f1: 2200, q: .9, att: .4 }); T(0, 0, .95, 'sine', .18, { att: .3, lp: 500 }); T(4, .05, .85, 'sine', .09, { att: .3 }); T(14, .55, .7, 'sine', .13); T(18, .56, .6, 'triangle', .07, { lp: 2500 }); N(.55, .22, .05, { type: 'highpass', f0: 3500, f1: 7000 });
        if (n > 1) { T(-7, .52, .8, 'sine', .2, { lp: 260 }); T(21, .64, .7, 'sine', .08); } if (n > 2) { T(25, .7, .6, 'sine', .07); N(.6, .5, .04, { type: 'highpass', f0: 2500, f1: 9000 }); } },
      special() { T(-7, 0, .8, 'sine', .3, { to: hz(-7) * .5, lp: 300 }); N(0, .5, .08, { type: 'bandpass', f0: 2000, f1: 140, q: .8 }); T(7, .06, .5, 'sine', .08); },
      perfect() { N(0, .9, .08, { type: 'bandpass', f0: 120, f1: 3500, q: .7, att: .6 }); T(0, 0, 1.3, 'sine', .18, { att: .4, lp: 600 }); T(-7, .85, 1.2, 'sine', .22, { lp: 240 }); [0, 2, 4, 7].forEach((d, i) => T(7 + d, .85 + i * .05, 1, 'sine', .1)); for (let i = 0; i < 6; i++) T(14 + i, .95 + i * .07, .5, 'sine', .06); },
      combo() { T(14, 0, .8, 'sine', .12); T(18, .09, .7, 'sine', .09); }
    },
    arcane: {
      place() { T(7, 0, .35, 'sine', .13); T(14, 0, .25, 'sine', .05); },
      clear(n) { for (let i = 0; i < Math.min(n + 3, 6); i++) { T(7 + i, i * .06, .4, 'sine', .12); T(14 + i, i * .06, .28, 'sine', .045); } N(0, .35, .03, { type: 'highpass', f0: 5000, f1: 9000 }); T(0, 0, .35, 'triangle', .14, { to: hz(0) * .7, lp: 600 }); if (n > 1) T(-7, .0, .5, 'sawtooth', .06, { lp: 400 }); },
      special() { T(0, 0, .55, 'sawtooth', .07, { lp: 300, att: .25 }); T(14, .3, .5, 'sine', .14); T(21, .34, .4, 'sine', .07); N(.28, .3, .05, { type: 'highpass', f0: 4000 }); },
      perfect() { for (let i = 0; i < 9; i++) { T(7 + i, i * .07, .55, 'sine', .11); T(14 + i, i * .07, .35, 'sine', .04); } T(0, 0, 1, 'sawtooth', .05, { lp: 500, att: .5 }); N(.5, .6, .04, { type: 'highpass', f0: 4000, f1: 10000 }); },
      combo() { T(14, 0, .4, 'sine', .12); T(18, .07, .45, 'sine', .1); }
    },
    fire: {
      place() { N(0, .12, .11, { type: 'lowpass', f0: 900, f1: 200 }); T(0, 0, .12, 'sine', .22, { to: hz(0) * .6 }); },
      clear(n) { [0, .05, .11].forEach(d => N(d, .03, .12, { type: 'highpass', f0: 2500 })); N(.05, .5, .15, { type: 'lowpass', f0: 2000, f1: 300 }); T(-7, 0, .4, 'sine', .26, { to: hz(-7) * .5 }); if (n > 1) { N(.14, .45, .12, { type: 'bandpass', f0: 1200, f1: 250, q: .7 }); T(-14, .1, .5, 'sine', .24, { to: hz(-14) * .6 }); } },
      special() { N(0, .6, .2, { type: 'lowpass', f0: 2400, f1: 90 }); T(-14, 0, .6, 'sine', .34, { to: hz(-14) * .45 }); N(.05, .03, .12, { type: 'highpass', f0: 3000 }); },
      perfect() { N(0, 1, .12, { type: 'bandpass', f0: 200, f1: 2500, q: .6, att: .6 }); [0, 4].forEach(d => T(d, .0, 1.1, 'sawtooth', .06, { lp: 700, att: .5 })); T(-14, .75, .9, 'sine', .3, { to: hz(-14) * .5 }); [.8, .86, .94].forEach(d => N(d, .03, .12, { type: 'highpass', f0: 2500 })); },
      combo() { N(0, .03, .12, { type: 'highpass', f0: 3000 }); T(7, .03, .22, 'triangle', .12, { to: hz(14) }); }
    },
    cyber: {
      place() { T(7, 0, .04, 'square', .09, { lp: 3500 }); T(14, .03, .04, 'square', .06, { lp: 3500 }); N(0, .015, .06, { type: 'highpass', f0: 6000 }); },
      clear(n) { for (let i = 0; i < n + 3; i++) T(7 + (i * 2) % 7, i * .045, .07, 'square', .08, { lp: 3500 }); T(0, 0, .25, 'sawtooth', .045, { lp: 1200, to: hz(0) * 4 }); for (let k = 0; k < 4; k++) T(Math.floor(Math.random() * 14), .22 + k * .03, .025, 'sawtooth', .06, { lp: 4000 }); if (n > 1) N(.2, .12, .05, { type: 'bandpass', f0: 3000, q: 4 }); },
      special() { N(0, .3, .11, { type: 'bandpass', f0: 4000, f1: 200, q: 2 }); T(-7, 0, .3, 'square', .14, { to: hz(-7) * .4, lp: 900 }); for (let k = 0; k < 3; k++) T(14 + k, .05 + k * .03, .03, 'square', .07); },
      perfect() { for (let i = 0; i < 12; i++) T(7 + (i % 7) + Math.floor(i / 7) * 7, i * .05, .08, 'square', .08, { lp: 4000 }); for (let k = 0; k < 6; k++) T(Math.floor(Math.random() * 14), .65 + k * .03, .025, 'sawtooth', .06, { lp: 4000 }); T(0, .7, .5, 'sawtooth', .07, { lp: 1500, to: hz(7) }); },
      combo() { T(7, 0, .06, 'square', .09, { lp: 3500 }); T(14, .06, .08, 'square', .09, { lp: 3500 }); }
    },
    frost: {
      place() { T(7, 0, .3, 'sine', .1); T(14, 0, .2, 'sine', .06); N(0, .02, .05, { type: 'highpass', f0: 7000 }); },
      clear(n) { for (let i = 0; i < Math.min(n + 3, 6); i++) { T(7 + i, i * .05, .45, 'sine', .1); T(14 + i, i * .05, .3, 'triangle', .045); } N(.28, .03, .11, { type: 'highpass', f0: 4000 }); N(.33, .03, .09, { type: 'highpass', f0: 5000 }); N(.4, .35, .08, { type: 'highpass', f0: 3500, f1: 9000 }); for (let k = 0; k < 4 + n; k++) T(21 + (k % 4), .42 + k * .04, .12, 'sine', .035); },
      special() { N(0, .03, .14, { type: 'highpass', f0: 3500 }); N(.05, .5, .12, { type: 'highpass', f0: 2500, f1: 9000 }); T(-7, 0, .35, 'sine', .22, { to: hz(-7) * .6 }); T(14, .1, .4, 'sine', .08); },
      perfect() { for (let i = 0; i < 10; i++) { T(7 + i, i * .06, .5, 'sine', .09); T(14 + i, i * .06, .3, 'triangle', .035); } N(.6, .03, .12, { type: 'highpass', f0: 4500 }); N(.66, .7, .09, { type: 'highpass', f0: 3000, f1: 10000 }); },
      combo() { T(14, 0, .5, 'sine', .1); T(21, .06, .45, 'sine', .08); }
    },
    cosmic: {
      place() { T(7, 0, .25, 'sine', .12, { to: hz(7) * 1.2 }); T(0, 0, .4, 'sine', .07, { lp: 500 }); },
      clear(n) { T(0, 0, .7, 'sine', .14, { att: .2 }); T(4, 0, .7, 'sine', .1, { att: .2 }); T(7, .05, .7, 'triangle', .05, { lp: 1200, att: .2 }); for (let i = 0; i < n + 3; i++) T(14 + (i * 2) % 7, .25 + i * .06, .3, 'sine', .06); },
      special() { N(0, .5, .09, { type: 'bandpass', f0: 2500, f1: 200, q: .8 }); T(-7, 0, .6, 'sine', .22, { to: hz(-7) * .6 }); T(7, .1, .6, 'sine', .07, { att: .2 }); },
      perfect() { [0, 4, 7, 11].forEach((d, i) => T(d, i * .03, 1.4, 'sine', .11, { att: .35 })); for (let i = 0; i < 10; i++) T(14 + (i * 3) % 7, .5 + i * .06, .35, 'sine', .055); N(0, .9, .05, { type: 'bandpass', f0: 300, f1: 3000, q: .7, att: .5 }); },
      combo() { T(14, 0, .5, 'sine', .09); T(21, .08, .5, 'sine', .07); }
    },
    gem: {
      place() { T(14, 0, .18, 'triangle', .1); T(21, 0, .18, 'sine', .04); },
      clear(n) { for (let i = 0; i < Math.min(n + 2, 5); i++) { T(7 + i * 2, i * .07, .3, 'triangle', .12); T(14 + i * 2, i * .07, .22, 'sine', .05); } T(28, .3, .5, 'sine', .06); },
      special() { T(0, 0, .4, 'triangle', .2, { to: hz(0) * .7 }); N(0, .3, .1, { type: 'bandpass', f0: 1500, f1: 300 }); T(14, .08, .4, 'sine', .09); },
      perfect() { [0, 2, 4, 7, 9, 11].forEach((d, i) => { T(7 + d, i * .08, .5, 'triangle', .11); T(14 + d, i * .08, .35, 'sine', .05); }); T(0, 0, .8, 'triangle', .1, { lp: 700 }); T(28, .6, .8, 'sine', .07); },
      combo() { T(14, 0, .3, 'triangle', .11); T(18, .08, .35, 'triangle', .1); }
    },
    stone: {
      place() { T(0, 0, .1, 'sine', .2, { to: hz(0) * .6 }); N(0, .05, .12, { type: 'bandpass', f0: 700 + P.v * 400, q: 2 }); },
      clear(n) { for (let i = 0; i < n + 2; i++) { T(7 - i, i * .06, .1, 'sine', .14, { to: hz(7 - i) * .6 }); N(i * .06, .05, .09, { type: 'bandpass', f0: 900 + P.v * 500, q: 2 }); } N(0, .4, .07, { type: 'lowpass', f0: 1800, f1: 300 }); if (P.v === 2) T(14, .1, .4, 'sine', .05); },
      special() { T(-7, 0, .4, 'sine', .32, { to: hz(-7) * .5 }); N(0, .35, .16, { type: 'lowpass', f0: 1600, f1: 120 }); },
      perfect() { for (let i = 0; i < 8; i++) { T(7 - (i % 4), i * .06, .1, 'sine', .13, { to: hz(7) * .6 }); N(i * .06, .05, .08, { type: 'bandpass', f0: 1000, q: 2 }); } T(0, .5, .8, 'sine', .14, { lp: 600 }); T(4, .5, .8, 'sine', .08, { lp: 600 }); },
      combo() { T(7, 0, .09, 'sine', .14, { to: hz(7) * .6 }); T(4, .07, .09, 'sine', .14, { to: hz(4) * .6 }); }
    },
    soft: {
      place() { T(7, 0, .08, 'sine', .16, { to: hz(7) * 1.8 }); },
      clear(n) { for (let i = 0; i < n + 3; i++) T(7 + i, i * .05, .09, 'sine', .14, { to: hz(7 + i) * 1.6 }); N(0, .1, .04, { type: 'bandpass', f0: 2500, q: 2 }); },
      special() { T(0, 0, .2, 'sine', .22, { to: hz(0) * 2.4 }); N(0, .25, .09, { type: 'bandpass', f0: 1200, f1: 400, q: 1 }); T(7, .1, .1, 'sine', .1, { to: hz(7) * 1.8 }); },
      perfect() { for (let i = 0; i < 10; i++) T(7 + i, i * .055, .1, 'sine', .12, { to: hz(7 + i) * 1.6 }); T(21, .6, .6, 'sine', .08); },
      combo() { T(7, 0, .08, 'sine', .14, { to: hz(7) * 1.7 }); T(11, .06, .1, 'sine', .14, { to: hz(11) * 1.7 }); }
    },
    cat: {
      place() { T(7, 0, .06, 'sine', .1, { to: hz(7) * 1.3 }); },
      clear(n) { for (let i = 0; i < 2 + Math.min(n, 3); i++) T(7 + i * 2, i * .07, .08, 'sine', .11, { to: hz(7 + i * 2) * 1.4 }); },
      special() { T(-7, 0, .3, 'sine', .22, { to: hz(-7) * .5 }); N(0, .25, .08, { type: 'lowpass', f0: 1400, f1: 150 }); },
      perfect() { for (let i = 0; i < 8; i++) T(7 + i, i * .07, .1, 'sine', .1, { to: hz(7 + i) * 1.4 }); },
      combo() { T(11, 0, .08, 'sine', .1, { to: hz(11) * 1.4 }); T(14, .07, .1, 'sine', .1, { to: hz(14) * 1.4 }); }
    }
  };
  return {
    /** Plays one sound event in the given (or equipped) skin's sound set. Returns false when the skin uses the classic sounds. */
    play(ev, arg, id) {
      id = id || curId(); const pr = sndProfile(id), r = R[pr.fam]; if (!r || !r[ev] || !audio.ctx) return false;
      const now = audio.ctx.currentTime;
      if (ev === 'place') { if (now - sndLastPlace < 0.04 || sndVoices > 12) return true; sndLastPlace = now; } else if (sndVoices > 24) return true;       // too busy: skip instead of piling up
      P = pr; sndTrim = pr.fam === 'frost' ? 0.7 : pr.fam === 'arcane' || pr.fam === 'gem' ? 0.75 : 1; t0 = now + 0.01; r[ev](arg); return true;
    },
    families: () => Object.keys(R)
  };
})();

/* ---------- skin preview: a short demonstration of the skin's animations and sounds, only when asked for ---------- */
const pv = { id: null, raf: 0, t0: 0, last: 0, parts: [], anims: [], clr: [], pop: new Float32Array(N * N), rows: [], beat: 0, cell: 0, size: 0, spr: {} };
const PV_COL = ['#e8604c', '#5b8def', '#f2b441', '#3fb59a'];
function pvSprite(id, col, px) {
  const k = id + col + px; if (pv.spr[k]) return pv.spr[k];
  const cv = document.createElement('canvas'); cv.width = cv.height = px; const g = cv.getContext('2d'); g.setTransform(px / 56, 0, 0, px / 56, 0, 0); paintSkin(id, g, 56, col); return (pv.spr[k] = cv);
}
const pvSet = (x, y, ci) => { pv.rows[y][x] = ci; pv.pop[y * N + x] = 1; };
function pvReset() {
  pv.rows = Array.from({ length: N }, () => new Array(N).fill(-1)); pv.parts = []; pv.anims = []; pv.clr = []; pv.pop.fill(0); pv.beat = 0;
  for (let x = 0; x < 6; x++) pv.rows[7][x] = x % 4; [1, 2, 3].forEach(x => { pv.rows[6][x] = (x + 1) % 4; }); pv.rows[5][2] = 2;
}
/** The three beats: place a block and clear a line, clear two lines, set off a bomb. */
const PV_BEATS = [
  [450, () => { pvSet(6, 7, 0); pvSet(7, 7, 0); withSkin(pv.id, () => { famPlace([[6, 7], [7, 7]], pv); sfx.place(); }); }],
  [900, () => pvClear([[0, 7], [1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7], [7, 7]], 1)],
  [2300, () => { for (let x = 0; x < 6; x++) { pv.rows[6][x] = (x + 2) % 4; pv.rows[5][x] = (x + 1) % 4; } }],
  [2700, () => { pvSet(6, 5, 1); pvSet(7, 5, 1); pvSet(6, 6, 1); pvSet(7, 6, 1); withSkin(pv.id, () => { famPlace([[6, 5], [7, 5], [6, 6], [7, 6]], pv); sfx.place(); }); }],
  [3150, () => pvClear([...Array(8).keys()].flatMap(x => [[x, 5], [x, 6]]), 2)],
  [4300, () => { for (let y = 2; y < 5; y++) for (let x = 2; x < 6; x++) pvSet(x, y, (x + y) % 4); }],
  [4800, () => { const cells = []; for (let y = 2; y < 5; y++) for (let x = 3; x < 6; x++) cells.push([x, y]); cells.forEach(([x, y]) => { pv.clr.push({ x, y, col: pv.rows[y][x], t0: performance.now() }); pv.rows[y][x] = -1; });
                 withSkin(pv.id, () => { famBomb(4, 3, pv); sfx.bomb(); burst(4, 3, '#ffffff', 10, false, pv.parts, pv.cell); }); }]
];
function pvClear(cells, lines) {
  const now = performance.now(); let sx = 0, sy = 0, n = 0;
  cells.forEach(([x, y]) => { if (pv.rows[y][x] >= 0) { pv.clr.push({ x, y, col: pv.rows[y][x], t0: now + (x + y) * 14 }); pv.rows[y][x] = -1; sx += x + 0.5; sy += y + 0.5; n++; } });
  if (!n) return;
  withSkin(pv.id, () => { famClear(sx / n * pv.cell, sy / n * pv.cell, lines, cells.filter(([x, y]) => pv.clr.some(q => q.x === x && q.y === y)), false, pv); sfx.clear(lines); });
  pv.clr.forEach(q => withSkin(pv.id, () => burst(q.x, q.y, PV_COL[q.col] || '#fff', 3, false, pv.parts, pv.cell)));
}
function pvStep(t) {
  pv.raf = 0; if (!$('skPreview').classList.contains('open')) return;
  const cv = $('pvCv'), W = cv.clientWidth; if (!W) { pv.raf = requestAnimationFrame(pvStep); return; }
  const dt = Math.min(50, t - (pv.last || t)); pv.last = t; const f = dt / 16.67, el = t - pv.t0;
  pv.size = W; pv.cell = W / N;
  while (pv.beat < PV_BEATS.length && el >= PV_BEATS[pv.beat][0]) PV_BEATS[pv.beat++][1]();
  pv.parts.forEach(p => { p.x += p.vx * f; p.y += p.vy * f; p.vy += pv.cell * 0.012 * f * (p.g === undefined ? 1 : p.g); p.r += (p.vr || 0) * f; p.life -= dt / 1000 * (p.d || 1.8); });
  pv.parts = pv.parts.filter(p => p.life > 0);
  const { c } = fitCanvas(cv), s = pv.cell, px = Math.max(1, Math.round(s * (window.devicePixelRatio || 1)));
  c.clearRect(0, 0, W, W);
  withSkin(pv.id, () => {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      c.fillStyle = '#1a1f27'; roundRect(c, x * s + 1, y * s + 1, s - 2, s - 2, s * 0.16); c.fill();
      const ci = pv.rows[y][x]; if (ci < 0) continue;
      const pp = pv.pop[y * N + x]; if (pp > 0) pv.pop[y * N + x] = Math.max(0, pp - dt / 260);
      const sc = 1 + 0.24 * pp, d = s * sc; c.drawImage(pvSprite(pv.id, PV_COL[ci], px), x * s + (s - d) / 2, y * s + (s - d) / 2, d, d);
    }
    pv.clr.forEach(q => { const u = el === 0 ? 0 : (performance.now() - q.t0) / 280; if (u < 0) { c.drawImage(pvSprite(pv.id, PV_COL[q.col], px), q.x * s, q.y * s, s, s); return; } if (u >= 1) return; const k = Math.min(u, 1), d = s * Math.max(0, 1 - k * k); c.globalAlpha = 1 - k * 0.3; c.drawImage(pvSprite(pv.id, PV_COL[q.col], px), q.x * s + (s - d) / 2, q.y * s + (s - d) / 2, d, d); c.globalAlpha = 1; });
    pv.clr = pv.clr.filter(q => performance.now() - q.t0 < 300);
    if (!calm()) { pv.anims = pv.anims.filter(a => drawSig(c, a, performance.now(), pv.parts)); pv.parts.forEach(p => drawParticle(c, p)); c.globalAlpha = 1; }
  });
  if (el < 6200) pv.raf = requestAnimationFrame(pvStep);
}
function startPreview() { cancelAnimationFrame(pv.raf); pvReset(); pv.t0 = performance.now(); pv.last = 0; pv.raf = requestAnimationFrame(pvStep); }
function pvButtons() {
  const sk = SKINS.find(k => k.id === pv.id), open = !!prog.unlocked[pv.id], on = skin === pv.id, b = $('pvEquip');
  b.disabled = !open || on; b.textContent = !open ? 'Locked' : on ? 'Equipped' : 'Equip';
  $('pvNote').textContent = (calm() ? 'Reduced motion is on, so the animation is hidden. ' : '') + (!settings.sfx ? 'Sound effects are off in Settings.' : '');
  $('pvTitle').textContent = sk.name; $('pvSub').textContent = RARITIES[skinRarity(sk)] + ' skin' + (open ? '' : ' - ' + skinReq(sk).task);
}
function openPreview(id) {
  pv.id = id; pvButtons(); openModal('skPreview'); initAudio();
  (audio.ctx && audio.ctx.state !== 'running' ? audio.ctx.resume().catch(() => {}) : Promise.resolve()).then(startPreview);
}
$('pvReplay').onclick = () => { initAudio(); startPreview(); };
$('pvEquip').onclick = () => { if (prog.unlocked[pv.id]) { setSkin(pv.id); renderSkins(); pvButtons(); } };

/* ==========================================================================
   Game flow
   ========================================================================== */
/** Every number on the board drops by one per placed block (freshly placed numbers are exempt). */
function tickNumbers(fresh) {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (nums[y][x] > 0 && !fresh.has(y * N + x)) {
      nums[y][x]--;
      if (nums[y][x] === 0) burst(x, y, '#ffffff', 3);
    }
  }
}
/* ==========================================================================
   Special blocks (2.8.1): rare Bomb Blocks and Lightning Blocks
   A special is one cell of a normal piece. It lives in the parallel grid `sp` (0 none, 1 bomb, 2 lightning); the colour grid is unchanged,
   so every older system (lines, saves, undo, the friend's shadow board) keeps working. It activates only when a line it sits in clears.
   ========================================================================== */
const SPECIAL = { bomb: 0.005, light: 0.02, maxPerGame: 6, minGap: 2, bombPts: 500, lightPts: 1000 };   // chance per dealt piece; tune here
const spawn = { n: 0, last: -9 };
/** Marks at most one cell of a freshly dealt set. Uses the dealer's own generator, so a versus match deals both players the same specials. */
function applySpecials(set, idx) {
  let hit = -1, kind = 0, cell = 0;
  set.forEach((p, i) => {
    const r = rnd(), c = rnd();                                        // always two draws per piece, so the sequence never depends on game state
    const k = r < SPECIAL.bomb ? 1 : r < SPECIAL.bomb + SPECIAL.light ? 2 : 0;
    if (k && hit < 0 && !p.bomb) { hit = i; kind = k; cell = c; }
  });
  if (hit >= 0 && spawn.n < SPECIAL.maxPerGame && idx - spawn.last >= SPECIAL.minGap) {
    const p = set[hit]; p.spI = Math.floor(cell * p.cells.length) % p.cells.length; p.spK = kind; spawn.n++; spawn.last = idx;
  }
}
/**
 * Pure: which cells go when the lines in rows/cols clear. occAt/spAt read the board; nothing is modified.
 * A special inside a cleared line activates exactly once: bomb = its 3 x 3 area, lightning = its whole row and column.
 * Specials swept up by another special's area are destroyed but do not chain, so the outcome is always the same.
 */
function specialPlan(occAt, spAt, rows, cols) {
  const base = new Set(), extra = new Set(), acts = [];
  rows.forEach(y => { for (let x = 0; x < N; x++) base.add(y * N + x); });
  cols.forEach(x => { for (let y = 0; y < N; y++) base.add(y * N + x); });
  [...base].sort((a, b) => a - b).forEach(k => {
    const x = k % N, y = (k / N) | 0, v = spAt(x, y); if (!v) return;
    acts.push({ x, y, k: v });
    const add = (xx, yy) => { if (xx >= 0 && yy >= 0 && xx < N && yy < N && occAt(xx, yy) && !base.has(yy * N + xx)) extra.add(yy * N + xx); };
    if (v === 1) { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) add(x + dx, y + dy); }
    else for (let i = 0; i < N; i++) { add(i, y); add(x, i); }
  });
  return { base, extra, acts };
}
const spList = () => { const q = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (sp[y][x]) q.push((y * N + x) * 4 + sp[y][x]); return q; };
const qOk = q => Array.isArray(q) && q.length <= N * N && q.every(v => Number.isInteger(v) && v >= 0 && v < N * N * 4 && (v & 3) >= 1 && (v & 3) <= 2);

/* ---------- drawing ---------- */
function paintSpecial(g, s, kind) {
  const bomb = kind === 'sb', R = s * 0.16;
  roundRect(g, 1, 1, s - 2, s - 2, R);
  const bg = g.createRadialGradient(s * 0.5, s * 0.5, s * 0.05, s * 0.5, s * 0.5, s * 0.75);
  if (bomb) { bg.addColorStop(0, '#ff9a3c'); bg.addColorStop(0.55, '#b53a12'); bg.addColorStop(1, '#3a0f05'); }
  else { bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.35, '#6fe3ff'); bg.addColorStop(1, '#0a2a70'); }
  g.fillStyle = bg; g.fill();
  g.lineWidth = Math.max(1.6, s * 0.06); g.strokeStyle = bomb ? '#ffb26a' : '#9ff0ff'; g.stroke();
  if (bomb) {
    g.fillStyle = '#130806'; g.beginPath(); g.arc(s * 0.48, s * 0.58, s * 0.25, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.arc(s * 0.4, s * 0.5, s * 0.06, 0, 7); g.fill();
    g.strokeStyle = '#e8c88a'; g.lineWidth = Math.max(1.5, s * 0.055); g.lineCap = 'round'; g.beginPath(); g.moveTo(s * 0.6, s * 0.4); g.quadraticCurveTo(s * 0.68, s * 0.3, s * 0.76, s * 0.3); g.stroke();
    g.fillStyle = '#fff3b0'; g.beginPath(); g.arc(s * 0.78, s * 0.29, s * 0.07, 0, 7); g.fill();
  } else {
    g.beginPath(); [[0.58, 0.1], [0.28, 0.54], [0.47, 0.54], [0.38, 0.92], [0.74, 0.4], [0.54, 0.4], [0.66, 0.1]].forEach((p, i) => i ? g.lineTo(s * p[0], s * p[1]) : g.moveTo(s * p[0], s * p[1])); g.closePath();
    g.fillStyle = '#ffffff'; g.fill(); g.lineJoin = 'round'; g.lineWidth = Math.max(1.2, s * 0.045); g.strokeStyle = '#1f9fe0'; g.stroke();
  }
}
/** Animated part of a special on the board: a pulsing glow, a fuse spark or small electric arcs. Static when motion is reduced. */
function specialAnim(c, x, y, s, t, k) {
  const cx = (x + 0.5) * s, cy = (y + 0.5) * s, still = calm() || settings.fx === 0, ph = t / 260 + (x * 7 + y * 3);
  const a = still ? 0.3 : 0.28 + 0.2 * Math.sin(ph);
  c.save(); c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(cx, cy, s * 0.1, cx, cy, s * 0.95); g.addColorStop(0, k === 1 ? 'rgba(255,140,50,' + a + ')' : 'rgba(120,225,255,' + a + ')'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(cx - s, cy - s, s * 2, s * 2); c.restore();
  if (still) return;
  if (k === 1) {                                                       // fuse spark
    const f = 0.5 + 0.5 * Math.sin(t / 55 + x); c.fillStyle = 'rgba(255,240,170,' + (0.5 + 0.5 * f) + ')'; c.beginPath(); c.arc(x * s + s * 0.78, y * s + s * 0.29, s * (0.07 + 0.05 * f), 0, 7); c.fill();
  } else {                                                             // two flickering arcs, re-rolled every ~90 ms
    const seed = Math.floor(t / 90) + x * 13 + y * 29; c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = 'rgba(210,248,255,.85)'; c.lineWidth = Math.max(1, s * 0.04);
    for (let i = 0; i < 2; i++) {
      let r = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453; r -= Math.floor(r); const ang = r * 6.283, len = s * (0.35 + 0.15 * r);
      c.beginPath(); c.moveTo(cx, cy); for (let j = 1; j <= 3; j++) { const aa = ang + Math.sin(seed + j * 3 + i) * 0.7; c.lineTo(cx + Math.cos(aa) * len * j / 3, cy + Math.sin(aa) * len * j / 3); } c.stroke();
    }
    c.restore();
  }
}

/* ---------- Bomb Block explosion ---------- */
const flashes = [];                                                    // short radial flashes {t0, dur, x, y, r, rgb}
function bombBlockFx(x, y) {
  const s = view.cell, px = (x + 0.5) * s, py = (y + 0.5) * s;
  floatText('BOOM!  +' + SPECIAL.bombPts, px, py - s * 0.9, '#ffb15c', 26);
  sfx.blast(); shakeBoard(); vibrate([50, 30, 90]);
  if (calm()) return;
  flashes.push({ t0: performance.now(), dur: 380, x: px, y: py, r: s * 4.2, rgb: '255,150,60' });
  ringFx(px, py, s * 3.6, '#ff8a3d'); if (settings.fx > 0) ringFx(px, py, s * 2.2, '#ffd36a');
  if (particles.length > CFG.MAX_PARTICLES) return;
  const nD = Math.round(16 * FX_MUL[settings.fx]), nS = Math.round(7 * FX_MUL[settings.fx]), cols = ['#ff8a3d', '#ffd36a', '#e8604c', '#ffffff'];
  for (let i = 0; i < nD; i++) { const a = Math.random() * 6.283, v = s * (0.1 + Math.random() * 0.22); particles.push({ x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v - s * 0.06, g: 1, d: 1.5, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, life: 1, color: cols[i % 4], sz: s * (0.1 + Math.random() * 0.12), k: i % 3 ? 'sq' : 'streak', R: 0 }); }
  for (let i = 0; i < nS; i++) { const a = Math.random() * 6.283, v = s * (0.03 + Math.random() * 0.07); particles.push({ x: px + Math.cos(a) * s * 0.3, y: py + Math.sin(a) * s * 0.3, vx: Math.cos(a) * v, vy: Math.sin(a) * v - s * 0.03, g: -0.12, d: 0.8, r: 0, vr: 0, life: 1, color: '#6d6672', sz: s * (0.35 + Math.random() * 0.3), k: 'dot', R: 0 }); }
}

/* ---------- Lightning scene: a short staged sequence (activate, darken and zoom, charge, strike, destroy, recover) ---------- */
const CINE_T = {
  full: { trans: 250, charge: 700, strike: 1450, destroy: 1500, recover: 1950, end: 2350 },
  lite: { trans: 100, charge: 250, strike: 650, destroy: 680, recover: 950, end: 1300 }
};
const cine = { on: false, mode: 'full', T: CINE_T.full, t0: 0, srcs: [], ev: [], arcs: [], arcT: 0, bolts: [], links: [], slowUntil: 0, block: false, zoom: 1, veil: 0, still: false };
const cineVeil = $('cineVeil');
const clamp01q = v => v < 0 ? 0 : v > 1 ? 1 : v;
const cineAt = (ms, fn, keep) => cine.ev.push({ at: ms, fn, keep: !!keep });
/** lights: [{x,y}], cells: [[x,y]] being destroyed. Called from placePiece after the game state is already final. */
function cineStart(lights, cells, now) {
  if (cine.on) cineStop(true);
  const lite = mp.match || settings.fx === 0 || calm(), T = lite ? CINE_T.lite : CINE_T.full, src = lights[0];
  Object.assign(cine, { on: true, mode: lite ? 'lite' : 'full', T, t0: now, srcs: lights.slice(0, 3), ev: [], arcs: [], arcT: 0, bolts: [], links: [], slowUntil: 0, block: !lite, zoom: 1, veil: 0, still: calm() });
  const sx = src.x, sy = src.y, dist = (c) => Math.abs(c[0] - sx) + Math.abs(c[1] - sy);
  const inLine = cells.filter(c => c[0] === sx || c[1] === sy).sort((a, b) => dist(a) - dist(b));
  clears.forEach(it => { if (it.t0 > 1e12) { const d = Math.min(9, dist([it.x, it.y])); it.t0 = now + T.destroy + d * (lite ? 22 : 40); } });
  for (let i = 1; i < inLine.length && cine.links.length < 26; i++) {
    const a = inLine[i - 1], b = inLine[i]; if (a[0] === b[0] || a[1] === b[1]) cine.links.push([a[0], a[1], b[0], b[1], dist(b)]);
  }
  view.board.style.transformOrigin = ((sx + 0.5) / N * 100) + '% ' + ((sy + 0.5) / N * 100) + '%';
  cineAt(T.trans, () => sfx.charge(lite ? 0.45 : 1.0), false);
  cineAt(T.strike, () => cineStrike(), false);
  cineAt(T.recover, () => { cine.block = false; }, true);
}
function cineStrike() {
  const s = view.cell, size = view.size, now = performance.now(), T = cine.T;
  cine.slowUntil = cine.mode === 'full' && !calm() ? now + 220 : 0;
  cine.bolts = [];
  const jag = (x0, y0, x1, y1, amp, seg) => {
    const pts = [[x0, y0]], dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    for (let i = 1; i < seg; i++) { const o = (Math.random() - 0.5) * amp; pts.push([x0 + dx * i / seg + nx * o, y0 + dy * i / seg + ny * o]); }
    pts.push([x1, y1]); return pts;
  };
  const lvl = calm() ? 0 : settings.fx;                                // 0 low, 1 normal, 2 high
  cine.srcs.forEach(src => {
    const bx = (src.x + 0.5) * s, by = (src.y + 0.5) * s, seg = lvl === 0 ? 8 : 14;
    [[0, by], [size, by], [bx, 0], [bx, size]].forEach(e => {
      const main = jag(bx, by, e[0], e[1], s * 0.9, seg); cine.bolts.push(main);
      if (lvl > 0) for (let b = 0; b < (lvl === 2 ? 3 : 2); b++) { const p = main[2 + ((Math.random() * (main.length - 4)) | 0)], a = Math.random() * 6.283; cine.bolts.push(jag(p[0], p[1], p[0] + Math.cos(a) * s * 2.2, p[1] + Math.sin(a) * s * 2.2, s * 0.6, 4)); }
    });
    flashes.push({ t0: now, dur: 700, x: bx, y: by, r: size * 0.9, rgb: '170,225,255', ring: true });
    if (lvl > 0 && particles.length < CFG.MAX_PARTICLES) {
      const n = Math.round(22 * FX_MUL[settings.fx]);
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = s * (0.15 + Math.random() * 0.3); particles.push({ x: bx, y: by, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0.15, d: 1.6, r: 0, vr: 0, life: 1, color: i % 3 ? '#7be3ff' : '#ffffff', sz: s * (0.08 + Math.random() * 0.1), k: i % 2 ? 'streak' : 'dot', R: 0 }); }
    }
  });
  const rowsHit = new Set(), colsHit = new Set(); cine.srcs.forEach(q => { rowsHit.add(q.y); colsHit.add(q.x); });
  if (lvl > 0) { rowsHit.forEach(y => waves.push({ k: 'r', i: y, t0: now })); colsHit.forEach(x => waves.push({ k: 'c', i: x, t0: now })); }
  sfx.thunder(); shakeBoard(); vibrate([60, 30, 120]);
  cineAt(T.destroy + 380, () => { if (cine.on) { const q = cine.srcs[0]; flashes.push({ t0: performance.now(), dur: 420, x: (q.x + 0.5) * s, y: (q.y + 0.5) * s, r: size * 0.5, rgb: '150,220,255' }); sfx.zap(); ringFx((q.x + 0.5) * s, (q.y + 0.5) * s, size * 0.5, '#7be3ff'); } }, false);
}
function cineTick(t) {
  const u = Math.max(0, t - cine.t0), T = cine.T;
  for (let i = 0; i < cine.ev.length; i++) if (cine.ev[i].at <= u) { const e = cine.ev.splice(i--, 1)[0]; e.fn(); }
  if (u >= T.end) { cineStop(false); return; }
  const ramp = v => v * v * (3 - 2 * v);
  const vin = ramp(clamp01q((u - T.trans) / (T.charge - T.trans))), vout = 1 - ramp(clamp01q((u - T.recover) / (T.end - T.recover)));
  cine.veil = Math.min(vin, vout);
  const z = cine.mode === 'full' ? 1 + 0.11 * cine.veil : 1;
  if (Math.abs(z - cine.zoom) > 0.002) { cine.zoom = z; view.board.style.transform = z === 1 ? '' : 'scale(' + z.toFixed(3) + ')'; }
  const o = (cine.veil * (cine.mode === 'full' ? 0.55 : 0.3)).toFixed(2); if (cineVeil.dataset.o !== o) { cineVeil.dataset.o = o; cineVeil.style.opacity = o; }
  dirty = true;
}
/** Ends the scene. flush: run the events that carry game feedback (score text, input) instead of dropping them. */
function cineStop(flush) {
  if (!cine.on && !cine.ev.length) return;
  if (flush) cine.ev.forEach(e => { if (e.keep) e.fn(); });
  cine.ev = []; cine.on = false; cine.block = false; cine.bolts = []; cine.arcs = []; cine.links = []; cine.zoom = 1; cine.veil = 0; cine.slowUntil = 0;
  view.board.style.transform = ''; cineVeil.style.opacity = 0; cineVeil.dataset.o = '0';
  const now = performance.now(); clears.forEach(it => { if (it.t0 > 1e12) it.t0 = now; });
  kick(300);
}
function cineArcs(t, ch, s) {
  if (t - cine.arcT < 70) return; cine.arcT = t;
  const src = cine.srcs[0], bx = (src.x + 0.5) * s, by = (src.y + 0.5) * s, lvl = cine.still ? 0 : settings.fx;
  const n = Math.max(2, Math.round((2 + ch * 7) * FX_MUL[lvl])); cine.arcs.length = 0;
  for (let i = 0; i < n; i++) {
    let a = Math.random() * 6.283; const len = s * (0.8 + ch * 2.4) * (0.6 + Math.random() * 0.6), pts = [[bx, by]];
    for (let j = 1; j <= 5; j++) { a += (Math.random() - 0.5) * 0.9; pts.push([bx + Math.cos(a) * len * j / 5, by + Math.sin(a) * len * j / 5]); }
    cine.arcs.push(pts);
    if (lvl > 0 && Math.random() < 0.45) { const p = pts[2 + (Math.random() * 2 | 0)], fa = a + (Math.random() < 0.5 ? 1 : -1) * 0.9; cine.arcs.push([p, [p[0] + Math.cos(fa) * len * 0.35, p[1] + Math.sin(fa) * len * 0.35], [p[0] + Math.cos(fa + 0.5) * len * 0.55, p[1] + Math.sin(fa + 0.5) * len * 0.55]]); }
  }
  if (lvl > 0 && particles.length < CFG.MAX_PARTICLES && ch > 0.15) { const a = Math.random() * 6.283; particles.push({ x: bx + Math.cos(a) * s * 0.4, y: by + Math.sin(a) * s * 0.4, vx: Math.cos(a) * s * 0.05, vy: Math.sin(a) * s * 0.05, g: 0, d: 2.4, r: 0, vr: 0, life: 1, color: '#9ff0ff', sz: s * 0.1, k: 'dot', R: 0 }); }
}
const strokePts = (c, pts) => { c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.stroke(); };
function drawCine(c, t) {
  const s = view.cell, size = view.size, u = Math.max(0, t - cine.t0), T = cine.T, src = cine.srcs[0], bx = (src.x + 0.5) * s, by = (src.y + 0.5) * s, v = cine.veil;
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  if (v > 0.01) {                                                      // darkened surroundings with a clear pool around the Lightning Block, plus a faint blue tint
    const g = c.createRadialGradient(bx, by, s * 1.3, bx, by, size * 0.95); g.addColorStop(0, 'rgba(4,14,40,0)'); g.addColorStop(1, 'rgba(2,8,30,' + (0.7 * v).toFixed(3) + ')');
    c.fillStyle = g; c.fillRect(0, 0, size, size); c.fillStyle = 'rgba(40,140,255,' + (0.1 * v).toFixed(3) + ')'; c.fillRect(0, 0, size, size);
  }
  const ch = clamp01q((u - T.trans) / (T.strike - T.trans));
  if (u < T.strike) {                                                  // activation glow and charging arcs
    const gl = u < T.trans ? clamp01q(u / T.trans) * 0.6 : 0.6 + 0.4 * ch, R = s * (0.9 + ch * 1.9);
    c.globalCompositeOperation = 'lighter'; const g = c.createRadialGradient(bx, by, 0, bx, by, R); g.addColorStop(0, 'rgba(255,255,255,' + gl + ')'); g.addColorStop(0.35, 'rgba(110,225,255,' + gl * 0.6 + ')'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(bx - R, by - R, R * 2, R * 2); c.globalCompositeOperation = 'source-over';
    if (u > T.trans * 0.6) { cineArcs(t, ch, s); c.lineWidth = 3; c.strokeStyle = 'rgba(80,200,255,.35)'; cine.arcs.forEach(p => strokePts(c, p)); c.lineWidth = 1.2; c.strokeStyle = 'rgba(235,252,255,.95)'; cine.arcs.forEach(p => strokePts(c, p)); }
  } else {
    const us = u - T.strike;
    if (us < 520 && cine.bolts.length) {                                // the strike: bright branching bolts along the row and column
      const a = 1 - us / 520, fl = 0.7 + 0.3 * Math.sin(us / 22);
      c.strokeStyle = 'rgba(70,170,255,' + (0.4 * a * fl) + ')'; c.lineWidth = s * 0.55; cine.bolts.forEach(p => strokePts(c, p));
      c.strokeStyle = 'rgba(235,250,255,' + a + ')'; c.lineWidth = Math.max(2, s * 0.14); cine.bolts.forEach(p => strokePts(c, p));
    }
    if (u >= T.destroy && u < T.destroy + 520 && cine.links.length && !cine.still) {   // electricity hopping between the blocks being destroyed
      const a = 1 - (u - T.destroy) / 520; c.strokeStyle = 'rgba(160,235,255,' + (0.9 * a) + ')'; c.lineWidth = Math.max(1.3, s * 0.07);
      cine.links.forEach(l => { if (l[4] * 40 > u - T.destroy + 40) return; const x0 = (l[0] + 0.5) * s, y0 = (l[1] + 0.5) * s, x1 = (l[2] + 0.5) * s, y1 = (l[3] + 0.5) * s, mx = (x0 + x1) / 2 + (Math.random() - 0.5) * s * 0.5, my = (y0 + y1) / 2 + (Math.random() - 0.5) * s * 0.5; strokePts(c, [[x0, y0], [mx, my], [x1, y1]]); });
    }
  }
  c.restore();
  // announcement
  const ta = u - (T.strike - 60);
  if (ta > 0) {
    const fade = u > T.recover ? 1 - clamp01q((u - T.recover) / (T.end - T.recover)) : 1, pop = clamp01q(ta / 240), sc = 1 + 0.4 * (1 - pop) * (1 - pop);
    c.save(); c.globalAlpha = clamp01q(ta / 120) * fade; c.translate(size / 2, size * 0.3); c.scale(sc, sc); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    let fs = Math.round(size * 0.1); c.font = 'italic 800 ' + fs + 'px system-ui, sans-serif'; const w = c.measureText('LIGHTNING STRIKE!').width; if (w > size * 0.9) { fs = Math.floor(fs * size * 0.9 / w); c.font = 'italic 800 ' + fs + 'px system-ui, sans-serif'; }
    c.lineWidth = fs * 0.32; c.strokeStyle = 'rgba(20,110,255,.55)'; c.strokeText('LIGHTNING STRIKE!', 0, 0);
    c.lineWidth = fs * 0.14; c.strokeStyle = '#06204f'; c.strokeText('LIGHTNING STRIKE!', 0, 0);
    const g = c.createLinearGradient(0, -fs / 2, 0, fs / 2); g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#a8ecff'); g.addColorStop(1, '#3aa8ff'); c.fillStyle = g; c.fillText('LIGHTNING STRIKE!', 0, 0);
    c.restore();
  }
}
/** Soft radial flashes (bomb blast, lightning impact). Drawn on top of the board, never block input. */
function drawFlashes(c, t) {
  for (let i = flashes.length - 1; i >= 0; i--) {
    const f = flashes[i], u = Math.max(0, (t - f.t0) / f.dur); if (u >= 1) { flashes.splice(i, 1); continue; }
    const a = (1 - u) * (calm() ? 0.25 : settings.fx === 0 ? 0.55 : 0.85), r = f.r * (0.35 + 0.65 * u);
    const g = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, r); g.addColorStop(0, 'rgba(255,255,255,' + a + ')'); g.addColorStop(0.4, 'rgba(' + f.rgb + ',' + a * 0.6 + ')'); g.addColorStop(1, 'rgba(' + f.rgb + ',0)');
    c.fillStyle = g; c.fillRect(f.x - r, f.y - r, r * 2, r * 2);
    if (f.ring && !calm()) { c.strokeStyle = 'rgba(190,235,255,' + (1 - u) * 0.8 + ')'; c.lineWidth = 3 + 5 * (1 - u); c.beginPath(); c.arc(f.x, f.y, Math.max(1, f.r * u), 0, 6.283); c.stroke(); }
  }
}

function placePiece(i, gx, gy) {
  takeSnap();
  const p = tray[i]; tray[i] = null;
  const now = performance.now(), fresh = new Set(), fillBefore = fillRatio();
  let lines = 0, parts, total, cleared = false, cx = 0, cy = 0, perfect = false, hold = false;
  const takeNumber = (x, y) => { if (!nums[y][x]) return 0; const v = nums[y][x]; prog.stats.bonus++; G.nums++; nums[y][x] = 0; return v; };

  if (p.bomb) {
    let n = 0, numSum = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = gx + dx, y = gy + dy;
      if (x >= 0 && y >= 0 && x < N && y < N && grid[y][x]) {
        n++; clears.push({ x, y, color: grid[y][x], t0: now + (Math.abs(dx) + Math.abs(dy)) * 40 }); grid[y][x] = 0; sp[y][x] = 0; numSum += takeNumber(x, y);
      }
    }
    burst(gx, gy, '#ffffff', 14); burst(gx, gy, '#e8604c', 10);
    prog.stats.bombs++; movesSinceClear = 0; noteMove(true); cleared = true; vibrate([40, 30, 80]); shakeBoard(); sfx.bomb(); famBomb(gx, gy);
    parts = [{ label: 'Bomb blast (' + n + ' cells)', v: n * SC.BOMB_CELL }];
    if (numSum) parts.push({ label: 'Number bonus', v: numSum * SC.NUM });
    if (n && grid.every(r => r.every(v => !v))) { parts.push({ label: 'Perfect clear', v: SC.BOARD }); G.sweeps++; perfect = true; }
    total = parts.reduce((a, q) => a + q.v, 0);
    floatText('BLAST', (gx + 0.5) * view.cell, (gy + 0.5) * view.cell, '#e8604c', 24);
  } else {
    p.cells.forEach(([x, y], i2) => {
      grid[gy + y][gx + x] = p.color; pops[(gy + y) * N + gx + x] = now;
      nums[gy + y][gx + x] = i2 === p.numI ? p.numV : 0; sp[gy + y][gx + x] = i2 === p.spI ? p.spK : 0; fresh.add((gy + y) * N + gx + x);
    });
    if (p.spK === 1) sfx.fuse();
    placeFx(p, gx, gy);
    const rows = [], cols = [], doomed = new Map();
    for (let y = 0; y < N; y++) if (grid[y].every(Boolean)) rows.push(y);
    for (let x = 0; x < N; x++) if (grid.every(r => r[x])) cols.push(x);
    lines = rows.length + cols.length;
    const addCell = (x, y, d) => { const k = y * N + x; if (!doomed.has(k) || doomed.get(k) > d) doomed.set(k, d); };
    rows.forEach(y => { for (let x = 0; x < N; x++) addCell(x, y, x * 22); });
    cols.forEach(x => { for (let y = 0; y < N; y++) addCell(x, y, y * 22); });
    const plan = lines ? specialPlan((x, y) => !!grid[y][x], (x, y) => sp[y][x], rows, cols) : { extra: new Set(), acts: [] };
    plan.acts.forEach(a => { plan.extra.forEach(k => { if (a.k === 1 ? Math.max(Math.abs((k % N) - a.x), Math.abs(((k / N) | 0) - a.y)) <= 1 : ((k % N) === a.x || ((k / N) | 0) === a.y)) addCell(k % N, (k / N) | 0, 60 + Math.max(Math.abs((k % N) - a.x), Math.abs(((k / N) | 0) - a.y)) * 35); }); });
    const bombs = plan.acts.filter(a => a.k === 1), lights = plan.acts.filter(a => a.k === 2); hold = lights.length > 0;
    let numSum = 0, filled = 0, sx = 0, sy = 0;
    doomed.forEach((d, k) => { numSum += nums[(k / N) | 0][k % N]; sx += (k % N) + 0.5; sy += ((k / N) | 0) + 0.5; });
    if (doomed.size) { cx = sx / doomed.size * view.cell; cy = sy / doomed.size * view.cell; }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (grid[y][x]) filled++;
    const sc = scoreMove({ cells: p.cells.length, rows: rows.length, cols: cols.length, combo, numbers: numSum, board: lines > 0 && filled === doomed.size, bombs: bombs.length, lights: lights.length });
    parts = sc.parts; total = sc.total;
    if (lines) {
      cleared = true; prog.stats.lines += lines; gameLines += lines; movesSinceClear = 0; noteMove(true);
      if (!hold) { rows.forEach(y => waves.push({ k: 'r', i: y, t0: now + 60 })); cols.forEach(x => waves.push({ k: 'c', i: x, t0: now + 60 })); }
      doomed.forEach((d, k) => {
        const x = k % N, y = (k / N) | 0;
        clears.push({ x, y, color: sp[y][x] ? (sp[y][x] === 1 ? 'sb' : 'sl') : grid[y][x], t0: hold ? 1e15 : now + 60 + d }); grid[y][x] = 0; sp[y][x] = 0; takeNumber(x, y);
      });
      combo = sc.combo; gameBestCombo = Math.max(gameBestCombo, combo);
      if (combo > prog.stats.bestCombo) prog.stats.bestCombo = combo;
      if (!mp.match && !G.shield && (combo === 4 || combo === 8 || combo === 12 || combo === 16)) { G.shield = 1; floatText('Shield ready', cx, cy + view.cell * 2.3, '#7be3ff', 20); }
      if (parts.some(q => q.label === 'Perfect clear')) { G.sweeps++; perfect = true; }
      if (combo > 1) comboFx(cx, cy + view.cell * 1.15);
      vibrate(lines >= 3 ? [30, 20, 60, 20, 90] : lines > 1 ? [30, 20, 60] : 40); if (!hold) { sfx.clear(lines); catVoice(lines, cx, cy); famClear(cx, cy, lines, [...doomed.keys()].map(k => [k % N, (k / N) | 0])); }
      if (lines > 1 && !hold) shakeBoard();
      bombs.forEach(a => bombBlockFx(a.x, a.y));
      if (hold) { cineStart(lights, [...doomed.keys()].map(k => [k % N, (k / N) | 0]), now); cineAt(cine.T.strike + 80, () => floatText('+' + SPECIAL.lightPts, (lights[0].x + 0.5) * view.cell, (lights[0].y + 0.5) * view.cell + view.cell * 1.2, '#9ff0ff', 30), true); }
      if (lines >= 3 && !calm() && !hold) { view.board.classList.remove('flash'); void view.board.offsetWidth; view.board.classList.add('flash'); }
      for (let b = 0; b < lines - 1; b++) burst(Math.random() * N, Math.random() * N, p.color, 6);
    } else {
      const mx = (gx + p.w / 2) * view.cell, my = (gy + p.h / 2) * view.cell - view.cell;
      if (!mp.match && combo >= 2 && G.shield > 0) {            // the shield absorbs one move without a clear
        G.shield--; G.saves++; floatText('Streak saved!', mx, my, '#7be3ff', 26); ringFx(mx, my + view.cell, view.cell * 3.2, '#7be3ff'); toast('Streak saved by your shield');
      } else { if (combo >= 4) floatText('Streak ended', mx, my, '#b9c0cc', 18); combo = 0; }
      movesSinceClear++; noteMove(false); vibrate(15); sfx.place();
    }
  }
  // feedback like Block Blast: a big number and a praise word where lines cleared, a small number for quiet moves.
  // The itemised breakdown is kept for a tap on the SCORE box, so nothing covers the board.
  lastMove = { parts, total };
  if (perfect) perfectFx();
  if (lines) {
    const say = () => {
      floatText('+' + total, cx, cy, '#f2b441', 30 + Math.min(lines, 4) * 6);
      floatText(['', 'Good!', 'Great!', 'Excellent!', 'Amazing!', 'Unbelievable!'][Math.min(lines, 5)], cx, cy - view.cell * 1.15, '#ffffff', 24 + Math.min(lines, 4) * 3);
    };
    if (hold) cineAt(cine.T.strike + 120, say, true); else say();      // during the Lightning scene the numbers wait for the strike
  } else floatText('+' + total, (gx + p.w / 2) * view.cell, (gy + p.h / 2) * view.cell, total >= 100 ? '#f2b441' : '#ffffff', total >= 100 ? 24 : 18);
  if (total >= 150 && !calm()) { const e = $('score').parentNode; e.classList.remove('pulse'); void e.offsetWidth; e.classList.add('pulse'); }
  tickNumbers(fresh);
  score += total;
  if (!mp.match) {                                         // solo and versus keep separate records
    if (score > prog.stats.bestScore) prog.stats.bestScore = score;
    if (score > best) { best = score; Store.touch(); }
  }
  notePerf(cleared, fillBefore);
  syncOccupancy(); trackGame(p, lines); checkUnlocks(); kick(260);
  if (mp.match) { netPlaced(p, gx, gy); updateOpp(); checkMatch(); }
  afterMove();
  if (!mp.match) Store.touch();
}
function afterMove() {
  let refilled = false;
  if (tray.every(p => !p)) {
    trayRound++;
    tray = nextSet;
    // the tray is exactly the set shown in NEXT: it was dealt by the full fair dealer, so it is never swapped
    nextSet = dealSet(true, trayRound + 1); refilled = true;
    if (!tray.some(canFitAnywhere)) { tray[1] = makeBomb(); pace.near++; toast('Rescue bomb dealt'); }
  }
  refreshTray(); drawNext(); updateHud();
  if (refilled) animateTrayIn();
  renderPw(); scheduleDeadCheck();
}
/** Records a finished game exactly once (guarded by gameCounted), however it ended. */
function countGame() {
  if (gameCounted) return;
  gameCounted = true;
  const st = prog.stats; st.games++; st.longest = Math.max(st.longest, G.moves);
  if (mp.match) { st.mGames++; st.mBest = Math.max(st.mBest, score); }
  else { st.sGames++; st.sN++; st.sScore += score; prog.hist.push(score); if (prog.hist.length > 12) prog.hist.shift(); }
  updateRating();
  addXp(10 + (score / 10 | 0) + gameLines * 2);
  checkUnlocks();
}
function levelInfo(xp) { let lv = 1, need = 100; while (xp >= need) { xp -= need; lv++; need = 100 + (lv - 1) * 40; } return { lv, cur: xp, need }; }
function addXp(n) {
  const before = levelInfo(prog.xp).lv; prog.xp += n; const after = levelInfo(prog.xp).lv;
  if (after > before) toast('Level up. You are level ' + after);
  Store.touch(true);                                     // a finished game is saved at once
}
function gameOver() {
  if (state !== 'play') return;
  cineStop(true);
  aim = null; snap = null; renderPw();
  state = 'over'; stopMusic(); combo = 0; updateHud(); countGame(); Store.touch(true);
  sfx.over(); vibrate([100, 50, 200]);
  if (mp.match) {
    mp.me.over = true; mp.me.final = score;
    sendEv({ t: 'ov', s: score }); updateOpp(); checkMatch();
    if (!mp.ended && mp.opp.gone && !mp.opp.over) endMatch('left');
    if (!mp.ended) renderOver();
    return;
  }
  renderOver();
}
/** Fills and shows the end-of-game card for solo games and versus matches. */
function renderOver() {
  if (mp.match && !mp.ended && mp.me.over) { showSpectate(); return; }
  hideSpectate();
  const solo = !mp.match;
  const card = $('over').querySelector('.over-card');
  $('oScore').textContent = score; $('oBest').textContent = best; $('oLines').textContent = gameLines; $('oCombo').textContent = gameBestCombo;
  $('oNew').hidden = !(solo && score > bestAtStart && score > 0);
  $('oDiffRow').hidden = !solo; $('oDiff').textContent = profileOf(pace.D).name;
  $('oOppRow').hidden = solo; $('againBtn').hidden = !solo;
  $('oNote').hidden = solo;
  card.classList.toggle('win', !solo && mp.result === 'win');
  const rematch = $('rematchBtn');
  rematch.hidden = solo || !mp.ended || mp.result === 'left';
  rematch.disabled = mp.rm.me; rematch.querySelector('span').textContent = mp.rm.me ? 'Waiting for friend' : 'Rematch';
  if (solo) { $('oTitle').textContent = 'Game over'; }
  else {
    $('oOppLabel').textContent = mp.oppName; $('oOpp').textContent = mp.opp.score;
    if (!mp.ended) {
      $('oTitle').textContent = 'Out of moves';
      $('oNote').textContent = net.state === 'reconnecting' ? 'The connection to ' + mp.oppName + ' was interrupted. Waiting for it to come back...'
        : 'Waiting for ' + mp.oppName + ' to finish. They have ' + mp.opp.score + ' and you scored ' + mp.me.final + '.';
    } else {
      $('oTitle').textContent = { win: 'Victory', lose: 'Defeat', draw: 'Draw', left: 'Friend left' }[mp.result];
      $('oNote').textContent = { win: 'You finished ahead of ' + mp.oppName + '.', lose: mp.oppName + ' finished ahead.', draw: 'Both players finished level.', left: mp.oppName + ' disconnected before finishing. Your final score is ' + mp.me.final + '.' }[mp.result];
    }
  }
  $('over').hidden = false;
}
function resetBoardState() {
  newBoard();
  score = 0; shown = 0; combo = 0; gameLines = 0; gameBestCombo = 0; bestAtStart = best;
  gameCounted = false; movesSinceClear = 0; trayRound = 0; recentClears = []; G = newG(); spawn.n = 0; spawn.last = -9; cineStop(false); flashes.length = 0;
  pw = Object.assign({}, PW_LIMITS[mp.match ? 'versus' : 'solo']); snap = null; aim = null; clearTimeout(overTimer); renderPw();
  particles = []; fxAnims = []; texts = []; clears = []; bd = null; pops.fill(0);
  $('score').textContent = 0; resetPace();
  tray = dealSet(false, 0); nextSet = dealSet(true, 1);
  layout(); updateHud(); animateTrayIn(); kick();
}
function startGame() {
  resetBoardState(); state = 'play';
  $('menu').hidden = true; $('over').hidden = true;
  initAudio(); startMusic(); Store.touch(true);
}
function restoreSession(saved) {
  const sv = validateSession(saved); if (!sv) return false;
  grid = sv.grid.map(r => r.slice()); nums = sv.nums.map(r => r.slice());
  sp = Array.isArray(sv.sp) && sv.sp.length === N && sv.sp.every(r => Array.isArray(r) && r.length === N && r.every(v => v === 0 || v === 1 || v === 2)) ? sv.sp.map(r => r.slice()) : Array.from({ length: N }, () => Array(N).fill(0));
  spawn.n = nn(sv.spawn && sv.spawn.n); spawn.last = sv.spawn && Number.isFinite(+sv.spawn.last) ? +sv.spawn.last : -9; cineStop(false);
  syncOccupancy();
  tray = sv.tray; nextSet = sv.nextSet; score = nn(sv.score); shown = score; combo = nn(sv.combo);
  gameLines = nn(sv.gameLines); gameBestCombo = nn(sv.gameBestCombo); bestAtStart = nn(sv.bestAtStart);
  G = Object.assign(newG(), sv.G || {}); pw = Object.assign({}, PW_LIMITS.solo, sv.pw || {});
  trayRound = nn(sv.trayRound); movesSinceClear = nn(sv.movesSinceClear); recentClears = Array.isArray(sv.recentClears) ? sv.recentClears.slice(-10) : [];
  gameCounted = false; mp.match = false; mp.ended = false; mp.me.over = false; mp.opp.over = false;
  resetPace(); if (sv.pace && typeof sv.pace === 'object') { const f = v => (Number.isFinite(+v) ? Math.max(0, Math.min(1, +v)) : null); const D2 = f(sv.pace.D), a2 = f(sv.pace.assist), p2 = f(sv.pace.perf); if (D2 !== null) pace.D = D2; if (a2 !== null) pace.assist = a2; if (p2 !== null) pace.perf = p2; }
  state = 'play'; $('menu').hidden = true; $('over').hidden = true; $('score').textContent = score;
  refreshTray(); drawNext(); renderPw(); layout(); updateHud(); kick();
  initAudio(); startMusic(); toast('Previous game restored'); Store.touch(true); return true;
}

/* ==========================================================================
   Power-ups: limited uses per game, always confined to the player's own board
   ========================================================================== */
const PW_LIMITS = { solo: { bomb: 2, undo: 3, shuffle: 2, rescue: 1 }, versus: { bomb: 1, undo: 1, shuffle: 0, rescue: 1 } };
const PW_BTN = { bomb: 'pwBomb', undo: 'pwUndo', shuffle: 'pwShuffle', rescue: 'pwRescue' };
const RESCUE_CELLS = 6, STAT_KEYS = ['lines', 'bonus', 'bombs', 'bestCombo', 'bestScore', 'blocks'];
let pw = Object.assign({}, PW_LIMITS.solo), aim = null, snap = null, overTimer = 0;
function renderPw() {
  Object.keys(PW_BTN).forEach(k => {
    const b = $(PW_BTN[k]); b.querySelector('b').textContent = pw[k];
    b.classList.toggle('off', pw[k] <= 0 || (k === 'undo' && !snap)); b.classList.toggle('armed', k === 'bomb' && !!aim);
  });
}
function gate(k) {                                   // shared checks; never fires during a drag or outside play
  if (state !== 'play' || drag || cine.block) return false;
  if (pw[k] <= 0) { toast(k === 'shuffle' && mp.match ? 'Shuffle is off in versus' : 'No uses left'); return false; }
  return true;
}
function spend(k) {
  pw[k]--; prog.stats.pw[k]++; checkUnlocks(); renderPw(); syncAfterPw();
}
function syncAfterPw() {
  syncOccupancy(); refreshTray(); updateHud(); kick(260); Store.touch();
  if (mp.match) updateOpp();
  scheduleDeadCheck();
}
function scheduleDeadCheck() {
  clearTimeout(overTimer);
  if (state === 'play' && !tray.some(p => p && canFitAnywhere(p))) overTimer = setTimeout(() => { if (state === 'play' && !tray.some(p => p && canFitAnywhere(p))) gameOver(); }, 700);
}
function addScore(v) {
  score += v; if (score > prog.stats.bestScore) prog.stats.bestScore = score;
  if (score > best) { best = score; Store.touch(); }
}
function takeSnap() {
  snap = { sp: sp.map(r => r.slice()), spw: { n: spawn.n, last: spawn.last }, grid: grid.map(r => r.slice()), nums: nums.map(r => r.slice()), tray: tray.slice(), next: nextSet, score, combo, gl: gameLines, gc: gameBestCombo,
           G: Object.assign({}, G), msc: movesSinceClear, round: trayRound, rc: recentClears.slice(), best, st: STAT_KEYS.map(k => prog.stats[k]) };
}
/* Undo: one step back, and only while the move is the latest one. Statistics roll back with it. */
function undoMove() {
  if (!gate('undo')) return;
  if (!snap) { toast('Nothing to undo'); return; }
  const o = snap; snap = null; clearTimeout(overTimer);
  grid = o.grid; nums = o.nums; sp = o.sp; spawn.n = o.spw.n; spawn.last = o.spw.last; cineStop(true); tray = o.tray; nextSet = o.next; score = o.score; combo = o.combo; gameLines = o.gl; gameBestCombo = o.gc; G = o.G;
  movesSinceClear = o.msc; trayRound = o.round; recentClears = o.rc; best = o.best; Store.touch();
  STAT_KEYS.forEach((k, i) => { prog.stats[k] = o.st[i]; });
  clears = []; particles = []; fxAnims = []; texts = []; bd = null; pops.fill(0);
  netEv('pu'); drawNext(); toast('Move undone'); sfx.pick(); vibrate(20);
  pw.undo--; prog.stats.pw.undo++; saveProgress(); renderPw(); syncAfterPw();
}
/* Shuffle: replaces the blocks still in the tray with a freshly vetted, solvable set. */
function shuffleTray() {
  if (!gate('shuffle') || !tray.some(Boolean)) return;
  const fresh = dealSet(false, trayRound);
  tray = tray.map((p, i) => p ? fresh[i] : null); snap = null;
  animateTrayIn(); toast('Blocks shuffled'); sfx.pick(); vibrate(20); spend('shuffle');
}
/* Board rescue: removes the few cells that hurt the board most (pockets, ragged edges). Needs a crowded board. */
function rescueBoard() {
  if (!gate('rescue')) return;
  if (fillRatio() < 0.5) { toast('Board is not in danger yet'); return; }
  const m = occ.slice(), now = performance.now(), gone = []; let n = 0;
  for (let k = 0; k < RESCUE_CELLS; k++) {
    let bc = Infinity, bx = -1, by = -1;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (!(m[y] >> x & 1)) continue;
      m[y] ^= 1 << x; const c = boardCost(m); m[y] ^= 1 << x;
      if (c < bc) { bc = c; bx = x; by = y; }
    }
    if (bx < 0) break;
    m[by] ^= 1 << bx; clears.push({ x: bx, y: by, color: grid[by][bx], t0: now + k * 55 }); grid[by][bx] = 0; nums[by][bx] = 0; sp[by][bx] = 0; n++; gone.push(by * N + bx);
  }
  netEv('pr', gone);
  burst(N / 2 - 0.5, N / 2 - 0.5, '#3fb59a', 12); snap = null;
  floatText('RESCUE  -' + n, view.size / 2, view.size / 2, '#3fb59a', 28); toast('Board rescue'); sfx.clear(3); vibrate([30, 30, 60]);
  spend('rescue');
}
/* Bomb clear: arm, aim on the board (the 3 x 3 area is previewed), then tap the preview to detonate. */
function cancelAim() { if (aim) { aim = null; renderPw(); kick(); } }
function armBomb() {
  if (aim) { cancelAim(); return; }
  if (!gate('bomb')) return;
  aim = { gx: -9, gy: -9, set: false, confirm: false }; renderPw(); toast('Aim on the board, tap the preview to fire'); kick();
}
function detonate(gx, gy) {
  const now = performance.now(); let n = 0, bonus = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = gx + dx, y = gy + dy;
    if (x < 0 || y < 0 || x >= N || y >= N || !grid[y][x]) continue;
    n++; clears.push({ x, y, color: grid[y][x], t0: now + (Math.abs(dx) + Math.abs(dy)) * 40 }); grid[y][x] = 0; sp[y][x] = 0;
    if (nums[y][x]) { bonus += nums[y][x] * 10; prog.stats.bonus++; G.nums++; nums[y][x] = 0; }
  }
  if (!n) { toast('Nothing to clear there'); aim.set = false; kick(); return; }
  aim = null; snap = null; G.bombs++; prog.stats.bombs++;
  addScore(n * 5 + bonus); netEv('pb', [gy * N + gx]);
  burst(gx, gy, '#ffffff', 14); burst(gx, gy, '#e8604c', 10); shakeBoard(); sfx.bomb(); famBomb(gx, gy); vibrate([40, 30, 80]);
  floatText('BOMB CLEAR', (gx + 0.5) * view.cell, (gy + 0.5) * view.cell, '#e8604c', 24);
  spend('bomb');
}
const aimCell = e => {
  const r = view.board.getBoundingClientRect(), lift = e.pointerType === 'touch' ? view.cell * 1.3 : 0;   // keep the preview clear of the finger
  return [Math.max(0, Math.min(N - 1, Math.floor((e.clientX - r.left) / view.cell))), Math.max(0, Math.min(N - 1, Math.floor((e.clientY - lift - r.top) / view.cell)))];
};
const aimTo = e => { const [x, y] = aimCell(e); if (x !== aim.gx || y !== aim.gy) { aim.gx = x; aim.gy = y; kick(); } };
view.board.addEventListener('pointerdown', e => {
  if (!aim || state !== 'play' || cine.block) return;
  e.preventDefault(); try { view.board.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  const [x, y] = aimCell(e);
  aim.confirm = aim.set && Math.abs(x - aim.gx) <= 1 && Math.abs(y - aim.gy) <= 1;   // tapping the preview arms the detonation
  if (!aim.confirm) { aim.set = false; aimTo(e); }
});
view.board.addEventListener('pointermove', e => {
  if (!aim || state !== 'play') return;
  if (aim.confirm) { const [x, y] = aimCell(e); if (Math.abs(x - aim.gx) > 1 || Math.abs(y - aim.gy) > 1) { aim.confirm = false; aim.set = false; } else return; }
  if (e.buttons || !aim.set) aimTo(e);
});
view.board.addEventListener('pointerup', e => {
  if (!aim || state !== 'play') return;
  if (aim.confirm) { aim.confirm = false; detonate(aim.gx, aim.gy); }
  else if (aim.gx >= 0) { aim.set = true; toast('Tap the preview to detonate'); kick(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') cancelAim(); });
$('pwBomb').onclick = armBomb; $('pwUndo').onclick = undoMove; $('pwShuffle').onclick = shuffleTray; $('pwRescue').onclick = rescueBoard;

/* ==========================================================================
   Input: drag and drop from the tray
   ========================================================================== */
view.slots.forEach((slot, i) => {
  slot.addEventListener('pointerdown', e => {
    if (state !== 'play' || !tray[i] || drag || slot.flying || cine.block) return;
    cancelAim(); e.preventDefault();
    const p = tray[i], cell = view.cell;
    view.rect = view.board.getBoundingClientRect();
    const el = document.createElement('canvas');
    const w = p.w * cell, h = p.h * cell;
    el.width = Math.round(w * view.dpr); el.height = Math.round(h * view.dpr);
    el.style.cssText = 'position:fixed;left:0;top:0;width:' + w + 'px;height:' + h + 'px;pointer-events:none;z-index:50;will-change:transform';
    const c = el.getContext('2d'); c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    drawPiece(c, p, 0, 0, cell);
    document.body.appendChild(el);
    slot.classList.add('lifted');
    const trayCell = Math.min(slot.clientWidth, slot.clientHeight) / 5.4;
    drag = { i, p, el, slot, gx: -99, gy: -99, valid: false, fr: [], fc: [], pid: e.pointerId, x: 0, y: 0, sc: Math.min(1, trayCell / cell) };
    moveDrag(e); sfx.pick(); vibrate(8);
  });
});
function moveDrag(e) {
  const d = drag, p = d.p, r = view.rect, cell = view.cell;
  d.x = e.clientX - p.w * cell / 2; d.y = e.clientY - p.h * cell - CFG.DRAG_LIFT;
  d.el.style.transform = 'translate3d(' + d.x + 'px,' + d.y + 'px,0) scale(' + d.sc + ')';
  const gx = Math.round((d.x - r.left) / cell), gy = Math.round((d.y - r.top) / cell);
  if (gx !== d.gx || gy !== d.gy) {
    d.gx = gx; d.gy = gy; d.valid = fits(p, gx, gy);
    if (d.valid && !p.bomb) { const l = linesIf(p, gx, gy); d.fr = l.fr; d.fc = l.fc; } else { d.fr = []; d.fc = []; }
    kick();
  }
}
function endDrag(e, cancelled) {
  if (!drag || (e && e.pointerId !== drag.pid)) return;
  const d = drag; drag = null; kick();
  if (!cancelled && d.valid && state === 'play') {
    d.el.remove(); d.slot.classList.remove('lifted');
    placePiece(d.i, d.gx, d.gy);
  } else {
    if (!cancelled && state === 'play' && e && view.rect && e.clientX > view.rect.left - view.cell && e.clientX < view.rect.right + view.cell &&
        e.clientY > view.rect.top - view.cell * 2 && e.clientY < view.rect.bottom + view.cell) pace.fails = Math.min(8, pace.fails + 1);   // dropped on the board but it did not fit
    const r = d.slot.getBoundingClientRect(), p = d.p, cell = view.cell;
    const trayCell = Math.min(d.slot.clientWidth, d.slot.clientHeight) / 5.4;
    d.slot.flying = true;
    flyers.push({ el: d.el, slot: d.slot, x0: d.x, y0: d.y, s0: d.sc,
                  x1: r.left + r.width / 2 - p.w * cell / 2, y1: r.top + r.height / 2 - p.h * cell / 2,
                  s1: Math.min(1, trayCell / cell), t0: performance.now(), dur: 180 });
  }
}
window.addEventListener('pointermove', e => { if (drag && e.pointerId === drag.pid) moveDrag(e); });
window.addEventListener('pointerup', e => endDrag(e, false));
window.addEventListener('pointercancel', e => endDrag(e, true));
window.addEventListener('blur', () => endDrag(null, true));
document.addEventListener('visibilitychange', () => { if (document.hidden) endDrag(null, true); });
document.addEventListener('contextmenu', e => e.preventDefault());

/* ==========================================================================
   Responsive layout
   ========================================================================== */
function layout() {
  view.dpr = Math.min(window.devicePixelRatio || 1, 2);
  sprites.clear();
  const app = view.app, cs = getComputedStyle(app);
  const availW = app.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const availH = app.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const landscape = availW > availH * 1.2;
  app.classList.toggle('land', landscape);
  const u = Math.round(Math.max(38, Math.min(58, Math.min(availH * 0.068, availW * 0.13))));
  app.style.setProperty('--u', u + 'px');
  const oppH = mp.match ? Math.round(u * 1.5) + 8 : 0;
  app.classList.toggle('vs', mp.match);
  $('opp').hidden = !mp.match;
  let slotH, panelW;
  if (!landscape) {
    const w0 = Math.min(availW, 860);
    slotH = Math.round(Math.min(130, Math.max(68, (w0 - 16) / 3 * 0.8)));
    view.size = Math.floor(Math.max(180, Math.min(w0, availH - (u + u * 1.2 + slotH + u * 2 + 40 + oppH))));
    panelW = view.size;
  } else {
    view.size = Math.floor(Math.max(180, Math.min(availH, availW - 300 - 14)));
    panelW = Math.min(availW - view.size - 14, 460);
    slotH = Math.round(Math.max(56, Math.min(120, availH - (u * 4.2 + 32 + oppH), (panelW - 16) / 3 * 0.85)));
  }
  view.cell = view.size / N;
  document.querySelectorAll('.fit').forEach(e => { e.style.width = panelW + 'px'; });
  view.slots.forEach(s => { s.style.height = slotH + 'px'; });
  view.board.style.width = view.board.style.height = view.size + 'px';
  view.board.width = view.board.height = Math.round(view.size * view.dpr);
  bctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  // cached empty-board background
  view.bg = document.createElement('canvas'); view.bg.width = view.bg.height = Math.round(view.size * view.dpr);
  const g = view.bg.getContext('2d'); g.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    roundRect(g, x * view.cell + 2, y * view.cell + 2, view.cell - 4, view.cell - 4, view.cell * 0.14);
    g.fillStyle = ((x >> 2) + (y >> 2)) % 2 ? 'rgba(255,255,255,.065)' : 'rgba(255,255,255,.038)'; g.fill();
  }
  if (tray) { refreshTray(); drawNext(); }
  if (mp.match) drawOpp();
  kick();
}
let layoutRaf;
const queueLayout = () => { cancelAnimationFrame(layoutRaf); layoutRaf = requestAnimationFrame(layout); };
window.addEventListener('resize', queueLayout);
window.addEventListener('orientationchange', () => setTimeout(queueLayout, 150));
if (window.visualViewport) window.visualViewport.addEventListener('resize', queueLayout);
document.addEventListener('visibilitychange', () => {
  if (!audio.ctx) return;
  if (document.hidden) { stopMusic(); audio.ctx.suspend(); }
  else audio.ctx.resume().then(() => { if (settings.music && state === 'play') startMusic(); });
});

/* ==========================================================================
   Versus: peer-to-peer over WebRTC. Phones pair by exchanging two short codes,
   so no server is involved. Both players receive the same seeded block stream.
   ========================================================================== */
const PALETTE = [...new Set(SHAPES.map(sh => sh.color))];
const mp = {
  match: false, ended: false, result: null, role: null, seed: 0, oppName: 'Friend',
  me: { over: false, final: 0 }, opp: { score: 0, combo: 0, rows: null, over: false, final: 0, sp: {} }, rm: { me: false, opp: false }
};
const net = { pc: null, ch: null, open: false, lostTimer: 0, state: 'idle', rtt: 0, samples: [], pings: new Map(), pingId: 0, route: '', gen: 0, code: null, es: null, downAt: 0, lastRx: 0, hole: false };
const NET = { GRACE_MS: 60000, PING_MS: 2000, RTO_MS: 2500, ACK_MS: 400, RESTART_MS: 8000, DEAD_MS: 12000, OUTBOX_MAX: 400 };
const proto = { tx: 0, rx: 0, out: [], buf: new Map(), ackT: 0, nackAt: 0, rqAt: 0, dup: 0, sent: 0, gap: false };
let vsView = 'choose', cdToken = 0, connTimer = 0;
const playerName = () => (settings.name || '').trim().slice(0, 14) || 'Player';

/* ---------- pairing codes ---------- */
const b64u = {
  enc(bytes) { let t = ''; bytes.forEach(b => { t += String.fromCharCode(b); }); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
  dec(str) {
    str = str.replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '=';
    const bin = atob(str), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
};
async function pipeBytes(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}
async function packCode(obj) {
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  if (typeof CompressionStream === 'function') return 'PB1.' + b64u.enc(await pipeBytes(raw, new CompressionStream('deflate-raw')));
  return 'PB0.' + b64u.enc(raw);
}
async function unpackCode(text) {
  const t = String(text).replace(/\s+/g, ''), dot = t.indexOf('.');
  const tag = t.slice(0, dot), bytes = b64u.dec(t.slice(dot + 1));
  let raw;
  if (tag === 'PB1') raw = await pipeBytes(bytes, new DecompressionStream('deflate-raw'));
  else if (tag === 'PB0') raw = bytes;
  else throw new Error('unknown code');
  const msg = JSON.parse(new TextDecoder().decode(raw));
  if (typeof msg.s !== 'string' || (msg.t !== 'o' && msg.t !== 'a')) throw new Error('bad code');
  return msg;
}

/* ---------- connection ---------- */
function iceDone(pc, timeoutMs = 3000) {
  return new Promise(resolve => {
    if (pc.iceGatheringState === 'complete') return resolve();
    const finish = () => { clearTimeout(timer); pc.removeEventListener('icegatheringstatechange', check); resolve(); };
    const check = () => { if (pc.iceGatheringState === 'complete') finish(); };
    const timer = setTimeout(finish, timeoutMs);
    pc.addEventListener('icegatheringstatechange', check);
  });
}
/**
 * Temporary Metered TURN credentials come from POST /api/turn on this deployment. The Metered secret key
 * never reaches the browser. Direct P2P is always tried first; TURN is added to the ICE configuration so the
 * browser falls back to it automatically. Google STUN stays in the list as a fallback.
 */
const TURN_CACHE_KEY = 'pb_metered_ice_v2';
const ICE_URL_RE = /^(stun|turn|turns):[A-Za-z0-9.\-\[\]:]+(\?transport=(udp|tcp))?$/i;
const STUN_SERVERS = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
let turnIceServers = [], turnFetchPromise = null, turnStatus = 'loading', turnExpiresAt = 0, turnNote = '', turnRetryAt = 0, turnRefreshTimer = 0, turnTest = '';
/** Accepts only well-formed ICE servers and rebuilds clean objects from them; throws if there is no usable TURN entry. */
function validateIceServers(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.iceServers)) throw new Error('Unexpected response from the relay service');
  const out = [];
  data.iceServers.slice(0, 6).forEach(sv => {
    if (!sv || typeof sv !== 'object') return;
    const urls = (Array.isArray(sv.urls) ? sv.urls : [sv.urls]).filter(u => typeof u === 'string' && u.length < 200 && ICE_URL_RE.test(u)).slice(0, 8);
    if (!urls.length) return;
    if (urls.some(u => /^turns?:/i.test(u))) {
      if (typeof sv.username !== 'string' || typeof sv.credential !== 'string' || !sv.username || !sv.credential || sv.username.length > 256 || sv.credential.length > 512) return;
      out.push({ urls, username: sv.username, credential: sv.credential });
    } else out.push({ urls });
  });
  if (!out.some(sv => sv.username)) throw new Error('The relay service returned no TURN credentials');
  const ttl = Number.isFinite(+data.expiryInSeconds) && +data.expiryInSeconds > 0 ? Math.min(+data.expiryInSeconds, 172800) : 3600;
  return { servers: out, ttl };
}
function renderTurnStatus() {
  const el = $('turnStatus'), dot = $('turnDot'); if (!el || !dot) return;
  let msg;
  if (turnTest) msg = turnTest;
  else if (turnStatus === 'ready') { const h = Math.max(0, (turnExpiresAt - Date.now()) / 3600000); msg = 'Credentials ready (renewed in ' + (h >= 1 ? Math.floor(h) + ' h' : Math.max(1, Math.round(h * 60)) + ' min') + ')'; }
  else if (turnStatus === 'error') msg = 'Relay unavailable: ' + turnNote + '. Direct P2P is still attempted.';
  else msg = 'Requesting temporary relay credentials...';
  el.textContent = msg; dot.dataset.s = turnStatus;
}
/**
 * Returns usable relay ICE servers (possibly none). mode: undefined = use what is valid, 'refresh' = fetch again
 * (credentials expiring or rejected), 'user' = explicit check. Always POST; failures never throw and never block the game.
 */
async function getTurnServers(mode) {
  const now = Date.now(), valid = turnIceServers.length > 0 && turnExpiresAt > now + 60000;
  if (valid && !mode) return turnIceServers;
  if (turnFetchPromise) return turnFetchPromise;
  if (mode !== 'user' && turnRetryAt > now) return valid ? turnIceServers : [];
  turnFetchPromise = (async () => {
    await Promise.resolve();                 // let turnFetchPromise be assigned before the cached path can finish and clear it
    try {
      if (!mode) {
        try {
          const cached = JSON.parse(sessionStorage.getItem(TURN_CACHE_KEY) || 'null');
          if (cached && cached.until > Date.now() + 60000) { const v = validateIceServers({ iceServers: cached.servers, expiryInSeconds: 1 }); turnIceServers = v.servers; turnExpiresAt = cached.until; turnStatus = 'ready'; scheduleTurnRefresh(); renderTurnStatus(); return turnIceServers; }
        } catch (e) { /* no usable cached credentials: ask the server */ }
      }
      const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 8000);
      let res;
      try { res = await fetch('/api/turn', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: '{}', cache: 'no-store', credentials: 'same-origin', signal: ctl.signal }); }
      finally { clearTimeout(tm); }
      let data = null; try { data = await res.json(); } catch (e) { /* not JSON */ }
      if (!res.ok) {
        const ra = +res.headers.get('Retry-After'); turnRetryAt = Date.now() + (ra > 0 ? Math.min(ra, 120) * 1000 : 15000);
        throw new Error(data && typeof data.error === 'string' ? data.error.slice(0, 160) : 'The relay service answered HTTP ' + res.status);
      }
      const v = validateIceServers(data);
      turnIceServers = v.servers; turnExpiresAt = Date.now() + Math.max(60000, v.ttl * 1000 - 120000); turnStatus = 'ready'; turnNote = '';
      try { sessionStorage.setItem(TURN_CACHE_KEY, JSON.stringify({ servers: turnIceServers, until: turnExpiresAt })); } catch (e) { /* cache is optional */ }
      scheduleTurnRefresh(); renderTurnStatus(); return turnIceServers;
    } catch (e) {
      turnRetryAt = Math.max(turnRetryAt, Date.now() + 15000);
      turnNote = e && e.name === 'AbortError' ? 'the relay service did not answer' : String((e && e.message) || 'service unreachable').replace(/\.$/, '');
      if (turnIceServers.length && turnExpiresAt > Date.now() + 60000) return turnIceServers;   // keep credentials that are still valid
      turnIceServers = []; turnExpiresAt = 0; turnStatus = 'error'; renderTurnStatus(); return [];
    } finally { turnFetchPromise = null; }
  })();
  return turnFetchPromise;
}
/** Fetches fresh credentials shortly before the current ones expire. */
function scheduleTurnRefresh() {
  clearTimeout(turnRefreshTimer);
  if (!turnExpiresAt) return;
  turnRefreshTimer = setTimeout(() => { getTurnServers('refresh').catch(() => {}); }, Math.min(2147000000, Math.max(30000, turnExpiresAt - Date.now() - 60000)));
}
function iceConfig(relays) {
  relays = relays || [];
  const hasRelay = relays.some(sv => sv.username);
  return { iceServers: STUN_SERVERS.concat(relays), iceTransportPolicy: settings.relay && hasRelay ? 'relay' : 'all' };
}
/** Brings a live connection up to date with the newest credentials (used before an ICE restart and after a rejection). */
async function refreshRelayFor(pc, mode) {
  if (!pc || pc.connectionState === 'closed') return;
  const before = turnIceServers, relays = await getTurnServers(mode);
  if (relays !== before || mode) { try { pc.setConfiguration(iceConfig(relays)); } catch (e) { /* configuration cannot change in this state */ } }
}
/** Real end-to-end check: asks the TURN server for a relay address, which only succeeds with valid credentials. */
function testRelay(servers) {
  return new Promise(resolve => {
    const t0 = performance.now(); let pc, done = false, code = 0;
    const fin = (ok, why) => { if (done) return; done = true; clearTimeout(tm); try { pc.close(); } catch (e) { /* closed */ } resolve({ ok, ms: performance.now() - t0, why }); };
    const tm = setTimeout(() => fin(false, code ? 'server error ' + code : 'timed out'), 8000);
    try {
      pc = new RTCPeerConnection({ iceServers: servers, iceTransportPolicy: 'relay' }); pc.createDataChannel('t');
      pc.onicecandidate = e => { if (e.candidate && e.candidate.type === 'relay') fin(true, ''); else if (!e.candidate) fin(false, code ? 'server error ' + code : 'no relay candidate'); };
      pc.onicecandidateerror = e => { code = e.errorCode || code; };
      pc.createOffer().then(o => pc.setLocalDescription(o)).catch(() => fin(false, 'browser error'));
    } catch (e) { fin(false, 'browser error'); }
  });
}
function warmTurnCredentials() { getTurnServers().catch(() => {}); }
const chOpen = () => !!net.ch && net.ch.readyState === 'open';
function resetProto() { clearTimeout(proto.ackT); Object.assign(proto, { tx: 0, rx: 0, out: [], buf: new Map(), ackT: 0, nackAt: 0, rqAt: 0, dup: 0, sent: 0, gap: false }); }
function stopTimers() { ['lostTimer', 'graceTimer', 'restartTimer', 'pingT', 'rtoT', 'routeT'].forEach(k => { clearTimeout(net[k]); clearInterval(net[k]); net[k] = 0; }); }
function closeNet() {
  stopTimers(); if (net.es) { net.es.close(); net.es = null; }
  const { pc, ch } = net; net.pc = net.ch = null; net.open = false; net.state = 'idle'; net.code = null; net.route = ''; net.rtt = 0; net.samples = []; net.pings.clear();
  if (ch) { ch.onopen = ch.onclose = ch.onmessage = null; try { ch.close(); } catch (e) { /* already closed */ } }
  if (pc) { pc.onconnectionstatechange = pc.ondatachannel = null; try { pc.close(); } catch (e) { /* already closed */ } }
}
async function newPeer() {
  closeNet(); resetProto(); net.gen = 0;
  const relays = await getTurnServers();
  if (settings.relay && !relays.length) toast('Relay unavailable. Trying a direct connection');
  const pc = new RTCPeerConnection(iceConfig(relays));
  net.pc = pc; renderNet();
  pc.onicecandidateerror = e => {                               // 401 / 438: the relay rejected our credentials, so ask for fresh ones
    if (net.pc === pc && (e.errorCode === 401 || e.errorCode === 438) && /^turns?:/i.test(e.url || '')) refreshRelayFor(pc, 'refresh').catch(() => {});
  };
  pc.onconnectionstatechange = () => {
    if (net.pc !== pc) return;
    const st = pc.connectionState;
    if (st === 'connected') { clearTimeout(net.lostTimer); if (net.state === 'reconnecting') pingTick(); } else if (st === 'disconnected') linkDown(false); else if (st === 'failed') linkDown(true);
  };
  return pc;
}
function bindChannel(ch) {
  net.ch = ch;
  ch.onopen = () => {
    net.open = true; net.state = 'open'; net.lastRx = performance.now(); clearTimeout(connTimer); sigClose();
    sendEv({ t: 'hi', n: playerName() }); showVsView('ready'); startTimers(); probeRoute(); sessionWatch(); renderNet();
  };
  ch.onclose = () => linkDown(true);
  ch.onmessage = e => onWire(e.data);
}

/* ---------- link state: connected, reconnecting, lost ---------- */
/** Called only when a frame actually arrives, so a path that merely looks connected is never trusted. */
function linkUp() {
  clearTimeout(net.lostTimer);
  if (net.state !== 'reconnecting' || !chOpen()) return;
  clearTimeout(net.graceTimer); clearInterval(net.restartTimer); net.state = 'open'; net.lastRx = performance.now();
  toast('Reconnected'); flushOutbox(); probeRoute(); renderNet(); if (mp.me.over && !mp.ended) renderOver();
}
function linkDown(failed) {
  if (!net.pc) return;
  if (!net.open) { if (failed) onLinkLost(); return; }                 // pairing never completed
  if (mp.match && !mp.ended) { enterReconnecting(failed); return; }
  if (failed) onLinkLost(); else { clearTimeout(net.lostTimer); net.lostTimer = setTimeout(onLinkLost, 6000); }
}
/** A network interruption is not a game over: both boards keep running while the link is repaired. */
function enterReconnecting(failed) {
  if (net.state !== 'reconnecting') {
    net.state = 'reconnecting'; net.downAt = performance.now();
    clearTimeout(net.graceTimer); net.graceTimer = setTimeout(() => onLinkLost(false), NET.GRACE_MS);
    toast('Connection interrupted. Keep playing'); if (mp.me.over && !mp.ended) renderOver();
  }
  if (failed && net.pc) refreshRelayFor(net.pc, 'refresh').catch(() => {});
  if (mp.role === 'host' && net.code) { clearInterval(net.restartTimer); net.restartTimer = setInterval(restartIce, NET.RESTART_MS); if (failed) restartIce(); }
  updateOpp(); renderNet();
}
/** Genuine loss: the friend left, or the link stayed down past the grace period. */
function onLinkLost(deliberate) {
  if (!net.pc && !net.ch) return;
  closeNet(); net.state = 'lost';
  if (mp.match) {
    if (!mp.ended) { mp.opp.gone = true; updateOpp(); if (mp.me.over) endMatch('left'); else toast(mp.oppName + ' disconnected. Keep playing'); }
  } else if ($('versus').classList.contains('open')) { showVsView('choose'); toast('Connection lost'); }
  renderNet();
}

/* ---------- ICE restart over the pairing channel (6-digit matches) ---------- */
async function restartIce() {
  const pc = net.pc; if (!pc || !net.code || (pc.signalingState !== 'stable' && pc.signalingState !== 'have-local-offer')) return;
  try {
    const g = ++net.gen;
    await refreshRelayFor(pc);
    await pc.setLocalDescription(await pc.createOffer({ iceRestart: true })); await iceDone(pc, 8000);
    await sigPublish(net.code, 'R|' + await packCode({ t: 'o', s: pc.localDescription.sdp, g }));
  } catch (e) { /* offline: the next attempt retries */ }
}
function sessionWatch() {
  if (!net.code || net.es) return;
  const es = new EventSource(SIGNAL.base + '/' + topicFor(net.code) + '/sse?since=2m'), seen = new Set(); net.es = es;
  es.onmessage = async e => {
    try {
      const d = JSON.parse(e.data); if (d.event !== 'message' || seen.has(d.id)) return; seen.add(d.id);
      const text = String(d.message || ''), kind = text.charAt(0), pc = net.pc; if ((kind !== 'R' && kind !== 'X') || !pc) return;
      const msg = await unpackCode(text.slice(2)), g = msg.g | 0;
      if (kind === 'R' && mp.role === 'guest' && g > net.gen) {
        net.gen = g; await refreshRelayFor(pc); await pc.setRemoteDescription({ type: 'offer', sdp: msg.s }); await pc.setLocalDescription(await pc.createAnswer()); await iceDone(pc, 8000);
        await sigPublish(net.code, 'X|' + await packCode({ t: 'a', s: pc.localDescription.sdp, g }));
        if (pc.connectionState === 'connected') pingTick();
      } else if (kind === 'X' && mp.role === 'host' && g === net.gen && pc.signalingState === 'have-local-offer') {
        await pc.setRemoteDescription({ type: 'answer', sdp: msg.s }); if (pc.connectionState === 'connected') pingTick();
      }
    } catch (err) { /* ignore malformed or stale signalling */ }
  };
}

/* ---------- reliable gameplay events: sequence numbers, acks, de-duplication ---------- */
function sendRaw(m) { if (!chOpen() || net.hole) return false; try { net.ch.send(JSON.stringify(m)); proto.sent++; return true; } catch (e) { return false; } }
/** Sequenced event: kept in the outbox until the friend acknowledges it, so it survives a dropped link. */
function sendEv(m) {
  m.q = ++proto.tx; m.a = proto.rx; proto.out.push({ m, t: performance.now() });
  if (proto.out.length > NET.OUTBOX_MAX) { proto.out.shift(); proto.gap = true; }
  sendRaw(m);
}
function resendFrom(f) { const now = performance.now(); proto.out.forEach(e => { if (e.m.q >= f) { e.m.a = proto.rx; sendRaw(e.m); e.t = now; } }); }
function flushOutbox() {
  if (proto.gap && mp.match) { proto.gap = false; sendSnapshot(); }
  resendFrom(1); sendRaw({ t: 'ack', a: proto.rx });
}
const ackTo = a => { while (proto.out.length && proto.out[0].m.q <= a) proto.out.shift(); };
function scheduleAck() { if (!proto.ackT) proto.ackT = setTimeout(() => { proto.ackT = 0; sendRaw({ t: 'ack', a: proto.rx }); }, NET.ACK_MS); }
function onWire(raw) {
  if (net.hole) return;                                                      // test hook: simulates a dead link
  let m; try { m = JSON.parse(raw); } catch (e) { return; }
  if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
  net.lastRx = performance.now(); if (net.state === 'reconnecting') linkUp();
  if (Number.isInteger(m.a)) ackTo(m.a);
  switch (m.t) {
    case 'pi': sendRaw({ t: 'po', n: m.n }); return;
    case 'po': gotPong(m.n); return;
    case 'ack': return;
    case 'nk': resendFrom(m.f | 0); return;
    case 'rq': if (mp.match) sendSnapshot(); return;
    case 'bye': onLinkLost(true); return;
  }
  if (!Number.isInteger(m.q) || m.q < 1) return;
  if (m.q <= proto.rx) { proto.dup++; scheduleAck(); return; }                // duplicate or already applied
  if (m.q > proto.rx + 1) {                                                   // gap: hold it back and ask for the missing ones
    if (proto.buf.size < 200) proto.buf.set(m.q, m);
    if (net.lastRx - proto.nackAt > 1500) { proto.nackAt = net.lastRx; sendRaw({ t: 'nk', f: proto.rx + 1, a: proto.rx }); }
    return;
  }
  proto.rx = m.q; deliver(m);
  while (proto.buf.has(proto.rx + 1)) { const n = proto.buf.get(proto.rx + 1); proto.buf.delete(proto.rx + 1); proto.rx++; deliver(n); }
  proto.buf.forEach((_, q) => { if (q <= proto.rx) proto.buf.delete(q); });
  scheduleAck();
}
const clampN = (v, max) => Math.max(0, Math.min(max, Number.isFinite(+v) ? Math.floor(+v) : 0));
function deliver(m) {
  switch (m.t) {
    case 'hi': mp.oppName = String(m.n || 'Friend').slice(0, 14); renderReady(); break;
    case 'go': if (net.open && Number.isFinite(m.seed) && !(mp.match && !mp.ended)) startMatch(m.seed >>> 0); break;
    case 'p': case 'b': case 'pb': case 'pr': case 'pu': if (mp.match) oppEvent(m); break;
    case 'sn': if (mp.match) oppSnapshot(m); break;
    case 'ov':
      if (!mp.match) break;
      mp.opp.over = true; mp.opp.final = mp.opp.score = clampN(m.s, 1e7);
      updateOpp(); checkMatch(); break;
    case 'rm':
      mp.rm.opp = true;
      if (mp.ended) $('oNote').textContent = mp.oppName + ' wants a rematch.';
      if (!$('spec').hidden) updateSpec();
      maybeRematch(); break;
  }
}

/* ---------- the friend's board is a shadow rebuilt from events; it never touches your own board ---------- */
const EMPTY_ROWS = Array(N).fill('.'.repeat(N));
function hashRows(rows) { let h = 2166136261; const t = rows.join(''); for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
const boardRows = () => grid.map(row => row.map(c => c ? String.fromCharCode(48 + Math.max(0, PALETTE.indexOf(c))) : '.').join(''));
const cellsOk = (a, max) => Array.isArray(a) && a.length <= max && a.every(i => Number.isInteger(i) && i >= 0 && i < N * N);
function netEv(t, cells, k, q) {
  if (!mp.match) return;
  const m = { t, s: score, o: combo, h: hashRows(boardRows()) }; if (cells) m.c = cells; if (k !== undefined) m.k = k; if (q && q.length) m.sx = q;
  sendEv(m);
}
function netPlaced(p, gx, gy) {
  if (p.bomb) netEv('b', [gy * N + gx]);
  else netEv('p', p.cells.map(([x, y]) => (gy + y) * N + gx + x), Math.max(0, PALETTE.indexOf(p.color)), p.spI >= 0 ? [((gy + p.cells[p.spI][1]) * N + gx + p.cells[p.spI][0]) * 4 + p.spK] : null);
}
function sendSnapshot() { if (mp.match) { const m = { t: 'sn', r: boardRows(), s: score, o: combo }, q = spList(); if (q.length) m.sx = q; sendEv(m); } }
function requestSnap() { const now = performance.now(); if (now - proto.rqAt > 3000) { proto.rqAt = now; sendRaw({ t: 'rq' }); } }
let specFxId = 0;
function oppEvent(m) {
  const o = mp.opp, cells = Array.isArray(m.c) ? m.c : [];
  if (!cellsOk(cells, m.t === 'pr' ? 16 : 12)) { requestSnap(); return; }
  let g = (o.rows || EMPTY_ROWS).map(r => r.split('')), ok = true, acts = [];
  if (m.sx !== undefined && !qOk(m.sx)) { requestSnap(); return; }
  const sps = o.sp || (o.sp = {});
  const gone = [], at = i => [i / N | 0, i % N], wipe = (y, x) => { if (y >= 0 && x >= 0 && y < N && x < N) { if (g[y][x] !== '.') gone.push([y * N + x, g[y][x]]); g[y][x] = '.'; delete sps[y * N + x]; } };
  if (m.t === 'p') {
    const k = Number(m.k); if (!(k >= 0 && k < PALETTE.length)) ok = false;
    o.prev = o.rows; o.prevSp = Object.assign({}, sps); cells.forEach(i => { const [y, x] = at(i); if (g[y][x] !== '.') ok = false; g[y][x] = String.fromCharCode(48 + (k | 0)); });
    (m.sx || []).forEach(v => { const i = v >> 2; if (cells.includes(i)) sps[i] = v & 3; });
    const rows = [], cols = [];
    for (let y = 0; y < N; y++) if (g[y].every(c => c !== '.')) rows.push(y);
    for (let x = 0; x < N; x++) if (g.every(r => r[x] !== '.')) cols.push(x);
    const plan = (rows.length || cols.length) ? specialPlan((x, y) => g[y][x] !== '.', (x, y) => sps[y * N + x] | 0, rows, cols) : { extra: new Set(), acts: [] };
    acts = plan.acts;
    rows.forEach(y => { for (let x = 0; x < N; x++) wipe(y, x); }); cols.forEach(x => { for (let y = 0; y < N; y++) wipe(y, x); });
    plan.extra.forEach(k2 => wipe((k2 / N) | 0, k2 % N));
  } else if (m.t === 'b' || m.t === 'pb') {
    if (m.t === 'b') o.prev = o.rows; else o.prev = null;
    const [cy, cx] = at(cells[0] | 0); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) wipe(cy + dy, cx + dx);
  } else if (m.t === 'pr') { o.prev = null; cells.forEach(i => { const [y, x] = at(i); wipe(y, x); }); }
  else if (m.t === 'pu') { if (o.prev) { g = o.prev.map(r => r.split('')); o.sp = o.prevSp || {}; } else ok = false; o.prev = null; }
  o.rows = g.map(r => r.join('')); o.score = clampN(m.s, 1e7); o.combo = clampN(m.o, 100);
  o.fx = { id: ++specFxId, placed: m.t === 'p' ? cells.slice() : [], gone };
  if (!ok || hashRows(o.rows) !== m.h) requestSnap();                       // shadow disagrees with the sender: ask for a snapshot
  updateOpp(); drawOpp(); if (acts.length) oppSpecialFx(acts);
}
function oppSnapshot(m) {
  if (!Array.isArray(m.r) || m.r.length !== N || !m.r.every(r => typeof r === 'string' && r.length === N && /^[.0-9:;<=>?@A-Za-z]*$/.test(r))) return;
  mp.opp.sp = {}; if (qOk(m.sx || [])) (m.sx || []).forEach(v => { mp.opp.sp[v >> 2] = v & 3; });
  mp.opp.rows = m.r.slice(); mp.opp.prev = null; mp.opp.score = clampN(m.s, 1e7); mp.opp.combo = clampN(m.o, 100); updateOpp(); drawOpp();
}

/* ---------- measured connection quality ---------- */
function startTimers() {
  stopTimersKeep(); net.pingT = setInterval(pingTick, NET.PING_MS); net.rtoT = setInterval(rtoTick, 1000); net.routeT = setInterval(probeRoute, 6000);
}
const stopTimersKeep = () => { ['pingT', 'rtoT', 'routeT'].forEach(k => { clearInterval(net[k]); net[k] = 0; }); };
function pingTick() {
  const now = performance.now();
  if (net.state === 'open' && now - net.lastRx > NET.DEAD_MS) enterReconnecting(false);       // silence: treat as an interruption, not a defeat
  if (chOpen()) {
    const id = ++net.pingId; net.pings.set(id, now); if (net.pings.size > 8) net.pings.delete(net.pings.keys().next().value);
    sendRaw({ t: 'pi', n: id });
  }
  renderNet();
}
function rtoTick() {
  const now = performance.now();
  if (chOpen()) { let n = 0; proto.out.forEach(e => { if (n < 50 && now - e.t > NET.RTO_MS) { e.m.a = proto.rx; sendRaw(e.m); e.t = now; n++; } }); }
  if (net.state === 'reconnecting') renderNet();
}
function gotPong(id) {
  const t0 = net.pings.get(id); if (t0 === undefined) return;
  net.pings.delete(id); [...net.pings.keys()].forEach(k => { if (k < id) net.pings.delete(k); });
  net.samples.push(performance.now() - t0); if (net.samples.length > 5) net.samples.shift();
  net.rtt = net.samples.reduce((a, b) => a + b, 0) / net.samples.length; renderNet();
}
/** Reads the selected ICE candidate pair to tell a direct path from a TURN relay. */
async function probeRoute() {
  const pc = net.pc; if (!pc || !pc.getStats) return;
  try {
    const st = await pc.getStats(); let pair = null;
    st.forEach(r => { if (r.type === 'transport' && r.selectedCandidatePairId) pair = st.get(r.selectedCandidatePairId); });
    if (!pair) st.forEach(r => { if (r.type === 'candidate-pair' && (r.selected || (r.nominated && r.state === 'succeeded'))) pair = r; });
    if (!pair) return;
    const l = st.get(pair.localCandidateId), r = st.get(pair.remoteCandidateId);
    if (!l || !r) return;                                                   // no verified pair yet: never guess a route
    net.route = l.candidateType === 'relay' || r.candidateType === 'relay' ? 'TURN Relay' : 'Direct P2P'; renderNet();
  } catch (e) { /* stats unavailable */ }
}
function gradeLink() {
  const miss = [...net.pings.values()].filter(t => performance.now() - t > 3500).length;
  if (!net.rtt || miss >= 2) return miss >= 2 ? 'Poor' : 'Checking';
  return net.rtt < 60 ? 'Excellent' : net.rtt < 120 ? 'Good' : net.rtt < 250 ? 'Fair' : 'Poor';
}
function netInfo() {
  if (net.state === 'lost' || (!net.pc && !net.open)) return { q: 'off', text: 'Disconnected' };
  if (net.state === 'reconnecting') return { q: 'reconnect', text: 'Reconnecting ' + Math.round((performance.now() - net.downAt) / 1000) + 's' };
  if (!net.open) return { q: 'connecting', text: 'Connecting' };
  const g = gradeLink();
  return { q: g.toLowerCase(), text: g + (net.rtt ? '  ' + Math.round(net.rtt) + ' ms' : '') + '  ' + (net.route || 'Checking route') };
}
function renderNet() {
  const i = netInfo();
  $('oNet').dataset.q = i.q; $('oNetTxt').textContent = i.text; $('readyNet').dataset.q = i.q; $('readyNetTxt').textContent = i.text;
}

/* ---------- match flow ---------- */
function startMatch(seed) {
  mp.match = true; mp.ended = false; mp.result = null; mp.seed = seed;
  mp.me = { over: false, final: 0 }; mp.opp = { score: 0, combo: 0, rows: null, over: false, final: 0, gone: false, sp: {} }; mp.rm = { me: false, opp: false };
  closeModal('versus'); $('menu').hidden = true; $('over').hidden = true; hideSpectate();
  state = 'count'; resetBoardState(); updateOpp(); drawOpp();
  const token = ++cdToken;
  const box = $('count'), num = $('countN'); box.hidden = false;
  let n = 3;
  const tick = () => {
    if (token !== cdToken) return;
    if (n > 0) { num.textContent = n--; setTimeout(tick, 750); }
    else { num.textContent = 'GO'; setTimeout(() => { if (token !== cdToken) return; box.hidden = true; state = 'play'; startMusic(); }, 450); }
  };
  tick();
}
/** The result is decided identically on both phones once both players are out of moves. */
function checkMatch() {
  if (!mp.match || mp.ended) return;
  const me = mp.me, op = mp.opp;
  // Each player keeps playing until they have no moves left; only then is the winner decided.
  if (me.over && op.over) endMatch(me.final > op.final ? 'win' : me.final < op.final ? 'lose' : 'draw');
}
function endMatch(result) {
  if (mp.ended) return;
  mp.ended = true; mp.result = result;
  if (state === 'play' || state === 'count') { state = 'over'; stopMusic(); combo = 0; updateHud(); countGame(); }
  const st = prog.stats;
  if (result === 'win') { st.wins++; st.mMargin = Math.max(st.mMargin, mp.me.final - mp.opp.final); addXp(40); }
  else if (result === 'lose') st.losses++; else if (result === 'draw') st.draws++; else st.disc++;
  checkUnlocks(); Store.touch(true);
  if (result === 'win') { sfx.clear(4); vibrate([30, 20, 60]); } else sfx.over();
  renderOver();
}
function maybeRematch() {
  if (mp.rm.me && mp.rm.opp && mp.role === 'host') {
    const seed = (Math.random() * 4294967296) >>> 0;
    sendEv({ t: 'go', seed }); startMatch(seed);
  }
}
function leaveMatch() {
  sendRaw({ t: 'bye' }); cdToken++; $('count').hidden = true;
  mp.match = false; mp.ended = false;
  setTimeout(closeNet, 150);
  stopMusic(); state = 'menu'; $('over').hidden = true; hideSpectate(); layout(); showMenu();
}
let leaveArmed = false, leaveTimer;
function confirmLeave() {
  if (!leaveArmed) { leaveArmed = true; toast('Tap again to leave the match'); leaveTimer = setTimeout(() => { leaveArmed = false; }, 2000); }
  else { clearTimeout(leaveTimer); leaveArmed = false; leaveMatch(); }
}

/* ---------- spectator: after you are out, watch your friend's board live while they finish ---------- */
const spec = { parts: [], pops: new Float32Array(N * N), clr: [], raf: 0, last: 0, seen: 0, rows: null, W: 0 };
function showSpectate() {
  $('over').hidden = true;
  if ($('spec').hidden) { spec.seen = mp.opp.fx ? mp.opp.fx.id : 0; spec.parts = []; spec.clr = []; spec.pops.fill(0); spec.rows = mp.opp.rows ? mp.opp.rows.slice() : null; }
  $('spec').hidden = false; updateSpec(); kickSpec();
}
function hideSpectate() { if (spec.raf) { cancelAnimationFrame(spec.raf); spec.raf = 0; } $('spec').hidden = true; }
function updateSpec() {
  if ($('spec').hidden) return;
  const op = mp.opp, d = mp.me.final - op.score, n = mp.oppName;
  $('specOppL').textContent = n; $('specOpp').textContent = op.score; $('specMe').textContent = mp.me.final;
  $('specDiff').textContent = d > 0 ? 'You lead by ' + d : d < 0 ? n + ' leads by ' + (-d) : 'Level';
  $('specNet').textContent = netInfo().text;
  $('specNote').textContent = net.state === 'reconnecting' ? 'The connection to ' + n + ' was interrupted. Waiting for it to come back...'
    : mp.rm.me ? 'Rematch queued. It starts as soon as ' + n + ' is done and agrees.'
    : mp.rm.opp ? n + ' wants a rematch. Tap Play again to queue yours.'
    : 'You are out. Watching ' + n + ' play. Queue a rematch while you wait.';
  const b = $('specRematch'); b.disabled = mp.rm.me; b.querySelector('span').textContent = mp.rm.me ? 'Rematch queued' : 'Play again';
  const st = streakTier(op.combo), chip = $('specChip');
  chip.hidden = st === 0; if (st) { chip.textContent = STREAK_TIERS[st].name + ' x' + op.combo; chip.style.setProperty('--sc', STREAK_TIERS[st].col); }
}
function specBoardRows() { return mp.opp.rows || EMPTY_ROWS; }
function kickSpec() { if (!spec.raf && !$('spec').hidden) { spec.last = 0; spec.raf = requestAnimationFrame(specStep); } }
function specStep(t) {
  spec.raf = 0; if ($('spec').hidden) return;
  const dt = Math.min(50, t - (spec.last || t)); spec.last = t; const f = dt / 16.67;
  const cv = $('specCv'), W = cv.clientWidth; if (!W) { spec.raf = requestAnimationFrame(specStep); return; }
  const s = W / N, rows = specBoardRows(), fx = mp.opp.fx;
  if (fx && fx.id !== spec.seen) {                                           // a new move from the friend: animate it
    spec.seen = fx.id;
    fx.placed.forEach(i => { spec.pops[i] = 1; if (Math.random() < 0.6) burst(i % N, (i / N) | 0, PALETTE[(rows[(i / N) | 0][i % N].charCodeAt(0) - 48)] || '#fff', 1, true, spec.parts, s); });
    fx.gone.forEach(([i, ch]) => { spec.clr.push({ i, col: PALETTE[ch.charCodeAt(0) - 48] || '#888', life: 1 }); burst(i % N, (i / N) | 0, PALETTE[ch.charCodeAt(0) - 48] || '#fff', 2, false, spec.parts, s); });
    if (fx.gone.length >= 6) ringFx(W / 2, W / 2, W * 0.45, curFx().c ? curFx().c[0] : '#ffd36a', false, spec.parts);
  }
  const { c } = fitCanvas(cv);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const ch = rows[y][x], i = y * N + x;
    if (ch === '.') { c.fillStyle = '#1c2129'; roundRect(c, x * s + 1, y * s + 1, s - 2, s - 2, s * 0.18); c.fill(); continue; }
    const pp = spec.pops[i]; if (pp > 0) spec.pops[i] = Math.max(0, pp - dt / 280);
    drawBlock(c, x * s, y * s, s, PALETTE[ch.charCodeAt(0) - 48] || '#888', 1, 1 + 0.28 * Math.sin(pp * Math.PI) - (pp > 0 ? 0 : 0));
  }
  spec.clr.forEach(g => { g.life -= dt / 320; if (g.life > 0) drawBlock(c, (g.i % N) * s, ((g.i / N) | 0) * s, s, g.col, g.life, g.life); });
  spec.clr = spec.clr.filter(g => g.life > 0);
  if (spec.parts.length) {
    spec.parts.forEach(p => { p.x += p.vx * f; p.y += p.vy * f; p.vy += s * 0.012 * f * (p.g === undefined ? 1 : p.g); p.r += (p.vr || 0) * f; p.life -= dt / 1000 * (p.d || 1.8); });
    spec.parts = spec.parts.filter(p => p.life > 0); spec.parts.forEach(p => drawParticle(c, p)); c.globalAlpha = 1;
  }
  const busy = spec.parts.length || spec.clr.length || spec.pops.some(v => v > 0);
  if (busy) spec.raf = requestAnimationFrame(specStep);
}

/* ---------- opponent panel ---------- */
function updateOpp() {
  $('oName').textContent = mp.oppName; $('oSc').textContent = mp.opp.score;
  const diff = score - mp.opp.score;
  $('oState').textContent = mp.opp.gone && !mp.opp.over ? 'Disconnected' : net.state === 'reconnecting' && !mp.opp.over ? 'Connection interrupted'
    : mp.opp.over
    ? (score > mp.opp.final ? mp.oppName + ' is out. You are ahead' : mp.oppName + ' is out. Beat ' + mp.opp.final)
    : diff > 0 ? 'You lead by ' + diff : diff < 0 ? mp.oppName + ' leads by ' + (-diff) : 'Level';
  if (!$('spec').hidden) updateSpec();
}
function drawOpp() {
  if (!$('spec').hidden) kickSpec();
  const cv = $('oppCv'); if (!cv.clientWidth) return;
  const { c, w } = fitCanvas(cv), s = w / N, rows = mp.opp.rows;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const ch = rows ? rows[y][x] : '.';
    c.fillStyle = ch === '.' ? '#1c2129' : (PALETTE[ch.charCodeAt(0) - 48] || '#888');
    c.fillRect(x * s + 0.6, y * s + 0.6, s - 1.2, s - 1.2);
    const k = ch === '.' ? 0 : (mp.opp.sp || {})[y * N + x];
    if (k) { c.fillStyle = k === 1 ? '#ff7a2e' : '#9ff0ff'; c.beginPath(); c.arc((x + 0.5) * s, (y + 0.5) * s, s * 0.22, 0, 7); c.fill(); }
  }
}
/** The friend's special block went off: a quick matching flash on their board (the result itself is already in their shadow board). */
let oppZapT = 0;
function oppSpecialFx(acts) {
  const cv = $('oppCv'), cls = acts.some(a => a.k === 2) ? 'zapL' : 'zapB';
  cv.classList.add(cls); clearTimeout(oppZapT); oppZapT = setTimeout(() => cv.classList.remove('zapL', 'zapB'), 450);
  toast(mp.oppName + (cls === 'zapL' ? ' struck with a Lightning Block' : ' blew up a Bomb Block'));
}

/* ---------- versus dialog ---------- */
function showVsView(v) {
  vsView = v;
  document.querySelectorAll('.vs-view').forEach(el => { el.hidden = el.dataset.view !== v; });
  if (v === 'ready') renderReady();
}
function renderReady() {
  $('readyName').textContent = mp.oppName; renderNet();
  const host = mp.role === 'host';
  $('vsStart').hidden = !host; $('readyWait').hidden = host;
}
function vsStatus(id, msg, isError) { const el = $(id); el.textContent = msg || ''; el.classList.toggle('err', !!isError); }
async function vsHostLong() {
  initAudio(); mp.role = 'host'; $('hostCode').value = ''; $('hostReply').value = '';
  showVsView('host'); vsStatus('hostStatus', 'Creating your code...');
  try {
    const pc = await newPeer();
    bindChannel(pc.createDataChannel('pb', { ordered: true }));
    await pc.setLocalDescription(await pc.createOffer());
    await iceDone(pc, 8000);
    $('hostCode').value = await packCode({ t: 'o', s: pc.localDescription.sdp });
    vsStatus('hostStatus', 'Ready. Send the code, then paste the reply.');
  } catch (e) { vsStatus('hostStatus', 'This browser cannot create a match code.', true); }
}
async function vsHostConnect() {
  try {
    const msg = await unpackCode($('hostReply').value);
    if (msg.t !== 'a' || !net.pc) throw new Error('wrong code');
    await net.pc.setRemoteDescription({ type: 'answer', sdp: msg.s });
    vsStatus('hostStatus', 'Connecting...');
  } catch (e) { vsStatus('hostStatus', 'That reply code is not valid. Ask your friend to send it again.', true); }
}
async function vsJoinCreate() {
  initAudio(); mp.role = 'guest'; $('joinReply').value = '';
  vsStatus('joinStatus', 'Creating your reply...');
  try {
    const msg = await unpackCode($('joinCode').value);
    if (msg.t !== 'o') throw new Error('wrong code');
    const pc = await newPeer();
    pc.ondatachannel = e => bindChannel(e.channel);
    await pc.setRemoteDescription({ type: 'offer', sdp: msg.s });
    await pc.setLocalDescription(await pc.createAnswer());
    await iceDone(pc, 8000);
    $('joinReply').value = await packCode({ t: 'a', s: pc.localDescription.sdp });
    vsStatus('joinStatus', 'Send this reply to the host and keep this screen open.');
  } catch (e) { vsStatus('joinStatus', 'That code is not valid. Ask the host to send it again.', true); }
}
/* ---------- 6-digit matchmaking ----------
   The host publishes its connection offer to a public message topic named after the code;
   the friend reads it, replies on the same topic, and from then on the phones talk directly.
   Only this short handshake touches the internet. */
const SIGNAL = { base: 'https://ntfy.sh', since: '10m', es: null, expiry: 0 };
const topicFor = code => 'pentrisblast-v1-' + code;
const sleep = ms => new Promise(r => setTimeout(r, ms));
function sigClose() { if (SIGNAL.es) { SIGNAL.es.close(); SIGNAL.es = null; } clearTimeout(SIGNAL.expiry); }
function sigOpen(code, onText) {
  sigClose();
  return new Promise((resolve, reject) => {
    const seen = new Set(), es = new EventSource(SIGNAL.base + '/' + topicFor(code) + '/sse?since=' + SIGNAL.since);
    SIGNAL.es = es;
    const timer = setTimeout(() => reject(new Error('no connection to matchmaking')), 7000);
    es.onopen = () => { clearTimeout(timer); resolve(); };
    es.onmessage = e => {
      try {
        const d = JSON.parse(e.data);
        if (d.event !== 'message' || seen.has(d.id)) return;
        seen.add(d.id); onText(String(d.message || ''));
      } catch (err) { /* ignore keepalives and malformed events */ }
    };
  });
}
async function sigPublish(code, text) {
  const r = await fetch(SIGNAL.base + '/' + topicFor(code), { method: 'POST', body: text });
  if (!r.ok) throw new Error('publish failed');
}
function watchConnection(statusId) {
  clearTimeout(connTimer);
  connTimer = setTimeout(() => { if (!net.open) vsStatus(statusId, 'Could not connect. Check the relay service, internet, and pairing code, then try again.', true); }, 15000);
}
async function vsHostPin() {
  initAudio(); mp.role = 'host'; showVsView('hostnum');
  $('hostPin').textContent = '------'; vsStatus('pinStatus', 'Creating your code...');
  try {
    const pc = await newPeer();
    bindChannel(pc.createDataChannel('pb', { ordered: true }));
    await pc.setLocalDescription(await pc.createOffer());
    await iceDone(pc, 8000);
    const offer = await packCode({ t: 'o', s: pc.localDescription.sdp });
    const code = String(100000 + (Math.random() * 900000 | 0)); net.code = code;
    await sigOpen(code, async text => {
      if (text.charAt(0) !== 'A' || net.pc !== pc || pc.remoteDescription) return;
      try {
        const msg = await unpackCode(text.slice(2));
        if (msg.t !== 'a') return;
        await pc.setRemoteDescription({ type: 'answer', sdp: msg.s });
        sigClose(); vsStatus('pinStatus', 'Friend found. Connecting...'); watchConnection('pinStatus');
      } catch (err) { /* not a valid reply, keep waiting */ }
    });
    await sigPublish(code, 'O|' + offer);
    $('hostPin').textContent = code.slice(0, 3) + ' ' + code.slice(3);
    vsStatus('pinStatus', 'Waiting for your friend to enter the code...');
    SIGNAL.expiry = setTimeout(() => {
      sigClose(); closeNet(); $('hostPin').textContent = '------';
      vsStatus('pinStatus', 'This code expired. Go back and host again.', true);
    }, 8 * 60 * 1000);
  } catch (e) {
    sigClose(); closeNet();
    vsStatus('pinStatus', 'Could not reach the matchmaking service. Check your internet, or use long-code pairing.', true);
  }
}
async function vsJoinPin() {
  const code = $('joinPin').value.replace(/\D/g, '');
  if (code.length !== 6) { vsStatus('joinPinStatus', 'Enter all 6 digits.', true); return; }
  initAudio(); mp.role = 'guest'; vsStatus('joinPinStatus', 'Looking for the match...');
  let offer = null;
  try {
    await sigOpen(code, text => { if (text.charAt(0) === 'O') offer = text.slice(2); });
    for (let i = 0; i < 20 && !offer; i++) await sleep(200);   // cached offers replay right after connecting
    sigClose();
    if (!offer) { vsStatus('joinPinStatus', 'No match found for that code. Check the digits and make sure your friend is still on the host screen.', true); return; }
    const msg = await unpackCode(offer);
    if (msg.t !== 'o') throw new Error('wrong code');
    const pc = await newPeer(); net.code = code;
    pc.ondatachannel = e => bindChannel(e.channel);
    await pc.setRemoteDescription({ type: 'offer', sdp: msg.s });
    await pc.setLocalDescription(await pc.createAnswer());
    await iceDone(pc, 8000);
    await sigPublish(code, 'A|' + await packCode({ t: 'a', s: pc.localDescription.sdp }));
    vsStatus('joinPinStatus', 'Connecting...'); watchConnection('joinPinStatus');
  } catch (e) {
    sigClose(); closeNet();
    vsStatus('joinPinStatus', 'Could not connect. Check your internet connection and the code.', true);
  }
}
async function copyField(id) {
  const el = $(id), text = el.value; if (!text) return;
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); toast('Copied'); return; } } catch (e) { /* fall through */ }
  el.focus(); el.select(); el.setSelectionRange(0, text.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* ignore */ }
  toast(ok ? 'Copied' : 'Press and hold the code to copy it');
}
function shareField(id) { const text = $(id).value; if (text && navigator.share) navigator.share({ title: 'Pentris Blast match code', text }).catch(() => {}); }
function pasteInto(id) {
  if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(t => { $(id).value = t; }).catch(() => toast('Press and hold the box, then choose Paste'));
  else toast('Press and hold the box, then choose Paste');
}
$('vsHostLong').onclick = vsHostLong;
$('vsJoinLong').onclick = () => { $('joinCode').value = ''; $('joinReply').value = ''; vsStatus('joinStatus', ''); showVsView('join'); };
$('vsHost').onclick = vsHostPin;
$('vsJoin').onclick = () => { $('joinPin').value = ''; vsStatus('joinPinStatus', ''); showVsView('joinnum'); setTimeout(() => $('joinPin').focus(), 60); };
$('joinPinGo').onclick = vsJoinPin;
$('joinPin').addEventListener('input', e => {
  const d = e.target.value.replace(/\D/g, '').slice(0, 6);
  e.target.value = d.length > 3 ? d.slice(0, 3) + ' ' + d.slice(3) : d;
});
$('hostGo').onclick = vsHostConnect;
$('joinGo').onclick = vsJoinCreate;
$('vsStart').onclick = () => { initAudio(); const seed = (Math.random() * 4294967296) >>> 0; sendEv({ t: 'go', seed }); startMatch(seed); };
$('vsDisconnect').onclick = () => { sendRaw({ t: 'bye' }); setTimeout(closeNet, 100); showVsView('choose'); };
document.querySelectorAll('[data-vs-back]').forEach(b => { b.onclick = () => { closeNet(); sigClose(); clearTimeout(connTimer); showVsView('choose'); }; });
document.querySelectorAll('[data-copy]').forEach(b => { b.onclick = () => copyField(b.dataset.copy); });
document.querySelectorAll('[data-share]').forEach(b => { b.hidden = !navigator.share; b.onclick = () => shareField(b.dataset.share); });
document.querySelectorAll('[data-paste]').forEach(b => { b.onclick = () => pasteInto(b.dataset.paste); });
$('vsName').addEventListener('input', e => { settings.name = e.target.value.slice(0, 14); Store.touch(); });
$('specRematch').onclick = () => { if (mp.rm.me) return; mp.rm.me = true; sendEv({ t: 'rm' }); updateSpec(); maybeRematch(); };
$('specLeave').onclick = () => confirmLeave();
$('rematchBtn').onclick = () => { if (mp.rm.me) return; mp.rm.me = true; sendEv({ t: 'rm' }); renderOver(); maybeRematch(); };
$('mVsBtn').onclick = () => {
  refreshBlockArt();
  $('vsName').value = settings.name || '';
  if (typeof RTCPeerConnection !== 'function') { toast('Versus is not supported in this browser'); return; }
  showVsView(net.open ? 'ready' : vsView === 'ready' ? 'choose' : vsView);
  openModal('versus');
};

/* ==========================================================================
   Screens and dialogs
   ========================================================================== */
const CHANGELOG = [
  { v: '2.8.1', t: 'Special blocks', items: ['Rare Bomb Blocks: when their line clears they blast the 3 x 3 area around them for +500', 'Rare Lightning Blocks: when their line clears they strike the whole row and column for +1000, with a short cinematic scene', 'In versus both players are dealt the same specials, and a special that fires is replayed on the friend\'s board and shown with a short flash']},
  { v: '2.8.0', t: 'Skin identity', items: ['Every skin now has its own signature line-clear animation, placement effect, idle shimmer and sound set', 'Eclipse: a moon slides over a bright light, the corona blooms, flares rise and a burst of light ends it', 'Bombs take on the skin\'s colours and detonate with the skin\'s effect', 'Preview button on every skin shows its animation and sound on demand', 'Sound effects are now level-limited so busy moments stay comfortable'] },
  { v: '2.7.7', t: 'Settings and About redesign', items: ['Settings are grouped into Audio, Gameplay, Appearance and Accessibility', 'New: effects volume, screen shake switch and effects intensity (Low, Normal, High)', 'Mute-everything button and a saved confirmation', 'A clearer About page with game modes, special blocks and credits'] },
  { v: '2.7.5', t: 'New scoring and a sorcery skin', items: ['Scoring now pays 10 per block, 100/300/500/800 for 1-4 lines (+200 per extra line), a growing combo bonus and +1000 for a perfect clear', 'PERFECT CLEAR animation', 'Score challenge targets were rescaled to the new point values', 'New Mythic skin: Iron Sorcerer, with arcane lightning bolts and spinning sigils (unlock: empty the board 3 times in one game without a bomb)'] },
  { v: '2.7.4', t: 'Verdant Regent skin', items: ['New Mythic skin: dark steel plates with emerald arcane energy, runic sparks, summoning rings and green lightning streaks', 'Unlock it by scoring 6000 points in one game'] },
  { v: '2.7.3', t: 'Spectator mode', items: ['When you are out in a versus match you now watch your friend play live, with their score, streak and effects', 'Tap Play again while you wait to queue a rematch; it starts when both of you agree', 'The main menu no longer scrolls; it scales to fit the screen'] },
  { v: '2.7.2', t: 'Cat skins', items: ['5 cartoon cat skins: Loaf, Box, Side-Eye, Spooked and Zoomies, each with its own effects, captions and a meow', 'Unlock them with 5 new challenges'] },
  { v: '2.7.1', t: 'Streaks and effects', items: ['Streak meter with tiers, board glow and a streak shield that saves a streak once', 'Every skin now has its own effects when you place blocks and clear lines', 'Brighter highlights for lines you are about to clear, and a sweep when they clear', 'New Mythic tier: 5 very hard challenges for 5 new skins, plus 8 more skins (41 in total)', 'Main menu shows the skin you are closest to unlocking'] },
  { v: '2.7.0', t: 'More to unlock', items: ['16 new challenges, up to Extremely hard (34 in total)', '12 new skins, each unlocked by a challenge', 'Skins now have rarities, and rarer ones sparkle in their own colours when you clear lines', 'Earned skins from before are unlocked automatically'] },
  { v: '2.6.0', t: 'Fresh look', items: ['Bright new main menu with glossy buttons and a puzzle logo made of real game blocks', 'Redesigned Multiplayer screen', 'Box blocks (2x2, 3x2, 3x3) show up more often', 'NEXT now always matches the blocks you get', 'Relay always on for multiplayer'] },
  { v: '2.5.0', t: 'Fairer game', items: ['Blocks adapt gently to how you play', 'Block Blast style score pop-ups and combos', 'Pick Beginner to Expert in Settings', 'Better relay setup and connection quality display'] },
  { v: 'Earlier', t: '', items: ['Bombs, numbered cells, skins, challenges, statistics, versus mode and saved progress'] }
];
function changelogHtml(n) {
  return CHANGELOG.slice(0, n).map(c => '<div class="news"><h4>' + (c.t || 'Earlier versions') + (c.t ? ' <span>v' + c.v + '</span>' : '') + '</h4><ul>' + c.items.map(i => '<li>' + i + '</li>').join('') + '</ul></div>').join('');
}
const artCache = new Map();
/** Paints every [data-block] element with the game's block sprite in that colour and the equipped skin. */
function refreshBlockArt() {
  document.querySelectorAll('[data-block]').forEach(el => {
    const size = +el.dataset.size || 20, key = el.dataset.block + '|' + size + '|' + skin + '|' + view.dpr;
    let url = artCache.get(key); if (!url) { url = 'url(' + sprite(el.dataset.block, size).toDataURL() + ')'; artCache.set(key, url); }
    el.style.backgroundImage = url;
  });
}
/** Scales the menu to fit the screen instead of letting it scroll. */
function fitMenu() {
  const m = $('menu'), b = m.querySelector('.menu-body'); if (!b || m.hidden) return;
  b.style.setProperty('--ms', 1);
  const cs = getComputedStyle(m), avail = m.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - (m.querySelector('.menu-foot').offsetHeight + 18);
  const need = b.offsetHeight; b.style.setProperty('--ms', need > avail && need > 0 ? Math.max(0.5, avail / need).toFixed(3) : 1);
}
window.addEventListener('resize', () => requestAnimationFrame(fitMenu));
window.addEventListener('orientationchange', () => setTimeout(fitMenu, 200));
function showMenu() {
  refreshBlockArt();
  const paused = state === 'paused';
  $('playLabel').textContent = paused ? 'Continue' : 'Play';
  $('newBtn').hidden = !paused;
  $('mBest').textContent = best; 
  const li = levelInfo(prog.xp);
  $('pfLv').textContent = 'Lv ' + li.lv; $('pfName').textContent = playerName();
  $('pfXpTxt').textContent = li.cur + ' / ' + li.need + ' XP'; $('pfSkinName').textContent = SKINS.find(k => k.id === skin).name + ' skin';
  $('pfXp').style.width = (li.cur / li.need * 100) + '%'; $('pfDiff').textContent = 'Difficulty: ' + diffName();
  const pg = $('pfSkin').getContext('2d'); pg.clearRect(0, 0, 108, 108);
  ['#e8604c', '#5b8def', '#f2b441', '#3fb59a'].forEach((col, i) => { pg.save(); pg.translate(4 + (i % 2) * 50, 4 + (i >> 1) * 50); paintSkin(skin, pg, 50, col); pg.restore(); });
  renderGoal();
  $('menu').hidden = false; fitMenu(); requestAnimationFrame(fitMenu);
}
/** The unfinished skin challenge you are closest to, shown on the main menu. */
function renderGoal() {
  let pick = null, pr = -1;
  CHALLENGES.forEach(c => { if (prog.chal[c.id] || !c.reward) return; const r = chalProgress(c) / c.need; if (r > pr || (r === pr && c.tier < pick.tier)) { pick = c; pr = r; } });
  const card = $('goalCard'); card.hidden = !pick; if (!pick) return;
  const sk = SKINS.find(k => k.id === pick.reward), cur = chalProgress(pick);
  $('goalEye').textContent = 'Next skin: ' + sk.name + ' (' + RARITIES[skinRarity(sk)] + ')'; $('goalTitle').textContent = pick.title; $('goalText').textContent = pick.goal;
  $('goalBar').style.width = (cur / pick.need * 100) + '%'; $('goalNum').textContent = cur + ' / ' + pick.need;
  const g = $('goalSkin').getContext('2d'); g.clearRect(0, 0, 104, 104);
  ['#e8604c', '#5b8def', '#f2b441', '#3fb59a'].forEach((col, i) => { g.save(); g.translate(4 + (i % 2) * 50, 4 + (i >> 1) * 50); paintSkin(pick.reward, g, 48, col); g.restore(); });
}
function openModal(id) { $(id).classList.add('open'); }
function closeModal(id) { $(id).classList.remove('open'); if (id !== 'versus') showMenuStatsIfVisible(); }
function showMenuStatsIfVisible() { if (!$('menu').hidden) showMenu(); }
document.querySelectorAll('.modal').forEach(m => m.addEventListener('pointerdown', e => { if (e.target === m) closeModal(m.id); }));
document.addEventListener('click', e => { const b = e.target.closest('[data-close]'); if (b) closeModal(b.closest('.modal').id); });

$('playBtn').onclick = () => {
  if (state === 'paused') { state = 'play'; $('menu').hidden = true; initAudio(); startMusic(); }
  else startGame();
};
$('newBtn').onclick = startGame;
$('againBtn').onclick = startGame;
$('overMenuBtn').onclick = () => { if (mp.match) { leaveMatch(); return; } $('over').hidden = true; state = 'menu'; showMenu(); };
$('menuBtn').onclick = () => {
  if (mp.match) { confirmLeave(); return; }
  if (state === 'play') { state = 'paused'; stopMusic(); Store.touch(true); showMenu(); }
};
let restartArmed = false, restartTimer;
$('restartBtn').onclick = () => {
  if (mp.match) { toast('Restart is not available in a versus match'); return; }
  if (state !== 'play') return;
  if (!restartArmed) { restartArmed = true; toast('Tap restart again to confirm'); restartTimer = setTimeout(() => { restartArmed = false; }, 2000); }
  else { clearTimeout(restartTimer); restartArmed = false; startGame(); }
};
['skinBtn', 'mSkinBtn'].forEach(id => { $(id).onclick = () => { renderSkins(); openModal('skins'); }; });
['setBtn', 'mSetBtn'].forEach(id => { $(id).onclick = () => { syncSettingsUi(); renderSave(); openModal('settings'); }; });
$('mAboutBtn').onclick = () => { renderAbout(); openModal('about'); };

/* ---------- skins dialog ---------- */
function setSkin(id) { skin = id; prog.skin = id; Store.touch(true); layout(); setGlow(streakTier(combo)); }
/** Unlock requirement of a skin: either a stat target or a challenge reward. */
function skinReq(sk) {
  if (sk.chal) { const c = CH[sk.chal]; return { task: TIERS[c.tier] + ' challenge: ' + c.goal, cur: chalProgress(c), need: c.need }; }
  return { task: sk.task, cur: sk.get(), need: sk.need };
}
function renderSkins() {
  const list = $('skinList'); list.innerHTML = '';
  const order = SKINS.map((sk, i) => ({ sk, i, r: skinRarity(sk) })).sort((a, b) => a.r - b.r || a.i - b.i);
  let lastR = -1;
  order.forEach(({ sk, r }) => {
    if (r !== lastR) {
      lastR = r; const set = order.filter(o => o.r === r), got = set.filter(o => prog.unlocked[o.sk.id]).length;
      const h = document.createElement('div'); h.className = 'skin-head'; h.dataset.rar = r; h.innerHTML = '<span>' + RARITIES[r] + '</span><em>' + got + '/' + set.length + '</em>'; list.appendChild(h);
    }
    const open = !!prog.unlocked[sk.id], rq = skinReq(sk), cur = rq.cur, pct = Math.min(1, cur / rq.need);
    const row = document.createElement('div'); row.className = 'skin' + (open ? '' : ' locked') + (skin === sk.id ? ' on' : ''); row.dataset.rar = r;
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; row.appendChild(cv);
    const info = document.createElement('div'); info.className = 'info';
    const nm = document.createElement('b'); nm.textContent = sk.name; info.appendChild(nm);
    const sub = document.createElement('small'); sub.textContent = open ? (SKIN_FX[sk.id] ? 'Unlocked. Own effects' : 'Unlocked') : rq.task; info.appendChild(sub);
    if (!open) {
      const bar = document.createElement('div'); bar.className = 'bar';
      const fill = document.createElement('i'); fill.style.width = (pct * 100) + '%'; bar.appendChild(fill); info.appendChild(bar);
      const prog2 = document.createElement('small'); prog2.textContent = Math.min(cur, rq.need) + ' / ' + rq.need; info.appendChild(prog2);
    }
    const pb = document.createElement('button'); pb.className = 'pv-btn'; pb.innerHTML = '<svg class="ico"><use href="#i-play"/></svg>Preview'; pb.setAttribute('aria-label', 'Preview ' + sk.name); pb.onclick = () => openPreview(sk.id); info.appendChild(pb);
    row.appendChild(info);
    const b = document.createElement('button'); b.className = 'btn sm';
    const icon = (name) => '<svg class="ico"><use href="#i-' + name + '"/></svg>';
    if (!open) { b.disabled = true; b.innerHTML = icon('lock') + '<span>Locked</span>'; }
    else if (skin === sk.id) { b.disabled = true; b.innerHTML = icon('check') + '<span>Equipped</span>'; }
    else { b.className = 'btn sm primary'; b.textContent = 'Equip'; b.onclick = () => { setSkin(sk.id); renderSkins(); }; }
    row.appendChild(b); list.appendChild(row);
    const g = cv.getContext('2d'), S = 56;
    ['#e8604c', '#5b8def', '#f2b441', '#3fb59a'].forEach((col, i) => {
      g.save(); g.translate(8 + (i % 2) * S, 8 + (i >> 1) * S); paintSkin(sk.id, g, S, col); g.restore();
    });
  });
}

/* ---------- challenges dialog ---------- */
function renderChallenges() {
  const list = $('chalList'); list.innerHTML = '';
  const done = CHALLENGES.filter(c => prog.chal[c.id]).length;
  $('chalSum').textContent = done + ' of ' + CHALLENGES.length + ' completed. Goals are tracked within a single game and each reward is paid once.';
  TIERS.forEach((name, t) => {
    const set = CHALLENGES.filter(c => c.tier === t), n = set.filter(c => prog.chal[c.id]).length;
    const head = document.createElement('div'); head.className = 'ch-tier'; head.dataset.tier = t;
    head.appendChild(document.createTextNode(name)); const em = document.createElement('em'); em.textContent = n + '/' + set.length; head.appendChild(em);
    list.appendChild(head);
    set.forEach(c => {
      const ok = !!prog.chal[c.id], cur = chalProgress(c);
      const row = document.createElement('div'); row.className = 'ch' + (ok ? ' done' : ''); row.dataset.tier = t;
      row.innerHTML = '<div class="mark"><svg class="ico"><use href="#i-check"/></svg></div><div class="info"></div><div class="num"></div>';
      const info = row.querySelector('.info');
      info.appendChild(document.createTextNode(c.title));
      const g = document.createElement('small'); g.textContent = c.goal; info.appendChild(g);
      const r = document.createElement('small'); r.className = 'rw';
      r.textContent = 'Reward: ' + (c.reward ? SKINS.find(k => k.id === c.reward).name + ' skin (' + RARITIES[skinRarity(SKINS.find(k => k.id === c.reward))] + ')' : 'Completion badge'); info.appendChild(r);
      if (!ok) { const b = document.createElement('div'); b.className = 'bar'; const f = document.createElement('i'); f.style.width = (cur / c.need * 100) + '%'; b.appendChild(f); info.appendChild(b); }
      row.querySelector('.num').textContent = ok ? 'Done' : cur + ' / ' + c.need;
      if (c.reward) {
        const pv = document.createElement('canvas'); pv.className = 'rwcv'; pv.width = pv.height = 72; if (!ok) pv.classList.add('dim'); row.insertBefore(pv, row.querySelector('.num'));
        const pg = pv.getContext('2d'); ['#e8604c', '#5b8def', '#f2b441', '#3fb59a'].forEach((col, i) => { pg.save(); pg.translate(4 + (i % 2) * 32, 4 + (i >> 1) * 32); paintSkin(c.reward, pg, 32, col); pg.restore(); });
      }
      list.appendChild(row);
    });
  });
}
$('goalCard').onclick = () => $('mChalBtn').click();
$('mChalBtn').onclick = () => { renderChallenges(); openModal('chal'); };

/* ---------- statistics dialog ---------- */
function renderStats() {
  const st = prog.stats, card = (k, v) => '<div class="card"><span class="eyebrow">' + k + '</span><b>' + v + '</b></div>';
  const decided = st.wins + st.losses + st.draws, rate = decided ? Math.round(st.wins / decided * 100) : 0;
  const bars = prog.hist.length ? prog.hist.map(v => '<i title="' + v + '" style="height:' + Math.max(4, v / Math.max(1, ...prog.hist) * 100) + '%"></i>').join('') : '';
  const part = v => decided ? (v / decided * 100) + '%' : '0';
  $('statBody').innerHTML =
    '<div class="sec">Overview</div><div class="cards">' + card('Highest score', Math.max(best, st.bestScore)) + card('Games played', st.games) + card('Highest combo', 'x' + st.bestCombo) +
      card('Lines cleared', st.lines) + card('Blocks placed', st.blocks) + card('Longest survival', st.longest + ' moves') + '</div>' +
    '<div class="sec">Single player</div><div class="cards">' + card('Games', st.sGames) + card('Average score', st.sN ? Math.round(st.sScore / st.sN) : '-') + '</div>' +
    (bars ? '<div class="chart" aria-label="Scores of your last games">' + bars + '</div><p class="note">Last ' + prog.hist.length + ' games, oldest to newest</p>' : '<p class="note">Finish a game to see your score trend.</p>') +
    '<div class="sec">Multiplayer</div><div class="cards">' + card('Played', st.mGames) + card('Games won', st.wins) + card('Games lost', st.losses) + card('Win rate', rate + '%') +
      card('Best score', st.mBest) + card('Biggest win', st.mMargin ? '+' + st.mMargin : '-') + '</div>' +
    '<div class="split" role="img" aria-label="Won, drawn and lost"><i style="width:' + part(st.wins) + '"></i><i style="width:' + part(st.draws) + '"></i><i style="width:' + part(st.losses) + '"></i></div>' +
    '<p class="note">' + st.draws + ' drawn, ' + st.disc + ' ended by a disconnect (not counted as won or lost).</p>' +
    '<div class="sec">Power-ups used</div><div class="cards">' + card('Bomb clear', st.pw.bomb) + card('Undo', st.pw.undo) + card('Shuffle', st.pw.shuffle) + card('Rescue', st.pw.rescue) + '</div>' +
    '<div class="sec">What\'s new</div>' + changelogHtml(1);
}
$('mStatBtn').onclick = () => { renderStats(); openModal('stats'); };
let statArmed = false, statTimer;
$('statReset').onclick = () => {
  const label = $('statReset').querySelector('span');
  if (!statArmed) { statArmed = true; label.textContent = 'Confirm'; statTimer = setTimeout(() => { statArmed = false; label.textContent = 'Reset'; }, 2500); return; }
  clearTimeout(statTimer); statArmed = false; label.textContent = 'Reset';
  prog.stats = defaultProgress().stats; prog.hist = []; best = 0; Store.touch(true); updateHud(); renderStats(); toast('Statistics reset');
};

/* ---------- settings dialog ---------- */
function syncSettingsUi() {
  document.querySelectorAll('.switch').forEach(sw => sw.setAttribute('aria-checked', String(!!settings[sw.dataset.k])));
  const setRange = (el, v) => { el.value = Math.round(v * 100); el.style.setProperty('--p', Math.round(v * 100) + '%'); };
  setRange($('vol'), settings.volume); setRange($('sfxVol'), settings.sfxVol);
  $('volOut').textContent = Math.round(settings.volume * 100) + '%'; $('sfxOut').textContent = Math.round(settings.sfxVol * 100) + '%';
  $('rowVol').classList.toggle('off', !settings.music); $('rowSfx').classList.toggle('off', !settings.sfx);
  const silent = !settings.music && !settings.sfx;
  $('muteAll').textContent = silent ? 'Unmute' : 'Mute'; $('muteNote').textContent = silent ? 'Music and sound effects are off' : 'Turns off music and sound effects together';
  $('setName').value = settings.name || ''; renderTurnStatus();
  $('diffSel').value = settings.diff;
  $('diffNote').textContent = settings.diff === 'auto' ? 'Starts at Beginner and adapts to how you play. Currently ' + diffName().replace(' (auto)', '') : 'Fixed band; the dealer still adapts a little inside it';
  $('themes').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === settings.theme)));
  $('fxSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.fx === settings.fx)));
  $('fxNote').textContent = ['Fewer particles. Lightest on battery and older phones.', 'The standard amount of sparks and bursts.', 'More particles on every placement and clear.'][settings.fx];
  const sk = SKINS.find(k => k.id === skin); $('skinNote').textContent = (sk ? sk.name : 'Classic') + ' - ' + SKINS.filter(k => prog.unlocked[k.id]).length + ' of ' + SKINS.length + ' unlocked';
  const os = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  $('calmNote').textContent = os ? 'Your device already asks for reduced motion, so it is on regardless of this switch' : 'Fewer animations and particle effects';
  if (!canVibrate) { $('vibNote').textContent = 'Not supported on this device or browser'; document.querySelector('[data-k=vibration]').disabled = true; }
}
let savedTimer = 0;
/** Small confirmation in the settings header after every change. */
function flashSaved() { const e = $('setSaved'); e.classList.add('on'); clearTimeout(savedTimer); savedTimer = setTimeout(() => e.classList.remove('on'), 1300); }
document.querySelectorAll('.switch').forEach(sw => sw.addEventListener('click', () => {
  const k = sw.dataset.k; settings[k] = !settings[k]; saveSettings(); flashSaved();
  if (k === 'shake' && settings.shake) { const r = sw.closest('.row'); r.classList.remove('shaking'); void r.offsetWidth; r.classList.add('shaking'); }
  if (k === 'music') { initAudio(); if (settings.music) { if (state === 'play') startMusic(); } else stopMusic(); }
  if (k === 'sfx') { initAudio(); if (settings.sfx) setTimeout(sfx.pick, 50); }
  if (k === 'vibration' && settings.vibration) vibrate(40);
  if (k === 'calm') applyLook();
  if (k === 'music' || k === 'sfx') applyVolume();
  syncSettingsUi();
}));
$('vol').addEventListener('input', e => { settings.volume = e.target.value / 100; applyVolume(); saveSettings(); flashSaved(); syncSettingsUi(); });
$('sfxVol').addEventListener('input', e => { settings.sfxVol = e.target.value / 100; applyVolume(); saveSettings(); flashSaved(); syncSettingsUi(); });
$('sfxVol').addEventListener('change', () => { initAudio(); if (settings.sfx) sfx.pick(); });           // let go of the slider: hear the new level
$('fxSeg').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; settings.fx = +b.dataset.fx; saveSettings(); flashSaved(); syncSettingsUi();
});
$('muteAll').addEventListener('click', () => {
  const on = !settings.music && !settings.sfx; settings.music = settings.sfx = on; saveSettings(); flashSaved(); initAudio();
  if (on) { if (state === 'play') startMusic(); } else stopMusic();
  syncSettingsUi();
});
$('setSkinBtn').addEventListener('click', () => { closeModal('settings'); renderSkins(); openModal('skins'); });
Object.keys(THEMES).forEach(t => {
  const b = document.createElement('button'); b.dataset.t = t; b.style.background = THEMES[t][0]; b.setAttribute('aria-label', t + ' theme');
  b.onclick = () => { settings.theme = t; applyLook(); syncSettingsUi(); saveSettings(); flashSaved(); }; $('themes').appendChild(b);
});
$('diffSel').addEventListener('change', e => { settings.diff = PROFILES.some(q => q.id === e.target.value) ? e.target.value : 'auto'; saveSettings(); flashSaved(); syncSettingsUi(); toast('Difficulty: ' + diffName()); });
$('score').parentNode.addEventListener('click', () => { if (lastMove && state === 'play') { const short = l => l.replace('Piece placed', 'Blocks').replace(/ \(.*\)/, ''); toast(lastMove.parts.map(q => short(q.label) + ' +' + q.v).join('  ') + '  = ' + lastMove.total); } });
$('turnCheck').addEventListener('click', async () => {
  const b = $('turnCheck'); b.disabled = true; turnTest = 'Requesting credentials...'; renderTurnStatus();
  const relays = await getTurnServers('user');
  if (!relays.length) { turnTest = ''; renderTurnStatus(); b.disabled = false; return; }
  turnTest = 'Credentials received. Asking the relay for an address...'; renderTurnStatus();
  const r = await testRelay(relays);
  turnTest = r.ok ? 'Relay works: it allocated an address in ' + Math.round(r.ms) + ' ms' : 'Credentials were issued but the relay gave no address (' + r.why + '). A brand-new Metered credential can take up to 2 minutes to activate; try again shortly.';
  renderTurnStatus(); b.disabled = false; setTimeout(() => { turnTest = ''; renderTurnStatus(); }, 25000);
});
$('setName').addEventListener('input', e => { settings.name = e.target.value.slice(0, 14); $('vsName').value = settings.name; Store.touch(); });
/** Theme colour and motion preference. */
/* ---------- animated logo: four pentominoes slide and drop together, the board clears, repeat ---------- */
const PUZZLE = [   // [colour, entry direction, cells as [col, row] on a 5 x 4 board]; order = order of arrival
  ['#5b8def',  'L', [[0, 2], [0, 3], [1, 3], [2, 2], [2, 3]]],
  ['#e8604c', 'R', [[3, 3], [4, 0], [4, 1], [4, 2], [4, 3]]],
  ['#f2b441', 'T', [[0, 0], [0, 1], [1, 1], [1, 2], [2, 1]]],
  ['#3fb59a',  'T', [[1, 0], [2, 0], [3, 0], [3, 1], [3, 2]]]
];
function buildLogo() {
  const host = $('puzzle'), step = 24;
  PUZZLE.forEach(([col, , cells]) => {
    const piece = document.createElement('div'); piece.className = 'pz-piece';
    cells.forEach(([x, y]) => {
      const c = document.createElement('i'); c.className = 'pz-cell'; c.dataset.row = y;
      c.dataset.block = col; c.dataset.size = 24; c.style.cssText = 'left:' + x * step + 'px;top:' + y * step + 'px'; piece.appendChild(c);
    });
    host.appendChild(piece);
  });
}
function buildDrift() {
  const box = $('drift'), cols = ['#e8604c', '#f2b441', '#3fb59a', '#5b8def', '#e87fa8'];
  for (let i = 0; i < 8; i++) {
    const e = document.createElement('i'), z = 24 + (i * 7) % 26;
    e.dataset.block = cols[i % cols.length]; e.dataset.size = z;
    e.style.cssText = 'left:' + ((i * 37 + 8) % 92) + '%;width:' + z + 'px;height:' + z + 'px;animation-duration:' + (20 + (i * 5) % 14) + 's;animation-delay:-' + (i * 3.1).toFixed(1) + 's';
    box.appendChild(e);
  }
}
function startLogo() {
  const host = $('puzzle'); if (!host || !host.firstChild || !host.firstChild.animate) return;
  host.querySelectorAll('.pz-piece, .pz-cell').forEach(el => el.getAnimations().forEach(a => a.cancel()));
  if (calm()) return;                                       // reduce motion: the finished logo, standing still
  const T = 7000, f = t => Math.min(1, t / T), from = { L: 'translateX(-130px)', R: 'translateX(130px)', T: 'translateY(-120px)' };
  host.querySelectorAll('.pz-piece').forEach((piece, i) => {
    const dir = PUZZLE[i][1], a = 500 + i * 900, land = a + (dir === 'T' ? 420 : 380), rebound = dir === 'T' ? 'translateY(-4px)' : dir === 'L' ? 'translateX(-3px)' : 'translateX(3px)', off = 5000 + 700;
    piece.animate([
      { offset: 0, transform: from[dir], easing: 'linear' },
      { offset: f(a), transform: from[dir], easing: dir === 'T' ? 'cubic-bezier(.5,0,.9,.6)' : 'cubic-bezier(.2,.8,.3,1)' },
      { offset: f(land), transform: 'none', easing: 'ease-out' },
      { offset: f(land + 90), transform: rebound, easing: 'ease-in' },
      { offset: f(land + 180), transform: 'none' },
      { offset: f(off), transform: 'none', easing: 'linear' },
      { offset: f(off + 100), transform: from[dir] },
      { offset: 1, transform: from[dir] }
    ], { duration: T, iterations: Infinity });
  });
  host.querySelectorAll('.pz-cell').forEach(c => {
    const t0 = 4800 + (3 - +c.dataset.row) * 160;           // the finished board clears bottom row first
    c.animate([
      { offset: 0, transform: 'scale(1)', opacity: 1, filter: 'none', easing: 'linear' },
      { offset: f(t0), transform: 'scale(1)', opacity: 1, filter: 'none', easing: 'ease-out' },
      { offset: f(t0 + 120), transform: 'scale(1.1)', opacity: 1, filter: 'brightness(1.9)', easing: 'ease-in' },
      { offset: f(t0 + 340), transform: 'scale(0)', opacity: 0, filter: 'brightness(1.9)' },
      { offset: 1, transform: 'scale(0)', opacity: 0, filter: 'brightness(1.9)' }
    ], { duration: T, iterations: Infinity });
  });
}
function applyLook() {
  const [a, ink] = THEMES[settings.theme] || THEMES.amber, root = document.documentElement.style;
  root.setProperty('--accent', a); root.setProperty('--accent-ink', ink); document.body.classList.toggle('calm', !!settings.calm); startLogo();
}
/** Pushes a loaded or restored save into the running game and refreshes every screen that shows it. */
function applySave(sv) {
  Object.assign(settings, sv.settings);
  prog.stats = sv.stats; prog.hist = sv.hist; prog.xp = sv.xp; prog.unlocked = sv.unlocked; prog.chal = sv.chal; prog.cbest = sv.cbest; prog.skin = sv.skin; prog.skill = sv.skill || { r: 0.06 };
  best = sv.best; skin = sv.skin;
  applyLook(); applyVolume(); syncSettingsUi(); if (tray) { layout(); updateHud(); }
  if (!$('menu').hidden) showMenu();
}
Store.onForeign = sv => { applySave(sv); toast('Progress merged from another tab'); };

/* ---------- save data panel ---------- */
const SAVE_MSG = { loading: 'Loading saved progress...', saved: 'All progress is saved', saving: 'Saving...',
  fallback: 'IndexedDB is not available here. Progress is kept in browser storage only.', error: 'Could not write to IndexedDB. A copy is kept in browser storage and saving will retry.',
  readonly: 'This save is from a newer version of the game. Saving is paused to protect it.', recovered: 'Your progress was recovered from the backup copy.' };
function savedAgo(t) {
  const m = Math.floor((Date.now() - t) / 60000);
  return m < 1 ? 'Saved just now' : m < 60 ? 'Saved ' + m + ' min ago' : m < 1440 ? 'Saved ' + Math.floor(m / 60) + ' h ago' : 'Saved earlier';
}
function renderSave() {
  $('svStatus').textContent = SAVE_MSG[Store.status] || ''; $('svDot').dataset.s = Store.status;
  $('svLast').textContent = Store.last ? savedAgo(Store.last) : 'Nothing saved yet';
  const base = (Store.db ? 'IndexedDB' : 'Browser storage (fallback)') + (Store.persisted === true ? ', protected from cleanup' : Store.persisted === false ? ', may be cleared if the device runs low on space' : '');
  $('svStore').textContent = base;
  if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(e => { if (e && e.usage != null) $('svStore').textContent = base + '. Using ' + Math.max(1, Math.round(e.usage / 1024)) + ' KB'; }).catch(() => {});
}
Store.onChange = () => { if ($('settings').classList.contains('open')) renderSave(); };
$('svNow').onclick = () => { Store.touch(true); toast('Saved'); };
$('svExport').onclick = () => {
  Store.flush();
  const a = document.createElement('a'), snap2 = snapshot();
  a.href = URL.createObjectURL(new Blob([JSON.stringify(snap2, null, 1)], { type: 'application/json' }));
  a.download = 'pentris-blast-save-' + new Date().toISOString().slice(0, 10) + '.json';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Backup file created');
};
$('svImport').onclick = () => $('svFile').click();
$('svFile').onchange = e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  if (f.size > 262144) { toast('That file is too large'); return; }
  f.text().then(t => {
    let sv = null; try { sv = migrate(JSON.parse(t)); } catch (err) { /* not JSON */ }
    if (!sv) toast('Not a valid Pentris Blast backup');
    else if (sv.future) toast('That backup is from a newer game version');
    else confirmBox('Restore this backup?', 'It replaces your current progress: level ' + levelInfo(sv.xp).lv + ', best score ' + sv.best + ', ' + Object.keys(sv.chal).length + ' challenges done. Export first if you want to keep what you have now.', 'Restore',
      () => { Store.epoch++; Store.bkAt = 0; applySave(sv); Store.touch(true); toast('Backup restored'); });
  }).catch(() => toast('Could not read that file'));
};
/** Modal confirmation for destructive actions. */
function confirmBox(title, text, okLabel, onOk) {
  $('cfT').textContent = title; $('cfD').textContent = text; $('cfYes').textContent = okLabel;
  $('cfYes').onclick = () => { closeModal('confirm'); onOk(); }; $('cfNo').onclick = () => closeModal('confirm'); openModal('confirm');
}
$('resetBtn').onclick = () => confirmBox('Reset all progress?', 'This deletes your level, statistics, skins, challenge progress and settings on this device. Export a backup first if you might want them back.', 'Reset everything', () => {
  Store.epoch++; Store.bkAt = 0;
  Object.assign(settings, DEFAULT_SETTINGS); Object.assign(prog, defaultProgress()); best = 0; skin = 'classic';
  applySave({ settings: Object.assign({}, DEFAULT_SETTINGS), stats: prog.stats, hist: prog.hist, xp: 0, unlocked: prog.unlocked, chal: prog.chal, cbest: prog.cbest, skin: 'classic', best: 0 });
  Store.touch(true); toast('All progress reset');
});

/* ---------- about dialog ---------- */
const ABOUT = Object.freeze({ developer: 'Pentris Blast', since: 2026 });     // edit the developer / studio name here
function renderAbout() {
  $('aVersion').textContent = 'v' + APP.version; $('aBuild').textContent = 'Build ' + APP.build;
  $('aSkins').textContent = SKINS.length + ' skins to unlock, many with their own particle effects and sounds. Rarer skins are harder to earn.';
  $('aDev').textContent = ABOUT.developer;
  const yr = Math.max(ABOUT.since, +String(APP.build).slice(0, 4) || ABOUT.since);
  $('aCopy').textContent = '© ' + (yr > ABOUT.since ? ABOUT.since + '-' + yr : ABOUT.since) + ' ' + ABOUT.developer + '. All rights reserved. Pentris Blast and its original artwork, sounds and code are owned by their creator.';
  $('aDisplay').textContent = innerWidth + ' x ' + innerHeight + ' @' + (window.devicePixelRatio || 1).toFixed(1) + 'x';
  $('aHaptics').textContent = canVibrate ? 'Supported' : 'Not supported';
  document.querySelectorAll('#about .blk').forEach((el, i) => el.style.setProperty('--i', i));
  refreshBlockArt();
}

/* ==========================================================================
   Boot
   ========================================================================== */
newBoard();
tray = dealSet(false, 0); nextSet = dealSet(true, 1); renderPw();

/* ==========================================================================
   PB.dev - developer console commands (testing only, not part of the game UI).
   Open the browser console and type PB.dev.help().
   Every command goes through the game's own state (prog, CHALLENGES, SKINS, Store), so nothing is duplicated.
   SECURITY: this is a convenience for the developer, NOT protection. Anyone can open their own console and change
   their own device's save; the game cannot stop that. It only touches this device's save and never sends anything to
   a server or an opponent. Server-side data (anything privileged) must be validated on the server, never trusted
   from the client. Commands refuse to run while a versus match is in progress.
   ========================================================================== */
const PBdev = (() => {
  const say = (ok, msg, extra) => { (ok ? console.log : console.error)('[PB.dev] ' + (ok ? 'OK: ' : 'ERROR: ') + msg); return Object.assign({ ok, message: msg }, extra || {}); };
  const busy = () => mp.match && !mp.ended ? say(false, 'Disabled during a versus match. Finish or leave the match first.') : null;
  const chal = id => CH[id], skinOf = id => SKINS.find(k => k.id === id);
  const badAch = id => say(false, 'Unknown achievement "' + id + '". Valid ids: ' + CHALLENGES.map(c => c.id).join(', ') + '. See PB.dev.listAchievements().');
  const badSkin = id => say(false, 'Unknown skin "' + id + '". Valid ids: ' + SKINS.map(k => k.id).join(', ') + '. See PB.dev.listSkins().');
  const refresh = () => { try { renderGoal(); renderSkins(); renderChallenges(); renderStats(); } catch (e) { /* views not ready */ } };
  /** Un-doing something needs a new save epoch, otherwise the "unlocks are unioned" merge would bring it back from another tab or backup. */
  const commit = (revoke) => { if (revoke) { Store.epoch++; Store.bkAt = 0; } Store.touch(true); refresh(); };
  const equipSafe = () => { if (!prog.unlocked[skin]) setSkin('classic'); };
  const wrap = fn => (...a) => busy() || fn(...a);
  const api = {
    help() {
      console.log('PB.dev commands\n' + [
        'unlockAchievement("d2")     complete one achievement and grant its reward skin',
        'unlockAllAchievements()     complete every achievement (quietly)',
        'resetAchievement("d2")      mark one achievement incomplete and take back its reward skin (pass {keepSkin:true} to keep the skin)',
        'listAchievements()          table of achievements and progress',
        'unlockSkin("sorcerer")      unlock one skin (does not touch achievements)',
        'unlockAllSkins()            unlock every skin',
        'lockSkin("sorcerer")        lock one skin (also resets the achievement that rewards it; falls back to Classic if equipped)',
        'listSkins()                 table of skins',
        'getGameState()              copy of the current game state',
        'getPlayerStats()            copy of the saved statistics and progress counts'].join('\n'));
      return say(true, 'help shown');
    },
    listAchievements() {
      const rows = CHALLENGES.map(c => ({ id: c.id, tier: TIERS[c.tier], title: c.title, goal: c.goal, done: !!prog.chal[c.id], best: (prog.cbest[c.id] || 0) + '/' + c.need, reward: c.reward || '' }));
      console.table(rows); return rows;
    },
    listSkins() {
      const rows = SKINS.map(k => ({ id: k.id, name: k.name, rarity: RARITIES[skinRarity(k)], unlocked: !!prog.unlocked[k.id], equipped: skin === k.id, source: k.chal ? 'achievement ' + k.chal : 'stat' }));
      console.table(rows); return rows;
    },
    getGameState() {
      const st = { screen: state, score, combo, skin, versus: !!mp.match, moves: G.moves, game: JSON.parse(JSON.stringify(G)), board: grid ? grid.map(r => r.map(v => v ? String.fromCharCode(48 + (typeof v === 'number' ? v : 0)) : '.').join('')) : null, tray: tray ? tray.map(t => t ? { cells: t.cells.length, bomb: !!t.bomb } : null) : null };
      console.log('[PB.dev] game state', st); return st;
    },
    getPlayerStats() {
      const st = { stats: JSON.parse(JSON.stringify(prog.stats)), xp: prog.xp, bestScore: best, skinsUnlocked: Object.keys(prog.unlocked).filter(k => prog.unlocked[k]).length + '/' + SKINS.length,
        achievementsDone: CHALLENGES.filter(c => prog.chal[c.id]).length + '/' + CHALLENGES.length, equipped: skin };
      console.log('[PB.dev] player stats', st); return st;
    },
    unlockAchievement: wrap(id => {
      const c = chal(id); if (!c) return badAch(id);
      if (prog.chal[id]) return say(true, 'Achievement "' + id + '" (' + c.title + ') was already complete.', { already: true });
      prog.cbest[id] = c.need; completeChallenge(c); commit(false);     // the game's own completion path: records it, unlocks the reward, shows the reward banner
      return say(true, 'Achievement "' + id + '" (' + c.title + ') completed' + (c.reward ? '; skin "' + c.reward + '" unlocked.' : '.'), { reward: c.reward || null });
    }),
    unlockAllAchievements: wrap(() => {
      let n = 0; CHALLENGES.forEach(c => { if (prog.chal[c.id]) return; prog.chal[c.id] = true; prog.cbest[c.id] = c.need; if (c.reward) prog.unlocked[c.reward] = true; n++; });
      commit(false); return say(true, n + ' achievement(s) completed, ' + (CHALLENGES.length - n) + ' already were.', { changed: n });
    }),
    resetAchievement: wrap((id, opt) => {
      const c = chal(id); if (!c) return badAch(id);
      if (!prog.chal[id] && !prog.cbest[id]) return say(true, 'Achievement "' + id + '" was already reset.', { already: true });
      delete prog.chal[id]; delete prog.cbest[id];
      let lost = null; if (c.reward && !(opt && opt.keepSkin) && prog.unlocked[c.reward]) { delete prog.unlocked[c.reward]; lost = c.reward; equipSafe(); }
      commit(true);
      return say(true, 'Achievement "' + id + '" reset' + (lost ? '; reward skin "' + lost + '" locked again.' : '.') + ' It can be earned again in play.', { skinLocked: lost });
    }),
    unlockSkin: wrap(id => {
      const k = skinOf(id); if (!k) return badSkin(id);
      if (prog.unlocked[id]) return say(true, 'Skin "' + id + '" (' + k.name + ') was already unlocked.', { already: true });
      prog.unlocked[id] = true; commit(false);
      return say(true, 'Skin "' + id + '" (' + k.name + ') unlocked' + (k.chal ? '. Its achievement "' + k.chal + '" was left as it was.' : '.'));
    }),
    unlockAllSkins: wrap(() => {
      let n = 0; SKINS.forEach(k => { if (!prog.unlocked[k.id]) { prog.unlocked[k.id] = true; n++; } });
      commit(false); return say(true, n + ' skin(s) unlocked, ' + (SKINS.length - n) + ' already were.', { changed: n });
    }),
    lockSkin: wrap(id => {
      const k = skinOf(id); if (!k) return badSkin(id);
      if (id === 'classic') return say(false, 'The default skin "classic" cannot be locked.');
      if (!prog.unlocked[id]) return say(true, 'Skin "' + id + '" was already locked.', { already: true });
      delete prog.unlocked[id];
      if (k.chal && prog.chal[k.chal]) { delete prog.chal[k.chal]; delete prog.cbest[k.chal]; }   // otherwise the game would hand the skin straight back for the completed achievement
      equipSafe(); commit(true);
      const stat = !k.chal && k.get() >= k.need;
      return say(true, 'Skin "' + id + '" locked' + (k.chal ? '; its achievement "' + k.chal + '" was reset too.' : '.') + (stat ? ' Note: your stats already meet its requirement, so the game will unlock it again after the next game.' : ''));
    })
  };
  return Object.freeze(api);
})();
Object.defineProperty(window, 'PB', { value: Object.freeze({ dev: PBdev }), configurable: false, writable: false });
$('mFoot').textContent = 'v' + APP.version; $('setVer').textContent = 'Pentris Blast v' + APP.version; $('changeBox').innerHTML = changelogHtml(3);
grantEarned(true); buildLogo(); buildDrift(); applyLook(); layout(); updateHud(); syncSettingsUi(); showMenu();
requestAnimationFrame(frame);
warmTurnCredentials();
/* Load: Play stays disabled until the save is read, so a fresh default can never be written over real progress. */
$('playBtn').disabled = true;
(async () => {
  const initP = Store.init().catch(() => null);
  const loaded = await Promise.race([initP, new Promise(r => setTimeout(() => r(undefined), 2500))]);
  Store.ready = true;
  if (loaded) {                                     // normal path: newest valid save wins
    if (loaded.save) { applySave(loaded.save); Store.adopt(loaded.save, true); if (loaded.save.session) restoreSession(loaded.save.session); }
    if (Store.needsWrite) { Store.dirty = true; Store.flush(); }
  } else if (loaded === undefined) {                // slow storage: play from the mirror; commit() merges with whatever IndexedDB holds
    Store.adopt(boot0.rev ? boot0 : null, false);
    initP.then(r => { if (r) { Store.known = r.main ? Math.max(0, r.main.rev - 1) : 0; if (Store.canWrite) { Store.dirty = true; Store.flush(); } } });
  } else { Store.status = 'error'; }                 // init failed outright: keep playing, mirror only, never write defaults
  $('playBtn').disabled = false; Store.onChange();
})();
addEventListener('pagehide', e => { Store.flush(); if (!e.persisted && mp.match && chOpen()) sendRaw({ t: 'bye' }); });
document.addEventListener('visibilitychange', () => { if (document.hidden) Store.flush(); });

})();