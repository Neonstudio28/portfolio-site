import { extractPatterns, WFC } from './wfc.js';
import { sampleFactories } from './samples.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const $ = (s) => document.getElementById(s);

const state = {
  running: !reducedMotion,
  speed: 3,
  gridSize: 48,
  sample: 'maze',
  entropyOverlay: false,
  ghost: true,
  seed: Math.floor(Math.random() * 100000),
  forceCell: -1,
  startedAt: performance.now(),
  activeMs: 0,
  lastTick: performance.now(),
  bans: 0,
  finished: false,
  givingUp: false,
};

let patternData = null;
let palette = null;
let wfc = null;
let imageData = null;

function currentSample() {
  return sampleFactories[state.sample]();
}

function setup() {
  const sample = currentSample();
  palette = sample.palette;
  patternData = extractPatterns(sample.data, sample.width, sample.height, 3, true);
  wfc = new WFC(patternData, state.gridSize, state.gridSize, state.seed);
  canvas.width = state.gridSize;
  canvas.height = state.gridSize;
  imageData = ctx.createImageData(state.gridSize, state.gridSize);
  state.startedAt = performance.now();
  state.finished = false;
  state.givingUp = false;
  state.bans = 0;
  $('patterns').textContent = patternData.patterns.length.toLocaleString();
  $('restarts').textContent = wfc.restarts;
  $('collapsed').textContent = `0 / ${state.gridSize * state.gridSize}`;
  $('status').textContent = 'collapsing…';
  renderSamplePreviews();
}

function renderSamplePreviews() {
  document.querySelectorAll('.sample').forEach((el) => {
    const factory = sampleFactories[el.dataset.sample];
    const s = factory();
    const c = el.querySelector('canvas');
    c.width = s.width; c.height = s.height;
    const cx = c.getContext('2d');
    const img = cx.createImageData(s.width, s.height);
    for (let i = 0; i < s.data.length; i++) {
      const col = s.palette[s.data[i]];
      img.data[i * 4] = col[0]; img.data[i * 4 + 1] = col[1]; img.data[i * 4 + 2] = col[2]; img.data[i * 4 + 3] = 255;
    }
    cx.putImageData(img, 0, 0);
  });
}

function render() {
  const data = imageData.data;
  const n = state.gridSize;
  for (let i = 0; i < n * n; i++) {
    let col;
    const definite = wfc.definite(i);
    if (state.entropyOverlay && !definite) {
      // cyan-hot by inverse entropy: low possibilities = bright
      const ratio = wfc.possibleCount[i] / patternData.patterns.length;
      const heat = 1 - ratio;
      col = [30 + heat * 225, 60 + heat * 160, 100 + heat * 120];
    } else {
      col = wfc.cellColor(i, palette);
      if (!definite && !state.ghost) {
        col = [12, 12, 18];
      } else if (!definite) {
        col = [col[0] * 0.45, col[1] * 0.45, col[2] * 0.55];
      }
    }
    data[i * 4] = col[0];
    data[i * 4 + 1] = col[1];
    data[i * 4 + 2] = col[2];
    data[i * 4 + 3] = 255;
  }
  ctx.putImageData(imageData, 0, 0);
}

function collapseStep() {
  if (state.forceCell >= 0 && wfc.collapsedState[state.forceCell] < 0 && wfc.possibleCount[state.forceCell] > 0) {
    const i = state.forceCell;
    state.forceCell = -1;
    wfc.collapseAt(i);
    wfc.propagate();
    return;
  }
  state.forceCell = -1;
  wfc.step();
}

function tick() {
  requestAnimationFrame(tick);
  if (!wfc) return;

  state.frame = (state.frame || 0) + 1;
  state.lastTick = performance.now();
  const nowT = performance.now();
  if (state.running && !state.finished) {
    state.activeMs += nowT - (state.lastTick || nowT);
    const budget = 6 + state.speed;
    const frameStart = performance.now();
    let s = 0;
    while (s < state.speed * 4 && performance.now() - frameStart < budget) {
      if (wfc.done || wfc.contradiction) break;
      collapseStep();
      s++;
    }
    if (wfc.contradiction) {
      wfc.restarts += 1;
      if (wfc.restarts > 25) {
        state.givingUp = true;
        state.finished = true;
        $('status').textContent = 'contradiction-prone seed — try new seed';
      } else {
        state.seed = Math.floor(Math.random() * 1000000);
        const restarts = wfc.restarts;
        const oldBans = wfc.totalBans;
        wfc = new WFC(patternData, state.gridSize, state.gridSize, state.seed);
        wfc.restarts = restarts;
        wfc.totalBans += oldBans;
        $('restarts').textContent = restarts;
        $('status').textContent = 'contradiction — reseeded';
      }
    } else if (wfc.done) {
      state.finished = true;
      const secs = (state.activeMs / 1000).toFixed(1);
      $('status').textContent = `structure complete in ${secs}s`;
    }
    if (state.frame % 2 === 0 || wfc.done) render();
  }

  const total = state.gridSize * state.gridSize;
  $('collapsed').textContent = `${wfc.collapsedCount.toLocaleString()} / ${total.toLocaleString()}`;
  $('bans').textContent = wfc.totalBans > 1000 ? (wfc.totalBans / 1000).toFixed(1) + 'k' : wfc.totalBans;
  if (!state.finished) $('elapsed').textContent = (state.activeMs / 1000).toFixed(1) + 's';
}

