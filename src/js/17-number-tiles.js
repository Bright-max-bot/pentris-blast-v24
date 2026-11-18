//# 17-number-tiles.js - Number-tile tick animation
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
