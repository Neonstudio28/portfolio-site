import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { NBodySystem, keplerSystem, binaryCascade, figureEight, launchProbe } from './physics.js';
import { GravityAudio } from './audio.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const canvas = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.setClearColor('#010306');
renderer.info.autoReset = false;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x010306, 0.012);

const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.01, 200);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.55, 0.72);
composer.addPass(bloom);

// ambient + faint directional for depth
scene.add(new THREE.AmbientLight(0x445566, 0.9));
const dirLight = new THREE.DirectionalLight(0x8899bb, 0.3);
dirLight.position.set(5, 8, 3);
scene.add(dirLight);

// starfield
{
  const starGeo = new THREE.BufferGeometry();
  const count = 2000;
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const r = 80 + Math.random() * 120;
    pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = r * Math.cos(phi);
    pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0x8899bb, size: 0.15, sizeAttenuation: true })));
}

// orbital plane grid
{
  const gridGroup = new THREE.Group();
  const gridMat = new THREE.LineBasicMaterial({ color: 0x2a4a5a, transparent: true, opacity: 0.4 });
  for (let r = 2; r <= 12; r += 2) {
    const pts = [];
    for (let a = 0; a <= 64; a++) {
      const t = (a / 64) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(t) * r, 0, Math.sin(t) * r));
    }
    gridGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), gridMat));
  }
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const c = Math.cos(angle), s = Math.sin(angle);
    gridGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(c * 2, 0, s * 2), new THREE.Vector3(c * 12, 0, s * 12)]), gridMat));
  }
  scene.add(gridGroup);
}

// --- state ---
const G = 1;
let system = new NBodySystem(G);
let scenario = 'kepler';
let running = !reducedMotion;
let timeWarp = 3;
let probeMode = false;
let probeStart = null;
let probeEnd = null;
let cameraMode = 'overview';
let trailsOn = true;
let labelsOn = true;
let vectorsOn = false;
let fps = 0;
let lastCollisionCount = 0;
const audio = new GravityAudio();

// visual objects per body
const bodyGroup = new THREE.Group();
scene.add(bodyGroup);

// probe drag arrow
const arrowMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 });
const arrowLine = new THREE.Line(new THREE.BufferGeometry(), arrowMat);
arrowLine.visible = false;
scene.add(arrowLine);

// prediction line
const predictMat = new THREE.LineDashedMaterial({ color: 0xffb000, dashSize: 0.15, gapSize: 0.1, transparent: true, opacity: 0.5 });
const predictLine = new THREE.Line(new THREE.BufferGeometry(), predictMat);
predictLine.visible = false;
scene.add(predictLine);

// --- labels ---
function makeLabel(text) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 48;
  const ctx = c.getContext('2d');
  ctx.font = '300 20px Inter';
  ctx.fillStyle = '#d5dce2';
  ctx.textAlign = 'center';
  ctx.fillText(text, 128, 30);
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(1.4, 0.28, 1);
  sp.renderOrder = 10;
  return sp;
}

// --- trails ---
class Trail {
  constructor(color, maxLen = 400) {
    this.positions = [];
    this.maxLen = maxLen;
    this.geo = new THREE.BufferGeometry();
    this.line = new THREE.Line(this.geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.55 }));
    this.line.frustumCulled = false;
    scene.add(this.line);
  }
  push(x, y, z) {
    this.positions.push(x, y, z);
    while (this.positions.length > this.maxLen * 3) this.positions.splice(0, 3);
  }
  update() {
    if (this.positions.length < 6) return;
    const n = this.positions.length / 3;
    const arr = new Float32Array(this.positions);
    this.geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    this.geo.setDrawRange(0, n);
  }
  clear() {
    this.positions.length = 0;
    this.geo.setDrawRange(0, 0);
  }
  dispose() {
    scene.remove(this.line);
    this.geo.dispose();
    this.line.material.dispose();
  }
}


