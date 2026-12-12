// audio.js — every sound is synthesized in the browser; no audio files.
// A soft cave pad under footsteps, pickups that chime in a rising scale,
// and a gate that sounds like it weighs something.

let ctx = null;
let master = null;
let muted = false;
let gemStep = 0;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  startCavePad();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() { return muted; }

function tone(freq, dur, type, gain, slideTo, delay) {
  if (!ctx) return;
  const t0 = ctx.currentTime + (delay || 0);
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain || 0.12, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, gain, filterFreq) {
  if (!ctx) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq || 800;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(master);
  src.start();
}

function startCavePad() {
  // Two detuned low sines breathing slowly: the sound of being underground.
  for (const freq of [55, 82.4]) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    g.gain.value = 0.028;
    lfo.frequency.value = 0.07;
    lfoGain.gain.value = 0.012;
    lfo.connect(lfoGain).connect(g.gain);
    osc.connect(g).connect(master);
    osc.start();
    lfo.start();
  }
}

export const sfx = {
  step() { noiseBurst(0.05, 0.05, 500); },
  bump() { tone(90, 0.09, 'triangle', 0.10, 60); noiseBurst(0.04, 0.04, 300); },
  gem() {
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];
    tone(scale[gemStep % scale.length], 0.28, 'sine', 0.13);
    tone(scale[gemStep % scale.length] * 2, 0.18, 'sine', 0.04);
    gemStep++;
  },
  flask() { tone(392, 0.16, 'sine', 0.10, 587); tone(784, 0.22, 'sine', 0.07, null, 0.07); },
  key() { tone(880, 0.14, 'triangle', 0.12); tone(1318.5, 0.3, 'triangle', 0.12, null, 0.1); },
  gate() { tone(65, 0.7, 'sawtooth', 0.06, 49); noiseBurst(0.55, 0.10, 240); tone(196, 0.5, 'sine', 0.08, null, 0.25); },
  chalk() { noiseBurst(0.07, 0.06, 2400); },
  flare() { noiseBurst(0.35, 0.08, 3200); tone(1568, 0.4, 'sine', 0.05, 2093); },
  sentinelHit() { tone(220, 0.35, 'sawtooth', 0.12, 110); noiseBurst(0.2, 0.12, 900); },
  sentinelNear() { tone(1108, 0.16, 'sine', 0.035, 1046); },
  lowOil() { tone(659, 0.14, 'sine', 0.06); tone(659, 0.14, 'sine', 0.06, null, 0.18); },
  levelClear() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.5, 'triangle', 0.11, null, i * 0.12)); },
  victory() { [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, 0.65, 'triangle', 0.11, null, i * 0.15)); },
  gameOver() { [392, 329.63, 261.63, 196].forEach((f, i) => tone(f, 0.6, 'sine', 0.10, null, i * 0.22)); },
  click() { tone(740, 0.06, 'sine', 0.06); },
};
