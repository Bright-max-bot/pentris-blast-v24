//# 15-sound-identity.js - Sound identity: per-family sound sets (SND)
/* ---------- sound identity: eleven synthesized sound sets, tuned per skin by root note and scale ---------- */
const SCALES = { maj: [0, 2, 4, 7, 9, 12, 16], min: [0, 3, 5, 7, 10, 12, 15], pent: [0, 2, 4, 7, 9, 12, 14], whole: [0, 2, 4, 6, 8, 10, 12], phr: [0, 1, 5, 7, 8, 12, 13], dor: [0, 2, 3, 7, 9, 12, 14] };
const SND_BASE = { eclipse: [38, ['phr', 'dor']], arcane: [62, ['pent', 'maj']], fire: [36, ['min', 'phr']], cyber: [60, ['min', 'pent']], frost: [72, ['maj', 'whole']], cosmic: [45, ['whole', 'dor']], gem: [60, ['maj', 'pent']], stone: [46, ['pent', 'min']], soft: [64, ['pent', 'maj']], cat: [67, ['pent']], storm: [50, ['min', 'phr']], koi: [57, ['pent', 'dor']] };
/** Full audio profile per skin: [root note (MIDI), scale, length multiplier, low-pass cutoff in Hz (0 = open), detune in cents, loudness trim].
    The family decides the sound design (what each event is made of); this table decides how each skin voices it: pitch and scale, how long
    notes ring, how dark or bright they are, how wide the detune is and how loud. Skins missing here fall back to a pitch derived from the family. */