function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,220,150,0.85)');
  g.addColorStop(0.35, 'rgba(255,176,0,0.28)');
  g.addColorStop(1, 'rgba(255,176,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
const glowTexture = makeGlowTexture();

// --- body visuals ---
const bodyVisuals = new Map();
const labelSprites = new Map();
const trails = new Map();
const debrisPoints = { geo: new THREE.BufferGeometry(), mesh: null };
scene.add((() => { debrisPoints.mesh = new THREE.Points(debrisPoints.geo, new THREE.PointsMaterial({ color: 0x9ab0c0, size: 0.075, sizeAttenuation: true })); debrisPoints.mesh.frustumCulled = false; return debrisPoints.mesh; })());

function buildVisuals() {
  for (const [, mesh] of bodyVisuals) { bodyGroup.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); }
  for (const [, sp] of labelSprites) { scene.remove(sp); }
  for (const [, t] of trails) t.dispose();
  bodyVisuals.clear(); labelSprites.clear(); trails.clear();

  for (let i = 0; i < system.bodies.length; i++) {
    const b = system.bodies[i];
    if (b.debris) continue;
    const isEmissive = b.emissive;
    const visualRadius = b.radius * (isEmissive ? 1.15 : 1.7);
    const geo = new THREE.SphereGeometry(visualRadius, isEmissive ? 24 : 16, isEmissive ? 16 : 12);
    const mat = isEmissive
      ? new THREE.MeshBasicMaterial({ color: b.color })
      : new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.55, metalness: 0.15, emissive: b.color, emissiveIntensity: 0.22 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.bodyIndex = i;
    if (isEmissive) {
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, transparent: true, depthWrite: false, opacity: 0.9 }));
      glow.scale.set(visualRadius * 6, visualRadius * 6, 1);
      mesh.add(glow);
      const light = new THREE.PointLight(0xffcf88, 2.2, 30, 1.6);
      mesh.add(light);
    }
    bodyGroup.add(mesh);
    bodyVisuals.set(i, mesh);
    if (b.name && !b.probe) {
      const sp = makeLabel(b.name);
      sp.position.set(0, visualRadius + 0.2, 0);
      mesh.add(sp);
      labelSprites.set(i, sp);
    }
    if (!b.debris && b.mass > 0) {
      trails.set(i, new Trail(new THREE.Color(b.color), b.probe ? 200 : 500));
    }
  }
  updateDebris();
}

function updateDebris() {
  const debrisBodies = system.bodies.filter((b) => b.debris);
  const arr = new Float32Array(debrisBodies.length * 3);
  for (let i = 0; i < debrisBodies.length; i++) {
    arr[i * 3] = debrisBodies[i].x;
    arr[i * 3 + 1] = debrisBodies[i].y;
    arr[i * 3 + 2] = debrisBodies[i].z;
  }
  debrisPoints.geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  debrisPoints.geo.setDrawRange(0, debrisBodies.length);
}

function syncVisuals() {
  for (let i = 0; i < system.bodies.length; i++) {
    const b = system.bodies[i];
    const mesh = bodyVisuals.get(i);
    if (mesh) mesh.position.set(b.x, b.y, b.z);
    const t = trails.get(i);
    if (t && trailsOn && system.steps % 3 === 0) {
      t.push(b.x, b.y, b.z);
      t.update();
    }
  }
  updateDebris();
}

// --- scenario loading ---
function loadScenario(name) {
  scenario = name;
  orbit.dist = name === 'figure8' ? 4.5 : name === 'binary' ? 17 : 14;
  orbit.target.set(0, 0, 0);
  if (name === 'binary') system.setBodies(binaryCascade(G));
  else if (name === 'figure8') system.setBodies(figureEight(G));
  else system.setBodies(keplerSystem(G));
  system.energy0 = system.totalEnergy();
  buildVisuals();
  arrowLine.visible = false;
  predictLine.visible = false;
  probeMode = false;
  document.getElementById('probe').setAttribute('aria-pressed', 'false');
  canvas.classList.remove('probe-armed');
  document.querySelectorAll('.scenario').forEach((el) => el.classList.toggle('active', el.dataset.scenario === name));
  updateTelemetry();
}

// --- interaction: orbit camera + probe drag ---
const orbit = { theta: -Math.PI / 3, phi: 0.7, dist: 14, target: new THREE.Vector3() };
const raycaster = new THREE.Raycaster();
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const pointer = new THREE.Vector2();
const worldPos = new THREE.Vector3();
let dragging = false;
let lastX = 0, lastY = 0;
let probeDragStart = null;

function updateCamera() {
  if (cameraMode === 'top') {
    camera.position.set(orbit.target.x, orbit.dist * 1.3, orbit.target.z + 0.001);
    camera.lookAt(orbit.target);
    return;
  }
  if (cameraMode === 'follow' && system.bodies.length > 0) {
    const focus = system.bodies.find((b) => b.probe) || system.bodies[1] || system.bodies[0];
    if (focus) orbit.target.lerp(new THREE.Vector3(focus.x, focus.y, focus.z), 0.05);
  } else if (cameraMode === 'overview') {
    orbit.target.lerp(new THREE.Vector3(), 0.03);
  }
  const sp = Math.sin(orbit.phi), cp = Math.cos(orbit.phi);
  camera.position.set(
    orbit.target.x + orbit.dist * sp * Math.cos(orbit.theta),
    orbit.target.y + orbit.dist * cp,
    orbit.target.z + orbit.dist * sp * Math.sin(orbit.theta),
  );
  camera.lookAt(orbit.target);
}

