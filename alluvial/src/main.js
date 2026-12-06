import * as THREE from 'three';
import { Terrain, mulberry32 } from './erosion.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SIZE = 192;
const WORLD = 26;
const HEIGHT_SCALE = 4.2;

const canvas = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.setClearColor('#0a0e12');
renderer.info.autoReset = false;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x0a0e12, 55, 140);
const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 200);

scene.add(new THREE.AmbientLight(0x8a97a5, 0.62));
const sun = new THREE.DirectionalLight(0xfff2dd, 2.4);
sun.position.set(18, 26, 10);
scene.add(sun);
const bounce = new THREE.DirectionalLight(0x5a7a9a, 0.5);
bounce.position.set(-12, 8, -14);
scene.add(bounce);

const terrain = new Terrain(SIZE);
const rand = mulberry32(1337);

// --- terrain mesh ---
const geo = new THREE.BufferGeometry();
const positions = new Float32Array(SIZE * SIZE * 3);
const colors = new Float32Array(SIZE * SIZE * 3);
const normals = new Float32Array(SIZE * SIZE * 3);
const indices = [];
for (let y = 0; y < SIZE - 1; y++) {
  for (let x = 0; x < SIZE - 1; x++) {
    const i = y * SIZE + x;
    indices.push(i, i + SIZE, i + 1, i + 1, i + SIZE, i + SIZE + 1);
  }
}
geo.setIndex(indices);
geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));

const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.02 });
const terrainMesh = new THREE.Mesh(geo, terrainMat);
scene.add(terrainMesh);

const toWorld = (gx, gy) => [(gx / (SIZE - 1) - 0.5) * WORLD, (gy / (SIZE - 1) - 0.5) * WORLD];

function computeNormal(x, y) {
  const s = SIZE;
  const xm = Math.max(0, x - 1), xp = Math.min(s - 1, x + 1);
  const ym = Math.max(0, y - 1), yp = Math.min(s - 1, y + 1);
  const h = terrain.height;
  const dx = (h[y * s + xp] - h[y * s + xm]) * HEIGHT_SCALE / ((xp - xm) * WORLD / (s - 1));
  const dy = (h[yp * s + x] - h[ym * s + x]) * HEIGHT_SCALE / ((yp - ym) * WORLD / (s - 1));
  const n = new THREE.Vector3(-dx, 1, -dy).normalize();
  return n;
}

// color ramps
const cRock = new THREE.Color('#5d564d');
const cHigh = new THREE.Color('#8a8578');
const cLow = new THREE.Color('#37432f');
const cSand = new THREE.Color('#b8a06a');
const cWater = new THREE.Color('#2e6a8a');
const cSediment = new THREE.Color('#a89161');
const cFlow = new THREE.Color('#3f9ac0');
const tmpColor = new THREE.Color();

const overlay = { water: true, sediment: true, flow: true, contours: false };

function rebuildMesh() {
  const s = SIZE;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const i = y * s + x;
      const [wx, wz] = toWorld(x, y);
      positions[i * 3] = wx;
      positions[i * 3 + 1] = terrain.height[i] * HEIGHT_SCALE;
      positions[i * 3 + 2] = wz;
    }
  }
  geo.computeVertexNormals();
  geo.attributes.position.needsUpdate = true;
  geo.attributes.normal.needsUpdate = true;
  repaintColors();
}

function repaintColors() {
  const s = SIZE;
  const normalAttr = geo.attributes.normal;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const i = y * s + x;
      const h = terrain.height[i];
      const ny = normalAttr.array[i * 3 + 1];
      const slope = 1 - ny;
      // base: lowland green-grey -> rock -> snow-ish high
      tmpColor.copy(cLow).lerp(cRock, Math.min(1, h * 2.2));
      if (h > 0.6) tmpColor.lerp(cHigh, Math.min(0.7, (h - 0.6) * 1.6));
      if (h > 0.78 && slope < 0.35) tmpColor.lerp(new THREE.Color('#f2f0ea'), Math.min(0.7, (h - 0.78) * 4));
      if (slope < 0.08 && h < 0.4) tmpColor.lerp(cSand, 0.4);
      if (slope > 0.45) tmpColor.lerp(cRock, 0.5).multiplyScalar(0.82);
      if (overlay.contours) {
        const band = Math.abs((h * 24) % 1 - 0.5);
        if (band > 0.46) tmpColor.multiplyScalar(0.72);
      }
      if (overlay.sediment && terrain.sediment[i] > 0.08) {
        tmpColor.lerp(cSediment, Math.min(0.22, terrain.sediment[i]));
      }
      if (overlay.flow && terrain.flow[i] > 0.35) {
        tmpColor.lerp(cFlow, Math.min(0.65, (terrain.flow[i] - 0.35) * 1.6));
      }
      if (overlay.water && terrain.water[i] > 0.42) {
        tmpColor.lerp(cWater, Math.min(0.6, (terrain.water[i] - 0.42) * 2));
      }
      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    }
  }
  geo.attributes.color.needsUpdate = true;
}

