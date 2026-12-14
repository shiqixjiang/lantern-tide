// Synthesized sound: no audio files, everything is WebAudio oscillators
// and filtered noise. Created lazily on the first user gesture.

let ctx = null;
let muted = false;
let ambient = null;

export function setMuted(m) { muted = m; if (ambient) ambient.gain.gain.value = m ? 0 : 0.05; }
export const isMuted = () => muted;

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
  return ctx;
}

function tone(freq, dur, { type = 'sine', gain = 0.12, slide = null, delay = 0 } = {}) {
  if (muted || !ensure()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noise(dur, { gain = 0.1, freq = 900, q = 0.7, delay = 0, sweep = null } = {}) {
  if (muted || !ensure()) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(); src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.setValueAtTime(freq, t0); filter.Q.value = q;
  if (sweep) filter.frequency.exponentialRampToValueAtTime(sweep, t0 + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + dur * 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(t0);
}

// Gentle looping wave wash; rain adds a brighter hiss layer.
export function startAmbient(weather) {
  if (!ensure() || ambient) return;
  const len = ctx.sampleRate * 3;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { // brownish noise
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.2;
  }
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
  const gain = ctx.createGain(); gain.gain.value = muted ? 0 : 0.05;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 160;
  lfo.connect(lfoGain).connect(filter.frequency);
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(); lfo.start();
  ambient = { gain, filter };
  setWeather(weather);
}
export function setWeather(weather) {
  if (!ambient) return;
  const bright = weather === 'rain' || weather === 'storm';
  ambient.filter.frequency.value = bright ? 1400 : 420;
}

export const sfx = {
  cast() { noise(0.45, { gain: 0.06, freq: 500, sweep: 2400, q: 2 }); },
  splash(big = false) {
    noise(big ? 0.5 : 0.28, { gain: big ? 0.16 : 0.09, freq: 1100, sweep: 300 });
    tone(big ? 220 : 330, 0.18, { slide: 90, gain: 0.05 });
  },
  nibble() { tone(880, 0.07, { type: 'triangle', gain: 0.05 }); },
  bite() {
    tone(1320, 0.1, { type: 'triangle', gain: 0.12 });
    tone(1760, 0.14, { type: 'triangle', gain: 0.12, delay: 0.09 });
    noise(0.25, { gain: 0.12, freq: 900, sweep: 350 });
  },
  reelTick() { tone(2100, 0.025, { type: 'square', gain: 0.018 }); },
  strain() { tone(140, 0.2, { type: 'sawtooth', gain: 0.03, slide: 110 }); },
  snap() {
    noise(0.12, { gain: 0.18, freq: 3200, q: 4 });
    tone(700, 0.3, { slide: 140, gain: 0.08, delay: 0.03 });
  },
  catchJingle(rarity = 0) {
    const base = [523, 587, 659, 784, 1047];
    const notes = rarity >= 3 ? [523, 659, 784, 1047, 1319] : base.slice(0, 3 + rarity);
    notes.forEach((f, i) => tone(f, 0.32, { type: 'triangle', gain: 0.1, delay: i * 0.09 }));
  },
  coin() { tone(1568, 0.09, { type: 'square', gain: 0.04 }); tone(2093, 0.16, { type: 'square', gain: 0.04, delay: 0.07 }); },
  quest() { [659, 880, 1175].forEach((f, i) => tone(f, 0.3, { type: 'triangle', gain: 0.09, delay: i * 0.1 })); },
  ui() { tone(660, 0.05, { type: 'triangle', gain: 0.04 }); },
  denied() { tone(196, 0.16, { type: 'triangle', gain: 0.07, slide: 147 }); },
  thunder() { noise(1.4, { gain: 0.14, freq: 90, q: 0.4, sweep: 45 }); },
  sleep() { [392, 330, 262].forEach((f, i) => tone(f, 0.5, { type: 'sine', gain: 0.07, delay: i * 0.16 })); },
};
