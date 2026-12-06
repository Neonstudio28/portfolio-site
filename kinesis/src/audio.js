export class KinesisAudio {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.rollingGain = null;
    this.master = null;
    this.clickTimer = 0;
  }
  start() {
    if (!this.ctx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.0001;
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.ratio.value = 5;
      this.master.connect(compressor).connect(this.ctx.destination);

      const noiseBuffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const noise = this.ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      filter.Q.value = 1.8;
      this.rollingGain = this.ctx.createGain();
      this.rollingGain.gain.value = 0;
      noise.connect(filter).connect(this.rollingGain).connect(this.master);
      noise.start();

      const hum = this.ctx.createOscillator();
      hum.type = 'triangle';
      hum.frequency.value = 54;
      const humGain = this.ctx.createGain();
      humGain.gain.value = 0.012;
      hum.connect(humGain).connect(this.master);
      hum.start();
    }
    this.ctx.resume();
    this.enabled = true;
    this.master.gain.setTargetAtTime(0.58, this.ctx.currentTime, 0.08);
  }
  stop() {
    if (!this.ctx) return;
    this.enabled = false;
    this.master.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
  }
  toggle() {
    if (this.enabled) this.stop(); else this.start();
    return this.enabled;
  }
  blip(frequency, duration = 0.12, gain = 0.05, type = 'sine', when = 0) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, t);
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(amp).connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.04);
  }
  noiseHit(duration = 0.05, gain = 0.04, frequency = 1800) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const source = this.ctx.createBufferSource();
    const buffer = this.ctx.createBuffer(1, Math.ceil(this.ctx.sampleRate * duration), this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = 2;
    const amp = this.ctx.createGain();
    amp.gain.value = gain;
    source.connect(filter).connect(amp).connect(this.master);
    source.start(t);
  }
  trigger(event) {
    if (!this.ctx || !this.enabled) return;
    if (event.type === 'note') {
      const scale = [392, 440, 523.25, 587.33, 659.25, 783.99, 880];
      const f = scale[event.note % scale.length];
      this.blip(f, 0.44, 0.095, 'sine');
      this.blip(f * 2.01, 0.18, 0.025, 'triangle');
      this.noiseHit(0.025, 0.025, 2600);
    } else if (event.type === 'clack') {
      this.noiseHit(0.08, 0.07, 900);
      this.blip(155, 0.09, 0.035, 'square');
    } else {
      this.noiseHit(0.026, 0.025, 2100);
    }
  }
  routeClick() {
    this.noiseHit(0.05, 0.055, 1200);
    this.blip(246, 0.08, 0.025, 'triangle');
  }
  update(dt, rollingAmount, running) {
    if (!this.ctx || !this.enabled) return;
    this.rollingGain.gain.setTargetAtTime(running ? rollingAmount * 0.035 : 0, this.ctx.currentTime, 0.08);
    this.clickTimer -= dt;
    if (running && this.clickTimer <= 0) {
      this.clickTimer = 0.5;
      this.noiseHit(0.018, 0.012, 1500);
    }
  }
}
