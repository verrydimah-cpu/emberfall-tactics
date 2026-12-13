// Synthesized WebAudio sound: no audio files, everything is oscillators and
// filtered noise. Created lazily on the first user gesture; M or the speaker
// button mutes. Ambient pad loops quietly under battles.

let ctx = null;
let master = null;
let muted = false;
let ambientNodes = null;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
}
export const isMuted = () => muted;

function tone(freq, dur, { type = 'sine', gain = 0.2, slideTo = null, delay = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noise(dur, { gain = 0.2, freq = 1200, q = 0.8, slideTo = null, delay = 0, type = 'bandpass' } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type; filter.frequency.setValueAtTime(freq, t0); filter.Q.value = q;
  if (slideTo) filter.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.08, { type: 'triangle', gain: 0.12 }); },
  step() { noise(0.07, { gain: 0.06, freq: 500, type: 'lowpass' }); },
  swing() { noise(0.16, { gain: 0.16, freq: 2400, slideTo: 500 }); },
  bow() { tone(300, 0.14, { type: 'triangle', gain: 0.14, slideTo: 90 }); noise(0.1, { gain: 0.08, freq: 3000, slideTo: 900 }); },
  hit() { noise(0.14, { gain: 0.24, freq: 700, type: 'lowpass' }); tone(140, 0.16, { type: 'square', gain: 0.1, slideTo: 60 }); },
  crit() { noise(0.2, { gain: 0.3, freq: 900, type: 'lowpass' }); tone(880, 0.22, { type: 'sawtooth', gain: 0.08, slideTo: 220 }); },
  miss() { noise(0.18, { gain: 0.1, freq: 1800, slideTo: 2600 }); },
  fire() { noise(0.5, { gain: 0.22, freq: 900, slideTo: 300, q: 0.5 }); tone(90, 0.45, { type: 'sawtooth', gain: 0.05, slideTo: 50 }); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.32, { type: 'sine', gain: 0.13, delay: i * 0.09 })); },
  shield() { tone(220, 0.3, { type: 'triangle', gain: 0.16 }); tone(330, 0.36, { type: 'triangle', gain: 0.12, delay: 0.07 }); },
  snare() { noise(0.25, { gain: 0.16, freq: 400, slideTo: 1400 }); tone(180, 0.25, { type: 'square', gain: 0.06, slideTo: 90 }); },
  death() { tone(320, 0.5, { type: 'triangle', gain: 0.16, slideTo: 55 }); noise(0.35, { gain: 0.12, freq: 600, slideTo: 150, type: 'lowpass' }); },
  turn() { tone(440, 0.12, { type: 'triangle', gain: 0.1 }); tone(587, 0.16, { type: 'triangle', gain: 0.1, delay: 0.1 }); },
  levelup() { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.34, { type: 'triangle', gain: 0.15, delay: i * 0.11 })); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.55, { type: 'triangle', gain: 0.17, delay: i * 0.16 })); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.6, { type: 'triangle', gain: 0.15, delay: i * 0.2 })); },
  ui() { tone(520, 0.06, { type: 'triangle', gain: 0.08 }); },
};

/** Quiet dusk pad: two detuned triangles through a slow filter LFO. */
export function startAmbient() {
  if (!ctx || ambientNodes) return;
  const g = ctx.createGain();
  g.gain.value = 0.035;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 700;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 260;
  lfo.connect(lfoGain).connect(filter.frequency);
  const oscs = [110, 164.8, 220].map((f) => {
    const o = ctx.createOscillator();
    o.type = 'triangle'; o.frequency.value = f;
    o.connect(filter); o.start();
    return o;
  });
  filter.connect(g).connect(master);
  lfo.start();
  ambientNodes = { oscs, lfo, g };
}