function screenToWorld(clientX, clientY) {
  pointer.x = (clientX / innerWidth) * 2 - 1;
  pointer.y = -(clientY / innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  raycaster.ray.intersectPlane(plane, worldPos);
  return worldPos.clone();
}

canvas.addEventListener('pointerdown', (e) => {
  if (probeMode) {
    probeDragStart = screenToWorld(e.clientX, e.clientY);
    return;
  }
  dragging = true;
  lastX = e.clientX; lastY = e.clientY;
});
canvas.addEventListener('pointermove', (e) => {
  if (probeMode && probeDragStart) {
    const current = screenToWorld(e.clientX, e.clientY);
    const pts = [probeDragStart.clone(), current.clone()];
    arrowLine.geometry.setFromPoints(pts);
    arrowLine.visible = true;
    probeEnd = current;
    return;
  }
  if (!dragging) return;
  const dx = e.clientX - lastX, dy = e.clientY - lastY;
  orbit.theta -= dx * 0.005;
  orbit.phi = THREE.MathUtils.clamp(orbit.phi - dy * 0.004, 0.05, 1.5);
  lastX = e.clientX; lastY = e.clientY;
});
canvas.addEventListener('pointerup', (e) => {
  if (probeMode && probeDragStart) {
    const end = screenToWorld(e.clientX, e.clientY);
    const dx = end.x - probeDragStart.x;
    const dz = end.z - probeDragStart.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist > 0.1) {
      const probe = launchProbe(system, probeDragStart.x, 0, probeDragStart.z, dx, 0, dz, 1.2);
      buildVisuals();
      audio.launch();
      // predict
      const idx = system.bodies.indexOf(probe);
      if (idx >= 0) {
        const sim = system.clone();
        sim.resolveCollisions = () => {};
        const probeBody = sim.bodies[idx];
        if (probeBody) {
          const pts = [];
          const dt = 0.012;
          for (let i = 0; i < 600; i++) {
            sim.step(dt);
            if (i % 6 === 0) pts.push(new THREE.Vector3(probeBody.x, probeBody.y + 0.02, probeBody.z));
          }
          if (pts.length > 2) {
            predictLine.geometry.setFromPoints(pts);
            predictLine.computeLineDistances();
            predictLine.visible = true;
          }
        }
      }
    }
    probeDragStart = null;
    arrowLine.visible = false;
    probeMode = false;
    document.getElementById('probe').setAttribute('aria-pressed', 'false');
    canvas.classList.remove('probe-armed');
    return;
  }
  dragging = false;
});
canvas.addEventListener('wheel', (e) => {
  orbit.dist = THREE.MathUtils.clamp(orbit.dist * (1 + e.deltaY * 0.001), 2, 30);
}, { passive: true });

// --- UI wiring ---
const $ = (s) => document.getElementById(s);

$('power').addEventListener('click', () => {
  running = !running;
  $('power').textContent = running ? 'Pause' : 'Run';
  $('power').classList.toggle('live-button', running);
});

$('probe').addEventListener('click', () => {
  probeMode = !probeMode;
  $('probe').setAttribute('aria-pressed', String(probeMode));
  canvas.classList.toggle('probe-armed', probeMode);
});

$('reset').addEventListener('click', () => loadScenario(scenario));

$('sound').addEventListener('click', () => {
  const on = audio.toggle();
  $('sound').setAttribute('aria-pressed', String(on));
});

$('warp').addEventListener('input', () => {
  timeWarp = parseFloat($('warp').value);
  $('warp-out').textContent = timeWarp.toFixed(1) + '×';
});

for (const id of ['trails', 'labels', 'vectors', 'notes-toggle']) {
  $(id).addEventListener('click', () => {
    const pressed = $(id).getAttribute('aria-pressed') === 'true';
    $(id).setAttribute('aria-pressed', String(!pressed));
    if (id === 'trails') {
      trailsOn = !pressed;
      for (const [, t] of trails) t.line.visible = trailsOn;
    }
    if (id === 'labels') {
      labelsOn = !pressed;
      for (const [, sp] of labelSprites) sp.visible = labelsOn;
    }
    if (id === 'vectors') vectorsOn = !pressed;
    if (id === 'notes-toggle') $('notes').hidden = pressed;
  });
}

