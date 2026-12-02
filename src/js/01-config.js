//# 01-config.js - Configuration: APP identity and CFG constants

/* ==========================================================================
   Configuration
   ========================================================================== */
const APP = Object.freeze({ name: 'Pentris Blast', version: '2.9.5', build: '2026-11-16' });
const CFG = Object.freeze({
  GRID: 8,               // board is GRID x GRID
  DRAG_LIFT: 46,         // px the dragged block floats above the finger
  NUM_CHANCE: 0.5,       // chance that a block carries a number bonus
  BOMB_CHANCE: 0.05,     // chance per dealt set that one block is a bomb
  SOLVER_BUDGET: 6000,   // node budget for the exact solvability search
  DEAL_ATTEMPTS: 8,      // candidate sets scored per deal
  BEAM: 3,               // placements kept per piece when planning a set
  MAX_PARTICLES: 160
});
/** Adaptive effects budget. The frame loop watches how long frames take while effects are on; on a slow phone it steps down (level 1, 2),
    which shrinks the particle cap and the amount of particles each effect throws, and steps back up when the phone keeps up. Never saved, never
    changes gameplay. Starts one step lower on devices that report little memory or few cores. */
const PERF = { lvl: 0, cap: CFG.MAX_PARTICLES, ema: 16.7, slow: 0, fast: 0, hold: 0, caps: [CFG.MAX_PARTICLES, 100, 56], mul: [1, 0.65, 0.35] };
const KEYS = Object.freeze({ settings: 'pentrisBlastSettings', progress: 'pentrisBlastProgress', best: 'pentrisBlastBest' });
const N = CFG.GRID;
const FULL = (1 << N) - 1;

