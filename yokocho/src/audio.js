export class YokochoAudio {
  constructor() {
    this.context = null;
    this.master = null;
    this.enabled = false;
    this.started = false;
    this.nextDrop = 0;
    this.nextThunder = 18;
    this.nextTrain = 9;
    this.nodes = [];
  }

  async toggle() {
    if (this.enabled) {
      this.disable();
      return false;
    }
    await this.enable();
    return true;
  }

  async enable() {
    if (!this.context) this.createGraph();
    if (this.context.state === 'suspended') await this.context.resume();
    this.enabled = true;
    const now = this.context.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(0.72, now, 0.8);
  }

  disable() {
    if (!this.context) return;
    this.enabled = false;
    const now = this.context.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(0.0001, now, 0.32);
  }

  createGraph() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    this.context = new AudioContext();
    this.master = this.context.createGain();
    this.master.gain.value = 0.0001;
    const compressor = this.context.createDynamicsCompressor();
    compressor.threshold.value = -24;
    compressor.knee.value = 18;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.02;
    compressor.release.value = 0.28;
    this.master.connect(compressor);
    compressor.connect(this.context.destination);

    this.addRainLayer();
    this.addCityBed();
    this.addSynthPad();
    this.started = true;
  }

  noiseBuffer(seconds = 2) {
    const sampleRate = this.context.sampleRate;
    const buffer = this.context.createBuffer(1, sampleRate * seconds, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.82 + white * 0.18;
      data[i] = white * 0.62 + last * 0.38;
    }
    return buffer;
  }

  addRainLayer() {
    const ctx = this.context;
    for (const [pan, frequency, gainValue] of [[-0.34, 3100, 0.095], [0.32, 4300, 0.075], [0, 1050, 0.055]]) {
      const source = ctx.createBufferSource();
      source.buffer = this.noiseBuffer(2.7);
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      filter.Q.value = 0.58;
      const gain = ctx.createGain();
      gain.gain.value = gainValue;
      const stereo = ctx.createStereoPanner();
      stereo.pan.value = pan;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(stereo);
      stereo.connect(this.master);
      source.start();
      this.nodes.push({ type: 'rain', gain, filter, base: gainValue });
    }
  }

  addCityBed() {
    const ctx = this.context;
    const humGain = ctx.createGain();
    humGain.gain.value = 0.018;
    humGain.connect(this.master);
    for (const frequency of [48, 96.5, 144.2]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = frequency;
      const gain = ctx.createGain();
      gain.gain.value = frequency < 50 ? 0.7 : 0.18;
      osc.connect(gain);
      gain.connect(humGain);
      osc.start();
    }

    const neonBuzz = ctx.createOscillator();
    neonBuzz.type = 'sawtooth';
    neonBuzz.frequency.value = 118;
    const buzzFilter = ctx.createBiquadFilter();
    buzzFilter.type = 'bandpass';
    buzzFilter.frequency.value = 860;
    buzzFilter.Q.value = 8;
    const buzzGain = ctx.createGain();
    buzzGain.gain.value = 0.006;
    neonBuzz.connect(buzzFilter);
    buzzFilter.connect(buzzGain);
    buzzGain.connect(this.master);
    neonBuzz.start();
  }

  addSynthPad() {
    const ctx = this.context;
    const padGain = ctx.createGain();
    padGain.gain.value = 0.026;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 720;
    filter.Q.value = 0.7;
    padGain.connect(filter);
    filter.connect(this.master);
    const notes = [110, 164.81, 220, 261.63];
    notes.forEach((frequency, index) => {
      const osc = ctx.createOscillator();
      osc.type = index % 2 ? 'triangle' : 'sine';
      osc.frequency.value = frequency;
      osc.detune.value = index % 2 ? 5 : -4;
      const gain = ctx.createGain();
      gain.gain.value = index < 2 ? 0.34 : 0.18;
      osc.connect(gain);
      gain.connect(padGain);
      osc.start();
    });
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.045;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 190;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();
  }

  update(time, intensity = 0.8) {
    if (!this.context || !this.enabled) return;
    for (const node of this.nodes) {
      if (node.type === 'rain') node.gain.gain.setTargetAtTime(node.base * (0.72 + intensity * 0.46), this.context.currentTime, 0.8);
    }
    if (time > this.nextDrop) {
      this.drop();
      this.nextDrop = time + 0.18 + Math.random() * 0.75;
    }
    if (time > this.nextThunder) {
      this.thunder();
      this.nextThunder = time + 28 + Math.random() * 42;
    }
    if (time > this.nextTrain) {
      this.train();
      this.nextTrain = time + 22 + Math.random() * 18;
    }
  }

  drop() {
    const ctx = this.context;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1200 + Math.random() * 1400, now);
    osc.frequency.exponentialRampToValueAtTime(420 + Math.random() * 280, now + 0.075);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.018 + Math.random() * 0.018, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    osc.connect(gain);
    gain.connect(pan);
    pan.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  cue(kind) {
    if (!this.context || !this.enabled) return;
    const ctx = this.context;
    const now = ctx.currentTime;
    const playTone = (frequency, offset, duration, peak, type = 'sine') => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, now + offset);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(peak, now + offset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + duration);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now + offset);
      osc.stop(now + offset + duration + 0.03);
    };
    if (kind === 'pickup') {
      playTone(520, 0, 0.16, 0.055, 'triangle');
      playTone(780, 0.09, 0.2, 0.045, 'triangle');
    } else if (kind === 'delivery') {
      playTone(392, 0, 0.16, 0.055, 'triangle');
      playTone(523.25, 0.08, 0.18, 0.05, 'triangle');
      playTone(659.25, 0.17, 0.28, 0.052, 'triangle');
    } else if (kind === 'complete') {
      [392, 493.88, 587.33, 783.99].forEach((frequency, index) => playTone(frequency, index * 0.075, 0.32, 0.052, 'triangle'));
    } else if (kind === 'error') {
      playTone(180, 0, 0.14, 0.04, 'square');
    } else if (kind === 'bump') {
      const source = ctx.createBufferSource();
      source.buffer = this.noiseBuffer(0.22);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 180;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.09, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      source.start(now);
    }
  }

  thunder() {
    const ctx = this.context;
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer(1.7);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(96, now);
    filter.frequency.exponentialRampToValueAtTime(42, now + 1.4);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.7);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(now);
  }

  train() {
    const ctx = this.context;
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer(2.4);
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 1.1);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 5.4);
    const pan = ctx.createStereoPanner();
    pan.pan.setValueAtTime(-0.8, now);
    pan.pan.linearRampToValueAtTime(0.8, now + 5.2);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(pan);
    pan.connect(this.master);
    source.start(now);
    source.stop(now + 5.6);
  }
}
