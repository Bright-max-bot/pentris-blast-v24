//# 04-storage.js - Save data: IndexedDB with a localStorage mirror (Store), migrations, session capture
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
/** Validates and upgrades any saved shape (legacy v1 keys included) into the current schema; null if unusable. */
/** Personal records: numbers only, never negative, history capped at 10 and newest first. The score record is never lower than the saved best score. */
function sanitizeRec(r, best) {
  const o = r && typeof r === 'object' ? r : {}, out = defaultRec();
  ['score', 'combo', 'lines', 'bombs', 'lights', 'time'].forEach(k => { out[k] = nn(o[k]); });
  out.score = Math.max(out.score, nn(best));
  if (Array.isArray(o.hist)) out.hist = o.hist.filter(h => h && Number.isFinite(+h.t) && +h.t > 0 && Number.isFinite(+h.s) && +h.s > 0).map(h => ({ t: Math.floor(+h.t), s: Math.floor(+h.s), p: nn(h.p) })).sort((a, b) => b.t - a.t).slice(0, 10);
  return out;
}
function migrate(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const v = nn(raw.schema, 1), d = defaultProgress(), D = DEFAULT_SETTINGS;
  // a current-schema record must be structurally complete; otherwise it is treated as corrupt rather than as 'a new player'
  if (v >= 2 && v <= SCHEMA && !(raw.stats && typeof raw.stats === 'object' && raw.unlocked && typeof raw.unlocked === 'object' && raw.settings && typeof raw.settings === 'object' && Number.isFinite(+raw.rev))) return null;
  const st = raw.stats && typeof raw.stats === 'object' ? raw.stats : {}, se = raw.settings && typeof raw.settings === 'object' ? raw.settings : {}, pf = raw.profile || {};
  const out = { schema: SCHEMA, future: v > SCHEMA, rev: nn(raw.rev), epoch: nn(raw.epoch), updated: nn(raw.updated), device: String(raw.device || '').slice(0, 24), stats: {} };
  Object.keys(d.stats).forEach(k => { if (k !== 'pw') out.stats[k] = nn(st[k], d.stats[k]); });
  if (st.sGames === undefined) out.stats.sGames = nn(st.games);          // saves from before v2.1: every past game was solo
  out.stats.pw = {}; Object.keys(d.stats.pw).forEach(k => { out.stats.pw[k] = nn(st.pw && st.pw[k]); });
  out.hist = Array.isArray(raw.hist) ? raw.hist.map(x => nn(x)).slice(-12) : [];
  out.xp = nn(raw.xp !== undefined ? raw.xp : pf.xp); out.best = nn(raw.best);
  out.unlocked = Object.assign({ classic: true }, flags(raw.unlocked)); out.chal = flags(raw.chal);
  out.cbest = {}; if (raw.cbest && typeof raw.cbest === 'object') Object.keys(raw.cbest).forEach(k => { if (ID_RE.test(k)) out.cbest[k] = nn(raw.cbest[k]); });
  const OLD_CATS = ['loaf', 'catbox', 'judgy', 'spooked', 'zoomies'];          // 2.9.0: the five cat skins became one Legend Cat; anyone who owned one keeps the new one
  if (OLD_CATS.some(id => out.unlocked[id])) out.unlocked.megacat = true;
  OLD_CATS.forEach(id => { delete out.unlocked[id]; });
  if (OLD_CATS.includes(raw.skin)) raw.skin = 'megacat';
  out.skin = typeof raw.skin === 'string' && out.unlocked[raw.skin] ? raw.skin : 'classic';
  const bool = (k) => (typeof se[k] === 'boolean' ? se[k] : D[k]);
  out.settings = { music: bool('music'), sfx: bool('sfx'), vibration: bool('vibration'), calm: bool('calm'),
    volume: Number.isFinite(+se.volume) && se.volume !== null ? Math.max(0, Math.min(1, +se.volume)) : D.volume,
    name: String(se.name || pf.name || '').slice(0, 14), theme: THEMES[se.theme] || se.theme === 'skin' ? se.theme : D.theme, appearance: ['dark', 'light', 'auto'].includes(se.appearance) ? se.appearance : 'dark',
    sfxVol: Number.isFinite(+se.sfxVol) && se.sfxVol !== null ? Math.max(0, Math.min(1, +se.sfxVol)) : D.sfxVol, shake: bool('shake'),
    board: ['auto', 'off', 'aurora', 'stars', 'embers', 'storm', 'waves'].includes(se.board) ? se.board : 'auto',
    fx: 2,                                           // the Effects setting is hidden: always High
    relay: true, detail: bool('detail'), diff: 'auto' };                                  // the Difficulty setting is hidden: always Auto (adaptive)
  // player rating for the adaptive dealer; older saves are estimated from their recent scores, a little on the gentle side
  if (raw.skill && Number.isFinite(+raw.skill.r)) out.skill = { r: Math.max(0, Math.min(1, +raw.skill.r)) };
  else { const h = out.hist, avg = h.length ? h.reduce((a, b) => a + b, 0) / h.length : 0; out.skill = { r: h.length >= 3 ? Math.max(0.06, Math.min(0.45, Math.sqrt(Math.max(0, avg - 250) / 3500) * 0.8)) : 0.06 }; }
  out.rec = sanitizeRec(raw.rec, out.best);
  out.session = validateSession(raw.session);
  return out;
}
/** Combines two saves of the same epoch without losing progress: counters take the larger value, unlocks are unioned. */
function mergeSaves(a, b) {
  const newer = a.updated > b.updated ? a : b, r = JSON.parse(JSON.stringify(newer));
  Object.keys(r.stats).forEach(k => { if (k !== 'pw') r.stats[k] = Math.max(a.stats[k], b.stats[k]); });
  Object.keys(r.stats.pw).forEach(k => { r.stats.pw[k] = Math.max(a.stats.pw[k], b.stats.pw[k]); });
  r.xp = Math.max(a.xp, b.xp); r.best = Math.max(a.best, b.best);
  { const A = sanitizeRec(a.rec, 0), B = sanitizeRec(b.rec, 0), seen = new Set(); r.rec = defaultRec(); ['score', 'combo', 'lines', 'bombs', 'lights', 'time'].forEach(k => { r.rec[k] = Math.max(A[k], B[k]); });
    r.rec.hist = A.hist.concat(B.hist).filter(h => { const k = h.t + ':' + h.s; if (seen.has(k)) return false; seen.add(k); return true; }).sort((x, y) => y.t - x.t).slice(0, 10); }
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
  stats: prog.stats, hist: prog.hist, rec: prog.rec, unlocked: prog.unlocked, chal: prog.chal, cbest: prog.cbest, skin: prog.skin, skill: prog.skill, session: captureSession() });

const boot0 = migrate(readMirror()) || migrate({});
const settings = Object.assign({}, boot0.settings);
const prog = { stats: boot0.stats, hist: boot0.hist, rec: boot0.rec, xp: boot0.xp, unlocked: boot0.unlocked, chal: boot0.chal, cbest: boot0.cbest, skin: boot0.skin, skill: boot0.skill };
const saveSettings = () => Store.touch(true);
const saveProgress = () => Store.touch();
let best = boot0.best;
let skin = effectiveSkin(boot0.skin);                 // the Sandfall event skin while it runs (saved choice is not changed)
Store.adopt(boot0.rev || boot0.updated ? boot0 : null, true);

