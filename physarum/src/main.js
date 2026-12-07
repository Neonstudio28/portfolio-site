import { Physarum, mulberry32 } from './sim.js';

const W = 340, H = 240;
const canvas = document.getElementById('view');
canvas.width = W; canvas.height = H;
const ctx = canvas.getContext('2d');
const img = ctx.createImageData(W, H);

const state = {
  running: true,
  speed: 2,           // sim ticks per frame
  brush: 'food',
  brushSize: 5,
  showAgents: false,
  seed: 7,
  preset: 'tokyo',
};

let sim = new Physarum(W, H, { agents: 26000, seed: state.seed });

// ---------- presets (positions in normalized 0..1 coords) ----------
// Tokyo rail experiment: Tokyo at center, flakes at surrounding city
// positions — the slime famously re-grew the rail network (Tero 2010).
const TOKYO = [
  [0.50, 0.55, 'Tokyo', true],
  [0.47, 0.25, 'Saitama'], [0.45, 0.08, 'Utsunomiya'], [0.68, 0.12, 'Mito'],
  [0.72, 0.50, 'Chiba'], [0.42, 0.80, 'Yokohama'], [0.28, 0.85, 'Odawara'],
  [0.30, 0.50, 'Tachikawa'], [0.33, 0.20, 'Maebashi'], [0.12, 0.55, 'Kofu'],
  [0.78, 0.38, 'Narita'], [0.38, 0.32, 'Kawagoe'], [0.60, 0.22, 'Tsuchiura'],
  [0.33, 0.42, 'Hachioji'],
];

function applyPreset(name) {
  sim = new Physarum(W, H, {
    agents: readNum('agents', 26000),
    seed: state.seed,
    sensorAngle: readNum('sensorAngle', 0.45),
    turnAngle: readNum('turnAngle', 0.45),
    decay: readNum('decay', 0.965),
    diffusion: readNum('diffusion', 0.65),
  });
  const rand = mulberry32(state.seed * 131 + 7);
  if (name === 'tokyo') {
    for (const [nx, ny, , isCenter] of TOKYO) {
      sim.placeFood(nx * W, ny * H, isCenter ? 5 : 3.5);
    }
    // inoculate at Tokyo
    respawnAt(TOKYO[0][0] * W, TOKYO[0][1] * H);
  } else if (name === 'ring') {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      sim.placeFood(W / 2 + Math.cos(a) * W * 0.33, H / 2 + Math.sin(a) * H * 0.33, 4);
    }
  } else if (name === 'grid') {
    for (let gy = 0; gy < 3; gy++) for (let gx = 0; gx < 4; gx++) {
      sim.placeFood(W * (0.18 + gx * 0.21), H * (0.2 + gy * 0.3), 3.5);
    }
  } else if (name === 'random') {
    for (let i = 0; i < 12; i++) {
      sim.placeFood(W * (0.1 + rand() * 0.8), H * (0.1 + rand() * 0.8), 3.5);
    }
  } else if (name === 'clusters') {
    for (const [cx, cy] of [[0.25, 0.5], [0.75, 0.5]]) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        sim.placeFood(W * cx + Math.cos(a) * W * 0.1, H * cy + Math.sin(a) * H * 0.13, 3);
      }
    }
  }
  state.preset = name;
  updateMetrics(true);
}

function respawnAt(x, y) {
  const rand = mulberry32(state.seed * 7919 + 13);
  for (let i = 0; i < sim.n; i++) {
    const a = rand() * Math.PI * 2;
    const rr = 6 + rand() * 14;
    sim.agentsX[i] = x + Math.cos(a) * rr;
    sim.agentsY[i] = y + Math.sin(a) * rr;
    sim.agentsH[i] = rand() * Math.PI * 2;
  }
  sim.trail.fill(0);
}

function readNum(id, fallback) {
  const el = document.getElementById(id);
  return el ? parseFloat(el.value) : fallback;
}

