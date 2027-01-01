// Procedural WebAudio: slide rumble, granite clack, broom swish, score chime.
// No audio files — everything is synthesised, so the game stays offline.

let ctx = null;
let enabled = true;
let slideGain = null;
let sweepGain = null;

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  // Looping filtered noise beds for slide + sweep, gains driven per frame.
  slideGain = noiseBed(180, 'lowpass');
  sweepGain = noiseBed(2600, 'bandpass');
  return ctx;
}

function noiseBed(freq, type) {
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.04 * white) / 1.04; // brownish for the rumble bed
    data[i] = type === 'lowpass' ? last * 3.2 : white * 0.5;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf; src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = type; filter.frequency.value = freq; filter.Q.value = 0.7;
  const gain = ctx.createGain(); gain.gain.value = 0;
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start();
  return gain;
}

export function setEnabled(on) {
  enabled = on;
  if (!on && ctx) {
    slideGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    sweepGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  }
  return enabled;
}
export function isEnabled() { return enabled; }
export function unlock() { if (enabled) ensure(); }

// Called every frame while a stone slides: speed 0..1, sweeping boolean.
export function slideLevel(speed01, sweeping) {
  if (!enabled || !ctx) return;
  const t = ctx.currentTime;
  slideGain.gain.setTargetAtTime(Math.min(0.16, speed01 * 0.2), t, 0.08);
  sweepGain.gain.setTargetAtTime(sweeping ? 0.05 : 0, t, 0.05);
}

export function clack(force) {
  if (!enabled || !ensure()) return;
  const t = ctx.currentTime;
  const vol = Math.min(0.5, 0.08 + force / 700);
  // Granite knock: short resonant ping + noise tick.
  for (const [freq, g] of [[1180, vol], [1970, vol * 0.55], [640, vol * 0.7]]) {
    const osc = ctx.createOscillator();
    osc.type = 'sine'; osc.frequency.value = freq * (0.96 + Math.random() * 0.08);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(g, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t); osc.stop(t + 0.18);
  }
}

export function release() {
  if (!enabled || !ensure()) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(220, t);
  osc.frequency.exponentialRampToValueAtTime(90, t + 0.22);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.06, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t); osc.stop(t + 0.26);
}

export function chime(good) {
  if (!enabled || !ensure()) return;
  const notes = good ? [523.25, 659.25, 783.99] : [392, 329.63, 261.63];
  notes.forEach((freq, i) => {
    const t = ctx.currentTime + i * 0.13;
    const osc = ctx.createOscillator();
    osc.type = 'sine'; osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t); osc.stop(t + 0.55);
  });
}
