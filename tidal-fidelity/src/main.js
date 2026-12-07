import * as THREE from 'three';
import { audio } from './audio.js';

// ---------- setup ----------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
renderer.setSize(innerWidth, innerHeight);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04090e);
scene.fog = new THREE.FogExp2(0x04090e, 0.0085);

const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 400);
camera.position.set(0, 26, 30);

scene.add(new THREE.HemisphereLight(0x3a5c72, 0x0e1a22, 1.5));
const moon = new THREE.DirectionalLight(0x9fd8e8, 0.75);
moon.position.set(-30, 48, 20);
moon.intensity = 1.15;
scene.add(moon);
const hubLight = new THREE.PointLight(0xffb54d, 55, 42, 1.9);
hubLight.position.set(0, 7, 0);
scene.add(hubLight);

// stars
{
  const n = 420, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = 130 + Math.random() * 120;
    pos[i*3] = Math.cos(a) * r; pos[i*3+1] = 30 + Math.random() * 110; pos[i*3+2] = Math.sin(a) * r;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xbfe8ff, size: 0.55, sizeAttenuation: true, fog: false })));
}

// ---------- terrain: basalt columns ----------
const WORLD = 92;
{
  const hexGeo = new THREE.CylinderGeometry(1, 1, 1, 6);
  const mat = new THREE.MeshStandardMaterial({ color: 0x1a2530, roughness: 0.92, metalness: 0.08 });
  const algaeMat = new THREE.MeshStandardMaterial({ color: 0x1a2530, roughness: 0.9, emissive: 0x1d8a5a, emissiveIntensity: 0.5 });
  const cells = [];
  const step = 3.1;
  for (let q = -14; q <= 14; q++) for (let r = -14; r <= 14; r++) {
    const x = q * step * 0.866, z = (r + q / 2) * step * 0.99;
    const d = Math.hypot(x, z);
    if (d > WORLD / 2) continue;
    if (Math.hypot(x, z) < 8) continue;
    cells.push({ x, z, d });
  }
  const inst = new THREE.InstancedMesh(hexGeo, mat, cells.length);
  const algae = new THREE.InstancedMesh(hexGeo, algaeMat, Math.max(1, Math.floor(cells.length / 3)));
  const m4 = new THREE.Matrix4();
  let ai = 0;
  cells.forEach((c, i) => {
    const h = 0.7 + Math.max(0, 1.9 - c.d * 0.03) + Math.sin(c.x * 0.7) * Math.cos(c.z * 0.6) * 0.4 + Math.random() * 0.25;
    const s = 1.45 + Math.random() * 0.2;
    m4.makeScale(s, h, s);
    m4.setPosition(c.x, h / 2 - 0.4, c.z);
    inst.setMatrixAt(i, m4);
    if (i % 3 === 0 && ai < algae.count) {
      m4.makeScale(s * 1.01, h + 0.02, s * 1.01);
      m4.setPosition(c.x, h / 2 - 0.4, c.z);
      algae.setMatrixAt(ai++, m4);
    }
  });
  algae.count = ai;
  scene.add(inst, algae);
}
{
  const g = new THREE.Mesh(new THREE.CircleGeometry(WORLD, 48), new THREE.MeshStandardMaterial({ color: 0x0a141c, roughness: 1 }));
  g.rotation.x = -Math.PI / 2; g.position.y = -0.5;
  scene.add(g);
}
const water = new THREE.Mesh(
  new THREE.CircleGeometry(WORLD + 40, 48),
  new THREE.MeshStandardMaterial({ color: 0x0c3a4a, transparent: true, opacity: 0.66, roughness: 0.25, metalness: 0.4, emissive: 0x06222e, emissiveIntensity: 0.5 })
);
water.rotation.x = -Math.PI / 2;
water.position.y = -1.4;
scene.add(water);

// ---------- game state ----------
const COSTS = { worker: { scrap: 30, magnetite: 8 }, turret: { scrap: 45, copper: 14 }, wall: { scrap: 12 } };
const game = {
  phase: 'intro', round: 1, quota: 120,
  resources: { magnetite: 0, copper: 0, scrap: 0, gears: 0 },
  cargo: { magnetite: 0, copper: 0, scrap: 0, gears: 0 }, cargoCap: 40,
  hubHp: 100, tide: 0, tideT: 0, tidePeriod: 60,
  score: { mined: 0, kills: 0, built: 0, scrapDeposited: 0 },
  over: false,
};
const state = {
  keys: {}, moveTarget: null, time: 0, crabsSpawned: 0,
  nodes: [], workers: [], turrets: [], walls: [], crabs: [], bolts: [],
};

