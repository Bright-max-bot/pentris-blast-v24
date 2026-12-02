//# 06-challenges.js - Per-game challenges and tiers
/* ==========================================================================
   Challenges: per-game objectives in five tiers. Each pays out once.
   ========================================================================== */
const TIERS = ['Easy', 'Normal', 'Hard', 'Very hard', 'Extremely hard', 'Mythic'];
const newG = () => ({ moves: 0, lines: 0, bombs: 0, crowded: 0, line5: 0, sq3: 0, early: 0, multi: 0, nums: 0, sweeps: 0, shield: 0, missed: 0, saves: 0, kinds: 0, specials: 0, nb: 0, nl: 0, ms: 0, revived: false });
const kindCount = () => { let n = 0; for (let k = 1; k <= 5; k++) if ((G.kinds | 0) & (1 << k)) n++; return n; };
let G = newG();   // live statistics of the current game

// Daily/weekly challenge rotation
const CHALLENGE_ROTATION = {
  // Rotate challenges daily based on day-of-year; each day gets a random subset
  // of the "featured" challenges (one from each tier). The rotation resets at midnight local time.
  featured: [],               // filled at runtime; one challenge per tier
  lastReset: 0,               // timestamp of last reset (ms)
  dayOfYear: () => {
    const now = new Date();
    const jan1 = new Date(now.getFullYear(), 0, 0);
    return Math.floor((now - jan1) / 86400000);
  },
  // Get the featured challenge for a given tier (0-5). Returns null if not yet set.
  getFeatured: (tier) => {
    if (CHALLENGE_ROTATION.featured.length === 0) CHALLENGE_ROTATION.refreshFeatured();
    return CHALLENGE_ROTATION.featured[tier] || null;
  },
  // Refresh the featured challenges (call at startup or after daily reset)
  refreshFeatured: () => {
    const now = Date.now();
    // Only reset once per day
    if (now - CHALLENGE_ROTATION.lastReset < 24 * 60 * 60 * 1000 && CHALLENGE_ROTATION.featured.length > 0) return;
    CHALLENGE_ROTATION.lastReset = now;

    // Select one featured challenge per tier from the pool
    const featured = [];
    // Tier 0 (Easy): pick from e1-e6
    const tier0 = CHALLENGES.filter(c => c.tier === 0);
    featured.push(tier0[Math.floor(Math.random() * tier0.length)]);
    // Tier 1 (Normal): pick from n1-n6
    const tier1 = CHALLENGES.filter(c => c.tier === 1);
    featured.push(tier1[Math.floor(Math.random() * tier1.length)]);
    // Tier 2 (Hard): pick from h1-h8
    const tier2 = CHALLENGES.filter(c => c.tier === 2);
    featured.push(tier2[Math.floor(Math.random() * tier2.length)]);
    // Tier 3 (Very hard): pick from v1-v7
    const tier3 = CHALLENGES.filter(c => c.tier === 3);
    featured.push(tier3[Math.floor(Math.random() * tier3.length)]);
    // Tier 4 (Extremely hard): pick from x1-x12
    const tier4 = CHALLENGES.filter(c => c.tier === 4);
    featured.push(tier4[Math.floor(Math.random() * tier4.length)]);
    // Tier 5 (Mythic): pick from m1-m5
    const tier5 = CHALLENGES.filter(c => c.tier === 5);
    featured.push(tier5[Math.floor(Math.random() * tier5.length)]);

    CHALLENGE_ROTATION.featured = featured;
  },
  // Reset the rotation (force daily reset)
  forceReset: () => {
    CHALLENGE_ROTATION.lastReset = 0;
    CHALLENGE_ROTATION.refreshFeatured();
  }
};

