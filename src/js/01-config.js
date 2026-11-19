//# 01-config.js - Configuration: APP identity and CFG constants

/* ==========================================================================
   Configuration
   ========================================================================== */
const APP = Object.freeze({ name: 'Pentris Blast', version: '2.8.5', build: '2026-11-19' });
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
const KEYS = Object.freeze({ settings: 'pentrisBlastSettings', progress: 'pentrisBlastProgress', best: 'pentrisBlastBest' });
const N = CFG.GRID;
const FULL = (1 << N) - 1;

