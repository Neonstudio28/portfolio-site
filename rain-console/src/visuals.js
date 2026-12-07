export class ScopeVisuals {
  constructor(canvas, engine) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.engine = engine;
    this.time = 0;
    this.last = performance.now() / 1000;
    this.drops = Array.from({ length: 110 }, () => this.drop(true));
    this.flash = 0;
    this.freq = new Uint8Array(1024);
    this.wave = new Uint8Array(1024);
    window.addEventListener('rain-console-step', () => { this.flash = 1; });
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  drop(randomY = false) {
    return { x: Math.random(), y: randomY ? Math.random() : -0.08, speed: 0.24 + Math.random() * 0.8, length: 0.025 + Math.random() * 0.09, drift: -0.03 + Math.random() * 0.06 };
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(320, Math.floor(rect.width * dpr));
    this.canvas.height = Math.max(180, Math.floor(rect.height * dpr));
  }

  frame() {
    const now = performance.now() / 1000;
    const dt = Math.min(0.05, now - this.last);
    this.last = now;
    this.time += dt;
    this.flash *= Math.pow(0.02, dt);
    this.draw(dt);
    requestAnimationFrame(() => this.frame());
  }

  draw(dt) {
    const { width: w, height: h } = this.canvas;
    const c = this.ctx;
    c.clearRect(0, 0, w, h);
    const gradient = c.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, '#02070d'); gradient.addColorStop(1, '#030711');
    c.fillStyle = gradient; c.fillRect(0, 0, w, h);

    c.save();
    c.globalAlpha = 0.16;
    c.strokeStyle = '#6aa7bd';
    c.lineWidth = 1;
    for (let x = 0; x < w; x += w / 16) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
    for (let y = 0; y < h; y += h / 6) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    c.restore();

    this.drawRain(w, h, dt);
    if (this.engine.analyser && this.engine.running) {
      this.engine.analyser.getByteFrequencyData(this.freq);
      this.engine.analyser.getByteTimeDomainData(this.wave);
      this.drawSpectrum(w, h);
      this.drawWave(w, h);
    } else {
      this.drawStandby(w, h);
    }
    this.drawScanlines(w, h);
  }

  drawRain(w, h, dt) {
    const c = this.ctx;
    c.save();
    c.strokeStyle = 'rgba(145,225,255,.34)';
    c.lineWidth = Math.max(1, w / 900);
    for (const drop of this.drops) {
      drop.y += drop.speed * dt * (0.4 + this.engine.xy.y);
      drop.x += drop.drift * dt;
      if (drop.y > 1.1) Object.assign(drop, this.drop());
      const x = drop.x * w, y = drop.y * h;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x - drop.drift * w * 0.04, y - drop.length * h); c.stroke();
    }
    c.restore();
  }

  drawSpectrum(w, h) {
    const c = this.ctx;
    const bars = 96;
    const base = h * 0.78;
    const maxHeight = h * 0.48;
    for (let i = 0; i < bars; i++) {
      const value = this.freq[Math.floor((i / bars) ** 1.8 * 420)] / 255;
      const height = Math.max(2, value * maxHeight);
      const x = (i / bars) * w;
      const hue = i / bars;
      c.fillStyle = hue < 0.28 ? `rgba(255,79,163,${0.18 + value * 0.72})` : hue < 0.66 ? `rgba(114,232,255,${0.14 + value * 0.72})` : `rgba(255,189,102,${0.12 + value * 0.7})`;
      c.fillRect(x + 1, base - height, w / bars - 2, height);
      c.fillRect(x + 1, base + 5, w / bars - 2, height * 0.16);
    }
    if (this.flash > 0.04) {
      c.fillStyle = `rgba(255,255,255,${this.flash * 0.055})`;
      c.fillRect(0, 0, w, h);
    }
  }

  drawWave(w, h) {
    const c = this.ctx;
    c.save();
    c.strokeStyle = 'rgba(237,246,255,.82)';
    c.lineWidth = Math.max(1.4, w / 620);
    c.shadowColor = '#72e8ff'; c.shadowBlur = 12;
    c.beginPath();
    const mid = h * 0.28;
    for (let i = 0; i < this.wave.length; i += 4) {
      const x = (i / this.wave.length) * w;
      const y = mid + ((this.wave[i] - 128) / 128) * h * 0.18;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.stroke();
    c.restore();
  }

  drawStandby(w, h) {
    const c = this.ctx;
    c.save();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `${Math.max(18, w / 38)}px ui-monospace, monospace`;
    c.fillStyle = 'rgba(114,232,255,.42)';
    c.fillText('STANDBY / POWER ON', w / 2, h * 0.47 + Math.sin(this.time * 2) * 3);
    c.font = `${Math.max(10, w / 88)}px ui-monospace, monospace`;
    c.fillStyle = 'rgba(237,246,255,.28)';
    c.fillText('procedural rain continues behind the glass', w / 2, h * 0.59);
    c.restore();
  }

  drawScanlines(w, h) {
    const c = this.ctx;
    c.save();
    c.globalAlpha = 0.12;
    c.fillStyle = '#000';
    for (let y = 0; y < h; y += 4) c.fillRect(0, y, w, 1);
    c.globalAlpha = 0.18;
    c.strokeStyle = '#ffffff';
    c.strokeRect(0.5, 0.5, w - 1, h - 1);
    c.restore();
  }
}
