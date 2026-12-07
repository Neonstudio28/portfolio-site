import * as THREE from 'three';
import { createMaterials } from './materials.js';
import { buildYokocho } from './city.js';
import { RainSystem } from './rain.js';
import { CameraRig } from './controls.js';
import { YokochoAudio } from './audio.js';
import { YokochoUI } from './ui.js';
import { DeliveryGame } from './game.js';
import { createPostPipeline } from './post.js';
import { optimizeStaticMeshes } from './optimize.js';
import { clamp } from './utils.js';

const canvas = document.getElementById('scene');
const loaderStatus = document.getElementById('loader-status');

function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

function addLighting(scene) {
  const hemisphere = new THREE.HemisphereLight('#466986', '#070809', 1.45);
  scene.add(hemisphere);

  const moon = new THREE.DirectionalLight('#8fb7ff', 1.2);
  moon.position.set(8, 16, 10);
  scene.add(moon);

  const alleyLights = [
    ['#ff4fa3', -1.8, 4.7, 26, 6.5],
    ['#76e7ff', 1.7, 4.4, 14, 5.5],
    ['#ffbd66', -1.4, 4.2, 1, 6.0],
    ['#ff4f73', 1.8, 5.0, -18, 6.2],
    ['#76e7ff', -1.7, 4.5, -34, 5.2],
    ['#ff9a4f', 1.5, 4.1, -52, 6.0]
  ];
  for (const [color, x, y, z, intensity] of alleyLights) {
    const light = new THREE.PointLight(color, intensity, 13, 1.7);
    light.position.set(x, y, z);
    scene.add(light);
  }

  const crossing = new THREE.SpotLight('#b9d8ff', 2.2, 45, Math.PI / 5.5, 0.48, 1.2);
  crossing.position.set(0, 10, -76);
  crossing.target.position.set(0, 0, -66);
  scene.add(crossing, crossing.target);
}

