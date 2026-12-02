# Pentris Blast: Piece Prediction & AI Design Document
## Game State: ee6a243 (clean, functional)
### This document describes piece prediction/AI concepts without modifying running code

---

# Table of Contents
1. [Piece Prediction Concepts](#1-piece-prediction-concepts)
2. [Algorithm Designs](#2-algorithm-designs)
3. [Implementation Notes](#3-implementation-notes)
4. [Design Document Location](#4-design-document-location)

---

# 1. Piece Prediction Concepts

## 1.1 Why Piece Prediction Matters
Piece prediction informs players about upcoming pieces, allowing better planning and strategic depth. In Tetris-like games, "the bag" or "next piece" displays are standard features.

**PentrisBlast Specifics:**
- 8×8 board (not 10×20 like Tetris)
- Pieces up to 5 squares (vs. Tetris' 4-square pieces)
- No piece rotation system (pieces placed as-show)
- Fairy-like pieces with special blocks (bomb, lightning, cross, X, mega)

## 2. Algorithm Designs

### 2.1 Next-Piece Display (Simplest)
**Concept:** Display the next 3-5 pieces in a separate area.

**Design:**
- Add a `nextPieces` array to game state
- Pieces dealt by the fair dealer are drawn from this array
- Display area already exists in `src/js/27-screens.js` (`#nextbar`)
- **No code changes needed** - just repurpose existing next-bar area

**Algorithm:**
```
nextPieces = []
for i from 1 to 5:
  nextPieces.push(dealNextPiece())
```
*Uses existing dealer, no solvability issues*

### 2.2 Simple Piece Prediction (Medium)
**Concept:** Show most likely next pieces based on current state.

**Algorithm Concept:**
- Track piece frequency in recent games
- Weight prediction toward pieces not dealt recently
- Simple LFU (Least Frequently Used) cache

**PentrisBlast Adaptation:**
- Track `prog.stats.piecesDealt` counter
- Maintain rolling window of last 20 piece types
- Predict toward under-dealt piece types
- **Safety:** Must not affect actual piece dealing - only UI display

### 2.3 AI Opponent Prediction (Advanced)
**Concept:** AI that predicts player behavior and adapts piece dealing.

**Not Recommended for PentrisBlast Because:**
- Would require modifying the fair dealer algorithm
- Could break solvability guarantees
- Would affect multiplayer fairness (both players get same pieces)
- Violates project rules about not changing core algorithms

### 2.4 Adaptive Difficulty via Piece Weighting (Experimental)
**Concept:** Subtly weight piece deals based on player skill level.

**Current System:** `DEAL_ATTEMPTS: 8` attempts per deal, `SOLVER_BUDGET: 6000`

**Proposed Adjustment:**
- Add `pieceWeightMultiplier` based on player level
- Levels 1-10: 1.0x (no change)
- Levels 11-20: 0.95x (slightly more favorable pieces)
- Levels 21-30: 0.90x
- This is already partially implemented via `PROGRESSIVE_DIFFICULTY`

**Safety:** Uses existing progressive difficulty framework, no new algorithm risks.

---

# 3. Implementation Notes

## 3.1 Architecture Constraints

The game is a single IIFE with 475 top-level names. Any new code must:
- Not disrupt existing global initialization order
- Use existing `window.` or `PROPERTIES.` patterns
- Not add new global variables without namespace protection
- Follow `src/js/` part ordering (01-32)

**Safe Entry Points:**
- `src/js/27-screens.js` - UI updates (next piece display)
- `src/js/01-config.js` - Configuration constants
- `src/js/22-layout.js` - Layout and dealer logic (carefully)

**Unsafe Entry Points:**
- `src/js/22-layout.js` - Fair dealer (breaks solvability)
- `src/js/19-game-flow.js` - Piece placement logic
- `src/js/06-challenges.js` - Challenge system

### 3.2 Design-Only Approach (Recommended)

Since implementing piece prediction requires touching core game systems, the safest approach is:

**Design Documentation Only:**
- Document the concepts
- Provide algorithm outlines
- Note implementation considerations
- No code changes to running game

This follows the project rule: **"If something is not built, say 'not built'"**

### 3.3 Implementation Phasing (If OK'd)

If explicit OK is given for algorithm changes:

**Phase 1 (Safe):** Next-piece display using existing dealer
**Phase 2 (Conditional):** Piece frequency tracking (UI only)
**Phase 3 (Conditional):** Piece weighting adjustments
**Phase 4 (Conditional):** AI opponent adaptation

Each phase requires:
- `git status` verification
- `node build.js` rebuild + `npm run check` pass
- Playwright test confirmation
- My OK before proceeding

---

# 4. Design Document Location

**File:** `PIECE-PREDICTION-DESIGN.md`  
**Repository:** `https://github.com/Bright-max-bot/pentris-blast-v24`  
**Commit:** Will be added after OK  
**Current Status:** Design document created, not implemented in code  

---

## Design Document Notes

*All concepts documented here are for future implementation.*  
*Current PentrisBlast gameplay is fully functional without these changes.*  
*Any algorithm modifications require explicit OK and pass of `npm run check` + `npm run test:unit`.*

*This document is for design purposes only. The game remains playable without these changes.*