// --- interaction ---
canvas.addEventListener('pointerdown', (e) => {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((e.clientX - rect.left) / rect.width * state.gridSize);
  const y = Math.floor((e.clientY - rect.top) / rect.height * state.gridSize);
  if (x < 0 || y < 0 || x >= state.gridSize || y >= state.gridSize) return;
  const i = y * state.gridSize + x;
  if (wfc.collapsedState[i] < 0) {
    state.forceCell = i;
    state.running = true;
    $('power').textContent = 'Pause';
    if (state.finished) return;
    $('status').textContent = 'manual collapse queued';
  }
});

$('power').addEventListener('click', () => {
  state.running = !state.running;
  $('power').textContent = state.running ? 'Pause' : 'Run';
});

$('restart').addEventListener('click', () => {
  state.seed = Math.floor(Math.random() * 1000000);
  setup();
});

$('finish').addEventListener('click', () => {
  if (state.finished) return;
  const deadline = performance.now() + 8000;
  while (!wfc.done && !wfc.contradiction && performance.now() < deadline) {
    for (let s = 0; s < 200; s++) {
      if (wfc.done || wfc.contradiction) break;
      wfc.step();
    }
    if (wfc.contradiction) {
      wfc.restarts += 1;
      state.seed = Math.floor(Math.random() * 1000000);
      const restarts = wfc.restarts;
      wfc = new WFC(patternData, state.gridSize, state.gridSize, state.seed);
      wfc.restarts = restarts;
    }
  }
  render();
  if (wfc.done) {
    state.finished = true;
    $('status').textContent = 'structure complete (fast-forwarded)';
  }
  $('restarts').textContent = wfc.restarts;
});

$('speed').addEventListener('input', () => {
  state.speed = parseInt($('speed').value, 10);
  $('speed-out').textContent = state.speed;
});

$('gridsize').addEventListener('input', () => {
  state.gridSize = parseInt($('gridsize').value, 10);
  $('gridsize-out').textContent = state.gridSize;
  setup();
});

document.querySelectorAll('.sample').forEach((el) => {
  el.addEventListener('click', () => {
    state.sample = el.dataset.sample;
    document.querySelectorAll('.sample').forEach((x) => x.classList.toggle('active', x === el));
    setup();
  });
});

for (const id of ['entropy-overlay', 'ghost', 'notes-toggle']) {
  $(id).addEventListener('click', () => {
    const pressed = $(id).getAttribute('aria-pressed') === 'true';
    $(id).setAttribute('aria-pressed', String(!pressed));
    if (id === 'entropy-overlay') state.entropyOverlay = !pressed;
    if (id === 'ghost') state.ghost = !pressed;
    if (id === 'notes-toggle') { $('notes').hidden = pressed; return; }
    render();
  });
}

document.addEventListener('keydown', (e) => {
  if (e.key === ' ') { e.preventDefault(); $('power').click(); }
  if (e.key === 'r' || e.key === 'R') $('restart').click();
  if (e.key === 'f' || e.key === 'F') $('finish').click();
  if (e.key === 'e' || e.key === 'E') $('entropy-overlay').click();
});

setup();
if (!state.running) $('power').textContent = 'Run';
render();

window.__tessell = {
  get wfc() { return wfc; },
  get running() { return state.running; },
  get finished() { return state.finished; },
  setup,
  finish: () => $('finish').click(),
  getStats: () => ({
    running: state.running,
    sample: state.sample,
    collapsed: wfc ? wfc.collapsedCount : 0,
    total: state.gridSize * state.gridSize,
    patterns: patternData ? patternData.patterns.length : 0,
    restarts: wfc ? wfc.restarts : 0,
    contradiction: wfc ? wfc.contradiction : false,
    done: wfc ? wfc.done : false,
    finished: state.finished,
  }),
};

requestAnimationFrame(tick);
