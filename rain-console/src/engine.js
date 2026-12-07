export const TRACKS = ['kick', 'snare', 'hat', 'bass'];
export const DEFAULT_PATTERN = {
  kick: [1,0,0,0,1,0,0,0,1,0,1,0,1,0,0,0],
  snare: [0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0],
  hat: [1,0,1,1,1,0,1,1,1,0,1,1,1,0,1,1],
  bass: [1,0,0,1,0,0,1,0,0,0,1,0,1,0,0,1]
};

export class RainConsoleEngine {
  constructor() {
    this.ctx = null;
    this.running = false;
    this.bpm = 84;
    this.swing = 0.18;
    this.density = 0.54;
    this.rainLevel = 0.68;
    this.xy = { x: 0.48, y: 0.68 };
    this.step = 0;
    this.nextStepTime = 0;
    this.pattern = structuredClone(DEFAULT_PATTERN);
    this.recorder = null;
    this.recordChunks = [];
    this.nextThunder = 20;
    this.nextTrain = 34;
  }

  async start() {
    if (!this.ctx) this.createGraph();
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    this.running = true;
    this.nextStepTime = this.ctx.currentTime + 0.06;
    this.master.gain.setTargetAtTime(0.78, this.ctx.currentTime, 0.25);
    this.setXY(this.xy.x, this.xy.y);
  }

