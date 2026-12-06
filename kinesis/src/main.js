import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildMachine } from './machine.js';
import { KinesisAudio } from './audio.js';

const canvas = document.getElementById('stage');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const params = new URLSearchParams(window.location.search);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#05070b');
scene.fog = new THREE.Fog('#05070b', 10, 22);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.05, 80);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.03;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.info.autoReset = false;

scene.add(new THREE.HemisphereLight('#b8d8ff', '#1a0d08', 0.72));
const key = new THREE.SpotLight('#ffd5a0', 145, 18, Math.PI / 4.8, 0.48, 1.3);
key.position.set(-3.8, 6.5, 5.4);
key.target.position.set(0, 1.9, 0);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
scene.add(key, key.target);
const rim = new THREE.PointLight('#68d8ff', 28, 9, 1.8);
rim.position.set(3.7, 3.6, -2.7);
scene.add(rim);
const low = new THREE.PointLight('#ff8e55', 9, 7, 2);
low.position.set(-2.7, 0.65, 2.1);
scene.add(low);

const machine = buildMachine(scene);
const audio = new KinesisAudio();

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.11, 0.32, 0.86);
bloom.enabled = !params.has('post') || params.get('post') !== '0';
composer.addPass(bloom);
composer.addPass(new OutputPass());

const sim = {
  running: !reducedMotion,
  speedScale: reducedMotion ? 0.55 : 1,
  routeMode: 'alternate',
  nextRoute: 'spiral',
  xray: false,
  cycles: 0,
  focusMarble: 0,
  time: 0
};

function chooseRoute() {
  if (sim.routeMode === 'spiral') return 'spiral';
  if (sim.routeMode === 'xylo') return 'xylo';
  sim.nextRoute = sim.nextRoute === 'spiral' ? 'xylo' : 'spiral';
  return sim.nextRoute;
}

function resetTrigger(marble) { marble.lastTriggerIndex = 0; }

function transferMarble(marble) {
  const current = marble.pathName;
  let next = machine.graph[current];
  if (next === 'branch') next = chooseRoute();
  if (current === 'collector' && next === 'lift1') {
    marble.cycles += 1;
    sim.cycles += 1;
  }
  marble.pathName = next;
  marble.u = 0;
  marble.speed = Math.max(0.52, marble.speed * 0.68);
  resetTrigger(marble);
}

function updateMarble(marble, dt) {
  const path = machine.paths[marble.pathName];
  if (!path) return;
  const scaledDt = dt * sim.speedScale;
  if (path.type === 'lift') {
    marble.speed += (0.78 - marble.speed) * Math.min(1, scaledDt * 5);
  } else {
    const tangent = path.tangent(marble.u, new THREE.Vector3());
    const acceleration = -tangent.y * 5.1 - marble.speed * 0.28;
    marble.speed = THREE.MathUtils.clamp(marble.speed + acceleration * scaledDt, 0.42, 3.2);
  }
  const before = marble.u;
  marble.u += (marble.speed * scaledDt) / path.length;
  const events = machine.triggers[marble.pathName] || [];
  while (marble.lastTriggerIndex < events.length && marble.u >= events[marble.lastTriggerIndex].u) {
    const event = events[marble.lastTriggerIndex];
    if (before <= event.u) audio.trigger(event);
    if (event.type === 'note') flashBar(event.note);
    marble.lastTriggerIndex += 1;
  }
  while (marble.u >= 1) transferMarble(marble);
  const position = path.point(marble.u, marble.mesh.position);
  position.z += marble.id % 2 ? 0.026 : -0.026;
  marble.mesh.rotation.x += marble.speed * scaledDt * 4;
  marble.mesh.rotation.z += marble.speed * scaledDt * 2.2;
}

const barFlash = new Map();
function flashBar(index) {
  const bar = machine.bars[index];
  if (!bar) return;
  barFlash.set(bar, 1);
}

function updateMachine(dt) {
  const drive = sim.running ? dt * sim.speedScale : 0;
  machine.gears[0].rotation.z -= drive * 1.18;
  machine.gears[1].rotation.z += drive * 1.18;
  machine.crank.rotation.z -= drive * 1.18;
  machine.needle.rotation.z = -0.65 + Math.sin(sim.time * 1.7) * 0.18 + sim.speedScale * 0.15;
  const target = sim.nextRoute === 'xylo' ? 0.58 : -0.58;
  machine.paddle.rotation.z += (target - machine.paddle.rotation.z) * Math.min(1, dt * 8);
  for (const [bar, amount] of barFlash) {
    const next = amount - dt * 5;
    bar.scale.setScalar(1 + amount * 0.12);
    if (bar.material.emissive) bar.material.emissive.setScalar(amount * 0.35);
    if (next <= 0) { bar.scale.setScalar(1); barFlash.delete(bar); } else barFlash.set(bar, next);
  }
}

