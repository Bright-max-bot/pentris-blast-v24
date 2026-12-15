//# 05-skins-tasks.js - Skin list, rarities and unlock tasks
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
  { id: 'megacat', name: 'Legend Cat', chal: 'k1' },
  { id: 'regent', name: 'Solar Oracle', chal: 'd1' },
  { id: 'sorcerer', name: 'Crimson Hourglass', chal: 'd2' },
  { id: 'stormcaller', name: 'Stormcaller', chal: 's1' },
  { id: 'koi', name: 'Shogun Koi', chal: 's2' },
  { id: 'dunewraith', name: 'Dune Wraith', chal: 'ev1' },
  { id: 'bloodmoon', name: 'Blood Moon', chal: 'bm1' },
  { id: 'solardial', name: 'Solar Dial', chal: 'sd1' }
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
  sorcerer: { c: ['#ff4d4d', '#ffd1a8', '#ffb13b', '#ffffff'], k: ['shard', 'streak', 'dot', 'ring'], g: 0.35, spd: 1.3, big: 1.3, inward: true, sig: 1, ch: ['⌛', '!', '•'], words: ['TIME BENT', 'SANDS FALL', 'ONE MORE TURN', 'ALL THE SAND'] },
  dunewraith: { c: ['#7dff3a', '#d8ff9a', '#2aa84a', '#e8d9a8'], k: ['dot', 'streak', 'shard', 'ring'], g: -0.12, spd: 1.35, big: 1.25, inward: false, ch: ['☢', '+', '•'], words: ['SANDFALL', 'RADIANT', 'SURVIVOR', 'GREEN GLOW'] },
  bloodmoon: { c: ['#ff3d3d', '#ffb3a0', '#7a0c14', '#ffd27a'], k: ['dot', 'shard', 'ring'], g: 0.15, spd: 1.2, big: 1.3, inward: false, ch: ['!', '•'], words: ['BLOOD MOON', 'CRIMSON TIDE', 'RISING'] },
  solardial: { c: ['#ffd54a', '#fff6c8', '#ffb13b', '#ffffff'], k: ['star', 'ring', 'streak', 'dot'], g: -0.05, spd: 1.4, big: 1.25, inward: false, ch: ['☀', '✦', '+'], words: ['NOON', 'HIGH SUN', 'ETERNAL', 'DAYLIGHT'] },
  regent: { c: ['#ffd54a', '#fff3c4', '#ff9a3c', '#ffffff'], k: ['streak', 'star', 'ring', 'shard'], g: -0.05, spd: 1.5, big: 1.35, inward: false, ch: ['☀', '✦', '+'], words: ['RADIANT', 'SUNRISE', 'GOLDEN HOUR', 'LET THERE BE LIGHT'] },
  stormcaller: { c: ['#7fd4ff', '#ffffff', '#b58cff', '#3a7bff'], k: ['bolt', 'streak', 'ring', 'bolt', 'shard'], g: 0.5, spd: 1.9, big: 1.4, ch: ['Z', '!', '+'], words: ['THUNDER', 'STORM SURGE', 'SKYFALL', 'CHARGED', 'TEMPEST'] },
  koi: { c: ['#ff7a3d', '#fff3e0', '#ffc24a', '#ff3d5a'], k: ['ring', 'dot', 'shard', 'ring'], g: -0.06, spd: 1.3, big: 1.35, ch: ['~', '*', 'o'], words: ['KOI NO BORI', 'TIDE', 'RIPPLE', 'SHOGUN', 'CALM WATERS'] },
  megacat: { c: ['#ffd54a', '#ff6fb5', '#5ee7ff', '#ffffff'], k: ['star', 'shades', 'crown', 'paw', 'glyph'], ch: ['$', 'OMG', 'GG', '!!'], g: 0.25, spd: 1.5, big: 1.5, meow: 'legend', words: ['DEAL WITH IT', 'LEGENDARY', 'NO CAP', 'EZ', 'MEOW-VELOUS', 'BIG PAWS ONLY'] }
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