async function start() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false
    });
  } catch (error) {
    loaderStatus.textContent = 'WebGL is unavailable in this browser';
    throw error;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.38;
  renderer.shadowMap.enabled = false;
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#050912');
  scene.fog = new THREE.FogExp2('#07101a', 0.031);

  const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.08, 150);
  camera.position.set(0, 2.05, 42);

  const audio = new YokochoAudio();
  const progress = (value, label) => {
    document.getElementById('loader-bar').style.width = `${Math.round(value * 100)}%`;
    loaderStatus.textContent = label;
  };

  progress(0.08, 'Mixing wet asphalt and glass');
  await nextFrame();
  const materials = createMaterials();

  progress(0.22, 'Raising the alley façades');
  await nextFrame();
  const city = buildYokocho(materials);
  city.root.userData.cameraPosition = camera.position;
  const optimization = optimizeStaticMeshes(city.root);
  console.info('Yokocho static geometry merge', optimization);
  scene.add(city.root);

  progress(0.56, 'Seeding rain and neon weather');
  await nextFrame();
  scene.traverse((object) => { if (object.isSprite) object.visible = false; });
  const rain = new RainSystem(materials);
  scene.add(rain.group);

  progress(0.68, 'Placing lights');
  await nextFrame();
  addLighting(scene);

  progress(0.76, 'Tuning camera and post-processing');
  await nextFrame();
  const rig = new CameraRig(camera, canvas, city.collision, city.landmarks);
  const cameraPreset = new URLSearchParams(location.search).get('cam');
  if (cameraPreset && city.landmarks[cameraPreset]) {
    rig.setMode('explore');
    rig.position.copy(city.landmarks[cameraPreset]);
    rig.velocity.set(0, 0, 0);
    rig.yaw = { crossing: Math.PI, ramen: -0.48, lanterns: 0.1 }[cameraPreset] ?? 0;
    rig.pitch = -0.02;
  }
  const ui = new YokochoUI({ rig, audio });
  const game = new DeliveryGame({ rig, city, scene, audio });
  const post = createPostPipeline(renderer, scene, camera);
  const params = new URLSearchParams(location.search);
  if (params.has('photo')) ui.togglePhoto(true);
  if (params.has('notes')) ui.toggleCase(true);
  if (params.has('nosprites')) scene.traverse((object) => { if (object.isSprite) object.visible = false; });
  const usePost = params.get('post') !== '0';
  if (params.has('nobloom')) post.bloom.enabled = false;
  if (params.has('nograde')) post.grade.enabled = false;
  if (params.has('nooutput')) post.output.enabled = false;

  const state = {
    quality: 'high',
    pixelRatio: Math.min(window.devicePixelRatio || 1, 1.8),
    fps: 60,
    qualityTimer: 0,
    metricsTimer: 0,
    lightning: 0,
    nextLightning: 11,
    lastTime: performance.now() / 1000,
    running: true
  };

  function applyQuality(quality) {
    state.quality = quality;
    const base = window.devicePixelRatio || 1;
    state.pixelRatio = quality === 'high' ? Math.min(base, 1.8) : quality === 'medium' ? Math.min(base, 1.3) : 1;
    renderer.setPixelRatio(state.pixelRatio);
    post.bloom.strength = quality === 'high' ? 0.42 : quality === 'medium' ? 0.32 : 0.22;
    rain.setQuality(quality);
    resize();
  }

  function resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(state.pixelRatio);
    renderer.setSize(width, height, false);
    post.setSize(Math.floor(width * state.pixelRatio), Math.floor(height * state.pixelRatio));
  }
  window.addEventListener('resize', resize);
  applyQuality('high');

  progress(0.9, 'Compiling shaders');
  await nextFrame();
  renderer.compile(scene, camera);
  progress(1, 'Ready');

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let audioTime = 0;
  const startTime = performance.now() / 1000;

  function animate() {
    requestAnimationFrame(animate);
    if (document.hidden) {
      state.lastTime = performance.now() / 1000;
      return;
    }
    const now = performance.now() / 1000;
    const rawDelta = Math.max(now - state.lastTime, 0.0001);
    const dt = clamp(rawDelta, 0.001, 0.05);
    state.lastTime = now;
    const time = now - startTime;
    audioTime += dt;

    materials.uniforms.time.value = time;
    if (time > state.nextLightning) {
      state.lightning = 0.8 + Math.random() * 0.5;
      state.nextLightning = time + 18 + Math.random() * 34;
    }
    state.lightning *= Math.pow(0.018, dt);
    materials.uniforms.lightning.value = state.lightning;

    city.root.userData.animateMaterials?.(time);
    for (const update of city.animated) update(time, dt);
    rig.update(time, reducedMotion ? dt * 0.35 : dt);
    game.update(time, dt);
    const rainIntensity = game.getRainIntensity();
    rain.update(time, rainIntensity);
    audio.update(audioTime, rainIntensity);
    post.update(time, state.lightning);

    renderer.info.reset();
    composerRender();
    updatePerformance(dt, rawDelta);
  }

  function composerRender() {
    if (usePost) post.composer.render();
    else renderer.render(scene, camera);
  }

  function updatePerformance(dt, rawDelta) {
    const instant = 1 / Math.max(rawDelta, 0.0001);
    state.fps = state.fps * 0.94 + instant * 0.06;
    state.qualityTimer += dt;
    state.metricsTimer += dt;
    if (state.qualityTimer > 3.2) {
      state.qualityTimer = 0;
      if (state.fps < 42 && state.quality === 'high') applyQuality('medium');
      else if (state.fps < 34 && state.quality === 'medium') applyQuality('low');
      else if (state.fps > 57 && state.quality === 'low') applyQuality('medium');
      else if (state.fps > 59 && state.quality === 'medium') applyQuality('high');
    }
    if (state.metricsTimer > 0.25) {
      ui.updateMetrics(renderer, state.fps, state.quality);
      state.metricsTimer = 0;
    }
  }

  window.__yokocho = {
    ready: true,
    scene,
    camera,
    renderer,
    rig,
    rain,
    optimization,
    game,
    setMode: (mode) => rig.setMode(mode),
    setQuality: applyQuality,
    getStats: () => ({
      fps: state.fps,
      time: performance.now() / 1000 - startTime,
      quality: state.quality,
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures
    })
  };

  ui.finishLoading();
  animate();
}

start().catch((error) => {
  console.error(error);
  if (!loaderStatus.textContent.includes('WebGL')) loaderStatus.textContent = 'The alley failed to load — see console for details';
});
