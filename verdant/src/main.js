import * as THREE from 'three';

// ---------- renderer / scene ----------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
renderer.setSize(innerWidth, innerHeight);
renderer.info.autoReset = false;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a1810);
scene.fog = new THREE.FogExp2(0x0a1810, 0.013);

const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 300);

// lighting: soft studio
scene.add(new THREE.HemisphereLight(0xcfe8d8, 0x222e1c, 1.55));
const sun = new THREE.DirectionalLight(0xfff2d8, 2.1);
sun.position.set(18, 30, 12);
scene.add(sun);
const rim = new THREE.DirectionalLight(0x88bbff, 0.5);
rim.position.set(-20, 14, -18);
scene.add(rim);

// ---------- ground ----------
{
  const g = new THREE.Mesh(
    new THREE.CircleGeometry(70, 48),
    new THREE.MeshStandardMaterial({ color: 0x0e1c10, roughness: 1 })
  );
  g.rotation.x = -Math.PI / 2;
  scene.add(g);
  // faint grid of moss
  const moss = new THREE.Mesh(
    new THREE.RingGeometry(2.2, 9, 40),
    new THREE.MeshStandardMaterial({ color: 0x1a3a20, roughness: 1 })
  );
  moss.rotation.x = -Math.PI / 2; moss.position.y = 0.01;
  scene.add(moss);
}

