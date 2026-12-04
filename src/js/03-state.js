//# 03-state.js - Persistent state objects: settings, progress, best score
/* ==========================================================================
   Persistent state: settings, progress, best score
   ========================================================================== */
const DEFAULT_SETTINGS = Object.freeze({ music: true, volume: 0.5, sfx: true, vibration: true, name: '', calm: false, theme: 'amber', appearance: 'dark', relay: true, diff: 'auto', detail: true, sfxVol: 0.9, shake: true, fx: 2, board: 'auto' });
/** Difficulty profiles are bands of one continuous 0..1 level, so difficulty can only drift, never jump. */
const PROFILES = Object.freeze([
  { id: 'beginner',     name: 'Beginner',     lo: 0,   hi: 0.2 },
  { id: 'casual',       name: 'Casual',       lo: 0.2, hi: 0.4 },
  { id: 'intermediate', name: 'Intermediate', lo: 0.4, hi: 0.6 },
  { id: 'advanced',     name: 'Advanced',     lo: 0.6, hi: 0.8 },
  { id: 'expert',       name: 'Expert',       lo: 0.8, hi: 1 }
]);
const THEMES = { amber: ['#f2b441', '#1a1405'], teal: ['#3fb59a', '#04140f'], blue: ['#5b8def', '#050d1f'], coral: ['#e8604c', '#1f0905'] };
/** Solo personal records (2.9.1). Multiplayer never touches these. time is in seconds; hist = last 10 high-score records, newest first: { t: date (ms), s: score, p: previous record }. */
const defaultRec = () => ({ score: 0, combo: 0, lines: 0, bombs: 0, lights: 0, time: 0, hist: [] });
const defaultProgress = () => ({
  stats: { games: 0, lines: 0, bonus: 0, bombs: 0, bestCombo: 0, bestScore: 0, wins: 0, losses: 0, draws: 0, disc: 0, blocks: 0, longest: 0,
           sGames: 0, sScore: 0, sN: 0, mGames: 0, mBest: 0, mMargin: 0, pw: { bomb: 0, undo: 0, shuffle: 0, rescue: 0 } },
  hist: [], xp: 0, rec: defaultRec(),
  unlocked: { classic: true },
  chal: {}, cbest: {},
  skin: 'classic', skill: { r: 0.06 }
});
let challengeTo = 0;                                       // a friend's score to beat, from ?beat=N (not saved; 35-share.js sets it)
const shareUi = { busy: false };                             // one share or save at a time (35-share.js)
