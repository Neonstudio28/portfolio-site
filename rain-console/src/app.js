import { RainConsoleEngine, TRACKS, DEFAULT_PATTERN } from './engine.js';
import { ScopeVisuals } from './visuals.js';

const engine = new RainConsoleEngine();
const visuals = new ScopeVisuals(document.getElementById('scope'), engine);
visuals.frame();

const $ = (selector) => document.querySelector(selector);
const power = $('#power');
const stateReadout = $('#state-readout');
const bpmReadout = $('#bpm-readout');
const clock = $('#clock-readout');
const sequencer = $('#sequencer');
const record = $('#record');
const download = $('#download');
const xyPad = $('#xy-pad');
const xyNub = xyPad.querySelector('i');
const colors = { kick: '#ff4fa3', snare: '#ffbd66', hat: '#72e8ff', bass: '#78ffb4' };
const labels = { kick: 'Kick', snare: 'Snare', hat: 'Hat', bass: 'Bass' };
let currentStep = 0;
let recording = false;
let recordStarted = 0;

restore();
buildSequencer();
bindControls();
updatePower(false);
engine.setXY(engine.xy.x, engine.xy.y);

function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem('rain-console-state') || 'null');
    if (!saved) return;
    if (saved.pattern) engine.pattern = saved.pattern;
    for (const key of ['bpm', 'swing', 'density', 'rainLevel']) if (saved[key] != null) engine[key] = saved[key];
    if (saved.xy) engine.xy = saved.xy;
  } catch {}
}

function persist() {
  localStorage.setItem('rain-console-state', JSON.stringify({ pattern: engine.pattern, bpm: engine.bpm, swing: engine.swing, density: engine.density, rainLevel: engine.rainLevel, xy: engine.xy }));
}

function buildSequencer() {
  sequencer.innerHTML = '';
  TRACKS.forEach((track) => {
    const label = document.createElement('div');
    label.className = 'track-label';
    label.textContent = labels[track];
    sequencer.append(label);
    for (let index = 0; index < 16; index++) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'step';
      button.style.setProperty('--accent', colors[track]);
      button.dataset.track = track;
      button.dataset.step = index;
      button.setAttribute('role', 'gridcell');
      button.setAttribute('aria-label', `${labels[track]} step ${index + 1}`);
      button.addEventListener('click', () => {
        engine.pattern[track][index] = engine.pattern[track][index] ? 0 : 1;
        button.classList.toggle('active', !!engine.pattern[track][index]);
        button.setAttribute('aria-pressed', String(!!engine.pattern[track][index]));
        if (engine.pattern[track][index] && engine.ctx) engine.trigger(track, engine.ctx.currentTime, 0.7);
        persist();
      });
      sequencer.append(button);
    }
  });
  refreshPattern();
}

function refreshPattern() {
  document.querySelectorAll('.step').forEach((button) => {
    const active = !!engine.pattern[button.dataset.track][Number(button.dataset.step)];
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}

function bindControls() {
  power.addEventListener('click', () => togglePower());
  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement) return;
    const key = event.key.toLowerCase();
    if (key === ' ') { event.preventDefault(); togglePower(); }
    const triggerKey = { z: 'kick', x: 'snare', c: 'hat', v: 'pluck' }[key];
    if (triggerKey && engine.ctx && engine.running) {
      engine.trigger(triggerKey, engine.ctx.currentTime, 1);
      document.querySelector(`[data-trigger="${triggerKey}"]`)?.classList.add('is-active');
      setTimeout(() => document.querySelector(`[data-trigger="${triggerKey}"]`)?.classList.remove('is-active'), 120);
    }
  });

  const sliderMap = { bpm: 'bpm', swing: 'swing', density: 'density', rain: 'rainLevel' };
  for (const [id, key] of Object.entries(sliderMap)) {
    const input = document.getElementById(id);
    input.value = Math.round(key === 'bpm' ? engine.bpm : key === 'swing' ? engine.swing * 100 : engine[key] * 100);
    const output = input.nextElementSibling;
    const apply = () => {
      const raw = Number(input.value);
      const value = key === 'bpm' ? raw : raw / 100;
      engine.setControl(key, value);
      output.textContent = raw;
      if (key === 'bpm') bpmReadout.textContent = raw;
      persist();
    };
    input.addEventListener('input', apply);
    apply();
  }

  document.querySelectorAll('[data-trigger]').forEach((button) => button.addEventListener('click', () => {
    if (engine.ctx && engine.running) engine.trigger(button.dataset.trigger, engine.ctx.currentTime, 1);
  }));
  document.querySelectorAll('[data-preset]').forEach((button) => button.addEventListener('click', () => applyPreset(button.dataset.preset)));

  bindXY();
  record.addEventListener('click', toggleRecording);
  window.addEventListener('rain-console-step', (event) => {
    currentStep = event.detail.step;
    requestAnimationFrame(markStep);
  });
  setInterval(updateClock, 250);
}