const orbit = {
  target: new THREE.Vector3(0, 2.05, 0),
  theta: 0.58,
  phi: 1.12,
  radius: 8.9,
  mode: 'overview',
  dragging: false,
  moved: 0,
  x: 0,
  y: 0
};
const desiredTarget = orbit.target.clone();
function cameraPreset(mode) {
  orbit.mode = mode;
  if (mode === 'overview') { desiredTarget.set(0.15, 1.98, 0); orbit.radius = 8.9; orbit.phi = 1.13; orbit.theta = 0.5; }
  if (mode === 'lift') { desiredTarget.set(-2.05, 2.05, 0.05); orbit.radius = 4.3; orbit.phi = 1.2; orbit.theta = 0.35; }
  if (mode === 'top') { desiredTarget.set(0.1, 1.55, 0); orbit.radius = 7.2; orbit.phi = 0.26; orbit.theta = 0.6; }
  document.querySelectorAll('.camera-mode').forEach((button) => button.classList.toggle('active', button.dataset.mode === mode));
}
function updateCamera(dt) {
  if (orbit.mode === 'follow') {
    const marble = machine.marbles[sim.focusMarble % machine.marbles.length];
    desiredTarget.copy(marble.mesh.position).add(new THREE.Vector3(0, 0.1, 0));
    orbit.radius += (2.75 - orbit.radius) * Math.min(1, dt * 2.5);
    orbit.phi += (1.18 - orbit.phi) * Math.min(1, dt * 2.5);
  }
  orbit.target.lerp(desiredTarget, Math.min(1, dt * 4));
  const sp = Math.sin(orbit.phi);
  camera.position.set(
    orbit.target.x + orbit.radius * sp * Math.sin(orbit.theta),
    orbit.target.y + orbit.radius * Math.cos(orbit.phi),
    orbit.target.z + orbit.radius * sp * Math.cos(orbit.theta)
  );
  camera.lookAt(orbit.target);
  machine.labels.children.forEach((label) => label.lookAt(camera.position));
}

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
function hitRoute(x, y) {
  pointer.x = (x / window.innerWidth) * 2 - 1;
  pointer.y = -(y / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  return raycaster.intersectObject(machine.flipflop, true).length > 0;
}

canvas.addEventListener('pointerdown', (event) => {
  orbit.dragging = true;
  orbit.moved = 0;
  orbit.x = event.clientX;
  orbit.y = event.clientY;
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', (event) => {
  if (!orbit.dragging) return;
  const dx = event.clientX - orbit.x;
  const dy = event.clientY - orbit.y;
  orbit.moved += Math.abs(dx) + Math.abs(dy);
  orbit.theta -= dx * 0.005;
  orbit.phi = THREE.MathUtils.clamp(orbit.phi - dy * 0.004, 0.18, 1.48);
  orbit.x = event.clientX;
  orbit.y = event.clientY;
});
canvas.addEventListener('pointerup', (event) => {
  orbit.dragging = false;
  if (orbit.moved < 8 && hitRoute(event.clientX, event.clientY)) cycleRoute();
});
canvas.addEventListener('wheel', (event) => {
  event.preventDefault();
  orbit.radius = THREE.MathUtils.clamp(orbit.radius + event.deltaY * 0.006, 2.2, 12);
}, { passive: false });

const ui = {
  power: document.getElementById('power'),
  sound: document.getElementById('sound'),
  route: document.getElementById('route'),
  speed: document.getElementById('speed'),
  speedReadout: document.getElementById('speed-readout'),
  xray: document.getElementById('xray'),
  labels: document.getElementById('labels'),
  notesToggle: document.getElementById('notes-toggle'),
  notes: document.getElementById('notes'),
  routeReadout: document.getElementById('route-readout'),
  cycleCount: document.getElementById('cycle-count'),
  drawCalls: document.getElementById('draw-calls')
};

function setRunning(value) {
  sim.running = value;
  ui.power.textContent = value ? 'Running' : 'Paused';
  ui.power.classList.toggle('on', value);
  ui.power.setAttribute('aria-pressed', String(value));
}
function cycleRoute() {
  sim.routeMode = sim.routeMode === 'alternate' ? 'spiral' : sim.routeMode === 'spiral' ? 'xylo' : 'alternate';
  ui.route.textContent = `Route: ${sim.routeMode}`;
  ui.routeReadout.textContent = sim.routeMode;
  audio.routeClick();
}
function setXray(value) {
  sim.xray = value;
  ui.xray.setAttribute('aria-pressed', String(value));
  const dim = [
    [machine.materials.walnut, 0.24],
    [machine.materials.walnutDark, 0.18],
    [machine.materials.black, 0.16],
    [machine.materials.brassDark, 0.42]
  ];
  for (const [material, opacity] of dim) {
    material.transparent = value;
    material.opacity = value ? opacity : 1;
    material.depthWrite = !value;
    material.needsUpdate = true;
  }
}

ui.power.addEventListener('click', () => setRunning(!sim.running));
ui.sound.addEventListener('click', () => {
  const enabled = audio.toggle();
  ui.sound.setAttribute('aria-pressed', String(enabled));
});
ui.route.addEventListener('click', cycleRoute);
ui.speed.addEventListener('input', () => {
  sim.speedScale = Number(ui.speed.value);
  ui.speedReadout.textContent = `${sim.speedScale.toFixed(2)}×`;
});
ui.xray.addEventListener('click', () => setXray(!sim.xray));
ui.labels.addEventListener('click', () => {
  machine.labels.visible = !machine.labels.visible;
  ui.labels.setAttribute('aria-pressed', String(machine.labels.visible));
});
ui.notesToggle.addEventListener('click', () => {
  ui.notes.hidden = !ui.notes.hidden;
  ui.notesToggle.setAttribute('aria-pressed', String(!ui.notes.hidden));
});
document.querySelectorAll('.camera-mode').forEach((button) => {
  button.addEventListener('click', () => cameraPreset(button.dataset.mode));
});

window.addEventListener('keydown', (event) => {
  if (event.target instanceof HTMLInputElement) return;
  if (event.code === 'Space') { event.preventDefault(); setRunning(!sim.running); }
  else if (event.key === '1') cameraPreset('overview');
  else if (event.key === '2') cameraPreset('lift');
  else if (event.key === '3') cameraPreset('follow');
  else if (event.key === '4') cameraPreset('top');
  else if (event.key.toLowerCase() === 'l') cycleRoute();
  else if (event.key.toLowerCase() === 'x') setXray(!sim.xray);
  else if (event.key.toLowerCase() === 'm') ui.sound.click();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

setRunning(sim.running);
ui.speed.value = String(sim.speedScale);
ui.speedReadout.textContent = `${sim.speedScale.toFixed(2)}×`;
cameraPreset('overview');
for (const marble of machine.marbles) {
  machine.paths[marble.pathName].point(marble.u, marble.mesh.position);
}

let last = performance.now() / 1000;
let metricTime = 0;
let fps = 60;
function animate() {
  requestAnimationFrame(animate);
  const now = performance.now() / 1000;
  const rawDt = now - last;
  const dt = Math.min(0.045, rawDt);
  last = now;
  fps += ((1 / Math.max(rawDt, 0.001)) - fps) * 0.04;
  if (sim.running) {
    sim.time += dt * sim.speedScale;
    for (const marble of machine.marbles) updateMarble(marble, dt);
  }
  updateMachine(dt);
  const rolling = machine.marbles.reduce((sum, marble) => sum + (machine.paths[marble.pathName]?.type === 'gravity' ? marble.speed : 0), 0) / 8;
  audio.update(dt, rolling, sim.running);
  updateCamera(dt);
  renderer.info.reset();
  composer.render();
  metricTime += dt;
  if (metricTime > 0.35) {
    metricTime = 0;
    ui.cycleCount.textContent = String(sim.cycles);
    ui.drawCalls.textContent = String(renderer.info.render.calls);
  }
}
animate();

window.__kinesis = {
  scene,
  camera,
  renderer,
  machine,
  sim,
  audio,
  cameraPreset,
  setRunning,
  getStats: () => ({
    fps,
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    running: sim.running,
    cycles: sim.cycles,
    routeMode: sim.routeMode,
    marblePaths: machine.marbles.map((marble) => marble.pathName),
    positions: machine.marbles.map((marble) => marble.mesh.position.toArray().map((v) => Number(v.toFixed(3))))
  })
};