const SKIN_SND = {
  candy: [72, 'maj', .9, 6500, 4, .9], wood: [43, 'pent', .8, 2200, 0, 1], glass: [79, 'maj', 1, 0, 3, .75], neon: [62, 'min', .8, 5600, -6, .95],
  pixel: [67, 'pent', .7, 0, 0, .9], galaxy: [48, 'whole', 1.4, 4000, 6, .85], gold: [60, 'maj', 1.15, 5200, 2, .9],
  ice: [76, 'maj', 1.2, 7000, 4, .8], brick: [41, 'pent', .85, 2400, 0, 1], circuit: [60, 'min', .8, 5600, -5, .95], bubble: [67, 'maj', .9, 6500, 6, .9],
  lava: [34, 'min', 1.15, 2200, -7, 1], sunset: [57, 'maj', 1.2, 4800, 3, .95], obsidian: [36, 'phr', 1.2, 2000, -5, 1], prism: [79, 'whole', 1.1, 0, 5, .75],
  jade: [62, 'pent', 1.1, 4500, 0, .9], marble: [55, 'dor', 1.05, 3800, 0, .95], steel: [48, 'min', .85, 3200, 0, 1], aurora: [74, 'whole', 1.4, 6000, 7, .75],
  toxic: [53, 'phr', .9, 3600, -9, .95], royal: [58, 'maj', 1.15, 5000, 2, .9], facet: [81, 'maj', .85, 0, 0, .7], crystal: [83, 'pent', 1.1, 0, 4, .7],
  inferno: [31, 'phr', 1.2, 2000, -8, 1], void: [29, 'whole', 1.5, 1500, -10, 1], diamond: [84, 'maj', 1, 0, 3, .7], celestial: [69, 'dor', 1.4, 5500, 5, .8],
  mint: [72, 'pent', .9, 6000, 0, .85], amber: [52, 'maj', 1.1, 3600, 2, .95], sakura: [76, 'pent', 1.2, 5200, 3, .8], carbon: [45, 'min', .8, 2800, 0, 1],
  ruby: [60, 'phr', 1.05, 4200, -3, .95], emerald: [64, 'dor', 1.1, 4800, 2, .9], sapphire: [71, 'min', 1.15, 5600, 0, .85], dragon: [38, 'phr', 1.2, 2600, -6, 1],
  phoenix: [64, 'maj', 1.3, 5200, 5, .95], nebula: [50, 'whole', 1.5, 3600, 6, .85], eclipse: [38, 'phr', 1.3, 3200, -6, 1], singularity: [26, 'whole', 1.6, 1800, -11, 1],
  zenith: [67, 'dor', 1.3, 0, 6, .8], megacat: [67, 'pent', 1, 0, 0, 1], regent: [67, 'maj', 1.15, 6000, 2, .95], sorcerer: [62, 'phr', 1.1, 3800, -4, .95],
  dunewraith: [40, 'phr', 1.1, 2800, -6, .95], bloodmoon: [33, 'phr', 1.3, 2200, -9, 1], solardial: [67, 'maj', 1.2, 6000, 3, .9],
  stormcaller: [50, 'min', 1, 0, 0, 1], koi: [57, 'pent', 1.2, 4600, 2, .9]
};
const sndCache = {};
function sndProfile(id) {
  if (sndCache[id]) return sndCache[id];
  const fam = famOf(id), b = SND_BASE[fam] || SND_BASE.soft, h = [...id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7), k = SKIN_SND[id], sk = SKINS.find(s => s.id === id);
  return (sndCache[id] = { fam, root: k ? k[0] : id === 'eclipse' ? 38 : b[0] + (h % 9) - 4, sc: SCALES[k ? k[1] : b[1][h % b[1].length]], v: (h >> 3) % 3, len: k ? k[2] : 1, lp: k ? k[3] : 0, det: k ? k[4] : 0, tr: k ? k[5] : 1, rar: sk ? skinRarity(sk) : 0 });
}
let sndVoices = 0, sndLastPlace = -1, noiseBuf = null, sndTrim = 0.8, sndP = null;      // per-family loudness balance: bright chimes read louder than low thuds
function vc(f, t, dur, type, vol, o) {
  o = o || {}; const a = audio.ctx, os = a.createOscillator(), g = a.createGain(); os.type = type; os.frequency.setValueAtTime(f, t);
  if (sndP) { dur *= sndP.len; if (sndP.det) os.detune.value = sndP.det; if (!o.lp && !o.hp && sndP.lp) o = Object.assign({}, o, { lp: Math.max(sndP.lp, f * 2.5) }); }       // this skin's voicing: ring length, detune, darkness (never below 2.5x the note, so the note stays clear)
  if (o.to) os.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
  let n = os; if (o.lp || o.hp) { const b = a.createBiquadFilter(); b.type = o.lp ? 'lowpass' : 'highpass'; b.frequency.value = o.lp || o.hp; os.connect(b); n = b; }
  g.gain.value = 0.0001; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * sndTrim, t + (o.att || 0.012)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(g); g.connect(audio.skin || audio.sfx); os.start(t); os.stop(t + dur + 0.05); sndVoices++; os.onended = () => { sndVoices--; };
}
function nz(t, dur, vol, o) {
  o = o || {}; const a = audio.ctx; if (sndP) dur *= sndP.len;
  if (!noiseBuf || noiseBuf.sampleRate !== a.sampleRate) { noiseBuf = a.createBuffer(1, Math.floor(a.sampleRate * 1.6), a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = a.createBufferSource(), b = a.createBiquadFilter(), g = a.createGain(); s.buffer = noiseBuf; b.type = o.type || 'bandpass'; b.Q.value = o.q || 1; b.frequency.setValueAtTime(o.f0 || 1000, t);
  if (o.f1) b.frequency.exponentialRampToValueAtTime(o.f1, t + dur);
  g.gain.value = 0.0001; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * sndTrim, t + (o.att || 0.008)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(b); b.connect(g); g.connect(audio.skin || audio.sfx); s.start(t, Math.random() * 0.4); s.stop(t + dur + 0.05); sndVoices++; s.onended = () => { sndVoices--; };
}
const SND = (() => {
  let P = null, t0 = 0;
  const hz = d => midiToHz(P.root + P.sc[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7));
  const T = (d, dt, dur, type, vol, o) => vc(hz(d), t0 + dt, dur, type, vol, o), N = (dt, dur, vol, o) => nz(t0 + dt, dur, vol, o);
  const R = {
    eclipse: {
      place() { T(0, 0, .6, 'sine', .2, { lp: 420 }); T(7, .02, .3, 'sine', .05); N(0, .2, .035, { type: 'lowpass', f0: 700, f1: 140 }); },
      clear(n) { N(0, .55, .07, { type: 'bandpass', f0: 160, f1: 2200, q: .9, att: .4 }); T(0, 0, .95, 'sine', .18, { att: .3, lp: 500 }); T(4, .05, .85, 'sine', .09, { att: .3 }); T(14, .55, .7, 'sine', .13); T(18, .56, .6, 'triangle', .07, { lp: 2500 }); N(.55, .22, .05, { type: 'highpass', f0: 3500, f1: 7000 });
        if (n > 1) { T(-7, .52, .8, 'sine', .2, { lp: 260 }); T(21, .64, .7, 'sine', .08); } if (n > 2) { T(25, .7, .6, 'sine', .07); N(.6, .5, .04, { type: 'highpass', f0: 2500, f1: 9000 }); } },
      special() { T(-7, 0, .8, 'sine', .3, { to: hz(-7) * .5, lp: 300 }); N(0, .5, .08, { type: 'bandpass', f0: 2000, f1: 140, q: .8 }); T(7, .06, .5, 'sine', .08); },
      perfect() { N(0, .9, .08, { type: 'bandpass', f0: 120, f1: 3500, q: .7, att: .6 }); T(0, 0, 1.3, 'sine', .18, { att: .4, lp: 600 }); T(-7, .85, 1.2, 'sine', .22, { lp: 240 }); [0, 2, 4, 7].forEach((d, i) => T(7 + d, .85 + i * .05, 1, 'sine', .1)); for (let i = 0; i < 6; i++) T(14 + i, .95 + i * .07, .5, 'sine', .06); },
      combo() { T(14, 0, .8, 'sine', .12); T(18, .09, .7, 'sine', .09); }
    },
    arcane: {
      place() { T(7, 0, .35, 'sine', .13); T(14, 0, .25, 'sine', .05); },
      clear(n) { for (let i = 0; i < Math.min(n + 3, 6); i++) { T(7 + i, i * .06, .4, 'sine', .12); T(14 + i, i * .06, .28, 'sine', .045); } N(0, .35, .03, { type: 'highpass', f0: 5000, f1: 9000 }); T(0, 0, .35, 'triangle', .14, { to: hz(0) * .7, lp: 600 }); if (n > 1) T(-7, .0, .5, 'sawtooth', .06, { lp: 400 }); },
      special() { T(0, 0, .55, 'sawtooth', .07, { lp: 300, att: .25 }); T(14, .3, .5, 'sine', .14); T(21, .34, .4, 'sine', .07); N(.28, .3, .05, { type: 'highpass', f0: 4000 }); },
      perfect() { for (let i = 0; i < 9; i++) { T(7 + i, i * .07, .55, 'sine', .11); T(14 + i, i * .07, .35, 'sine', .04); } T(0, 0, 1, 'sawtooth', .05, { lp: 500, att: .5 }); N(.5, .6, .04, { type: 'highpass', f0: 4000, f1: 10000 }); },
      combo() { T(14, 0, .4, 'sine', .12); T(18, .07, .45, 'sine', .1); }
    },
    fire: {
      place() { N(0, .12, .11, { type: 'lowpass', f0: 900, f1: 200 }); T(0, 0, .12, 'sine', .22, { to: hz(0) * .6 }); },
      clear(n) { [0, .05, .11].forEach(d => N(d, .03, .12, { type: 'highpass', f0: 2500 })); N(.05, .5, .15, { type: 'lowpass', f0: 2000, f1: 300 }); T(-7, 0, .4, 'sine', .26, { to: hz(-7) * .5 }); if (n > 1) { N(.14, .45, .12, { type: 'bandpass', f0: 1200, f1: 250, q: .7 }); T(-14, .1, .5, 'sine', .24, { to: hz(-14) * .6 }); } },
      special() { N(0, .6, .2, { type: 'lowpass', f0: 2400, f1: 90 }); T(-14, 0, .6, 'sine', .34, { to: hz(-14) * .45 }); N(.05, .03, .12, { type: 'highpass', f0: 3000 }); },
      perfect() { N(0, 1, .12, { type: 'bandpass', f0: 200, f1: 2500, q: .6, att: .6 }); [0, 4].forEach(d => T(d, .0, 1.1, 'sawtooth', .06, { lp: 700, att: .5 })); T(-14, .75, .9, 'sine', .3, { to: hz(-14) * .5 }); [.8, .86, .94].forEach(d => N(d, .03, .12, { type: 'highpass', f0: 2500 })); },
      combo() { N(0, .03, .12, { type: 'highpass', f0: 3000 }); T(7, .03, .22, 'triangle', .12, { to: hz(14) }); }
    },
    cyber: {
      place() { T(7, 0, .04, 'square', .09, { lp: 3500 }); T(14, .03, .04, 'square', .06, { lp: 3500 }); N(0, .015, .06, { type: 'highpass', f0: 6000 }); },
      clear(n) { for (let i = 0; i < n + 3; i++) T(7 + (i * 2) % 7, i * .045, .07, 'square', .08, { lp: 3500 }); T(0, 0, .25, 'sawtooth', .045, { lp: 1200, to: hz(0) * 4 }); for (let k = 0; k < 4; k++) T(Math.floor(Math.random() * 14), .22 + k * .03, .025, 'sawtooth', .06, { lp: 4000 }); if (n > 1) N(.2, .12, .05, { type: 'bandpass', f0: 3000, q: 4 }); },
      special() { N(0, .3, .11, { type: 'bandpass', f0: 4000, f1: 200, q: 2 }); T(-7, 0, .3, 'square', .14, { to: hz(-7) * .4, lp: 900 }); for (let k = 0; k < 3; k++) T(14 + k, .05 + k * .03, .03, 'square', .07); },
      perfect() { for (let i = 0; i < 12; i++) T(7 + (i % 7) + Math.floor(i / 7) * 7, i * .05, .08, 'square', .08, { lp: 4000 }); for (let k = 0; k < 6; k++) T(Math.floor(Math.random() * 14), .65 + k * .03, .025, 'sawtooth', .06, { lp: 4000 }); T(0, .7, .5, 'sawtooth', .07, { lp: 1500, to: hz(7) }); },
      combo() { T(7, 0, .06, 'square', .09, { lp: 3500 }); T(14, .06, .08, 'square', .09, { lp: 3500 }); }
    },
    frost: {
      place() { T(7, 0, .3, 'sine', .1); T(14, 0, .2, 'sine', .06); N(0, .02, .05, { type: 'highpass', f0: 7000 }); },
      clear(n) { for (let i = 0; i < Math.min(n + 3, 6); i++) { T(7 + i, i * .05, .45, 'sine', .1); T(14 + i, i * .05, .3, 'triangle', .045); } N(.28, .03, .11, { type: 'highpass', f0: 4000 }); N(.33, .03, .09, { type: 'highpass', f0: 5000 }); N(.4, .35, .08, { type: 'highpass', f0: 3500, f1: 9000 }); for (let k = 0; k < 4 + n; k++) T(21 + (k % 4), .42 + k * .04, .12, 'sine', .035); },
      special() { N(0, .03, .14, { type: 'highpass', f0: 3500 }); N(.05, .5, .12, { type: 'highpass', f0: 2500, f1: 9000 }); T(-7, 0, .35, 'sine', .22, { to: hz(-7) * .6 }); T(14, .1, .4, 'sine', .08); },
      perfect() { for (let i = 0; i < 10; i++) { T(7 + i, i * .06, .5, 'sine', .09); T(14 + i, i * .06, .3, 'triangle', .035); } N(.6, .03, .12, { type: 'highpass', f0: 4500 }); N(.66, .7, .09, { type: 'highpass', f0: 3000, f1: 10000 }); },
      combo() { T(14, 0, .5, 'sine', .1); T(21, .06, .45, 'sine', .08); }
    },
    cosmic: {
      place() { T(7, 0, .25, 'sine', .12, { to: hz(7) * 1.2 }); T(0, 0, .4, 'sine', .07, { lp: 500 }); },
      clear(n) { T(0, 0, .7, 'sine', .14, { att: .2 }); T(4, 0, .7, 'sine', .1, { att: .2 }); T(7, .05, .7, 'triangle', .05, { lp: 1200, att: .2 }); for (let i = 0; i < n + 3; i++) T(14 + (i * 2) % 7, .25 + i * .06, .3, 'sine', .06); },
      special() { N(0, .5, .09, { type: 'bandpass', f0: 2500, f1: 200, q: .8 }); T(-7, 0, .6, 'sine', .22, { to: hz(-7) * .6 }); T(7, .1, .6, 'sine', .07, { att: .2 }); },
      perfect() { [0, 4, 7, 11].forEach((d, i) => T(d, i * .03, 1.4, 'sine', .11, { att: .35 })); for (let i = 0; i < 10; i++) T(14 + (i * 3) % 7, .5 + i * .06, .35, 'sine', .055); N(0, .9, .05, { type: 'bandpass', f0: 300, f1: 3000, q: .7, att: .5 }); },
      combo() { T(14, 0, .5, 'sine', .09); T(21, .08, .5, 'sine', .07); }
    },
    gem: {
      place() { T(14, 0, .18, 'triangle', .1); T(21, 0, .18, 'sine', .04); },
      clear(n) { for (let i = 0; i < Math.min(n + 2, 5); i++) { T(7 + i * 2, i * .07, .3, 'triangle', .12); T(14 + i * 2, i * .07, .22, 'sine', .05); } T(28, .3, .5, 'sine', .06); },
      special() { T(0, 0, .4, 'triangle', .2, { to: hz(0) * .7 }); N(0, .3, .1, { type: 'bandpass', f0: 1500, f1: 300 }); T(14, .08, .4, 'sine', .09); },
      perfect() { [0, 2, 4, 7, 9, 11].forEach((d, i) => { T(7 + d, i * .08, .5, 'triangle', .11); T(14 + d, i * .08, .35, 'sine', .05); }); T(0, 0, .8, 'triangle', .1, { lp: 700 }); T(28, .6, .8, 'sine', .07); },
      combo() { T(14, 0, .3, 'triangle', .11); T(18, .08, .35, 'triangle', .1); }
    },
    stone: {
      place() { T(0, 0, .1, 'sine', .2, { to: hz(0) * .6 }); N(0, .05, .12, { type: 'bandpass', f0: 700 + P.v * 400, q: 2 }); },
      clear(n) { for (let i = 0; i < n + 2; i++) { T(7 - i, i * .06, .1, 'sine', .14, { to: hz(7 - i) * .6 }); N(i * .06, .05, .09, { type: 'bandpass', f0: 900 + P.v * 500, q: 2 }); } N(0, .4, .07, { type: 'lowpass', f0: 1800, f1: 300 }); if (P.v === 2) T(14, .1, .4, 'sine', .05); },
      special() { T(-7, 0, .4, 'sine', .32, { to: hz(-7) * .5 }); N(0, .35, .16, { type: 'lowpass', f0: 1600, f1: 120 }); },
      perfect() { for (let i = 0; i < 8; i++) { T(7 - (i % 4), i * .06, .1, 'sine', .13, { to: hz(7) * .6 }); N(i * .06, .05, .08, { type: 'bandpass', f0: 1000, q: 2 }); } T(0, .5, .8, 'sine', .14, { lp: 600 }); T(4, .5, .8, 'sine', .08, { lp: 600 }); },
      combo() { T(7, 0, .09, 'sine', .14, { to: hz(7) * .6 }); T(4, .07, .09, 'sine', .14, { to: hz(4) * .6 }); }
    },
    soft: {
      place() { T(7, 0, .08, 'sine', .16, { to: hz(7) * 1.8 }); },
      clear(n) { for (let i = 0; i < n + 3; i++) T(7 + i, i * .05, .09, 'sine', .14, { to: hz(7 + i) * 1.6 }); N(0, .1, .04, { type: 'bandpass', f0: 2500, q: 2 }); },
      special() { T(0, 0, .2, 'sine', .22, { to: hz(0) * 2.4 }); N(0, .25, .09, { type: 'bandpass', f0: 1200, f1: 400, q: 1 }); T(7, .1, .1, 'sine', .1, { to: hz(7) * 1.8 }); },
      perfect() { for (let i = 0; i < 10; i++) T(7 + i, i * .055, .1, 'sine', .12, { to: hz(7 + i) * 1.6 }); T(21, .6, .6, 'sine', .08); },
      combo() { T(7, 0, .08, 'sine', .14, { to: hz(7) * 1.7 }); T(11, .06, .1, 'sine', .14, { to: hz(11) * 1.7 }); }
    },
    storm: {                                                       // Stormcaller: crackle, low thunder, bright zaps
      place() { N(0, .05, .07, { type: 'highpass', f0: 3500, q: 1 }); T(12, 0, .06, 'square', .06, { to: hz(12) * 2 }); },
      clear(n) { for (let i = 0; i < 3 + Math.min(n, 4); i++) T(12 + i * 2, i * .045, .07, 'sawtooth', .08, { to: hz(12 + i * 2) * 2.2 }); N(0, .3, .1, { type: 'lowpass', f0: 900, f1: 80 }); T(-12, .05, .45, 'sine', .2, { to: hz(-12) * .6 }); },
      special() { N(0, .45, .16, { type: 'lowpass', f0: 1800, f1: 60 }); T(-12, 0, .5, 'sine', .3, { to: hz(-12) * .5 }); T(19, .02, .12, 'sawtooth', .08, { to: hz(19) * .5 }); },
      perfect() { for (let i = 0; i < 8; i++) T(12 + i * 2, i * .05, .08, 'sawtooth', .08, { to: hz(12 + i * 2) * 2 }); N(0, .6, .14, { type: 'lowpass', f0: 1200, f1: 60 }); T(-12, 0, .7, 'sine', .26, { to: hz(-12) * .5 }); },
      combo() { T(12, 0, .06, 'square', .07, { to: hz(12) * 2 }); T(19, .06, .09, 'square', .07, { to: hz(19) * 2 }); }
    },
    koi: {                                                         // Shogun Koi: plucked strings and water drops
      place() { T(7, 0, .12, 'triangle', .13, { to: hz(7) * .96 }); T(19, .02, .05, 'sine', .05); },
      clear(n) { for (let i = 0; i < 3 + Math.min(n, 3); i++) { T(7 + i * 2, i * .07, .22, 'triangle', .12, { to: hz(7 + i * 2) * .97 }); } T(26, .3, .3, 'sine', .06, { to: hz(26) * .8 }); },
      special() { T(-5, 0, .5, 'triangle', .26, { to: hz(-5) * .6 }); N(0, .3, .08, { type: 'bandpass', f0: 600, f1: 200, q: 1 }); T(14, .1, .3, 'sine', .08); },
      perfect() { [0, 2, 4, 7, 9, 12, 14].forEach((d, i) => T(7 + d, i * .08, .35, 'triangle', .11, { to: hz(7 + d) * .98 })); T(0, .6, .7, 'sine', .15); },
      combo() { T(14, 0, .15, 'triangle', .11, { to: hz(14) * .97 }); T(16, .08, .2, 'triangle', .11, { to: hz(16) * .97 }); }
    },
    cat: {                                                         // Legend Cat: bouncy, bright, a little cheeky
      place() { T(7, 0, .07, 'triangle', .13, { to: hz(7) * 1.5 }); T(14, .035, .05, 'sine', .07); },
      clear(n) { for (let i = 0; i < 3 + Math.min(n, 4); i++) T(7 + i * 2, i * .06, .1, 'triangle', .12, { to: hz(7 + i * 2) * 1.35 }); T(19 + Math.min(n, 4) * 2, .3, .25, 'sine', .08); N(0, .08, .03, { type: 'highpass', f0: 5000 }); },
      special() { T(-7, 0, .3, 'sine', .24, { to: hz(-7) * .5 }); N(0, .3, .1, { type: 'lowpass', f0: 1600, f1: 120 }); T(12, .05, .2, 'sawtooth', .08, { to: hz(12) * 1.5 }); },
      perfect() { for (let i = 0; i < 10; i++) T(7 + i, i * .06, .12, 'triangle', .11, { to: hz(7 + i) * 1.4 }); T(0, 0, .5, 'sine', .22, { to: hz(0) * .4 }); T(19, .65, .5, 'sine', .1); },
      combo() { T(11, 0, .09, 'triangle', .12, { to: hz(11) * 1.5 }); T(14, .07, .09, 'triangle', .12, { to: hz(14) * 1.5 }); T(18, .14, .14, 'triangle', .12, { to: hz(18) * 1.5 }); }
    }
  };
  /** Rarity tail: the better the skin, the longer and richer the shimmer after a big moment (Rare 1 ping ... Mythic 4 pings, a sub drop and an air swell). */
  const tail = (rar, big) => {
    const n = Math.min(4, rar) + (big ? 1 : 0), base = 21 + (big ? 2 : 0);
    for (let i = 0; i < n; i++) T(base + i * 2, 0.16 + i * 0.07, 0.3, 'sine', 0.045 + rar * 0.006);
    if (rar >= 3) T(-7, 0.05, 0.4, 'sine', 0.1 + rar * 0.02, { to: hz(-7) * 0.6 });
    if (rar >= 4) N(0.05, 0.5, 0.05, { type: 'bandpass', f0: 900, f1: 5000, q: 0.8, att: 0.25 });
  };
  return {
    /** Plays one sound event in the given (or equipped) skin's sound set. Returns false when the skin uses the classic sounds. */
    play(ev, arg, id) {
      id = id || curId(); const pr = sndProfile(id), r = R[pr.fam]; if (!r || !r[ev] || !audio.ctx) return false;
      const now = audio.ctx.currentTime;
      if (ev === 'place') { if (now - sndLastPlace < 0.04 || sndVoices > 12) return true; sndLastPlace = now; } else if (sndVoices > 24) return true;       // too busy: skip instead of piling up
      P = sndP = pr; sndTrim = (pr.fam === 'frost' ? 0.7 : pr.fam === 'arcane' || pr.fam === 'gem' ? 0.75 : 1) * pr.tr; t0 = now + 0.01; r[ev](arg);
      if (pr.rar > 0 && (ev === 'perfect' || (ev === 'clear' && arg >= 2) || (ev === 'combo' && arg >= 5))) tail(pr.rar, ev === 'perfect');
      return true;
    },
    families: () => Object.keys(R)
  };
})();

