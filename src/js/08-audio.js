//# 08-audio.js - Audio: synthesized music and the classic sound effects (sfx)
/* ==========================================================================
   Audio (all sounds are synthesized, no asset files)
   ========================================================================== */
const audio = { ctx: null, music: null, sfx: null, timer: null, nextT: 0, step: 0 };
const midiToHz = m => 440 * Math.pow(2, (m - 69) / 12);
/* Background track (2.9.0): 118 BPM, A minor pop loop, 8 bars: a bass line, a four-on-the-floor kick, hats, a plucked arp and a singable lead hook. */
const BPM = 118, STEP_S = 60 / BPM / 4;
const CHORDS = [[57, 60, 64], [53, 57, 60], [55, 60, 64], [55, 59, 62]], BASS = [45, 41, 48, 43];
const HOOK = [                                                                   // per bar: [step, midi, length in steps]
  [[0, 76, 2], [3, 79, 1], [4, 81, 2], [7, 79, 1], [8, 76, 3], [12, 72, 2], [14, 74, 2]],
  [[0, 77, 2], [3, 81, 1], [4, 84, 2], [7, 81, 1], [8, 77, 3], [12, 76, 2], [14, 74, 2]],
  [[0, 79, 2], [3, 76, 1], [4, 72, 2], [6, 76, 2], [8, 79, 3], [12, 84, 2], [14, 79, 2]],
  [[0, 74, 2], [3, 79, 1], [4, 83, 2], [7, 79, 1], [8, 74, 2], [10, 71, 2], [12, 74, 4]]
];