document.querySelectorAll('.scenario').forEach((el) => {
  el.addEventListener('click', () => loadScenario(el.dataset.scenario));
});

document.querySelectorAll('.camera-mode').forEach((el) => {
  el.addEventListener('click', () => {
    cameraMode = el.dataset.mode;
    document.querySelectorAll('.camera-mode').forEach((x) => x.classList.toggle('active', x === el));
  });
});

document.addEventListener('keydown', (e) => {
  if (e.key === ' ') { e.preventDefault(); $('power').click(); }
  if (e.key === 'p' || e.key === 'P') $('probe').click();
  if (e.key === '1') { cameraMode = 'overview'; document.querySelectorAll('.camera-mode').forEach((x) => x.classList.toggle('active', x.dataset.mode === 'overview')); }
  if (e.key === '2') { cameraMode = 'follow'; document.querySelectorAll('.camera-mode').forEach((x) => x.classList.toggle('active', x.dataset.mode === 'follow')); }
  if (e.key === '3') { cameraMode = 'top'; document.querySelectorAll('.camera-mode').forEach((x) => x.classList.toggle('active', x.dataset.mode === 'top')); }
  if (e.key === 't' || e.key === 'T') $('trails').click();
  if (e.key === 'v' || e.key === 'V') $('vectors').click();
});

// velocity vectors
const vectorGroup = new THREE.Group();
scene.add(vectorGroup);

function updateVectors() {
  vectorGroup.clear();
  if (!vectorsOn) return;
  for (let i = 0; i < system.bodies.length; i++) {
    const b = system.bodies[i];
    if (b.debris) continue;
    const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);
    if (speed < 0.01) continue;
    const dir = new THREE.Vector3(b.vx, b.vy, b.vz).normalize().multiplyScalar(Math.min(speed * 0.4, 1.5));
    const origin = new THREE.Vector3(b.x, b.y, b.z);
    vectorGroup.add(new THREE.ArrowHelper(dir, origin, dir.length(), 0x47da84, 0.12, 0.06));
  }
}

// --- telemetry ---
function updateTelemetry() {
  $('steps').textContent = system.steps.toLocaleString();
  $('bodies').textContent = system.bodies.length;
  $('collisions').textContent = system.collisionCount;
  const drift = system.energyDrift();
  const driftEl = $('energy');
  driftEl.textContent = (drift * 100).toFixed(3) + '%';
  driftEl.className = Math.abs(drift) > 0.01 ? 'red' : 'green';
  $('momentum').textContent = system.angularMomentum().toFixed(3);
  $('draw').textContent = renderer.info.render.calls;
}

// --- main loop ---
let last = performance.now();
let accumulator = 0;
const fixedDt = 0.012;

function tick(now) {
  requestAnimationFrame(tick);
  const rawDt = (now - last) / 1000;
  last = now;
  fps += ((1 / Math.max(rawDt, 0.001)) - fps) * 0.04;

  if (running) {
    accumulator += rawDt * timeWarp;
    let steps = 0;
    while (accumulator >= fixedDt && steps < 200) {
      system.step(fixedDt);
      accumulator -= fixedDt;
      steps++;
    }
    syncVisuals();
    updateVectors();
    if (system.collisionCount !== lastCollisionCount) {
      if (lastCollisionCount !== 0 || system.collisionCount > 0) audio.collision();
      lastCollisionCount = system.collisionCount;
      buildVisuals();
    }
  }

  updateCamera();
  renderer.info.reset();
  composer.render();
  updateTelemetry();
}

// resize
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});

// init
loadScenario('kepler');
if (!running) $('power').textContent = 'Run';

// debug / validation interface
window.__gravity = {
  system,
  get running() { return running; },
  get scenario() { return scenario; },
  loadScenario,
  launchProbe: (x, z, dx, dz) => launchProbe(system, x, 0, z, dx, 0, dz, 1.2),
  step: (n) => { for (let i = 0; i < n; i++) system.step(fixedDt); syncVisuals(); },
  getStats: () => ({
    running,
    scenario,
    bodies: system.bodies.length,
    steps: system.steps,
    collisions: system.collisionCount,
    energyDrift: system.energyDrift(),
    momentum: system.angularMomentum(),
    drawCalls: renderer.info.render.calls,
    fps,
  }),
};

requestAnimationFrame(tick);