// ---------- species definitions (Honda-model inspired) ----------
const SPECIES = {
  sakura: {
    label: 'sakura', seed: 7, leader: 0.25,
    depth: 7, baseLen: 3.4, lenRatio: 0.72, baseRad: 0.34, taper: 0.62,
    branches: 2, spread: 0.62, pitch: 0.78, pitchVar: 0.3, tropism: 0.06,
    leafEvery: 2, leafCount: 5, leafScale: 0.34, leafShape: 'blossom',
    palette: { spring: [1.0, 0.42, 0.6], summer: [0.42, 0.72, 0.32], autumn: [0.9, 0.5, 0.3], winter: [0.9, 0.5, 0.3] },
    blossomSpring: true,
  },
  pine: {
    label: 'pine', seed: 23, leader: 0.92,
    depth: 7, baseLen: 3.0, lenRatio: 0.78, baseRad: 0.3, taper: 0.7,
    branches: 4, spread: 1.05, pitch: 1.32, pitchVar: 0.12, tropism: -0.12,
    leafEvery: 1, leafCount: 5, leafScale: 0.17, leafShape: 'needle',
    palette: { spring: [0.16, 0.4, 0.24], summer: [0.12, 0.36, 0.2], autumn: [0.14, 0.38, 0.2], winter: [0.2, 0.36, 0.24] },
    evergreen: true,
  },
  maple: {
    label: 'maple', seed: 41, leader: 0.35,
    depth: 7, baseLen: 3.2, lenRatio: 0.7, baseRad: 0.36, taper: 0.58,
    branches: 2, spread: 0.72, pitch: 0.66, pitchVar: 0.34, tropism: 0.1,
    leafEvery: 2, leafCount: 6, leafScale: 0.42, leafShape: 'broad',
    palette: { spring: [0.5, 0.8, 0.3], summer: [0.24, 0.56, 0.22], autumn: [0.95, 0.32, 0.1], winter: [0.95, 0.32, 0.1] },
  },
  baobab: {
    label: 'baobab', seed: 59, leader: 0.55,
    depth: 6, baseLen: 4.6, lenRatio: 0.5, baseRad: 1.05, taper: 0.5,
    branches: 4, spread: 0.9, pitch: 0.95, pitchVar: 0.22, tropism: 0.28,
    leafEvery: 1, leafCount: 5, leafScale: 0.3, leafShape: 'broad',
    palette: { spring: [0.45, 0.72, 0.3], summer: [0.3, 0.6, 0.26], autumn: [0.72, 0.6, 0.2], winter: [0.72, 0.6, 0.2] },
  },
};

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- tree generation ----------
// Returns {branchGeom data arrays, leaves: [{pos, quat, scale, birth, hue}]}.
function growTree(spec, seed) {
  const rand = mulberry32(seed);
  const branches = []; // {a:Vector3,b:Vector3,ra,rb,birth,depth}
  const leaves = [];
  const up = new THREE.Vector3(0, 1, 0);

  function branch(pos, dir, len, rad, depth, birth) {
    const end = pos.clone().addScaledVector(dir, len);
    branches.push({ a: pos.clone(), b: end.clone(), ra: rad, rb: rad * spec.taper, birth, depth });
    if (depth >= spec.depth) {
      scatterLeaves(end, depth, birth);
      return;
    }
    // leaves along outer branch region — spread along the segment
    if (depth >= spec.depth - spec.leafEvery) {
      scatterLeaves(end, depth, birth);
      const mid = pos.clone().lerp(end, 0.55 + rand() * 0.3);
      scatterLeaves(mid, depth, birth + 0.1);
    }

    const n = depth === 0 ? Math.max(2, spec.branches - 1) : (depth < 2 ? spec.branches : 2);
    const leader = spec.leader ?? 0.3;
    for (let i = 0; i < n; i++) {
      const axis = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(dir).normalize();
      if (axis.lengthSq() < 0.01) axis.set(1, 0, 0);
      let pitch, lenScale, radScale = 1;
      if (i === 0) {
        // leader: continues near the parent direction, keeps most of the length
        pitch = (1 - leader) * spec.pitch * 0.5 + (rand() - 0.5) * spec.pitchVar * 0.6;
        lenScale = 1.0;
      } else {
        pitch = spec.pitch + (rand() - 0.5) * 2 * spec.pitchVar;
        lenScale = 0.8;
        radScale = 0.8;
      }
      const nd = dir.clone().applyAxisAngle(axis, pitch * (0.6 + rand() * 0.8));
      if (i > 0) nd.applyAxisAngle(dir, (i / n) * Math.PI * 2 * spec.spread + rand() * 0.6);
      const t = new THREE.Vector3().copy(up).multiplyScalar(spec.tropism);
      nd.add(t).normalize();
      branch(end, nd, len * spec.lenRatio * lenScale * (0.85 + rand() * 0.3), rad * spec.taper * radScale, depth + 1, birth + 1);
    }
    // continuation shoot (main axis persists) — except at trunk
    if (depth > 0 || n === 0) return;
    const cd = dir.clone();
    cd.x += (rand() - 0.5) * 0.2; cd.z += (rand() - 0.5) * 0.2;
    cd.normalize();
  }

  function scatterLeaves(at, depth, birth) {
    const c = spec.leafCount;
    for (let i = 0; i < c; i++) {
      const off = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(1.9);
      leaves.push({
        pos: at.clone().add(off),
        rot: [rand() * Math.PI * 2, rand() * Math.PI * 2],
        scale: spec.leafScale * (0.75 + rand() * 0.5),
        birth: birth + rand() * 0.5,
        hue: rand(),
      });
    }
  }

  branch(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0), spec.baseLen, spec.baseRad, 0, 0);
  return { branches, leaves };
}

