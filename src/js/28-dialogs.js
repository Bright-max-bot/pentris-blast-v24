//# 28-dialogs.js - Skins, challenges, statistics and settings dialogs
/* ---------- skins dialog ---------- */
function setSkin(id) { skin = id; prog.skin = id; Store.touch(true); layout(); applyBoardBg(); applyAccent(); setGlow(streakTier(combo)); }
/** Unlock requirement of a skin: either a stat target or a challenge reward. */
function skinReq(sk) {
  if (sk.chal) { const c = CH[sk.chal]; return { task: TIERS[c.tier] + ' challenge: ' + c.goal, cur: chalProgress(c), need: c.need }; }
  return { task: sk.task, cur: sk.get(), need: sk.need };
}
function renderSkins() {
  const list = $('skinList'); list.innerHTML = '';
  const order = SKINS.map((sk, i) => ({ sk, i, r: skinRarity(sk) })).sort((a, b) => a.r - b.r || a.i - b.i);
  let lastR = -1;
  order.forEach(({ sk, r }) => {
    if (r !== lastR) {
      lastR = r; const set = order.filter(o => o.r === r), got = set.filter(o => prog.unlocked[o.sk.id]).length;
      const h = document.createElement('div'); h.className = 'skin-head'; h.dataset.rar = r; h.innerHTML = '<span>' + RARITIES[r] + '</span><em>' + got + '/' + set.length + '</em>'; list.appendChild(h);
    }
    const open = !!prog.unlocked[sk.id], rq = skinReq(sk), cur = rq.cur, pct = Math.min(1, cur / rq.need);
    const row = document.createElement('div'); row.className = 'skin' + (open ? '' : ' locked') + (skin === sk.id ? ' on' : ''); row.dataset.rar = r;
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; row.appendChild(cv);
    const info = document.createElement('div'); info.className = 'info';
    const nm = document.createElement('b'); nm.textContent = sk.name; info.appendChild(nm);
    const sub = document.createElement('small'); sub.textContent = open ? (SKIN_FX[sk.id] ? 'Unlocked. Own effects' : 'Unlocked') : rq.task; info.appendChild(sub);
    if (!open) {
      const bar = document.createElement('div'); bar.className = 'bar';
      const fill = document.createElement('i'); fill.style.width = (pct * 100) + '%'; bar.appendChild(fill); info.appendChild(bar);
      const prog2 = document.createElement('small'); prog2.textContent = Math.min(cur, rq.need) + ' / ' + rq.need; info.appendChild(prog2);
    }
    const pb = document.createElement('button'); pb.className = 'pv-btn'; pb.innerHTML = '<svg class="ico"><use href="#i-play"/></svg>Preview'; pb.setAttribute('aria-label', 'Preview ' + sk.name); pb.onclick = () => openPreview(sk.id); info.appendChild(pb);
    row.appendChild(info);
    const b = document.createElement('button'); b.className = 'btn sm';
    const icon = (name) => '<svg class="ico"><use href="#i-' + name + '"/></svg>';
    if (!open) { b.disabled = true; b.innerHTML = icon('lock') + '<span>Locked</span>'; }
    else if (skin === sk.id) { b.disabled = true; b.innerHTML = icon('check') + '<span>Equipped</span>'; }
    else { b.className = 'btn sm primary'; b.textContent = 'Equip'; b.onclick = () => { setSkin(sk.id); renderSkins(); }; }
    row.appendChild(b); list.appendChild(row);
    const g = cv.getContext('2d'), S = 56;
    ['#e8604c', '#5b8def', '#f2b441', '#3fb59a'].forEach((col, i) => {
      g.save(); g.translate(8 + (i % 2) * S, 8 + (i >> 1) * S); paintSkin(sk.id, g, S, col); g.restore();
    });
  });
}