// --- state ---
const sim = {
  running: !reducedMotion,
  dropletsPerFrame: 260,
  brushMode: 'rain',
  brushRadius: 9,
  brushStrength: 1,
  preset: 'mountains',
  brushActive: false,
  brushWorld: new THREE.Vector3(),
  frame: 0,
};
let fps = 0;

// brush ring visual
const ringGeo = new THREE.RingGeometry(0.85, 1, 48);
const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthTest: false });
const ring = new THREE.Mesh(ringGeo, ringMat);
ring.rotation.x = -Math.PI / 2;
ring.renderOrder = 5;
scene.add(ring);

// --- camera ---
const orbit = { theta: -Math.PI * 0.75, phi: 0.86, dist: 30, target: new THREE.Vector3(0, 1, 0) };
let dragging = false, panning = false, lastX = 0, lastY = 0;
let pointerSeen = false;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function updateCamera() {
  const sp = Math.sin(orbit.phi), cp = Math.cos(orbit.phi);
  camera.position.set(
    orbit.target.x + orbit.dist * sp * Math.cos(orbit.theta),
    orbit.target.y + orbit.dist * cp,
    orbit.target.z + orbit.dist * sp * Math.sin(orbit.theta),
  );
  camera.lookAt(orbit.target);
}

function pickTerrain(clientX, clientY) {
  pointer.x = (clientX / innerWidth) * 2 - 1;
  pointer.y = -(clientY / innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObject(terrainMesh)[0];
  return hit ? hit.point : null;
}

canvas.addEventListener('pointerdown', (e) => {
  if (e.button === 2 || e.shiftKey) { panning = true; lastX = e.clientX; lastY = e.clientY; return; }
  const hit = pickTerrain(e.clientX, e.clientY);
  if (hit && (sim.brushMode !== 'orbit' )) {
    sim.brushActive = true;
    sim.brushWorld.copy(hit);
  } else {
    dragging = true; lastX = e.clientX; lastY = e.clientY;
  }
});
canvas.addEventListener('pointermove', (e) => {
  pointerSeen = true;
  const hit = pickTerrain(e.clientX, e.clientY);
  if (hit) sim.brushWorld.copy(hit);
  if (dragging) {
    orbit.theta -= (e.clientX - lastX) * 0.005;
    orbit.phi = THREE.MathUtils.clamp(orbit.phi - (e.clientY - lastY) * 0.004, 0.2, 1.45);
    lastX = e.clientX; lastY = e.clientY;
  } else if (panning) {
    const dx = (e.clientX - lastX) * 0.02, dz = (e.clientY - lastY) * 0.02;
    orbit.target.x -= dx * Math.cos(orbit.theta) - dz * Math.sin(orbit.theta);
    orbit.target.z += dx * Math.sin(orbit.theta) + dz * Math.cos(orbit.theta);
    lastX = e.clientX; lastY = e.clientY;
  }
});
addEventListener('pointerup', () => { dragging = false; panning = false; sim.brushActive = false; });
canvas.addEventListener('wheel', (e) => {
  orbit.dist = THREE.MathUtils.clamp(orbit.dist * (1 + e.deltaY * 0.001), 10, 60);
}, { passive: true });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// --- UI ---
const $ = (s) => document.getElementById(s);

function gridCoords(worldPoint) {
  return {
    x: (worldPoint.x / WORLD + 0.5) * (SIZE - 1),
    y: (worldPoint.z / WORLD + 0.5) * (SIZE - 1),
  };
}

document.querySelectorAll('.brush-mode').forEach((el) => {
  el.addEventListener('click', () => {
    sim.brushMode = el.dataset.mode;
    document.querySelectorAll('.brush-mode').forEach((x) => x.classList.toggle('active', x === el));
    ringMat.color.set(sim.brushMode === 'rain' ? 0x3f9ac0 : sim.brushMode === 'raise' ? 0xa8e063 : sim.brushMode === 'lower' ? 0xff9966 : 0xffffff);
  });
});

document.querySelectorAll('.preset').forEach((el) => {
  el.addEventListener('click', () => {
    sim.preset = el.dataset.preset;
    terrain.loadPreset(sim.preset, Math.floor(Math.random() * 10000));
    rebuildMesh();
    document.querySelectorAll('.preset').forEach((x) => x.classList.toggle('active', x === el));
  });
});

$('power').addEventListener('click', () => {
  sim.running = !sim.running;
  $('power').textContent = sim.running ? 'Pause' : 'Run';
});

$('intensity').addEventListener('input', () => {
  sim.dropletsPerFrame = parseInt($('intensity').value, 10);
  $('intensity-out').textContent = sim.dropletsPerFrame;
});
$('brush-size').addEventListener('input', () => {
  sim.brushRadius = parseInt($('brush-size').value, 10);
  $('brush-size-out').textContent = sim.brushRadius;
});

for (const id of ['water-overlay', 'sediment-overlay', 'flow-overlay', 'contours-overlay', 'notes-toggle']) {
  $(id).addEventListener('click', () => {
    const pressed = $(id).getAttribute('aria-pressed') === 'true';
    $(id).setAttribute('aria-pressed', String(!pressed));
    if (id === 'water-overlay') overlay.water = !pressed;
    if (id === 'sediment-overlay') overlay.sediment = !pressed;
    if (id === 'flow-overlay') overlay.flow = !pressed;
    if (id === 'contours-overlay') overlay.contours = !pressed;
    if (id === 'notes-toggle') { $('notes').hidden = pressed; return; }
    repaintColors();
  });
}

$('export').addEventListener('click', () => {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(SIZE, SIZE);
  for (let i = 0; i < SIZE * SIZE; i++) {
    const v = Math.max(0, Math.min(255, Math.round(terrain.height[i] * 255)));
    img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const a = $('download');
  a.href = c.toDataURL('image/png');
  a.download = `alluvial-heightmap-${Date.now()}.png`;
  a.hidden = false;
  a.textContent = 'Download heightmap PNG';
});

document.addEventListener('keydown', (e) => {
  if (e.key === ' ') { e.preventDefault(); $('power').click(); }
  if (e.key === '1') document.querySelector('[data-mode="rain"]').click();
  if (e.key === '2') document.querySelector('[data-mode="raise"]').click();
  if (e.key === '3') document.querySelector('[data-mode="lower"]').click();
});

// --- telemetry ---
function updateTelemetry() {
  $('droplets').textContent = terrain.totalDroplets.toLocaleString();
  $('eroded').textContent = terrain.erodedMass.toFixed(1);
  $('fps').textContent = Math.round(fps);
  $('draw').textContent = renderer.info.render.calls;
}

// --- main loop ---
let last = performance.now();

function tick(now) {
  requestAnimationFrame(tick);
  const rawDt = (now - last) / 1000;
  last = now;
  fps += ((1 / Math.max(rawDt, 0.001)) - fps) * 0.05;
  sim.frame++;

  if (sim.running) {
    // ambient erosion everywhere + focused rain at brush
    terrain.simulateDroplets(Math.round(sim.dropletsPerFrame * 0.1), { rand });
    if (sim.brushActive) {
      const g = gridCoords(sim.brushWorld);
      if (sim.brushMode === 'rain') {
        terrain.simulateDroplets(sim.dropletsPerFrame, {
          rand,
          brush: { x: g.x, y: g.y, radius: sim.brushRadius * 2 },
          erodeSpeed: 0.45,
        });
      } else if (sim.brushMode === 'raise') {
        terrain.sculpt(g.x, g.y, sim.brushRadius * 1.1, 0.0035 * sim.brushStrength);
      } else if (sim.brushMode === 'lower') {
        terrain.sculpt(g.x, g.y, sim.brushRadius * 1.1, -0.0035 * sim.brushStrength);
      }
    }
    rebuildMesh();
  }

  // brush ring follows terrain
  ring.position.copy(sim.brushWorld);
  ring.position.y += 0.15;
  const scale = (sim.brushRadius / SIZE) * WORLD * 0.6;
  ring.scale.setScalar(Math.max(0.4, scale));
  ring.visible = pointerSeen;

  updateCamera();
  renderer.info.reset();
  renderer.render(scene, camera);
  if (sim.frame % 12 === 0) updateTelemetry();
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// init
terrain.loadPreset('mountains', 7);
terrain.simulateDroplets(2500, { rand });
rebuildMesh();
if (!sim.running) $('power').textContent = 'Run';

window.__alluvial = {
  terrain,
  get running() { return sim.running; },
  simulate: (n) => { terrain.simulateDroplets(n, { rand }); rebuildMesh(); },
  sculpt: (x, y, r, d) => { terrain.sculpt(x, y, r, d); rebuildMesh(); },
  loadPreset: (name) => { terrain.loadPreset(name, 7); rebuildMesh(); },
  getStats: () => ({
    running: sim.running,
    droplets: terrain.totalDroplets,
    eroded: terrain.erodedMass,
    fps,
    drawCalls: renderer.info.render.calls,
    minHeight: Math.min(...terrain.height.slice(0, 1000)),
    meanWater: terrain.water.reduce((a, b) => a + b, 0) / terrain.water.length,
  }),
};

requestAnimationFrame(tick);