// ---------- mesh construction ----------
const RADIAL = 5;
function buildBranchMesh(branches) {
  const verts = [], normals = [], births = [], flexes = [], indices = [];
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), n = new THREE.Vector3();
  let base = 0;
  for (const br of branches) {
    const dir = vb.copy(br.b).sub(br.a).normalize();
    // frame
    const side = new THREE.Vector3().crossVectors(dir, Math.abs(dir.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize();
    const up2 = new THREE.Vector3().crossVectors(dir, side).normalize();
    const ringPts = [];
    for (const [pt, r] of [[br.a, br.ra], [br.b, br.rb]]) {
      for (let k = 0; k < RADIAL; k++) {
        const th = (k / RADIAL) * Math.PI * 2;
        const off = side.clone().multiplyScalar(Math.cos(th) * r).addScaledVector(up2, Math.sin(th) * r);
        ringPts.push(pt.clone().add(off));
        n.copy(off).normalize();
        normals.push(n.x, n.y, n.z);
        verts.push(ringPts[ringPts.length - 1].x, ringPts[ringPts.length - 1].y, ringPts[ringPts.length - 1].z);
        births.push(br.birth);
        flexes.push(0.08 + Math.min(1, br.depth / 7) * 0.65);
      }
    }
    for (let k = 0; k < RADIAL; k++) {
      const k2 = (k + 1) % RADIAL;
      indices.push(base + k, base + RADIAL + k, base + k2, base + k2, base + RADIAL + k, base + RADIAL + k2);
    }
    base += RADIAL * 2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('birth', new THREE.Float32BufferAttribute(births, 1));
  g.setAttribute('flex', new THREE.Float32BufferAttribute(flexes, 1));
  g.setIndex(indices);
  return g;
}

// ---------- shared uniforms ----------
const uni = {
  uTime: { value: 0 },
  uWind: { value: 0.35 },
  uGrowth: { value: 1 },
  uSeason: { value: 0.15 },
  uSway: { value: 1 },
};

function injectTreeShaders(mat, isLeaf, evergreen) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float birth; attribute float flex;
        uniform float uTime; uniform float uWind; uniform float uSway;
        varying float vBirth; varying float vHue;
        ${isLeaf ? 'attribute float hue;' : ''}
        `)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vBirth = birth;
        ${isLeaf ? 'vHue = hue;' : 'vHue = 0.0;'}
        float hFactor = clamp(transformed.y / 11.0, 0.0, 1.0);
        float swayAmp = uWind * uSway * (flex + 0.05) * hFactor * 1.7;
        float ph = uTime * 1.4 + transformed.y * 0.32 + transformed.x * 0.13 + transformed.z * 0.17;
        transformed.x += sin(ph) * swayAmp * 0.6;
        transformed.z += cos(ph * 0.83 + 1.7) * swayAmp * 0.45;
        transformed.x += sin(uTime * 0.4) * swayAmp * 0.3;
        `);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uGrowth; uniform float uSeason;
        varying float vBirth; varying float vHue;
        vec3 seasonMix(vec3 spring, vec3 summer, vec3 autumn, vec3 winter, float t) {
          t = mod(t, 4.0);
          if (t < 1.0) return mix(spring, summer, t);
          if (t < 2.0) return mix(summer, autumn, t - 1.0);
          if (t < 3.0) return mix(autumn, winter, t - 2.0);
          return mix(winter, spring, t - 3.0);
        }
        `)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>`);
    if (isLeaf) {
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', `
        uniform float uGrowth2;
        void main() {
          if (vBirth / 8.0 > uGrowth) discard;
          ${evergreen ? '' : 'if (uSeason > 2.15 && vHue < (uSeason - 2.15) / 0.85) discard;'}
          if (uSeason > 3.6 && vHue < (uSeason - 3.6) / 0.4) { /* regrow in spring */ }
        `);
    } else {
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', `
        void main() {
          if (vBirth / 8.0 > uGrowth) discard;
        `);
    }
    mat.userData.shader = sh;
  };
  mat.customProgramCacheKey = () => 'tree' + (isLeaf ? 'leaf' + (evergreen ? 'ev' : '') : 'branch') + (mat.userData.speciesKey || '');
  return mat;
}

// ---------- leaf geometry: two crossed quads ----------
function leafGeometry() {
  const g = new THREE.BufferGeometry();
  const v = new Float32Array([
    -0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0,
    0, 0, -0.5, 0, 0, 0.5, 0, 1, 0.5, 0, 1, -0.5,
  ]);
  const idx = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7];
  const n = new Float32Array(24);
  for (let i = 0; i < 8; i++) { n[i*3+1] = 0; n[i*3+2] = 1; }
  g.setAttribute('position', new THREE.BufferAttribute(v, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  g.setIndex(idx);
  return g;
}

// ---------- tree assembly ----------
let branchMesh = null, leafMesh = null, leafData = null;
let stats = { branches: 0, leaves: 0, depth: 0 };

function buildTree(specKey, seed) {
  const spec = SPECIES[specKey];
  const { branches, leaves } = growTree(spec, seed);
  stats = { branches: branches.length, leaves: leaves.length, depth: spec.depth, seed };

  if (branchMesh) { scene.remove(branchMesh); branchMesh.geometry.dispose(); }
  if (leafMesh) { scene.remove(leafMesh); leafMesh.geometry.dispose(); }

  const bg = buildBranchMesh(branches);
  const barkMat = new THREE.MeshStandardMaterial({ color: specKey === 'baobab' ? 0x8a7057 : 0x4a3828, roughness: 0.95 });
  barkMat.userData.speciesKey = specKey;
  injectTreeShaders(barkMat, false, false);
  branchMesh = new THREE.Mesh(bg, barkMat);
  scene.add(branchMesh);

  // leaves: instanced
  const lg = leafGeometry();
  const count = leaves.length;
  const im = new THREE.InstancedMesh(lg, null, count);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3();
  const births = new Float32Array(count), flexes = new Float32Array(count), hues = new Float32Array(count);
  leaves.forEach((lf, i) => {
    e.set(lf.rot[0], lf.rot[1], 0);
    q.setFromEuler(e);
    sc.setScalar(lf.scale);
    m4.compose(lf.pos, q, sc);
    im.setMatrixAt(i, m4);
    births[i] = lf.birth; flexes[i] = 0.8; hues[i] = lf.hue;
  });
  lg.setAttribute('birth', new THREE.InstancedBufferAttribute(births, 1));
  lg.setAttribute('flex', new THREE.InstancedBufferAttribute(flexes, 1));
  lg.setAttribute('hue', new THREE.InstancedBufferAttribute(hues, 1));

  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide, transparent: false,
  });
  leafMat.userData.speciesKey = specKey;
  injectTreeShaders(leafMat, true, !!spec.evergreen);
  // seasonal coloring injected in fragment via palette uniforms
  leafMat.onBeforeCompile = ((prev) => (sh) => {
    prev(sh);
    const pal = spec.palette;
    const toVec = (arr) => `vec3(${arr[0].toFixed(3)},${arr[1].toFixed(3)},${arr[2].toFixed(3)})`;
    sh.fragmentShader = sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
      vec3 leafCol = seasonMix(${toVec(pal.spring)}, ${toVec(pal.summer)}, ${toVec(pal.autumn)}, ${toVec(pal.winter)}, uSeason);
      leafCol *= 0.82 + vHue * 0.36;
      vec4 diffuseColor = vec4( leafCol, opacity );
    `);
    leafMat.userData.shader = sh;
  })(leafMat.onBeforeCompile);
  im.material = leafMat;
  leafMesh = im;
  scene.add(im);
  leafData = spec;
}