/* ---------- challenges dialog ---------- */
function renderChallenges() {
  const list = $('chalList'); list.innerHTML = '';
  const done = CHALLENGES.filter(c => prog.chal[c.id]).length;
  $('chalSum').textContent = done + ' of ' + CHALLENGES.length + ' completed. Goals are tracked within a single game and each reward is paid once.';
  TIERS.forEach((name, t) => {
    const set = CHALLENGES.filter(c => c.tier === t), n = set.filter(c => prog.chal[c.id]).length;
    const head = document.createElement('div'); head.className = 'ch-tier'; head.dataset.tier = t;
    head.appendChild(document.createTextNode(name)); const em = document.createElement('em'); em.textContent = n + '/' + set.length; head.appendChild(em);
    list.appendChild(head);
    set.forEach(c => {
      const ok = !!prog.chal[c.id], cur = chalProgress(c);
      const row = document.createElement('div'); row.className = 'ch' + (ok ? ' done' : ''); row.dataset.tier = t;
      row.innerHTML = '<div class="mark"><svg class="ico"><use href="#i-check"/></svg></div><div class="info"></div><div class="num"></div>';
      const info = row.querySelector('.info');
      info.appendChild(document.createTextNode(c.title));
      const g = document.createElement('small'); g.textContent = c.goal; info.appendChild(g);
      const r = document.createElement('small'); r.className = 'rw';
      r.textContent = 'Reward: ' + (c.reward ? SKINS.find(k => k.id === c.reward).name + ' skin (' + RARITIES[skinRarity(SKINS.find(k => k.id === c.reward))] + ')' : 'Completion badge'); info.appendChild(r);
      if (!ok) { const b = document.createElement('div'); b.className = 'bar'; const f = document.createElement('i'); f.style.width = (cur / c.need * 100) + '%'; b.appendChild(f); info.appendChild(b); }
      row.querySelector('.num').textContent = ok ? 'Done' : cur + ' / ' + c.need;
      if (c.reward) {
        const pv = document.createElement('canvas'); pv.className = 'rwcv'; pv.width = pv.height = 72; if (!ok) pv.classList.add('dim'); row.insertBefore(pv, row.querySelector('.num'));
        const pg = pv.getContext('2d'); ['#e8604c', '#5b8def', '#f2b441', '#3fb59a'].forEach((col, i) => { pg.save(); pg.translate(4 + (i % 2) * 32, 4 + (i >> 1) * 32); paintSkin(c.reward, pg, 32, col); pg.restore(); });
      }
      list.appendChild(row);
    });
  });
}
$('goalCard').onclick = () => $('mChalBtn').click();
$('mChalBtn').onclick = () => { renderChallenges(); openModal('chal'); };

