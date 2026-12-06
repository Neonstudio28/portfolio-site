import { formatNumber } from './utils.js';

export class YokochoUI {
  constructor({ rig, audio }) {
    this.rig = rig;
    this.audio = audio;
    this.loader = document.getElementById('loader');
    this.loaderBar = document.getElementById('loader-bar');
    this.loaderStatus = document.getElementById('loader-status');
    this.cinematicButton = document.getElementById('cinematic-button');
    this.exploreButton = document.getElementById('explore-button');
    this.soundButton = document.getElementById('sound-button');
    this.photoButton = document.getElementById('photo-button');
    this.caseButton = document.getElementById('case-button');
    this.caseStudy = document.getElementById('case-study');
    this.caseClose = document.getElementById('case-close');
    this.hintTitle = document.getElementById('hint-title');
    this.hintCopy = document.getElementById('hint-copy');
    this.photoCaption = document.getElementById('photo-caption');
    this.metrics = document.getElementById('metrics');
    this.fps = document.getElementById('fps');
    this.draws = document.getElementById('draws');
    this.tris = document.getElementById('tris');
    this.quality = document.getElementById('quality');
    this.touchStick = document.getElementById('touch-stick');
    this.photoMode = false;
    this.soundEnabled = false;
    this.bind();
    this.updateMode(rig.mode);
  }

  bind() {
    this.cinematicButton.addEventListener('click', () => this.rig.setMode('cinematic'));
    this.exploreButton.addEventListener('click', () => this.rig.setMode('explore'));
    this.soundButton.addEventListener('click', async () => {
      this.soundEnabled = await this.audio.toggle();
      this.soundButton.setAttribute('aria-pressed', String(this.soundEnabled));
      this.soundButton.textContent = this.soundEnabled ? 'Sound on' : 'Sound';
    });
    this.photoButton.addEventListener('click', () => this.togglePhoto());
    this.caseButton.addEventListener('click', () => this.toggleCase(true));
    this.caseClose.addEventListener('click', () => this.toggleCase(false));
    this.caseStudy.addEventListener('click', (event) => {
      if (event.target === this.caseStudy) this.toggleCase(false);
    });
    window.addEventListener('keydown', (event) => {
      const key = event.key.toLowerCase();
      if (key === 'h') this.togglePhoto();
      if (key === 'i') this.toggleCase(this.caseStudy.hidden);
      if (key === 'escape') this.toggleCase(false);
      if (key === 's' && !event.repeat) this.soundButton.click();
      if (key === 'm') this.metrics.hidden = !this.metrics.hidden;
    });
    this.rig.onModeChange = (mode) => this.updateMode(mode);
  }

  updateMode(mode) {
    const cinematic = mode === 'cinematic';
    this.cinematicButton.classList.toggle('is-active', cinematic);
    this.exploreButton.classList.toggle('is-active', !cinematic);
    this.hintTitle.textContent = cinematic ? 'Drag to look' : 'Explore mode';
    this.hintCopy.textContent = cinematic
      ? 'The camera drifts by itself. Press E to walk.'
      : 'WASD or arrows to walk. Shift runs. Press C for cinematic.';
    this.touchStick.hidden = cinematic || !matchMedia('(pointer: coarse)').matches;
  }

  togglePhoto(force) {
    this.photoMode = force ?? !this.photoMode;
    document.body.classList.toggle('photo-mode', this.photoMode);
    this.photoCaption.hidden = !this.photoMode;
  }

  toggleCase(open) {
    this.caseStudy.hidden = !open;
    if (open) this.caseClose.focus({ preventScroll: true });
  }

  setProgress(value, label) {
    this.loaderBar.style.width = `${Math.round(value * 100)}%`;
    if (label) this.loaderStatus.textContent = label;
  }

  finishLoading() {
    this.setProgress(1, 'Ready');
    window.setTimeout(() => this.loader.classList.add('is-done'), 180);
  }

  updateMetrics(renderer, fps, quality) {
    if (this.metrics.hidden) return;
    this.fps.textContent = `${Math.round(fps)}`;
    this.draws.textContent = formatNumber(renderer.info.render.calls);
    this.tris.textContent = formatNumber(renderer.info.render.triangles);
    this.quality.textContent = quality;
  }
}
