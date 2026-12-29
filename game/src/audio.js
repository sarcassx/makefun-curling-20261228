// audio.js — all sound is synthesised with WebAudio, no files: the low
// rumble of a stone on pebbled ice, brush swishes while sweeping, the
// granite clack of a take-out, and small UI / scoring chimes.

let ctx = null;
let master = null;
let rumble = null;   // {gain, filter} for the travelling stone
let brush = null;    // {gain} for sweeping
let muted = false;

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.9;
  master.connect(ctx.destination);
  return true;
}

function noiseBuffer(seconds) {
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    // Slightly brown noise: ice rumble, not hiss.
    const white = Math.random() * 2 - 1;
    last = (last + 0.06 * white) / 1.06;
    data[i] = last * 3.2;
  }
  return buf;
}

function loopNoise(filterType, freq, q) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(2.5);
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType; filter.frequency.value = freq; filter.Q.value = q;
  const gain = ctx.createGain(); gain.gain.value = 0;
  src.connect(filter); filter.connect(gain); gain.connect(master);
  src.start();
  return { src, filter, gain };
}

// Called on the first user gesture; safe to call repeatedly.
export function unlockAudio() {
  if (!ensure()) return;
  if (!rumble) rumble = loopNoise('lowpass', 320, 0.6);
  if (!brush) brush = loopNoise('bandpass', 2400, 0.8);
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.9;
}
export const isMuted = () => muted;

// Stone speed drives the rumble: loud and bright at delivery, a whisper
// as it dies into the house.
export function setStoneRumble(speed) {
  if (!rumble) return;
  const t = ctx.currentTime;
  const level = Math.min(0.5, speed * 0.045);
  rumble.gain.gain.setTargetAtTime(level, t, 0.08);
  rumble.filter.frequency.setTargetAtTime(180 + speed * 55, t, 0.1);
}

export function setBrush(on, vigour = 1) {
  if (!brush) return;
  const t = ctx.currentTime;
  brush.gain.gain.setTargetAtTime(on ? 0.16 * vigour : 0, t, 0.05);
  if (on) brush.filter.frequency.setTargetAtTime(1900 + Math.random() * 900, t, 0.07);
}

function tone(freq, dur, type, level, when = 0, slideTo = null) {
  if (!ensure()) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(level, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain); gain.connect(master);
  osc.start(t); osc.stop(t + dur + 0.02);
}

// Granite on granite: a short pitched knock scaled by impact strength.
export function clack(strength) {
  if (!ensure()) return;
  const s = Math.min(1, strength / 6);
  tone(1450 + Math.random() * 350, 0.09, 'triangle', 0.25 + 0.5 * s);
  tone(2900 + Math.random() * 500, 0.05, 'sine', 0.18 * s);
  if (brush) { /* impact briefly masks the brushes, like the real rink */ }
}

export const uiClick = () => tone(660, 0.06, 'sine', 0.12);
export const releaseWhoosh = () => tone(240, 0.35, 'sine', 0.1, 0, 520);

// Scoring chime: rising notes for the player, falling for the CPU.
export function scoreChime(forPlayer, points) {
  const base = forPlayer ? [523, 659, 784, 1047] : [392, 330, 262, 196];
  for (let i = 0; i < Math.min(4, 1 + points); i++) {
    tone(base[i], 0.32, 'triangle', 0.16, i * 0.11);
  }
}

export function winFanfare() {
  [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
    tone(f, 0.4, 'triangle', 0.18, i * 0.16));
}