// ---------- hub ----------
{
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(7, 7.6, 0.8, 24), new THREE.MeshStandardMaterial({ color: 0x24323e, roughness: 0.6, metalness: 0.3 }));
  pad.position.y = 0.2;
  const core = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.2, 3.4, 8), new THREE.MeshStandardMaterial({ color: 0x3a4c5c, emissive: 0xffb54d, emissiveIntensity: 0.5, roughness: 0.4 }));
  core.position.y = 2.2;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(5.4, 0.09, 8, 40), new THREE.MeshBasicMaterial({ color: 0x37e0c8 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.65;
  scene.add(pad, core, ring);
}

// ---------- resource nodes ----------
const NODE_TYPES = {
  magnetite: { color: 0xffb54d, emissive: 0xff9a2d, amount: 90 },
  copper: { color: 0xff7a4d, emissive: 0xd8542a, amount: 80 },
  scrap: { color: 0x9fb4c0, emissive: 0x4a6a7a, amount: 110 },
  gears: { color: 0x37e0c8, emissive: 0x18a894, amount: 40 },
};
function spawnNodes() {
  const kinds = ['scrap', 'scrap', 'scrap', 'scrap', 'magnetite', 'magnetite', 'magnetite', 'copper', 'copper', 'copper', 'gears', 'gears'];
  for (const kind of kinds) {
    const t = NODE_TYPES[kind];
    let x = 0, z = 0, tries = 0;
    do { const a = Math.random() * Math.PI * 2, r = 14 + Math.random() * 26; x = Math.cos(a) * r; z = Math.sin(a) * r; tries++; }
    while (tries < 30 && state.nodes.some(n => Math.hypot(n.x - x, n.z - z) < 8));
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.9, 0),
      new THREE.MeshStandardMaterial({ color: t.color, emissive: t.emissive, emissiveIntensity: 0.9, roughness: 0.3 })
    );
    mesh.position.set(x, 2.2, z);
    mesh.scale.y = 1.7;
    const light = new THREE.PointLight(t.emissive, 8, 9, 2);
    light.position.set(x, 3, z);
    scene.add(mesh, light);
    state.nodes.push({ kind, x, z, mesh, light, amount: t.amount, max: t.amount });
  }
}
spawnNodes();

// ---------- player drone ----------
const drone = new THREE.Group();
{
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.9, 6), new THREE.MeshStandardMaterial({ color: 0x68e8ff, emissive: 0x1899bb, emissiveIntensity: 0.7, roughness: 0.3, metalness: 0.6 }));
  body.rotation.x = Math.PI / 2;
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.07, 8, 24), new THREE.MeshBasicMaterial({ color: 0x37e0c8 }));
  halo.rotation.x = Math.PI / 2;
  drone.add(body, halo);
  drone.position.set(0, 2.4, 9);
  scene.add(drone);
}
const droneLight = new THREE.PointLight(0x68e8ff, 12, 12, 2);
scene.add(droneLight);

// ---------- input ----------
addEventListener('keydown', e => { state.keys[e.key.toLowerCase()] = true; audio.unlock(); });
addEventListener('keyup', e => { state.keys[e.key.toLowerCase()] = false; });
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
canvas.addEventListener('pointerdown', e => {
  audio.unlock();
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.6);
  const hit = new THREE.Vector3();
  if (ray.ray.intersectPlane(plane, hit)) {
    const d = Math.hypot(hit.x, hit.z);
    if (d < WORLD / 2) state.moveTarget = { x: hit.x, z: hit.z };
  }
});

document.getElementById('launch').addEventListener('click', () => {
  document.getElementById('intro').hidden = true;
  document.getElementById('hud').hidden = false;
  game.phase = 'run';
  audio.unlock();
  audio.startAmbience();
});

