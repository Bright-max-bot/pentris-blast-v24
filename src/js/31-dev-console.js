//# 31-dev-console.js - PB.dev developer console (testing only)
/* ==========================================================================
   PB.dev - developer console commands (testing only, not part of the game UI).
   Open the browser console and type PB.dev.help().
   Every command goes through the game's own state (prog, CHALLENGES, SKINS, Store), so nothing is duplicated.
   SECURITY: this is a convenience for the developer, NOT protection. Anyone can open their own console and change
   their own device's save; the game cannot stop that. It only touches this device's save and never sends anything to
   a server or an opponent. Server-side data (anything privileged) must be validated on the server, never trusted
   from the client. Commands refuse to run while a versus match is in progress.
   ========================================================================== */
const PBdev = (() => {
  const say = (ok, msg, extra) => { (ok ? console.log : console.error)('[PB.dev] ' + (ok ? 'OK: ' : 'ERROR: ') + msg); return Object.assign({ ok, message: msg }, extra || {}); };
  const busy = () => mp.match && !mp.ended ? say(false, 'Disabled during a versus match. Finish or leave the match first.') : null;
  const chal = id => CH[id], skinOf = id => SKINS.find(k => k.id === id);
  const badAch = id => say(false, 'Unknown achievement "' + id + '". Valid ids: ' + CHALLENGES.map(c => c.id).join(', ') + '. See PB.dev.listAchievements().');
  const badSkin = id => say(false, 'Unknown skin "' + id + '". Valid ids: ' + SKINS.map(k => k.id).join(', ') + '. See PB.dev.listSkins().');
  const refresh = () => { try { renderGoal(); renderSkins(); renderChallenges(); renderStats(); } catch (e) { /* views not ready */ } };
  /** Un-doing something needs a new save epoch, otherwise the "unlocks are unioned" merge would bring it back from another tab or backup. */
  const commit = (revoke) => { if (revoke) { Store.epoch++; Store.bkAt = 0; } Store.touch(true); refresh(); };
  const equipSafe = () => { if (!prog.unlocked[skin]) setSkin('classic'); };
  const wrap = fn => (...a) => busy() || fn(...a);
  const api = {
    help() {
      console.log('PB.dev commands\n' + [
        'unlockAchievement("d2")     complete one achievement and grant its reward skin',
        'unlockAllAchievements()     complete every achievement (quietly)',
        'resetAchievement("d2")      mark one achievement incomplete and take back its reward skin (pass {keepSkin:true} to keep the skin)',
        'listAchievements()          table of achievements and progress',
        'unlockSkin("sorcerer")      unlock one skin (does not touch achievements)',
        'unlockAllSkins()            unlock every skin',
        'lockSkin("sorcerer")        lock one skin (also resets the achievement that rewards it; falls back to Classic if equipped)',
        'listSkins()                 table of skins',
        'getGameState()              copy of the current game state',
        'getPlayerStats()            copy of the saved statistics and progress counts'].join('\n'));
      return say(true, 'help shown');
    },
    listAchievements() {
      const rows = CHALLENGES.map(c => ({ id: c.id, tier: TIERS[c.tier], title: c.title, goal: c.goal, done: !!prog.chal[c.id], best: (prog.cbest[c.id] || 0) + '/' + c.need, reward: c.reward || '' }));
      console.table(rows); return rows;
    },
    listSkins() {
      const rows = SKINS.map(k => ({ id: k.id, name: k.name, rarity: RARITIES[skinRarity(k)], unlocked: !!prog.unlocked[k.id], equipped: skin === k.id, source: k.chal ? 'achievement ' + k.chal : 'stat' }));
      console.table(rows); return rows;
    },
    getGameState() {
      const st = { screen: state, score, combo, skin, versus: !!mp.match, moves: G.moves, game: JSON.parse(JSON.stringify(G)), board: grid ? grid.map(r => r.map(v => v ? String.fromCharCode(48 + (typeof v === 'number' ? v : 0)) : '.').join('')) : null, tray: tray ? tray.map(t => t ? { cells: t.cells.length, bomb: !!t.bomb } : null) : null };
      console.log('[PB.dev] game state', st); return st;
    },
    getPlayerStats() {
      const st = { stats: JSON.parse(JSON.stringify(prog.stats)), xp: prog.xp, bestScore: best, skinsUnlocked: Object.keys(prog.unlocked).filter(k => prog.unlocked[k]).length + '/' + SKINS.length,
        achievementsDone: CHALLENGES.filter(c => prog.chal[c.id]).length + '/' + CHALLENGES.length, equipped: skin };
      console.log('[PB.dev] player stats', st); return st;
    },
    unlockAchievement: wrap(id => {
      const c = chal(id); if (!c) return badAch(id);
      if (prog.chal[id]) return say(true, 'Achievement "' + id + '" (' + c.title + ') was already complete.', { already: true });
      prog.cbest[id] = c.need; completeChallenge(c); commit(false);     // the game's own completion path: records it, unlocks the reward, shows the reward banner
      return say(true, 'Achievement "' + id + '" (' + c.title + ') completed' + (c.reward ? '; skin "' + c.reward + '" unlocked.' : '.'), { reward: c.reward || null });
    }),
    unlockAllAchievements: wrap(() => {
      let n = 0; CHALLENGES.forEach(c => { if (prog.chal[c.id]) return; prog.chal[c.id] = true; prog.cbest[c.id] = c.need; if (c.reward) prog.unlocked[c.reward] = true; n++; });
      commit(false); return say(true, n + ' achievement(s) completed, ' + (CHALLENGES.length - n) + ' already were.', { changed: n });
    }),
    resetAchievement: wrap((id, opt) => {
      const c = chal(id); if (!c) return badAch(id);
      if (!prog.chal[id] && !prog.cbest[id]) return say(true, 'Achievement "' + id + '" was already reset.', { already: true });
      delete prog.chal[id]; delete prog.cbest[id];
      let lost = null; if (c.reward && !(opt && opt.keepSkin) && prog.unlocked[c.reward]) { delete prog.unlocked[c.reward]; lost = c.reward; equipSafe(); }
      commit(true);
      return say(true, 'Achievement "' + id + '" reset' + (lost ? '; reward skin "' + lost + '" locked again.' : '.') + ' It can be earned again in play.', { skinLocked: lost });
    }),
    unlockSkin: wrap(id => {
      const k = skinOf(id); if (!k) return badSkin(id);
      if (prog.unlocked[id]) return say(true, 'Skin "' + id + '" (' + k.name + ') was already unlocked.', { already: true });
      prog.unlocked[id] = true; commit(false);
      return say(true, 'Skin "' + id + '" (' + k.name + ') unlocked' + (k.chal ? '. Its achievement "' + k.chal + '" was left as it was.' : '.'));
    }),
    unlockAllSkins: wrap(() => {
      let n = 0; SKINS.forEach(k => { if (!prog.unlocked[k.id]) { prog.unlocked[k.id] = true; n++; } });
      commit(false); return say(true, n + ' skin(s) unlocked, ' + (SKINS.length - n) + ' already were.', { changed: n });
    }),
    lockSkin: wrap(id => {
      const k = skinOf(id); if (!k) return badSkin(id);
      if (id === 'classic') return say(false, 'The default skin "classic" cannot be locked.');
      if (!prog.unlocked[id]) return say(true, 'Skin "' + id + '" was already locked.', { already: true });
      delete prog.unlocked[id];
      if (k.chal && prog.chal[k.chal]) { delete prog.chal[k.chal]; delete prog.cbest[k.chal]; }   // otherwise the game would hand the skin straight back for the completed achievement
      equipSafe(); commit(true);
      const stat = !k.chal && k.get() >= k.need;
      return say(true, 'Skin "' + id + '" locked' + (k.chal ? '; its achievement "' + k.chal + '" was reset too.' : '.') + (stat ? ' Note: your stats already meet its requirement, so the game will unlock it again after the next game.' : ''));
    })
  };
  return Object.freeze(api);
})();
Object.defineProperty(window, 'PB', { value: Object.freeze({ dev: PBdev }), configurable: false, writable: false });