/* ---------- statistics dialog ---------- */
function renderStats() {
  const st = prog.stats, card = (k, v) => '<div class="card"><span class="eyebrow">' + k + '</span><b>' + v + '</b></div>';
  const decided = st.wins + st.losses + st.draws, rate = decided ? Math.round(st.wins / decided * 100) : 0;
  const bars = prog.hist.length ? prog.hist.map(v => '<i title="' + v + '" style="height:' + Math.max(4, v / Math.max(1, ...prog.hist) * 100) + '%"></i>').join('') : '';
  const part = v => decided ? (v / decided * 100) + '%' : '0';
  const R = prog.rec, f = v => Number(v).toLocaleString('en-US'), mmss = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  const rc = (ico, k, v) => '<div class="rec"><svg class="ico"><use href="#' + ico + '"/></svg><span>' + k + '</span><b>' + v + '</b></div>';
  const hist = R.hist.length ? '<table class="rec-hist"><tbody>' + R.hist.map(h => '<tr><td>' + new Date(h.t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + '</td><td>' + f(h.s) + '</td></tr>').join('') + '</tbody></table>' : '<p class="note">No record-breaking runs saved yet.</p>';
  const records = '<div class="sec">Personal records (solo)</div><div class="rec-hero"><span class="eyebrow">High score</span><b>' + f(Math.max(best, R.score)) + '</b></div><div class="rec-grid">' +
      rc('i-flame', 'Best combo', R.combo ? 'x' + R.combo : '-') + rc('i-lines', 'Most lines', R.lines || '-') + rc('i-bomb', 'Most bombs', R.bombs || '-') + rc('i-bolt', 'Most lightning', R.lights || '-') + rc('i-clock', 'Longest run', R.time ? mmss(R.time) : '-') + '</div>' +
      '<div class="sec">High score history</div>' + hist + '<p class="note">Only your solo runs. Bombs and lightning are special blocks set off in one run.</p>';
  $('statBody').innerHTML = records +
    '<div class="sec">Overview</div><div class="cards">' + card('Highest score', Math.max(best, st.bestScore)) + card('Games played', st.games) + card('Highest combo', 'x' + st.bestCombo) +
      card('Lines cleared', st.lines) + card('Blocks placed', st.blocks) + card('Longest survival', st.longest + ' moves') + '</div>' +
    '<div class="sec">Single player</div><div class="cards">' + card('Games', st.sGames) + card('Average score', st.sN ? Math.round(st.sScore / st.sN) : '-') + '</div>' +
    (bars ? '<div class="chart" aria-label="Scores of your last games">' + bars + '</div><p class="note">Last ' + prog.hist.length + ' games, oldest to newest</p>' : '<p class="note">Finish a game to see your score trend.</p>') +
    '<div class="sec">Multiplayer</div><div class="cards">' + card('Played', st.mGames) + card('Games won', st.wins) + card('Games lost', st.losses) + card('Win rate', rate + '%') +
      card('Best score', st.mBest) + card('Biggest win', st.mMargin ? '+' + st.mMargin : '-') + '</div>' +
    '<div class="split" role="img" aria-label="Won, drawn and lost"><i style="width:' + part(st.wins) + '"></i><i style="width:' + part(st.draws) + '"></i><i style="width:' + part(st.losses) + '"></i></div>' +
    '<p class="note">' + st.draws + ' drawn, ' + st.disc + ' ended by a disconnect (not counted as won or lost).</p>' +
    '<div class="sec">Power-ups used</div><div class="cards">' + card('Bomb clear', st.pw.bomb) + card('Undo', st.pw.undo) + card('Shuffle', st.pw.shuffle) + card('Rescue', st.pw.rescue) + '</div>' +
    '<div class="sec">What\'s new</div>' + changelogHtml(1);
}
$('mStatBtn').onclick = () => { renderStats(); openModal('stats'); };
let statArmed = false, statTimer;
$('statReset').onclick = () => {
  const label = $('statReset').querySelector('span');
  if (!statArmed) { statArmed = true; label.textContent = 'Confirm'; statTimer = setTimeout(() => { statArmed = false; label.textContent = 'Reset'; }, 2500); return; }
  clearTimeout(statTimer); statArmed = false; label.textContent = 'Reset';
  prog.stats = defaultProgress().stats; prog.hist = []; prog.rec = defaultRec(); best = 0; Store.touch(true); updateHud(); renderStats(); toast('Statistics reset');
};

/* ---------- settings dialog ---------- */
function syncSettingsUi() {
  applyBoardBg(); applyAppearance();
  document.querySelectorAll('.switch').forEach(sw => sw.setAttribute('aria-checked', String(!!settings[sw.dataset.k])));
  const setRange = (el, v) => { el.value = Math.round(v * 100); el.style.setProperty('--p', Math.round(v * 100) + '%'); };
  setRange($('vol'), settings.volume); setRange($('sfxVol'), settings.sfxVol);
  $('volOut').textContent = Math.round(settings.volume * 100) + '%'; $('sfxOut').textContent = Math.round(settings.sfxVol * 100) + '%';
  $('rowVol').classList.toggle('off', !settings.music); $('rowSfx').classList.toggle('off', !settings.sfx);
  const silent = !settings.music && !settings.sfx;
  $('muteAll').textContent = silent ? 'Unmute' : 'Mute'; $('muteNote').textContent = silent ? 'Music and sound effects are off' : 'Turns off music and sound effects together';
  $('setName').value = settings.name || ''; renderTurnStatus();
  $('diffSel').value = settings.diff;
  $('diffNote').textContent = settings.diff === 'auto' ? 'Starts at Beginner and adapts to how you play. Currently ' + diffName().replace(' (auto)', '') : 'Fixed band; the dealer still adapts a little inside it';
  $('themes').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === settings.theme)));
  $('fxSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.fx === settings.fx)));
  $('fxNote').textContent = ['Fewer particles. Lightest on battery and older phones.', 'The standard amount of sparks and bursts.', 'More particles on every placement and clear.'][settings.fx];
  const sk = SKINS.find(k => k.id === skin); $('skinNote').textContent = (sk ? sk.name : 'Classic') + ' - ' + SKINS.filter(k => prog.unlocked[k.id]).length + ' of ' + SKINS.length + ' unlocked';
  const os = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  $('calmNote').textContent = os ? 'Your device already asks for reduced motion, so it is on regardless of this switch' : 'Fewer animations and particle effects';
  if (!canVibrate) { $('vibNote').textContent = 'Not supported on this device or browser'; document.querySelector('[data-k=vibration]').disabled = true; }
}
let savedTimer = 0;
/** Small confirmation in the settings header after every change. */
function flashSaved() { const e = $('setSaved'); e.classList.add('on'); clearTimeout(savedTimer); savedTimer = setTimeout(() => e.classList.remove('on'), 1300); }
document.querySelectorAll('.switch').forEach(sw => sw.addEventListener('click', () => {
  const k = sw.dataset.k; settings[k] = !settings[k]; applyBoardBg(); saveSettings(); flashSaved();
  if (k === 'shake' && settings.shake) { const r = sw.closest('.row'); r.classList.remove('shaking'); void r.offsetWidth; r.classList.add('shaking'); }
  if (k === 'music') { initAudio(); if (settings.music) { if (state === 'play') startMusic(); } else stopMusic(); }
  if (k === 'sfx') { initAudio(); if (settings.sfx) setTimeout(sfx.pick, 50); }
  if (k === 'vibration' && settings.vibration) vibrate(40);
  if (k === 'calm') applyLook();
  if (k === 'music' || k === 'sfx') applyVolume();
  syncSettingsUi();
}));
$('vol').addEventListener('input', e => { settings.volume = e.target.value / 100; applyVolume(); saveSettings(); flashSaved(); syncSettingsUi(); });
$('sfxVol').addEventListener('input', e => { settings.sfxVol = e.target.value / 100; applyVolume(); saveSettings(); flashSaved(); syncSettingsUi(); });
$('sfxVol').addEventListener('change', () => { initAudio(); if (settings.sfx) sfx.pick(); });           // let go of the slider: hear the new level
$('fxSeg').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; settings.fx = +b.dataset.fx; saveSettings(); flashSaved(); syncSettingsUi();
});
$('muteAll').addEventListener('click', () => {
  const on = !settings.music && !settings.sfx; settings.music = settings.sfx = on; saveSettings(); flashSaved(); initAudio();
  if (on) { if (state === 'play') startMusic(); } else stopMusic();
  syncSettingsUi();
});
$('setSkinBtn').addEventListener('click', () => { closeModal('settings'); renderSkins(); openModal('skins'); });
Object.keys(THEMES).forEach(t => {
  const b = document.createElement('button'); b.dataset.t = t; b.style.background = THEMES[t][0]; b.setAttribute('aria-label', t + ' theme');
  b.onclick = () => { settings.theme = t; applyLook(); syncSettingsUi(); saveSettings(); flashSaved(); }; $('themes').appendChild(b);
});
{ const b = document.createElement('button'); b.dataset.t = 'skin'; b.style.background = 'conic-gradient(#ff5a47, #ffb62e, #3fd6a6, #45b7ff, #8a7cff, #ff5a47)'; b.setAttribute('aria-label', 'Match my skin');
  b.onclick = () => { settings.theme = 'skin'; applyLook(); syncSettingsUi(); saveSettings(); flashSaved(); toast('Accent follows your skin'); }; $('themes').appendChild(b); }