// ---------- helpers ----------
const $ = id => document.getElementById(id);
function toast(msg, ms = 2200) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}
function cargoTotal() { return Object.values(game.cargo).reduce((a, b) => a + b, 0); }
function canAfford(c) { return Object.entries(c).every(([k, v]) => game.resources[k] >= v); }
function pay(c) { Object.entries(c).forEach(([k, v]) => game.resources[k] -= v); }
function costStr(c) { return Object.entries(c).map(([k, v]) => `${v} ${k}`).join(' · '); }
$('cost-worker').textContent = costStr(COSTS.worker);
$('cost-turret').textContent = costStr(COSTS.turret);
$('cost-wall').textContent = costStr(COSTS.wall);

function nearHub() { return Math.hypot(drone.position.x, drone.position.z) < 9.5; }

// ---------- buildings ----------
function makeDroneBot(color) {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.5 }));
  b.scale.y = 0.6;
  g.add(b);
  return g;
}
document.querySelectorAll('[data-build]').forEach(btn => btn.addEventListener('click', () => {
  const kind = btn.dataset.build;
  if (game.phase !== 'run') return;
  if (!nearHub()) { toast('return to hub to fabricate'); return; }
  if (!canAfford(COSTS[kind])) { toast('insufficient resources'); return; }
  pay(COSTS[kind]); game.score.built++;
  audio.build();
  if (kind === 'worker') {
    const mesh = makeDroneBot(0xffb54d);
    mesh.position.set(2, 2.2, 2);
    scene.add(mesh);
    state.workers.push({ mesh, cargo: {}, cargoTotal: 0, node: null, mode: 'seek', speed: 5.5 });
    toast('worker drone online — auto-mining');
  } else if (kind === 'turret') {
    const n = state.turrets.length;
    const a = (n / 6) * Math.PI * 2 + 0.5;
    const mesh = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 1.4, 6), new THREE.MeshStandardMaterial({ color: 0x4a5c6c, roughness: 0.5 }));
    base.position.y = 0.7; mesh.scale.setScalar(1.35);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 1.1), new THREE.MeshStandardMaterial({ color: 0x37e0c8, emissive: 0x18a894, emissiveIntensity: 0.8 }));
    head.position.y = 1.6;
    mesh.add(base, head);
    mesh.position.set(Math.cos(a) * 6, 0.4, Math.sin(a) * 6);
    scene.add(mesh);
    state.turrets.push({ mesh, head, cd: 0, range: 14 });
    toast('pulse turret armed');
  } else {
    const n = state.walls.length;
    const a = (n / 10) * Math.PI * 2 + 0.2;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 0.5), new THREE.MeshStandardMaterial({ color: 0x2a3c4c, emissive: 0x1a5a6a, emissiveIntensity: 0.4 }));
    mesh.position.set(Math.cos(a) * 8.6, 1.1, Math.sin(a) * 8.6);
    mesh.lookAt(0, 1.1, 0);
    scene.add(mesh);
    state.walls.push({ mesh, hp: 60 });
    toast('power wall raised');
  }
}));

// ---------- crabs ----------
function spawnCrab() {
  const a = Math.random() * Math.PI * 2;
  const r = WORLD / 2 - 2;
  const mesh = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1.15, 8, 6), new THREE.MeshStandardMaterial({ color: 0xb84a3a, roughness: 0.7, emissive: 0x5a1408, emissiveIntensity: 0.5 }));
  shell.scale.set(1.2, 0.6, 1);
  shell.position.y = 0.6;
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffe08a }));
  eyeL.position.set(0.3, 1, 0.5);
  const eyeR = eyeL.clone(); eyeR.position.x = -0.3;
  mesh.add(shell, eyeL, eyeR);
  mesh.position.set(Math.cos(a) * r, 0.4, Math.sin(a) * r);
  scene.add(mesh);
  state.crabs.push({ mesh, hp: 16 + game.round * 5, speed: 1.8 + game.round * 0.2 + Math.random() * 0.4, attackCd: 0 });
  state.crabsSpawned++;
}