async function togglePower() {
  if (!engine.running) {
    await engine.start();
    updatePower(true);
  } else {
    await engine.stop();
    updatePower(false);
  }
}

function updatePower(on) {
  power.setAttribute('aria-pressed', String(on));
  power.innerHTML = `<i></i>${on ? 'Playing' : 'Power'}`;
  stateReadout.textContent = on ? 'live' : 'standby';
}

function markStep() {
  document.querySelectorAll('.step.current').forEach((el) => el.classList.remove('current'));
  document.querySelectorAll(`.step[data-step="${currentStep}"]`).forEach((el) => el.classList.add('current'));
}

function bindXY() {
  const setFromEvent = (event) => {
    const rect = xyPad.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, 1 - (event.clientY - rect.top) / rect.height));
    engine.setXY(x, y);
    xyNub.style.left = `${x * 100}%`;
    xyNub.style.top = `${(1 - y) * 100}%`;
    xyPad.setAttribute('aria-valuenow', Math.round(x * 100));
    persist();
  };
  xyPad.addEventListener('pointerdown', (event) => { xyPad.setPointerCapture(event.pointerId); setFromEvent(event); });
  xyPad.addEventListener('pointermove', (event) => { if (event.buttons) setFromEvent(event); });
  xyPad.addEventListener('keydown', (event) => {
    const step = 0.05;
    let { x, y } = engine.xy;
    if (event.key === 'ArrowLeft') x -= step;
    if (event.key === 'ArrowRight') x += step;
    if (event.key === 'ArrowDown') y -= step;
    if (event.key === 'ArrowUp') y += step;
    if ([x, y].join() !== [engine.xy.x, engine.xy.y].join()) {
      event.preventDefault();
      engine.setXY(Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y)));
      xyNub.style.left = `${engine.xy.x * 100}%`;
      xyNub.style.top = `${(1 - engine.xy.y) * 100}%`;
      persist();
    }
  });
  xyNub.style.left = `${engine.xy.x * 100}%`;
  xyNub.style.top = `${(1 - engine.xy.y) * 100}%`;
}

function applyPreset(name) {
  const presets = {
    drizzle: { bpm: 72, swing: 0.12, density: 0.28, rainLevel: 0.82, xy: { x: 0.34, y: 0.82 } },
    midnight: { bpm: 84, swing: 0.18, density: 0.54, rainLevel: 0.68, xy: { x: 0.48, y: 0.68 } },
    storm: { bpm: 102, swing: 0.28, density: 0.78, rainLevel: 1, xy: { x: 0.72, y: 0.96 } }
  };
  const preset = presets[name];
  Object.assign(engine, { bpm: preset.bpm, swing: preset.swing, density: preset.density, rainLevel: preset.rainLevel, xy: preset.xy });
  engine.pattern = structuredClone(DEFAULT_PATTERN);
  if (name === 'drizzle') engine.pattern.hat = engine.pattern.hat.map((v, i) => (i % 4 === 0 ? v : 0));
  if (name === 'storm') engine.pattern.kick[10] = 1;
  refreshPattern();
  bindXYValues();
  for (const [id, key] of Object.entries({ bpm: 'bpm', swing: 'swing', density: 'density', rain: 'rainLevel' })) {
    const input = document.getElementById(id);
    input.value = Math.round(key === 'bpm' ? engine.bpm : engine[key] * 100);
    input.dispatchEvent(new Event('input'));
  }
  document.querySelectorAll('[data-preset]').forEach((button) => button.classList.toggle('is-active', button.dataset.preset === name));
}

function bindXYValues() {
  engine.setXY(engine.xy.x, engine.xy.y);
  xyNub.style.left = `${engine.xy.x * 100}%`;
  xyNub.style.top = `${(1 - engine.xy.y) * 100}%`;
}

async function toggleRecording() {
  if (!recording) {
    if (!engine.running) await togglePower();
    recording = engine.startRecording();
    if (!recording) return;
    recordStarted = performance.now();
    record.classList.add('is-recording');
    record.textContent = 'Stop take';
    download.hidden = true;
    return;
  }
  const blob = await engine.stopRecording();
  recording = false;
  record.classList.remove('is-recording');
  record.textContent = 'Record take';
  if (!blob) return;
  if (download.dataset.url) URL.revokeObjectURL(download.dataset.url);
  const url = URL.createObjectURL(blob);
  download.dataset.url = url;
  download.href = url;
  download.download = `rain-console-take-${new Date().toISOString().replace(/[:.]/g, '-')}.webm`;
  download.textContent = `Download take · ${(blob.size / 1024 / 1024).toFixed(1)} MB`;
  download.hidden = false;
}

function updateClock() {
  if (recording) {
    const elapsed = Math.floor((performance.now() - recordStarted) / 1000);
    clock.textContent = `REC ${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`;
    clock.style.color = '#ff6eaa';
  } else {
    clock.textContent = engine.running ? `step ${String(currentStep + 1).padStart(2, '0')}` : 'standby';
    clock.style.color = '';
  }
}

window.__rainConsole = { engine, visuals };