function initAudio() {
  if (audio.ctx) { if (audio.ctx.state === 'suspended') audio.ctx.resume(); return; }
  try {
    audio.ctx = new (window.AudioContext || window.webkitAudioContext)();
    audio.music = audio.ctx.createGain(); audio.sfx = audio.ctx.createGain();
    const comp = audio.ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.001; comp.release.value = 0.2;   // keeps stacked effects from getting loud
    audio.music.connect(audio.ctx.destination); audio.sfx.connect(comp); comp.connect(audio.ctx.destination);
    audio.sfx.gain.value = 0.9;
    audio.skin = audio.ctx.createGain();   // skin voices skip the compressor (its makeup gain re-inflates quiet sounds); levels are set by sndTrim + the voice budget
    audio.skin.connect(audio.ctx.destination); applyVolume();
  } catch (e) { audio.ctx = null; }
}
function applyVolume() {
  if (!audio.music) return;
  audio.music.gain.cancelScheduledValues(0);
  audio.music.gain.value = settings.volume * 0.7;
  if (audio.sfx) audio.sfx.gain.value = settings.sfxVol;
  if (audio.skin) audio.skin.gain.value = settings.sfxVol * 0.9;
}
function tone(freq, t, dur, type, vol, dest) {
  const o = audio.ctx.createOscillator(), g = audio.ctx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
}
/** One drum or noise hit straight into the music bus. */
function musicHit(t, dur, vol, type, f0) {
  const c = audio.ctx;
  if (!noiseBuf || noiseBuf.sampleRate !== c.sampleRate) { noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 1.6), c.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = noiseBuf; f.type = type; f.frequency.value = f0; f.Q.value = 0.9;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); n.connect(f); f.connect(g); g.connect(audio.music); n.start(t, Math.random() * 0.5); n.stop(t + dur + 0.02);
}
function scheduleMusic() {
  const a = audio; if (!a.ctx) return;
  while (a.nextT < a.ctx.currentTime + 0.45) {
    const t = a.nextT, i = a.step % 16, barN = Math.floor(a.step / 16) % 8, bar = barN % 4, ch = CHORDS[bar], second = barN >= 4;
    if (i % 4 === 0) { const o = a.ctx.createOscillator(), g = a.ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2); o.connect(g); g.connect(a.music); o.start(t); o.stop(t + 0.22); }
    if (i === 4 || i === 12) musicHit(t, 0.12, 0.16, 'bandpass', 1800);
    if (i % 2 === 0) musicHit(t, 0.04, i % 4 === 2 ? 0.1 : 0.05, 'highpass', 7000);
    if ([0, 3, 6, 8, 11, 14].includes(i)) tone(midiToHz(BASS[bar] + (i === 3 || i === 11 ? 12 : 0)), t, STEP_S * 1.8, 'sawtooth', 0.12, a.music);
    if (i % 2 === 0) tone(midiToHz(ch[(i / 2 | 0) % 3] + 12), t, STEP_S * 1.5, 'triangle', 0.1, a.music);                 // plucked arp
    if (i === 0) ch.forEach(m => tone(midiToHz(m), t, STEP_S * 14, 'sine', 0.07, a.music));                                // soft pad
    HOOK[bar].forEach(([st, m, len]) => { if (st === i) { tone(midiToHz(m), t, STEP_S * len * 0.95, 'square', second ? 0.075 : 0.06, a.music); if (second) tone(midiToHz(m + 4 - (m % 12 === 11 ? 1 : 0)), t, STEP_S * len * 0.9, 'triangle', 0.05, a.music); } });
    a.step++; a.nextT += STEP_S;
  }
}
function startMusic() {
  const a = audio;
  if (!a.ctx || a.timer || !settings.music) return;
  if (a.ctx.state === 'suspended') a.ctx.resume();
  applyVolume(); a.nextT = a.ctx.currentTime + 0.1; scheduleMusic();
  a.timer = setInterval(scheduleMusic, 120);
}
function stopMusic() {
  const a = audio;
  clearInterval(a.timer); a.timer = null;
  if (a.ctx && a.music) { a.music.gain.cancelScheduledValues(a.ctx.currentTime); a.music.gain.setTargetAtTime(0, a.ctx.currentTime, 0.04); }
}
const sfxReady = () => audio.ctx && settings.sfx && audio.ctx.state === 'running';
/** Cartoon cat voices made with the Web Audio API (no audio files). */
function catSound(kind) {
  if (!sfxReady()) return;
  const a = audio.ctx, out = audio.sfx, t = a.currentTime + 0.01;
  if (kind === 'hiss') {
    const n = Math.floor(a.sampleRate * 0.5), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = a.createBufferSource(), hp = a.createBiquadFilter(), g = a.createGain(); src.buffer = buf; hp.type = 'highpass'; hp.frequency.value = 3500;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.28, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.48); src.connect(hp); hp.connect(g); g.connect(out); src.start(t); return;
  }
  const one = (when, f0, f1, f2, dur, vol) => {
    const o = a.createOscillator(), bp = a.createBiquadFilter(), g = a.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, when); o.frequency.linearRampToValueAtTime(f1, when + dur * 0.35); o.frequency.exponentialRampToValueAtTime(f2, when + dur);
    bp.type = 'bandpass'; bp.Q.value = 3; bp.frequency.setValueAtTime(800, when); bp.frequency.linearRampToValueAtTime(1900, when + dur * 0.4); bp.frequency.linearRampToValueAtTime(900, when + dur);
    g.gain.setValueAtTime(0.0001, when); g.gain.linearRampToValueAtTime(vol, when + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(bp); bp.connect(g); g.connect(out); o.start(when); o.stop(when + dur + 0.05);
  };
  if (kind === 'legend') {                                                    // a bass drop, a three-note horn stab and a meow
    sfxOsc(t, 0.5, 120, 38, 'sine', 0.5); [392, 494, 587].forEach(f => { sfxOsc(t + 0.05, 0.32, f, f * 0.99, 'sawtooth', 0.09, [3000, 900]); });
    one(t + 0.12, 380, 760, 520, 0.4, 0.45); return;
  }
  if (kind === 'mrrp') one(t, 380, 640, 520, 0.22, 0.5);
  else if (kind === 'mrow') one(t, 330, 300, 190, 0.75, 0.5);
  else if (kind === 'zoom') { one(t, 520, 900, 700, 0.15, 0.45); one(t + 0.17, 560, 980, 760, 0.15, 0.45); }
  else one(t, 500, 900, 400, 0.5, 0.5);
}
let catT = 0;
/** Cat skins sometimes meow and shout a caption when lines clear. */
function catVoice(lines, cx, cy) {
  const f = curFx(); if (!f.meow || calm() && !f.meow) return;
  const now = performance.now(); if (now - catT < 1400 && lines < 3) return;
  if (lines < 2 && Math.random() > 0.55) return;
  catT = now; catSound(f.meow);
  if (f.words && !calm()) floatText(f.words[(Math.random() * f.words.length) | 0], cx, cy + view.cell * 1.7, f.c[0], 22);
}
const sfx = {
  pick()  { if (sfxReady()) tone(620, audio.ctx.currentTime, 0.05, 'sine', 0.12, audio.sfx); },
  place() { if (!sfxReady() || SND.play('place')) return; const t = audio.ctx.currentTime; tone(220, t, 0.09, 'triangle', 0.3, audio.sfx); tone(330, t + 0.03, 0.08, 'sine', 0.18, audio.sfx); },
  clear(n) {
    if (!sfxReady() || SND.play('clear', n)) return; const t = audio.ctx.currentTime, notes = [72, 74, 76, 79, 81, 84, 88];
    for (let i = 0; i < Math.min(n + 3, 7); i++) tone(midiToHz(notes[i]), t + i * 0.06, 0.22, 'triangle', 0.24, audio.sfx);
  },
  perfect() { if (sfxReady() && !SND.play('perfect')) this.clear(6); },
  combo(c) { if (sfxReady() && !SND.play('combo', c)) this.clear(6); },
  bomb() {
    if (!sfxReady() || SND.play('special')) return;
    const c = audio.ctx, t = c.currentTime, len = c.sampleRate * 0.45, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(1400, t); f.frequency.exponentialRampToValueAtTime(90, t + 0.4);
    const g = c.createGain(); g.gain.value = 0.7;
    src.connect(f); f.connect(g); g.connect(audio.sfx); src.start(t);
    const o = c.createOscillator(), og = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.35);
    og.gain.setValueAtTime(0.5, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    o.connect(og); og.connect(audio.sfx); o.start(t); o.stop(t + 0.45);
  },
  over() { if (!sfxReady()) return; const t = audio.ctx.currentTime; [67, 64, 60, 55].forEach((m, i) => tone(midiToHz(m), t + i * 0.18, 0.3, 'triangle', 0.28, audio.sfx)); }
};
/** One-shot filtered noise for the special-block sounds. */
function sfxNoise(t, dur, vol, type, f0, f1, q) {
  const a = audio.ctx;
  if (!noiseBuf || noiseBuf.sampleRate !== a.sampleRate) { noiseBuf = a.createBuffer(1, Math.floor(a.sampleRate * 1.6), a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = noiseBuf; f.type = type; f.Q.value = q || 1; f.frequency.setValueAtTime(f0, t);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.value = 0.0001; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.02, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(audio.sfx); s.start(t, Math.random() * 0.4); s.stop(t + dur + 0.05);
}
function sfxOsc(t, dur, f0, f1, type, vol, lp, att) {
  const a = audio.ctx, o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  let n = o; if (lp) { const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(lp[0], t); f.frequency.exponentialRampToValueAtTime(lp[1], t + dur); o.connect(f); n = f; }
  g.gain.value = 0.0001; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (att || Math.min(0.03, dur / 3))); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(g); g.connect(audio.sfx); o.start(t); o.stop(t + dur + 0.05);
}
Object.assign(sfx, {
  /** Soft low blip for a drop that does not fit. */
  nope() { if (!sfxReady()) return; sfxOsc(audio.ctx.currentTime + 0.01, 0.12, 220, 150, 'triangle', 0.1); },
  /** New personal best: a short rising three-note chime. */
  pb() { if (!sfxReady()) return; const t = audio.ctx.currentTime + 0.02; [79, 84, 88, 91].forEach((m, i) => tone(midiToHz(m), t + i * 0.09, 0.3, 'triangle', 0.17, audio.sfx)); tone(midiToHz(67), t, 0.5, 'sine', 0.14, audio.sfx); },
  fuse(k) {
    if (!sfxReady()) return; const t = audio.ctx.currentTime + 0.01;
    sfxNoise(t, 0.32, 0.07, 'highpass', 5200, 7000);
    if (k === 3) sfxOsc(t, 0.2, 880, 1320, 'square', 0.04); else if (k === 4) sfxOsc(t, 0.2, 1320, 660, 'square', 0.04); else if (k === 5) sfxOsc(t, 0.4, 90, 180, 'sawtooth', 0.07, [300, 900]);
  },
  /** Bomb blast; k picks the flavour: 1 classic, 3 cross (two-tone zap), 4 X (falling zap), 5 mega (huge and deep). */
  blast(k) {
    if (!sfxReady()) return; const t = audio.ctx.currentTime + 0.01; k = k || 1;
    if (k === 5) { sfxNoise(t, 1.1, 0.7, 'lowpass', 2400, 50); sfxOsc(t, 0.9, 110, 28, 'sine', 0.7); sfxOsc(t + 0.05, 0.5, 60, 24, 'triangle', 0.4); sfxNoise(t, 0.08, 0.4, 'highpass', 2000); sfxNoise(t + 0.18, 0.5, 0.25, 'bandpass', 900, 200, 1.5); return; }
    sfxNoise(t, 0.7, 0.55, 'lowpass', 2000, 70); sfxOsc(t, 0.6, 130, 34, 'sine', 0.55); sfxNoise(t, 0.06, 0.3, 'highpass', 2500);
    if (k === 3) { sfxOsc(t, 0.22, 600, 1500, 'sawtooth', 0.12, [1500, 4000]); sfxOsc(t + 0.05, 0.22, 900, 300, 'sawtooth', 0.1, [2500, 800]); }
    else if (k === 4) { sfxOsc(t, 0.3, 1800, 240, 'square', 0.1, [3500, 500]); sfxOsc(t + 0.06, 0.3, 1200, 160, 'square', 0.07, [3000, 400]); }
  },
  /** Rising electric charge. k scales the level (the short versus version is quieter). */
  charge(k) {
    if (!sfxReady()) return; const t = audio.ctx.currentTime + 0.01, d = k < 1 ? 0.55 : 1.0;
    sfxOsc(t, d, 70, 760, 'sawtooth', 0.15 * k, [250, 3200], d * 0.9); sfxOsc(t, d, 38, 150, 'sine', 0.08 * k, 0, d * 0.8); sfxNoise(t, d, 0.08 * k, 'bandpass', 400, 5200, 1.2);
    for (let i = 0; i < 7; i++) sfxNoise(t + d * (0.2 + 0.75 * Math.random()), 0.02, 0.1 * k, 'highpass', 4500);
  },
  thunder() {
    if (!sfxReady()) return; const t = audio.ctx.currentTime + 0.01;
    sfxNoise(t, 0.09, 0.5, 'highpass', 2200); sfxNoise(t, 1.2, 0.5, 'lowpass', 2800, 70); sfxOsc(t, 0.9, 95, 30, 'sine', 0.6); sfxNoise(t + 0.18, 0.5, 0.2, 'lowpass', 900, 120);
  },
  /** The Lightning wipe: crack, sub boom, rolling thunder, a falling electric sweep and a crackling cascade that follows the shockwave. k scales the level. */
  megaStrike(k) {
    if (!sfxReady()) return; const t = audio.ctx.currentTime + 0.01, q = k === undefined ? 1 : k;
    sfxNoise(t, 0.08, 0.42 * q, 'highpass', 2000);                                   // the crack
    sfxOsc(t, 1.5, 92, 26, 'sine', 0.5 * q);                                         // sub boom
    sfxNoise(t, 1.8, 0.38 * q, 'lowpass', 3200, 60);                                 // rolling thunder
    sfxNoise(t + 0.22, 1.2, 0.18 * q, 'lowpass', 1100, 90);                          // distant echo
    sfxOsc(t + 0.02, 0.55, 2600, 140, 'sawtooth', 0.12 * q, [6000, 400]);            // falling electric sweep
    sfxOsc(t + 0.06, 0.9, 1500, 700, 'triangle', 0.04 * q);                          // shimmering tail
    for (let i = 0; i < 14; i++) sfxNoise(t + 0.06 + i * 0.045 + Math.random() * 0.02, 0.025, (0.15 - i * 0.006) * q, 'highpass', 3500 + Math.random() * 3000);   // crackles along the shockwave
  },
  /** A soft rising chime once the board is clear, so the wipe ends on a clean note. */
  wipeChime(k) {
    if (!sfxReady()) return; const t = audio.ctx.currentTime + 0.01, q = k === undefined ? 1 : k;
    [880, 1175, 1568].forEach((f, i) => sfxOsc(t + i * 0.09, 0.55, f, f * 1.003, 'sine', 0.08 * q, 0, 0.02));
  },
  zap() { if (!sfxReady()) return; const t = audio.ctx.currentTime + 0.01; sfxNoise(t, 0.2, 0.25, 'highpass', 3000, 9000); sfxOsc(t, 0.16, 1800, 300, 'square', 0.1); }
});
const canVibrate = typeof navigator.vibrate === 'function';
function vibrate(pattern) { if (settings.vibration && canVibrate) { try { navigator.vibrate(pattern); } catch (e) { /* ignore */ } } }