// ---------- settle / rounds ----------
function checkRoundEnd() {
  if (game.phase === 'run' && game.score.scrapDeposited >= game.quota) {
    game.phase = 'settle';
    audio.fanfare();
    const bonus = Math.floor(game.resources.scrap * 0.4);
    const mag = 12 + game.round * 6 + Math.floor(bonus / 6);
    game.resources.magnetite += mag;
    game.resources.gears += 3 + game.round;
    $('settle-body').innerHTML =
      `Quota reached — the boats take <b>${game.score.scrapDeposited}</b> scrap off-plateau.<br>` +
      `Payout: <b>+${mag} magnetite</b>, <b>+${3 + game.round} gears</b><br>` +
      `Kills this round: <b>${game.score.kills}</b> · structures built: <b>${game.score.built}</b>`;
    $('settle').hidden = false;
  }
}
$('next-round').addEventListener('click', () => {
  $('settle').hidden = true;
  game.round++;
  game.quota = 120 + (game.round - 1) * 70;
  game.score.scrapDeposited = 0; game.score.kills = 0;
  game.tidePeriod = Math.max(38, 60 - (game.round - 1) * 6);
  game.tideT = 0;
  for (const n of state.nodes) if (n.amount <= 0) { n.amount = n.max * (1 + game.round * 0.3); n.mesh.visible = true; n.light.visible = true; }
  game.phase = 'run';
  toast(`round ${game.round} — quota ${game.quota} scrap, tide wheel ${game.tidePeriod}s`);
});

function gameOver() {
  game.over = true; game.phase = 'over';
  audio.alarm();
  $('gameover-body').textContent = `The hub fell on round ${game.round} with ${game.score.kills} crabs destroyed. The plateau keeps what the tide takes.`;
  $('gameover').hidden = false;
}

