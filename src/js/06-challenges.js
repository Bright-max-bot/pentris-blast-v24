//# 06-challenges.js - Per-game challenges and tiers
/* ==========================================================================
   Challenges: per-game objectives in five tiers. Each pays out once.
   ========================================================================== */
const TIERS = ['Easy', 'Normal', 'Hard', 'Very hard', 'Extremely hard', 'Mythic'];
const newG = () => ({ moves: 0, lines: 0, bombs: 0, crowded: 0, line5: 0, sq3: 0, early: 0, multi: 0, nums: 0, sweeps: 0, shield: 0, missed: 0, saves: 0, kinds: 0, specials: 0, nb: 0, nl: 0, ms: 0, revived: false });
const kindCount = () => { let n = 0; for (let k = 1; k <= 5; k++) if ((G.kinds | 0) & (1 << k)) n++; return n; };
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
  { id: 'e8', tier: 0, title: 'Boom', goal: 'Set off any special block (bomb or lightning)', need: 1, val: () => G.specials | 0 },
  { id: 'n8', tier: 1, title: 'Variety pack', goal: 'Set off 3 different kinds of special block in one game', need: 3, val: kindCount },
  { id: 'h9', tier: 2, title: 'Mega boom', goal: 'Set off a Mega Bomb (5 x 5 blast)', need: 1, val: () => ((G.kinds | 0) >> 5) & 1 },
  { id: 'v7', tier: 3, title: 'Storm chaser', goal: 'Wipe the board with a Lightning Block', need: 1, val: () => ((G.kinds | 0) >> 2) & 1 },
  { id: 'x11', tier: 4, title: 'Collector', goal: 'Set off all 5 kinds of special block in one game', need: 5, val: kindCount },
  { id: 'x12', tier: 4, title: 'Three-peat', goal: 'Set off 3 special blocks in one game', need: 3, val: () => G.specials | 0 },
  { id: 'e7', tier: 0, title: 'Getting hot', goal: 'Reach a x3 streak', need: 3, val: () => gameBestCombo },
  { id: 'n7', tier: 1, title: 'Shield up', goal: 'Save a streak with your shield', need: 1, val: () => G.saves },
  { id: 'h8', tier: 2, title: 'Blazing', goal: 'Reach a x6 streak', need: 6, val: () => gameBestCombo },
  { id: 'x10', tier: 4, title: 'Shield master', goal: 'Save streaks twice in one game', need: 2, val: () => G.saves },
  { id: 'm1', tier: 5, title: 'Twenty thousand', goal: 'Score 160000 points in one game', need: 160000, val: () => score, reward: 'phoenix' },
  { id: 'm2', tier: 5, title: 'Eternal streak', goal: 'Reach a x20 streak', need: 20, val: () => gameBestCombo, reward: 'nebula' },
  { id: 'm3', tier: 5, title: 'Shield bearer', goal: 'Save streaks 4 times in one game', need: 4, val: () => G.saves, reward: 'eclipse' },
  { id: 'm4', tier: 5, title: 'Perfect run', goal: 'Empty the whole board 5 times in one game', need: 5, val: () => G.sweeps, reward: 'singularity' },
  { id: 'm5', tier: 5, title: 'Marathon', goal: 'Place 300 blocks in one game', need: 300, val: () => G.moves, reward: 'zenith' },
  { id: 'k1', tier: 4, title: 'Legendary meme', goal: 'Reach a x10 streak', need: 10, val: () => gameBestCombo, reward: 'megacat' },
  { id: 'bm1', tier: 5, title: 'Blood oath', goal: 'Reach a x25 streak in one game', need: 25, val: () => gameBestCombo, reward: 'bloodmoon' },
  { id: 'sd1', tier: 5, title: 'Eternal noon', goal: 'Play 45 minutes of active time in one game', need: 45, val: () => Math.floor((G.ms | 0) / 60000), reward: 'solardial' },
  { id: 'd1', tier: 5, title: 'Sunrise', goal: 'Score 48000 points in one game', need: 48000, val: () => score, reward: 'regent' },
  { id: 'd2', tier: 5, title: 'Hourglass', goal: 'Empty the whole board 3 times without a bomb', need: 3, val: () => G.bombs ? 0 : G.sweeps, reward: 'sorcerer' },
  { id: 'ev1', tier: 4, title: 'Sandfall', goal: 'Play during the SANDFALL event', need: 1, val: () => (eventActive() ? 1 : 0), reward: 'dunewraith' },
  { id: 's1', tier: 4, title: 'Eye of the storm', goal: 'Reach a x15 streak', need: 15, val: () => gameBestCombo, reward: 'stormcaller' },
  { id: 's2', tier: 4, title: 'Still waters', goal: 'Place 150 blocks in one game without a bomb', need: 150, val: () => G.bombs ? 0 : G.moves, reward: 'koi' },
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