$('diffSel').addEventListener('change', e => { settings.diff = PROFILES.some(q => q.id === e.target.value) ? e.target.value : 'auto'; saveSettings(); flashSaved(); syncSettingsUi(); toast('Difficulty: ' + diffName()); });
$('score').parentNode.addEventListener('click', () => { if (lastMove && state === 'play') { const short = l => l.replace('Piece placed', 'Blocks').replace(/ \(.*\)/, ''); toast(lastMove.parts.map(q => short(q.label) + ' +' + q.v).join('  ') + '  = ' + lastMove.total); } });
$('turnCheck').addEventListener('click', async () => {
  const b = $('turnCheck'); b.disabled = true; turnTest = 'Requesting credentials...'; renderTurnStatus();
  const relays = await getTurnServers('user');
  if (!relays.length) { turnTest = ''; renderTurnStatus(); b.disabled = false; return; }
  turnTest = 'Credentials received. Asking the relay for an address...'; renderTurnStatus();
  const r = await testRelay(relays);
  turnTest = r.ok ? 'Relay works: it allocated an address in ' + Math.round(r.ms) + ' ms' : 'Credentials were issued but the relay gave no address (' + r.why + '). A brand-new Metered credential can take up to 2 minutes to activate; try again shortly.';
  renderTurnStatus(); b.disabled = false; setTimeout(() => { turnTest = ''; renderTurnStatus(); }, 25000);
});
$('setName').addEventListener('input', e => { settings.name = e.target.value.slice(0, 14); $('vsName').value = settings.name; Store.touch(); });
/** Theme colour and motion preference. */
