//# 35-share.js - Share your score (link card + picture) and the challenge badge for friends
/* ==========================================================================
   Share. Solo game-over only. Share sends a LINK to /api/share?s=<score> (a page with preview tags, so messaging apps show the
   badge banner and score as a card). Save picture makes a PNG of the board with your score, rarity, skin and stats; it is built in
   the browser and nothing is sent or stored. A friend's link (/?beat=N) shows a "Beat N" badge on the menu and on your game over.
   ========================================================================== */
const SHARE_ORIGIN = 'https://pentris-blast-x.vercel.app';
const fmtN = v => Number(v).toLocaleString('en-US');
const RARITY_RGB = ['#9aa3b2', '#3aa6e8', '#a468f0', '#ffd54a', '#ff5fb0'];
/** The share link: whole score, plus your name when you have set one (letters, digits and spaces, 14 characters at most). */
function shareUrl() {
  const who = (settings.name || '').replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14);
  return SHARE_ORIGIN + '/api/share?s=' + Math.floor(score) + (who ? '&n=' + encodeURIComponent(who) : '');
}
function shareText() { return 'I scored ' + fmtN(score) + ' in Pentris Blast. Can you beat me?'; }
/** Draws the share picture (720 x 960): title, score, board in the skin's rarity colour, skin, stats and the link. */
function shareCanvas() {
  const W = 720, H = 960, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const sk = SKINS.find(k => k.id === skin) || SKINS[0], rar = skinRarity(sk), rc = RARITY_RGB[rar] || RARITY_RGB[0];
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#4b2bb8'); bg.addColorStop(0.55, '#2b2a8f'); bg.addColorStop(1, '#0f6c8c');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,.07)'; for (let i = 0; i < 60; i++) { g.beginPath(); g.arc((i * 137) % W, (i * 271) % H, 2 + (i % 3), 0, 6.3); g.fill(); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 italic 60px Inter, system-ui, sans-serif'; g.fillStyle = '#ffd54a'; g.fillText('PENTRIS BLAST', W / 2, 70);
  const pb = bestAtStart > 0 && score > bestAtStart;
  if (pb) { g.fillStyle = '#ffd54a'; roundRectPath(g, W / 2 - 170, 112, 340, 46, 23); g.fill(); g.font = '900 24px Inter, system-ui, sans-serif'; g.fillStyle = '#3a2300'; g.fillText('NEW PERSONAL BEST', W / 2, 135); }
  else { g.font = '700 26px Inter, system-ui, sans-serif'; g.fillStyle = 'rgba(255,255,255,.85)'; g.fillText('I just scored', W / 2, 135); }
  g.font = '900 108px Inter, system-ui, sans-serif'; g.fillStyle = '#ffffff'; g.fillText(fmtN(score), W / 2, 214);
  const bs = 400, bx = (W - bs) / 2, by = 300, board = view.board;
  roundRectPath(g, bx - 14, by - 14, bs + 28, bs + 28, 26); g.fillStyle = rc; g.fill();
  roundRectPath(g, bx - 8, by - 8, bs + 16, bs + 16, 20); g.fillStyle = '#0d0f22'; g.fill();
  if (board && board.width) { g.save(); roundRectPath(g, bx, by, bs, bs, 14); g.clip(); g.drawImage(board, bx, by, bs, bs); g.restore(); }
  g.font = '800 26px Inter, system-ui, sans-serif'; g.fillStyle = rc; g.fillText(sk.name + '  ·  ' + RARITIES[rar], W / 2, 742);
  const tiles = [['BEST COMBO', 'x' + gameBestCombo], ['LINES', fmtN(gameLines)], ['BEST SCORE', fmtN(Math.max(best, score))]];
  tiles.forEach((t, i) => { const x = 60 + i * 200, y = 772; g.fillStyle = 'rgba(0,0,0,.25)'; roundRectPath(g, x, y, 180, 92, 18); g.fill();
    g.font = '700 16px Inter, system-ui, sans-serif'; g.fillStyle = 'rgba(255,255,255,.7)'; g.fillText(t[0], x + 90, y + 28);
    g.font = '900 30px Inter, system-ui, sans-serif'; g.fillStyle = '#ffffff'; g.fillText(t[1], x + 90, y + 62); });
  const who = (settings.name || '').trim();
  if (who) { g.font = '600 22px Inter, system-ui, sans-serif'; g.fillStyle = 'rgba(255,255,255,.75)'; g.fillText('by ' + who, W / 2, 890); }
  g.font = '800 30px Inter, system-ui, sans-serif'; g.fillStyle = '#ffd54a'; g.fillText('Can you beat me?', W / 2, 918);
  g.font = '600 20px Inter, system-ui, sans-serif'; g.fillStyle = 'rgba(255,255,255,.7)'; g.fillText('pentris-blast-x.vercel.app', W / 2, 948);
  return c;
}
function roundRectPath(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
/** Share sends the link (its preview card carries the banner and score). Some apps show an attached file instead of the card, so no file is attached. */
async function shareScore() {
  if (mp.match || score < 1) return;
  const url = shareUrl(), text = shareText();
  try {
    if (navigator.share) { await navigator.share({ title: 'Pentris Blast', text, url }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text + ' ' + url); toast('Link copied. Send it to a friend!'); } catch (e) { toast('Your score: ' + fmtN(score)); }
}
/** Save picture: downloads the PNG of your board and score. */
function savePicture() {
  if (mp.match || score < 1) return;
  shareCanvas().toBlob(blob => {
    if (!blob) { toast('Could not make the picture. Please try again.'); return; }
    const u = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = u; a.download = 'pentris-blast-' + Math.floor(score) + '.png'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000); toast('Picture saved');
  }, 'image/png');
}
/* Wire buttons only if they exist, so a page without one of them (an old or partial template) still runs and shows its screens. */
const onClick = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', fn); };
onClick('shareBtn', shareScore);
onClick('saveBtn', savePicture);
/* Challenge from a friend: /?beat=N (also reached through the share page). Only a whole number 1 to 10 million; nothing is saved. */
function challengeSync() {
  const b = $('chalBadge'); if (!b) return; b.hidden = !challengeTo;
  if (challengeTo) b.textContent = 'Beat ' + fmtN(challengeTo) + ' to win the challenge';
}
(function readChallenge() {
  let n = 0; try { n = +new URLSearchParams(location.search).get('beat') || 0; } catch (e) { n = 0; }
  if (Number.isInteger(n) && n >= 1 && n <= 10000000) challengeTo = n;
  challengeSync();
})();