  async stop() {
    if (!this.ctx) return;
    this.running = false;
    this.master.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.18);
  }

  createGraph() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0001;
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -21;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 5;
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.recorderDestination = this.ctx.createMediaStreamDestination();
    this.master.connect(this.compressor);
    this.compressor.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);
    this.analyser.connect(this.recorderDestination);

    this.reverb = this.ctx.createConvolver();
    this.reverb.buffer = this.impulse(2.8, 2.6);
    this.reverbGain = this.ctx.createGain();
    this.reverbGain.gain.value = 0.22;
    this.reverb.connect(this.reverbGain);
    this.reverbGain.connect(this.master);

    this.noise = this.noiseBuffer(3.2);
    this.rainBus = this.ctx.createGain();
    this.rainBus.gain.value = this.rainLevel;
    this.rainBus.connect(this.master);
    this.addRainLayer(2600, 0.09, -0.34);
    this.addRainLayer(4300, 0.064, 0.35);
    this.addRainLayer(980, 0.045, 0);
    this.addPad();
    this.addHum();
    this.timer = setInterval(() => this.schedule(), 28);
  }

  impulse(seconds, decay) {
    const rate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(2, rate * seconds, rate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, decay);
    }
    return buffer;
  }

  noiseBuffer(seconds = 2) {
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * seconds, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      brown = brown * 0.84 + white * 0.16;
      data[i] = white * 0.58 + brown * 0.42;
    }
    return buffer;
  }

  addRainLayer(frequency, amount, pan) {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = 0.62;
    const gain = this.ctx.createGain();
    gain.gain.value = amount;
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = pan;
    source.connect(filter); filter.connect(gain); gain.connect(panner); panner.connect(this.rainBus);
    source.start();
  }

  addPad() {
    this.padFilter = this.ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.frequency.value = 720;
    this.padFilter.Q.value = 0.8;
    this.padGain = this.ctx.createGain();
    this.padGain.gain.value = 0.036;
    this.padFilter.connect(this.padGain);
    this.padGain.connect(this.master);
    this.padGain.connect(this.reverb);
    [110, 164.81, 220, 277.18].forEach((frequency, index) => {
      const osc = this.ctx.createOscillator();
      osc.type = index % 2 ? 'triangle' : 'sine';
      osc.frequency.value = frequency;
      osc.detune.value = index % 2 ? 5 : -4;
      const gain = this.ctx.createGain();
      gain.gain.value = index < 2 ? 0.28 : 0.15;
      osc.connect(gain); gain.connect(this.padFilter); osc.start();
    });
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.047;
    const depth = this.ctx.createGain();
    depth.gain.value = 150;
    lfo.connect(depth); depth.connect(this.padFilter.frequency); lfo.start();
  }

  addHum() {
    const gain = this.ctx.createGain();
    gain.gain.value = 0.014;
    gain.connect(this.master);
    [48, 96.3].forEach((frequency, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine'; osc.frequency.value = frequency;
      const g = this.ctx.createGain(); g.gain.value = i ? 0.22 : 0.72;
      osc.connect(g); g.connect(gain); osc.start();
    });
  }

  schedule() {
    if (!this.running || !this.ctx) return;
    const ahead = this.ctx.currentTime + 0.14;
    while (this.nextStepTime < ahead) {
      const secondsPerStep = 60 / this.bpm / 4;
      const swungTime = this.nextStepTime + (this.step % 2 ? this.swing * secondsPerStep * 0.48 : 0);
      this.playStep(this.step, swungTime);
      this.nextStepTime += secondsPerStep;
      this.step = (this.step + 1) % 16;
    }
    if (this.ctx.currentTime > this.nextThunder) { this.thunder(this.ctx.currentTime + 0.02); this.nextThunder = this.ctx.currentTime + 32 + Math.random() * 45; }
    if (this.ctx.currentTime > this.nextTrain) { this.train(this.ctx.currentTime + 0.02); this.nextTrain = this.ctx.currentTime + 48 + Math.random() * 34; }
  }

  playStep(step, time) {
    for (const track of TRACKS) if (this.pattern[track][step]) this.trigger(track, time, 0.9);
    if (Math.random() < this.density * 0.34) this.pluck(time + Math.random() * 0.018, 0.32 + this.density * 0.35);
    window.dispatchEvent(new CustomEvent('rain-console-step', { detail: { step, time } }));
  }

  trigger(kind, time = this.ctx?.currentTime ?? 0, velocity = 1) {
    if (!this.ctx) return;
    if (kind === 'kick') this.kick(time, velocity);
    if (kind === 'snare') this.snare(time, velocity);
    if (kind === 'hat') this.hat(time, velocity);
    if (kind === 'bass') this.bass(time, velocity);
    if (kind === 'pluck') this.pluck(time, velocity);
  }

  envelope(gain, time, attack, peak, decay) {
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + decay);
  }

  noiseSource(duration = 0.4) {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    return source;
  }

  kick(time, velocity) {
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(148, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
    const gain = this.ctx.createGain();
    this.envelope(gain, time, 0.004, 0.58 * velocity, 0.32);
    osc.connect(gain); gain.connect(this.master); gain.connect(this.reverb);
    osc.start(time); osc.stop(time + 0.34);
  }

  snare(time, velocity) {
    const source = this.noiseSource();
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 1900; filter.Q.value = 0.8;
    const gain = this.ctx.createGain();
    this.envelope(gain, time, 0.003, 0.24 * velocity, 0.18);
    source.connect(filter); filter.connect(gain); gain.connect(this.master); gain.connect(this.reverb);
    source.start(time); source.stop(time + 0.22);
    const osc = this.ctx.createOscillator(); osc.type = 'triangle'; osc.frequency.value = 184;
    const og = this.ctx.createGain(); this.envelope(og, time, 0.002, 0.09 * velocity, 0.11);
    osc.connect(og); og.connect(this.master); osc.start(time); osc.stop(time + 0.12);
  }

  hat(time, velocity) {
    const source = this.noiseSource();
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass'; filter.frequency.value = 7200;
    const gain = this.ctx.createGain();
    this.envelope(gain, time, 0.001, 0.095 * velocity, 0.045);
    source.connect(filter); filter.connect(gain); gain.connect(this.master); gain.connect(this.reverb);
    source.start(time); source.stop(time + 0.06);
  }

  bass(time, velocity) {
    const notes = [55, 55, 65.41, 49, 58.27];
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth'; osc.frequency.value = notes[this.step % notes.length];
    const filter = this.ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 260; filter.Q.value = 4;
    const gain = this.ctx.createGain(); this.envelope(gain, time, 0.006, 0.14 * velocity, 0.24);
    osc.connect(filter); filter.connect(gain); gain.connect(this.master);
    osc.start(time); osc.stop(time + 0.27);
  }

  pluck(time, velocity = 0.5) {
    const notes = [220, 261.63, 293.66, 329.63, 392, 440, 523.25];
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle'; osc.frequency.value = notes[Math.floor(Math.random() * notes.length)] * (Math.random() > 0.72 ? 0.5 : 1);
    const gain = this.ctx.createGain(); this.envelope(gain, time, 0.004, 0.09 * velocity, 0.48);
    const pan = this.ctx.createStereoPanner(); pan.pan.value = Math.random() * 1.4 - 0.7;
    osc.connect(gain); gain.connect(pan); pan.connect(this.master); pan.connect(this.reverb);
    osc.start(time); osc.stop(time + 0.55);
  }

  thunder(time) {
    const source = this.noiseSource();
    const filter = this.ctx.createBiquadFilter(); filter.type = 'lowpass';
    filter.frequency.setValueAtTime(110, time); filter.frequency.exponentialRampToValueAtTime(38, time + 1.8);
    const gain = this.ctx.createGain(); this.envelope(gain, time, 0.08, 0.16, 2.2);
    source.connect(filter); filter.connect(gain); gain.connect(this.master); gain.connect(this.reverb);
    source.start(time); source.stop(time + 2.4);
  }

  train(time) {
    const source = this.noiseSource(); source.loop = true;
    const filter = this.ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = 520; filter.Q.value = 1.4;
    const gain = this.ctx.createGain(); this.envelope(gain, time, 1.2, 0.065, 5.8);
    const pan = this.ctx.createStereoPanner(); pan.pan.setValueAtTime(-0.85, time); pan.pan.linearRampToValueAtTime(0.85, time + 5.4);
    source.connect(filter); filter.connect(gain); gain.connect(pan); pan.connect(this.master); pan.connect(this.reverb);
    source.start(time); source.stop(time + 6);
  }

  setXY(x, y) {
    this.xy = { x, y };
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.padFilter.frequency.setTargetAtTime(260 + Math.pow(x, 1.7) * 3100, now, 0.08);
    this.padGain.gain.setTargetAtTime(0.018 + x * 0.04, now, 0.12);
    this.rainBus.gain.setTargetAtTime(this.rainLevel * (0.28 + y * 1.2), now, 0.12);
  }

  setControl(name, value) {
    this[name] = value;
    if (name === 'rainLevel') this.setXY(this.xy.x, this.xy.y);
  }

  startRecording() {
    if (!this.ctx || this.recorder) return false;
    this.recordChunks = [];
    this.recorder = new MediaRecorder(this.recorderDestination.stream, { mimeType: MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm' });
    this.recorder.ondataavailable = (event) => { if (event.data.size) this.recordChunks.push(event.data); };
    this.recorder.start(250);
    return true;
  }

  stopRecording() {
    return new Promise((resolve) => {
      if (!this.recorder) return resolve(null);
      this.recorder.onstop = () => {
        const blob = new Blob(this.recordChunks, { type: this.recorder.mimeType || 'audio/webm' });
        this.recorder = null;
        resolve(blob);
      };
      this.recorder.stop();
    });
  }
}