// Progressive difficulty scaling based on player level
const PROGRESSIVE_DIFFICULTY = {
  // Multipliers applied to challenge needs based on player level
  levelMultipliers: [
    { minLevel: 1,  maxLevel: 10,  multiplier: 1.0 },   // Levels 1-10: no scaling
    { minLevel: 11, maxLevel: 20,  multiplier: 0.95 },  // Levels 11-20: 5% easier
    { minLevel: 21, maxLevel: 30,  multiplier: 0.90 },  // Levels 21-30: 10% easier
    { minLevel: 31, maxLevel: 50,  multiplier: 0.85 },  // Levels 31-50: 15% easier
    { minLevel: 51, maxLevel: 100, multiplier: 0.80 },  // Levels 51-100: 20% easier
    { minLevel: 101, multiplier: 0.75 }               // Level 101+: 25% easier
  ],
  // Get the multiplier for a given player level
  getMultiplier: (level) => {
    for (const range of PROGRESSIVE_DIFFICULTY.levelMultipliers) {
      if (level >= range.minLevel && level < range.maxLevel) return range.multiplier;
    }
    return PROGRESSIVE_DIFFICULTY.levelMultipliers[PROGRESSIVE_DIFFICULTY.levelMultipliers.length - 1].multiplier;
  },
  // Apply progressive scaling to a challenge need
  scaleNeed: (need, level) => need * PROGRESSIVE_DIFFICULTY.getMultiplier(level)
};

// Enhanced challenge progress tracking with filtering
const CHALLENGE_FILTERS = {
  // Filter challenges by tier
  byTier: (tier) => CHALLENGES.filter(c => c.tier === tier),
  // Filter challenges by status (available vs completed)
  byStatus: (prog) => CHALLENGES.filter(c => !prog.chal[c.id]),
  // Filter challenges by type (score-based, line-based, combo-based, etc.)
  byType: (type) => {
    const typeMap = {
      score: ['n1', 'n3', 'n6', 'h1', 'h7', 'h5', 'v3', 'v5', 'v6', 'x5', 'd1'],
      lines: ['e1', 'n2', 'e5', 'n4', 'h4', 'x4', 'e3', 'v2'],
      combo: ['h2', 'v1', 'v5', 'x2', 'x7', 'x9', 'e7', 'h8', 'x10', 's1'],
      special: ['e8', 'n8', 'h9', 'v7', 'x11', 'x12'],
      bombs: ['e2', 'n5', 'h5', 'd2', 'x5'],
      shields: ['n7', 'h10', 'x10', 'm3'],
      moves: ['e2', 'm5', 's2']
    };
    const ids = typeMap[type] || [];
    return CHALLENGES.filter(c => ids.includes(c.id));
  }
};

// Enhanced checkChallenges with progressive difficulty and rotation
function checkChallenges() {
  // Check rotation-based featured challenges first
  const featured = CHALLENGE_ROTATION.getFeatured();
  if (featured) {
    featured.forEach(c => {
      if (prog.chal[c.id]) return;
      const baseNeed = c.need;
      const level = prog.xp >= 100 ? Math.round(prog.xp / 100) : 1;
      const scaledNeed = PROGRESSIVE_DIFFICULTY.scaleNeed(baseNeed, level);
      const v = Math.min(scaledNeed, c.val() || 0);
      if (v > (prog.cbest[c.id] || 0)) prog.cbest[c.id] = v;
      if (v >= scaledNeed) completeChallenge(c);
    });
  }

  // Then check all challenges with progressive scaling
  CHALLENGES.forEach(c => {
    if (prog.chal[c.id]) return;

    // Apply progressive difficulty scaling based on player level
    const level = prog.xp >= 100 ? Math.round(prog.xp / 100) : 1;
    const scaledNeed = PROGRESSIVE_DIFFICULTY.scaleNeed(c.need, level);

    const v = Math.min(scaledNeed, c.val() || 0);
    if (v > (prog.cbest[c.id] || 0)) prog.cbest[c.id] = v;
    if (v >= scaledNeed) completeChallenge(c);
  });
}