// ---------- rendering ----------
function render() {
  const d = img.data;
  const { trail, food, hazard } = sim;
  for (let i = 0; i < W * H; i++) {
    const t = Math.min(1, trail[i] / 40);
    const f = food[i] > 0.5 ? Math.min(1, food[i] / 20) : 0;
    const hz = hazard[i];
    // deep indigo base
    let r = 10 + t * 30, g = 12 + t * 24, b = 28 + t * 34;
    // phosphorescent cyan-green trails
    const glow = Math.pow(t, 0.55);
    r += glow * 40; g += glow * 215; b += glow * 150;
    // amber food
    if (f > 0) { r = r * (1 - f) + 255 * f; g = g * (1 - f) + 176 * f; b = b * (1 - f) + 60 * f; }
    // magenta salt
    if (hz > 0.05) { r = r * (1 - hz) + 190 * hz; g = g * (1 - hz) + 40 * hz; b = b * (1 - hz) + 130 * hz; }
    const o = i * 4;
    d[o] = Math.min(255, r); d[o + 1] = Math.min(255, g); d[o + 2] = Math.min(255, b); d[o + 3] = 255;
  }
  if (state.showAgents) {
    for (let i = 0; i < sim.n; i += 4) {
      const x = sim.agentsX[i] | 0, y = sim.agentsY[i] | 0;
      const o = (y * W + x) * 4;
      d[o] = 255; d[o + 1] = 255; d[o + 2] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // draw upscale with smoothing for glow feel
  const big = document.getElementById('bigview');
  const bctx = big.getContext('2d');
  bctx.imageSmoothingEnabled = true;
  bctx.drawImage(canvas, 0, 0, big.width, big.height);
}

// ---------- metrics ----------
const hist = [];
function updateMetrics(force) {
  if (!force && sim.steps % 30 !== 0) return;
  const c = sim.connectivity(6);
  document.getElementById('m-conn').textContent = c.total ? `${Math.round(c.ratio * 100)}% (${c.connected}/${c.total})` : '—';
  document.getElementById('m-mass').textContent = (c.networkMass / 1000).toFixed(1) + 'k';
  document.getElementById('m-steps').textContent = sim.steps;
  hist.push(c.ratio);
  if (hist.length > 120) hist.shift();
  const hc = document.getElementById('hist');
  const hx = hc.getContext('2d');
  hx.clearRect(0, 0, hc.width, hc.height);
  hx.strokeStyle = '#5ee8b0';
  hx.lineWidth = 1.4;
  hx.beginPath();
  hist.forEach((v, i) => {
    const x = (i / 119) * hc.width;
    const y = hc.height - 4 - v * (hc.height - 8);
    i ? hx.lineTo(x, y) : hx.moveTo(x, y);
  });
  hx.stroke();
}

// ---------- interaction ----------
const big = document.getElementById('bigview');
let painting = false;
function canvasPos(e) {
  const r = big.getBoundingClientRect();
  return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H];
}
function paint(e) {
  const [x, y] = canvasPos(e);
  if (state.brush === 'food') sim.placeFood(x, y, state.brushSize * 0.7);
  else if (state.brush === 'hazard') sim.placeHazard(x, y, state.brushSize);
  else if (state.brush === 'erase') sim.clearCells(x, y, state.brushSize * 1.4);
  else if (state.brush === 'inoculate') respawnAt(x, y);
}
big.addEventListener('pointerdown', e => {
  painting = true;
  big.setPointerCapture(e.pointerId);
  if (state.brush === 'inoculate') { paint(e); painting = false; } else paint(e);
});
big.addEventListener('pointermove', e => { if (painting) paint(e); });
big.addEventListener('pointerup', () => painting = false);

document.querySelectorAll('[data-brush]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-brush]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.brush = btn.dataset.brush;
  });
});
document.querySelectorAll('[data-preset]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-preset]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    applyPreset(btn.dataset.preset);
  });
});

for (const id of ['sensorAngle', 'turnAngle', 'decay', 'diffusion']) {
  document.getElementById(id).addEventListener('input', e => {
    sim.params[id] = parseFloat(e.target.value);
    document.getElementById(id + '-v').textContent = e.target.value;
  });
}
document.getElementById('speed').addEventListener('input', e => {
  state.speed = parseInt(e.target.value);
  document.getElementById('speed-v').textContent = e.target.value;
});
document.getElementById('brushSize').addEventListener('input', e => {
  state.brushSize = parseInt(e.target.value);
  document.getElementById('brushSize-v').textContent = e.target.value;
});
document.getElementById('agentsVisible').addEventListener('change', e => state.showAgents = e.target.checked);
document.getElementById('pause').addEventListener('click', e => {
  state.running = !state.running;
  e.target.textContent = state.running ? 'pause' : 'resume';
});
document.getElementById('step').addEventListener('click', () => { sim.tick(); updateMetrics(true); });
document.getElementById('reset').addEventListener('click', () => applyPreset(state.preset));
document.getElementById('export').addEventListener('click', () => {
  render();
  const a = document.createElement('a');
  a.download = `physarum-${state.preset}-${sim.steps}.png`;
  a.href = big.toDataURL('image/png');
  a.click();
});

// ---------- main loop ----------
let fpsTime = performance.now(), frames = 0;
function loop() {
  if (state.running) {
    for (let s = 0; s < state.speed; s++) sim.tick();
  }
  render();
  updateMetrics();
  frames++;
  const now = performance.now();
  if (now - fpsTime > 1000) {
    document.getElementById('fps').textContent = frames;
    frames = 0; fpsTime = now;
  }
  requestAnimationFrame(loop);
}

applyPreset('tokyo');
loop();

window.__physarum = {
  sim: () => sim,
  getStats: () => ({
    steps: sim.steps,
    agents: sim.n,
    connectivity: sim.connectivity(6),
    preset: state.preset,
    trailMass: sim.trail.reduce((a, b) => a + b, 0),
  }),
  tick: (n = 1) => { for (let i = 0; i < n; i++) sim.tick(); },
  setSpeed: v => state.speed = v,
  pause: v => state.running = !v,
  applyPreset,
  placeFood: (x, y) => sim.placeFood(x, y, 4),
};