// ---------- HUD ----------
function updateHud() {
  $('resources').innerHTML = Object.entries(game.resources)
    .map(([k, v]) => `<div class="row"><span>${k}</span><b>${Math.floor(v)}</b></div>`).join('');
  const c = cargoTotal();
  $('cargo').textContent = `CARGO ${c.toFixed(0)}/${game.cargoCap} — ` + (Object.entries(game.cargo).filter(([, v]) => v > 0.5).map(([k, v]) => `${Math.floor(v)} ${k}`).join(' · ') || 'empty');
  $('mission-title').textContent = `ROUND ${game.round} · HUB ${Math.max(0, Math.ceil(game.hubHp))}%`;
  $('mission-body').innerHTML = `Deliver <b>${game.score.scrapDeposited || 0}/${game.quota}</b> scrap` +
    (game.tide > 0.62 ? '<br><span style="color:#ff5d5d">TIDE HIGH — crabs ashore</span>' : '');
  $('tide-fill').style.width = `${Math.min(100, game.tide * 100)}%`;
  $('tide-fill').classList.toggle('high', game.tide > 0.62);
  const s = Math.max(0, Math.floor(game.tidePeriod - game.tideT % game.tidePeriod));
  $('tide-clock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  document.querySelectorAll('[data-build]').forEach(b => { b.disabled = !canAfford(COSTS[b.dataset.build]) || !nearHub(); });
  $('build-hint').textContent = nearHub() ? 'at hub — fabrication online' : 'return to hub to fabricate';
}

// ---------- main loop ----------
const clock = new THREE.Clock();
let frames = 0;
function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);
  state.time += dt;
  frames++;

  if (game.phase === 'run') {
    // tide wheel
    game.tideT += dt;
    const ph = (game.tideT % game.tidePeriod) / game.tidePeriod;
    game.tide = ph < 0.5 ? ph * 2 * 0.55 : 0.55 + Math.sin((ph - 0.5) * Math.PI * 2) * 0.45;
    water.position.y = -1.4 + game.tide * 2.1;
    audio.setTide(game.tide);

    if (game.tide > 0.62 && state.crabsSpawned < game.round + (game.round > 1 ? 1 : 0) && Math.random() < dt * 0.45) spawnCrab();
    if (game.tide < 0.42) state.crabsSpawned = 0;

    // player movement
    const sp = 8.5;
    let mx = 0, mz = 0;
    if (state.keys['w'] || state.keys['arrowup']) mz -= 1;
    if (state.keys['s'] || state.keys['arrowdown']) mz += 1;
    if (state.keys['a'] || state.keys['arrowleft']) mx -= 1;
    if (state.keys['d'] || state.keys['arrowright']) mx += 1;
    if (mx || mz) { state.moveTarget = null; const l = Math.hypot(mx, mz); drone.position.x += mx / l * sp * dt; drone.position.z += mz / l * sp * dt; }
    else if (state.moveTarget) {
      const dx = state.moveTarget.x - drone.position.x, dz = state.moveTarget.z - drone.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.5) state.moveTarget = null;
      else { drone.position.x += dx / d * sp * dt; drone.position.z += dz / d * sp * dt; }
    }
    const dc = Math.hypot(drone.position.x, drone.position.z);
    if (dc > WORLD / 2 - 1.5) { drone.position.x *= (WORLD / 2 - 1.5) / dc; drone.position.z *= (WORLD / 2 - 1.5) / dc; }
    drone.position.y = 2.4 + Math.sin(state.time * 2.2) * 0.15;
    droneLight.position.copy(drone.position);
    droneLight.position.y += 1;
    audio.setEngine((mx || mz || state.moveTarget) ? 1 : 0);

    // mining
    for (const n of state.nodes) {
      n.mesh.rotation.y += dt * 0.8;
      n.mesh.position.y = 2.2 + Math.sin(state.time * 1.6 + n.x) * 0.18;
      if (n.amount <= 0) continue;
      const d = Math.hypot(n.x - drone.position.x, n.z - drone.position.z);
      if (d < 3.4 && cargoTotal() < game.cargoCap) {
        const take = Math.min(6 * dt, n.amount, game.cargoCap - cargoTotal());
        n.amount -= take;
        game.cargo[n.kind] += take;
        game.score.mined += take;
        audio.mineTick();
        const sc = Math.max(0.25, n.amount / n.max);
        n.mesh.scale.set(sc, sc * 1.7, sc);
        if (n.amount <= 0) { n.mesh.visible = false; n.light.visible = false; toast(`${n.kind} vein depleted`); }
      }
    }

    // deposit at hub
    if (nearHub() && cargoTotal() > 0) {
      const scr = game.cargo.scrap;
      for (const k of Object.keys(game.cargo)) { game.resources[k] += game.cargo[k]; game.cargo[k] = 0; }
      if (scr > 0.5) game.score.scrapDeposited += Math.floor(scr);
      audio.deposit();
      toast('cargo deposited');
      checkRoundEnd();
    }

    // workers
    for (const w of state.workers) {
      if (w.mode === 'seek') {
        if (!w.node || w.node.amount <= 0) {
          let best = null, bd = 1e9;
          for (const n of state.nodes) { if (n.amount <= 0) continue; const d = Math.hypot(n.x - w.mesh.position.x, n.z - w.mesh.position.z); if (d < bd) { bd = d; best = n; } }
          w.node = best;
        }
        if (!w.node) continue;
        const dx = w.node.x - w.mesh.position.x, dz = w.node.z - w.mesh.position.z, d = Math.hypot(dx, dz);
        if (d > 2.4) { w.mesh.position.x += dx / d * w.speed * dt; w.mesh.position.z += dz / d * w.speed * dt; }
        else {
          const take = Math.min(3.5 * dt, w.node.amount);
          w.node.amount -= take; w.cargoTotal += take;
          w.cargo[w.node.kind] = (w.cargo[w.node.kind] || 0) + take;
          if (w.node.amount <= 0) { w.node.mesh.visible = false; w.node.light.visible = false; }
          if (w.cargoTotal >= 18) w.mode = 'return';
        }
      } else {
        const d = Math.hypot(w.mesh.position.x, w.mesh.position.z);
        if (d > 4) { w.mesh.position.x -= w.mesh.position.x / d * w.speed * dt; w.mesh.position.z -= w.mesh.position.z / d * w.speed * dt; }
        else {
          const scr = w.cargo.scrap || 0;
          for (const k of Object.keys(w.cargo)) { game.resources[k] += w.cargo[k]; delete w.cargo[k]; }
          if (scr > 0.5) { game.score.scrapDeposited += Math.floor(scr); checkRoundEnd(); }
          w.cargoTotal = 0; w.mode = 'seek';
        }
      }
      w.mesh.position.y = 2.2 + Math.sin(state.time * 3 + w.mesh.position.x) * 0.12;
    }

    // turrets
    for (const t of state.turrets) {
      t.cd -= dt;
      let best = null, bd = t.range;
      for (const c of state.crabs) { const d = c.mesh.position.distanceTo(t.mesh.position); if (d < bd) { bd = d; best = c; } }
      if (best) {
        t.head.lookAt(best.mesh.position.clone().setY(1.4));
        if (t.cd <= 0) {
          t.cd = 0.55;
          best.hp -= 7;
          audio.zap();
          const bolt = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), new THREE.MeshBasicMaterial({ color: 0x9ffcf0, fog: false }));
          bolt.position.copy(t.head.getWorldPosition(new THREE.Vector3()));
          scene.add(bolt);
          state.bolts.push({ mesh: bolt, target: best, life: 0.34 });
        }
      }
    }
    for (let i = state.bolts.length - 1; i >= 0; i--) {
      const b = state.bolts[i];
      b.life -= dt;
      if (b.target.hp > 0) b.mesh.position.lerp(b.target.mesh.position.clone().setY(0.8), 0.5);
      if (b.life <= 0) { scene.remove(b.mesh); state.bolts.splice(i, 1); }
    }

    // crabs
    for (let i = state.crabs.length - 1; i >= 0; i--) {
      const c = state.crabs[i];
      if (c.hp <= 0) {
        scene.remove(c.mesh); state.crabs.splice(i, 1);
        game.score.kills++;
        game.resources.gears += 1;
        audio.crabDie();
        continue;
      }
      let tx = 0, tz = 0, target = null;
      let wd = 1e9, wall = null;
      for (const wl of state.walls) { const d = c.mesh.position.distanceTo(wl.mesh.position); if (d < wd) { wd = d; wall = wl; } }
      const dh = Math.hypot(c.mesh.position.x, c.mesh.position.z);
      if (wall && wd < 4 && dh < 13) { target = wall; tx = wall.mesh.position.x; tz = wall.mesh.position.z; }
      let dx = tx - c.mesh.position.x, dz = tz - c.mesh.position.z, d = Math.hypot(dx, dz) || 1;
      if (game.tide < 0.42 && !target) {
        const dd = Math.hypot(c.mesh.position.x, c.mesh.position.z) || 1;
        dx = c.mesh.position.x / dd; dz = c.mesh.position.z / dd; d = 99;
        if (dd > WORLD / 2 - 3) { scene.remove(c.mesh); state.crabs.splice(i, 1); continue; }
      }
      const arrive = target ? 1.6 : 7.2;
      if (d > arrive) { c.mesh.position.x += dx / d * c.speed * dt; c.mesh.position.z += dz / d * c.speed * dt; }
      else {
        c.attackCd -= dt;
        if (c.attackCd <= 0) {
          c.attackCd = 1.5;
          if (target) {
            target.hp -= 6;
            target.mesh.material.emissiveIntensity = 1.2;
            setTimeout(() => { if (target.mesh.material) target.mesh.material.emissiveIntensity = 0.4; }, 120);
            if (target.hp <= 0) { scene.remove(target.mesh); state.walls.splice(state.walls.indexOf(target), 1); audio.crabDie(); }
          } else {
            game.hubHp -= 1.4;
            audio.hubHit();
            if (game.hubHp <= 0) gameOver();
          }
        }
      }
      c.mesh.position.y = 0.4 + Math.abs(Math.sin(state.time * 6 + i)) * 0.12;
      c.mesh.lookAt(0, 0.4, 0);
    }
  }

  // camera follow
  const camTarget = new THREE.Vector3(drone.position.x * 0.6, 24, drone.position.z * 0.6 + 24);
  camera.position.lerp(camTarget, 0.05);
  camera.lookAt(drone.position.x * 0.6, 1, drone.position.z * 0.6);

  updateHud();
  renderer.render(scene, camera);
}
tick();

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------- debug API ----------
window.__tf = {
  game, state,
  getStats: () => ({
    phase: game.phase, round: game.round, tide: +game.tide.toFixed(2),
    resources: { ...game.resources }, cargo: { ...game.cargo },
    hubHp: game.hubHp, crabs: state.crabs.length, workers: state.workers.length,
    turrets: state.turrets.length, walls: state.walls.length,
    frames, quota: game.quota, deposited: game.score.scrapDeposited || 0,
  }),
  give: (k, n) => { game.resources[k] = (game.resources[k] || 0) + n; },
  teleport: (x, z) => { drone.position.x = x; drone.position.z = z; },
  nodes: () => state.nodes.map(n => ({ kind: n.kind, x: +n.x.toFixed(1), z: +n.z.toFixed(1), amount: Math.round(n.amount) })),
};