// ---------- species UI ----------
let currentSpecies = 'maple', currentSeed = 41;
const speciesEl = document.getElementById('species');
for (const key of Object.keys(SPECIES)) {
  const b = document.createElement('button');
  b.textContent = SPECIES[key].label;
  b.dataset.species = key;
  if (key === currentSpecies) b.classList.add('on');
  b.addEventListener('click', () => {
    currentSpecies = key; currentSeed = SPECIES[key].seed;
    speciesEl.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    buildTree(key, currentSeed);
    updateTelemetry();
  });
  speciesEl.appendChild(b);
}
buildTree(currentSpecies, currentSeed);

// ---------- controls ----------
const $ = id => document.getElementById(id);
const seasonNames = ['spring', 'summer', 'autumn', 'winter'];
$('growth').addEventListener('input', e => {
  uni.uGrowth.value = e.target.value / 100;
  $('growth-out').textContent = e.target.value + '%';
});
$('wind').addEventListener('input', e => {
  uni.uWind.value = e.target.value / 100 * 1.4;
  $('wind-out').textContent = e.target.value + '%';
});
$('season').addEventListener('input', e => {
  uni.uSeason.value = e.target.value / 100 * 3.99;
  const idx = Math.min(3, Math.floor(uni.uSeason.value + 0.15));
  $('season-out').textContent = seasonNames[idx];
});
$('regrow').addEventListener('click', () => animateGrowth());
$('reseed').addEventListener('click', () => {
  currentSeed = (currentSeed * 9301 + 49297) % 233280;
  buildTree(currentSpecies, currentSeed);
  updateTelemetry();
  animateGrowth();
});
let swayOn = true;
$('sway').addEventListener('click', () => {
  swayOn = !swayOn;
  uni.uSway.value = swayOn ? 1 : 0;
  $('sway').classList.toggle('on', swayOn);
});
addEventListener('keydown', e => { if (e.key === 'g') animateGrowth(); });

