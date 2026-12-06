// Procedural WebAudio for Tidal Fidelity — no samples, all synthesized.
let ctx = null, master = null, tideGain = null, engineGain = null, engineOsc = null, started = false;
let lastMine = 0;

function ensure() {
  if (ctx) return true;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    return true;
  } catch { return false; }
}

function noiseBuffer(seconds = 2) {
  const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

export const audio = {
  unlock() {
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume();
  },

  startAmbience() {
    if (!ensure() || started) return;
    started = true;
    // deep pad: two detuned saws through lowpass
    const padGain = ctx.createGain(); padGain.gain.value = 0.05;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320;
    for (const [freq, detune] of [[55, 0], [55, 7], [82.4, -5]]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = freq; o.detune.value = detune;
      o.connect(lp); o.start();
    }
    lp.connect(padGain); padGain.connect(master);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.05;
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.02;
    lfo.connect(lfoG); lfoG.connect(padGain.gain); lfo.start();
    // tide rumble: filtered noise, gain driven by tide level
    const noise = ctx.createNoiseSource ? null : null;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(3); src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 240; bp.Q.value = 0.7;
    tideGain = ctx.createGain(); tideGain.gain.value = 0.0;
    src.connect(bp); bp.connect(tideGain); tideGain.connect(master);
    src.start();
    // engine hum
    engineOsc = ctx.createOscillator(); engineOsc.type = 'triangle'; engineOsc.frequency.value = 140;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(engineGain); engineGain.connect(master);
    engineOsc.start();
  },

  setTide(level) {
    if (!tideGain || !ctx) return;
    const target = Math.max(0, level - 0.25) * 0.22;
    tideGain.gain.setTargetAtTime(target, ctx.currentTime, 0.6);
    if (level > 0.62 && !this._warned) { this._warned = true; this.alarm(0.4); }
    if (level < 0.4) this._warned = false;
  },

  setEngine(on) {
    if (!engineGain || !ctx) return;
    engineGain.gain.setTargetAtTime(on ? 0.045 : 0.0, ctx.currentTime, 0.15);
    if (engineOsc) engineOsc.frequency.setTargetAtTime(on ? 165 : 140, ctx.currentTime, 0.2);
  },

  blip(freq, dur = 0.09, type = 'sine', vol = 0.12, when = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  },

  mineTick() {
    if (!ctx) return;
    const now = performance.now();
    if (now - lastMine < 130) return;
    lastMine = now;
    this.blip(620 + Math.random() * 260, 0.05, 'square', 0.035);
  },

  deposit() {
    this.blip(520, 0.12, 'sine', 0.14);
    this.blip(780, 0.16, 'sine', 0.12, 0.09);
  },

  build() {
    this.blip(240, 0.1, 'square', 0.1);
    this.blip(360, 0.1, 'square', 0.1, 0.08);
    this.blip(480, 0.18, 'square', 0.1, 0.16);
  },

  zap() { this.blip(1200 + Math.random() * 400, 0.06, 'sawtooth', 0.05); },

  crabDie() {
    this.blip(200, 0.2, 'sawtooth', 0.1);
    this.blip(120, 0.25, 'sawtooth', 0.08, 0.07);
  },

  hubHit() { this.blip(90, 0.3, 'sawtooth', 0.16); },

  alarm(vol = 0.12) {
    if (!ctx) return;
    for (let i = 0; i < 3; i++) this.blip(660, 0.14, 'square', vol, i * 0.22);
  },

  fanfare() {
    if (!ctx) return;
    [523, 659, 784, 1046].forEach((f, i) => this.blip(f, 0.28, 'triangle', 0.14, i * 0.13));
  },
};
