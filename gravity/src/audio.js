export class GravityAudio {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.master = null;
    this.osc = null;
  }
  toggle() {
    if (!this.ctx) this.init();
    this.enabled = !this.enabled;
    if (this.enabled) { this.ctx.resume(); this.startDrone(); } else { this.stopDrone(); }
    return this.enabled;
  }
  init() {
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.12;
    this.master.connect(this.ctx.destination);
  }
  startDrone() {
    if (this.osc) return;
    this.osc = this.ctx.createOscillator();
    this.osc.type = 'sine';
    this.osc.frequency.value = 55;
    const g = this.ctx.createGain();
    g.gain.value = 0.04;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lg = this.ctx.createGain();
    lg.gain.value = 0.02;
    lfo.connect(lg); lg.connect(g.gain);
    this.osc.connect(g); g.connect(this.master);
    this.osc.start(); lfo.start();
    this.osc._lfo = lfo;
  }
  stopDrone() {
    if (this.osc) { this.osc.stop(); this.osc._lfo.stop(); this.osc = null; }
  }
  collision() {
    if (!this.enabled) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(180, this.ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(40, this.ctx.currentTime + 0.5);
    g.gain.setValueAtTime(0.15, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.5);
    o.connect(g); g.connect(this.master);
    o.start(); o.stop(this.ctx.currentTime + 0.5);
  }
  launch() {
    if (!this.enabled) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(300, this.ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(900, this.ctx.currentTime + 0.3);
    g.gain.setValueAtTime(0.06, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.35);
    o.connect(g); g.connect(this.master);
    o.start(); o.stop(this.ctx.currentTime + 0.35);
  }
}