let growthAnim = null;
function animateGrowth() {
  if (growthAnim) cancelAnimationFrame(growthAnim);
  const start = performance.now();
  const dur = 5200;
  const step = () => {
    const t = Math.min(1, (performance.now() - start) / dur);
    uni.uGrowth.value = t * t * (3 - 2 * t);
    $('growth').value = Math.round(uni.uGrowth.value * 100);
    $('growth-out').textContent = Math.round(uni.uGrowth.value * 100) + '%';
    if (t < 1) growthAnim = requestAnimationFrame(step);
    else growthAnim = null;
  };
  step();
}

// ---------- orbit camera (minimal) ----------
const orbit = { theta: 0.7, phi: 1.12, dist: 26, target: new THREE.Vector3(0, 6.5, 0) };
let dragging = false, px = 0, py = 0;
canvas.addEventListener('pointerdown', e => { dragging = true; px = e.clientX; py = e.clientY; });
addEventListener('pointerup', () => dragging = false);
addEventListener('pointermove', e => {
  if (!dragging) return;
  orbit.theta -= (e.clientX - px) * 0.006;
  orbit.phi = Math.max(0.25, Math.min(1.5, orbit.phi - (e.clientY - py) * 0.005));
  px = e.clientX; py = e.clientY;
});
canvas.addEventListener('wheel', e => {
  orbit.dist = Math.max(8, Math.min(60, orbit.dist + e.deltaY * 0.03));
}, { passive: true });

// ---------- telemetry ----------
function updateTelemetry() {
  $('t-branches').textContent = stats.branches;
  $('t-leaves').textContent = stats.leaves;
  $('t-depth').textContent = stats.depth;
  $('t-seed').textContent = stats.seed;
}
updateTelemetry();

// ---------- main loop ----------
const clock = new THREE.Clock();
function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);
  uni.uTime.value += dt;
  camera.position.set(
    orbit.target.x + orbit.dist * Math.sin(orbit.phi) * Math.sin(orbit.theta),
    orbit.target.y + orbit.dist * Math.cos(orbit.phi),
    orbit.target.z + orbit.dist * Math.sin(orbit.phi) * Math.cos(orbit.theta)
  );
  camera.lookAt(orbit.target);
  renderer.info.reset();
  renderer.render(scene, camera);
  $('t-draws').textContent = renderer.info.render.calls;
}
tick();

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------- debug API ----------
window.__verdant = {
  uni, stats,
  getStats: () => ({
    species: currentSpecies, seed: currentSeed,
    branches: stats.branches, leaves: stats.leaves,
    growth: uni.uGrowth.value, season: uni.uSeason.value, wind: uni.uWind.value,
    draws: renderer.info.render.calls,
  }),
  setSpecies: (k) => { if (SPECIES[k]) { currentSpecies = k; buildTree(k, currentSeed); updateTelemetry(); } },
  regrow: () => animateGrowth(),
};
