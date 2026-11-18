//# 02-utils.js - Small helpers: $, clamp, easing, hashing, safe localStorage wrapper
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

