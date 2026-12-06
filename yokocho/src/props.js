import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { emissiveSignMaterial } from './materials.js';
import { createSignTexture } from './signs.js';
import { createRoundedRectShape, irregularDiscGeometry, range, pick , canvasTexture } from './utils.js';

const boxCache = new Map();
const roundedCache = new Map();
const cylinderCache = new Map();

export function boxGeometry(width, height, depth) {
  const key = `${width},${height},${depth}`;
  if (!boxCache.has(key)) boxCache.set(key, new THREE.BoxGeometry(width, height, depth));
  return boxCache.get(key);
}

export function roundedBoxGeometry(width, height, depth, radius = 0.04, segments = 2) {
  const key = `${width},${height},${depth},${radius},${segments}`;
  if (!roundedCache.has(key)) roundedCache.set(key, new RoundedBoxGeometry(width, height, depth, segments, radius));
  return roundedCache.get(key);
}

export function cylinderGeometry(radiusTop, radiusBottom, height, segments = 12) {
  const key = `${radiusTop},${radiusBottom},${height},${segments}`;
  if (!cylinderCache.has(key)) cylinderCache.set(key, new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments));
  return cylinderCache.get(key);
}

export function mesh(geometry, material, position = [0, 0, 0], rotation = [0, 0, 0], cast = true, receive = true) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(...position);
  object.rotation.set(...rotation);
  object.castShadow = cast;
  object.receiveShadow = receive;
  return object;
}

export function box(width, height, depth, material, position, rotation, cast = true, receive = true) {
  return mesh(boxGeometry(width, height, depth), material, position, rotation, cast, receive);
}

export function roundedBox(width, height, depth, radius, material, position, rotation, cast = true, receive = true) {
  return mesh(roundedBoxGeometry(width, height, depth, radius), material, position, rotation, cast, receive);
}

export function cylinder(radiusTop, radiusBottom, height, material, position, rotation, segments = 12, cast = true, receive = true) {
  return mesh(cylinderGeometry(radiusTop, radiusBottom, height, segments), material, position, rotation, cast, receive);
}

export function createPerpendicularSign(definition, materials, {
  side = 1,
  position = new THREE.Vector3(),
  width = 0.72,
  height = 1.9,
  depth = 0.09,
  seed = 1,
  intensity = 1.4
} = {}) {
  const group = new THREE.Group();
  group.position.copy(position);
  const texture = createSignTexture(definition, seed);
  const signMaterial = emissiveSignMaterial(texture, definition.accent, intensity);
  const backing = roundedBox(width, height, depth, 0.025, materials.blackMetal, [0, 0, 0]);
  backing.castShadow = true;
  group.add(backing);

  const faceGeometry = new THREE.PlaneGeometry(width * 0.9, height * 0.94);
  const front = new THREE.Mesh(faceGeometry, signMaterial);
  front.position.z = depth / 2 + 0.004;
  const back = front.clone();
  back.position.z = -depth / 2 - 0.004;
  back.rotation.y = Math.PI;
  group.add(front, back);

  const armLength = Math.max(0.35, width * 0.58);
  const armY = height * 0.38;
  const arm = cylinder(0.018, 0.018, armLength, materials.blackMetal, [side * (width / 2 + armLength / 2), armY, 0], [0, 0, Math.PI / 2], 8);
  const arm2 = arm.clone();
  arm2.position.y = -armY;
  group.add(arm, arm2);

  const glow = new THREE.Sprite(materials.glow.clone());
  glow.material.color.set(definition.accent);
  glow.material.opacity = 0.22;
  glow.scale.set(width * 2.2, height * 1.05, 1);
  glow.position.set(0, 0, 0);
  group.add(glow);
  group.userData.flicker = { material: signMaterial, sprite: glow.material, base: intensity, seed: seed * 0.37 + 1, speed: range(() => ((seed * 997) % 100) / 100, 1.2, 3.8) };
  return group;
}

export function createFacadeSign(definition, materials, {
  side = 1,
  position = new THREE.Vector3(),
  width = 2.5,
  height = 0.72,
  seed = 1,
  intensity = 1.1
} = {}) {
  const group = new THREE.Group();
  group.position.copy(position);
  const texture = createSignTexture(definition, seed + 81);
  const signMaterial = emissiveSignMaterial(texture, definition.accent, intensity);
  const backing = box(0.1, height, width, materials.blackMetal, [0, 0, 0]);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.92, height * 0.82), signMaterial);
  face.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
  face.position.x = -side * 0.056;
  group.add(backing, face);
  const glow = new THREE.Sprite(materials.glow.clone());
  glow.material.color.set(definition.accent);
  glow.material.opacity = 0.16;
  glow.scale.set(width * 1.15, height * 2.2, 1);
  glow.position.x = -side * 0.12;
  group.add(glow);
  group.userData.flicker = { material: signMaterial, sprite: glow.material, base: intensity, seed: seed * 0.19 + 2, speed: 1.6 + (seed % 4) * 0.4 };
  return group;
}

let lanternTexture;
function getLanternTexture() {
  if (!lanternTexture) {
    lanternTexture = canvasTexture(128, 128, (ctx, w, h) => {
      const gradient = ctx.createLinearGradient(0, 0, 0, h);
      gradient.addColorStop(0, '#ffe0a8');
      gradient.addColorStop(0.45, '#ffffff');
      gradient.addColorStop(1, '#d66a36');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(92,28,16,.42)';
      ctx.lineWidth = 2;
      for (let y = 9; y < h; y += 13) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(80,12,14,.72)';
      ctx.font = '700 34px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('酒', w / 2, h * 0.58);
    });
  }
  return lanternTexture;
}

export function createLantern(materials, color = '#ff6a42', radius = 0.16, height = 0.34) {
  const group = new THREE.Group();
  const paper = new THREE.MeshBasicMaterial({
    color,
    map: getLanternTexture(),
    transparent: true,
    opacity: 0.96
  });
  const body = new THREE.Mesh(new THREE.SphereGeometry(radius, 18, 12), paper);
  body.scale.y = height / (radius * 2);
  const top = cylinder(radius * 0.58, radius * 0.68, height * 0.12, materials.blackMetal, [0, height * 0.56, 0], [0, 0, 0], 12);
  const bottom = cylinder(radius * 0.68, radius * 0.58, height * 0.12, materials.blackMetal, [0, -height * 0.56, 0], [0, 0, 0], 12);
  const cord = cylinder(0.009, 0.009, height * 0.7, materials.blackMetal, [0, height * 1.0, 0], [0, 0, 0], 6);
  const glow = new THREE.Sprite(materials.glow.clone());
  glow.material.color.set(color);
  glow.material.opacity = 0.23;
  glow.scale.set(radius * 4.5, radius * 4.5, 1);
  glow.material.opacity = 0.11;
  group.add(body, top, bottom, cord, glow);
  group.userData.lantern = { material: paper, sprite: glow.material, base: 0.85, seed: Math.random() * 10 };
  return group;
}

export function createVendingMachine(materials, variant = 0) {
  const group = new THREE.Group();
  const bodyMaterial = variant % 2 ? materials.plasticRed : materials.plasticBlue;
  const body = roundedBox(0.82, 1.82, 0.58, 0.055, bodyMaterial, [0, 0.91, 0]);
  const frontZ = 0.296;
  const display = box(0.62, 0.78, 0.018, materials.glass, [0, 1.25, frontZ], [0, 0, 0], false, false);
  const rows = new THREE.Group();
  for (let y = 0; y < 3; y++) {
    for (let x = 0; x < 4; x++) {
      const drinkMat = new THREE.MeshBasicMaterial({ color: pick(() => ((x + y + variant) % 7) / 7, ['#ff5f56', '#76e7ff', '#fff0b8', '#88ffbd', '#e2d6ff']) });
      const drink = box(0.095, 0.16, 0.01, drinkMat, [-0.22 + x * 0.145, 1.47 - y * 0.2, frontZ + 0.012], [0, 0, 0], false, false);
      rows.add(drink);
    }
  }
  const panel = box(0.62, 0.28, 0.02, materials.blackMetal, [0, 0.53, frontZ + 0.005], [0, 0, 0], false, false);
  const brandTexture = canvasTexture(256, 48, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, variant % 2 ? '#ff9d96' : '#aeeeff');
    grad.addColorStop(1, variant % 2 ? '#ffe5dc' : '#e5fbff');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = variant % 2 ? '#9f1e2e' : '#13557a';
    ctx.font = '700 24px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(variant % 2 ? 'HOT DRINK' : 'DRINK 24H', w / 2, h / 2 + 1);
  });
  const light = box(0.72, 0.12, 0.025, new THREE.MeshBasicMaterial({ map: brandTexture }), [0, 1.78, frontZ + 0.004], [0, 0, 0], false, false);
  const glow = new THREE.Sprite(materials.glow.clone());
  glow.material.color.set(variant % 2 ? '#ff7e70' : '#76e7ff');
  glow.material.opacity = 0.12;
  glow.scale.set(1.8, 2.4, 1);
  glow.position.set(0, 1.05, 0.42);
  group.add(body, display, rows, panel, light, glow);
  return group;
}

export function createACUnit(materials, scale = 1) {
  const group = new THREE.Group();
  group.scale.setScalar(scale);
  const body = roundedBox(0.78, 0.52, 0.28, 0.035, materials.plasticWhite, [0, 0, 0]);
  const fan = cylinder(0.18, 0.18, 0.025, materials.blackMetal, [0.13, 0, 0.151], [Math.PI / 2, 0, 0], 20, false, false);
  const hub = cylinder(0.035, 0.035, 0.03, materials.paintedMetal, [0.13, 0, 0.168], [Math.PI / 2, 0, 0], 10, false, false);
  const grill = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const slat = box(0.035, 0.31, 0.012, materials.paintedMetal, [-0.26 + i * 0.055, 0, 0.165], [0, 0, 0.14], false, false);
    grill.add(slat);
  }
  group.add(body, fan, hub, grill);
  fan.userData.dynamic = true;
  fan.userData.acFan = true;
  return group;
}

export function createBicycle(materials, color = '#435061') {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color, roughness: 0.38, metalness: 0.68 });
  const wheelMat = materials.rubber;
  const wheelGeom = new THREE.TorusGeometry(0.28, 0.018, 6, 28);
  const rear = new THREE.Mesh(wheelGeom, wheelMat);
  rear.position.set(-0.38, 0.3, 0);
  const front = rear.clone();
  front.position.x = 0.42;
  const bar1 = cylinder(0.018, 0.018, 0.8, frameMat, [0.02, 0.48, 0], [0, 0, Math.PI / 2.45], 8);
  const bar2 = cylinder(0.018, 0.018, 0.62, frameMat, [-0.05, 0.53, 0], [0, 0, -Math.PI / 2.8], 8);
  const seat = roundedBox(0.24, 0.055, 0.1, 0.02, materials.rubber, [-0.22, 0.74, 0]);
  const handle = cylinder(0.014, 0.014, 0.38, frameMat, [0.52, 0.82, 0], [Math.PI / 2, 0, 0], 8);
  const fork = cylinder(0.016, 0.016, 0.58, frameMat, [0.42, 0.54, 0], [0, 0, -0.18], 8);
  group.add(rear, front, bar1, bar2, seat, handle, fork);
  group.rotation.y = Math.PI / 2;
  return group;
}

export function createCrates(materials, random, count = 3) {
  const group = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const mat = i % 2 ? materials.plasticBlue : materials.plasticRed;
    const crate = box(0.48, 0.26, 0.34, mat, [range(random, -0.05, 0.05), 0.13 + i * 0.27, range(random, -0.04, 0.04)], [0, range(random, -0.1, 0.1), 0]);
    group.add(crate);
    for (let s = -1; s <= 1; s += 2) {
      crate.add(box(0.5, 0.025, 0.025, materials.blackMetal, [0, 0.08 * s, 0.16], [0, 0, 0], false, false));
    }
  }
  return group;
}

export function createTrafficCone(materials) {
  const group = new THREE.Group();
  const coneMat = new THREE.MeshStandardMaterial({ color: '#e85b22', roughness: 0.46, metalness: 0.02 });
  group.add(cylinder(0.035, 0.18, 0.5, coneMat, [0, 0.28, 0], [0, 0, 0], 16));
  group.add(box(0.38, 0.035, 0.38, materials.rubber, [0, 0.018, 0]));
  group.add(cylinder(0.105, 0.125, 0.045, materials.plasticWhite, [0, 0.34, 0], [0, 0, 0], 16, false, false));
  return group;
}

export function createMenuBoard(materials, texture, width = 0.52, height = 0.78) {
  const group = new THREE.Group();
  const shape = createRoundedRectShape(width, height, 0.035);
  const boardGeom = new THREE.ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: false });
  boardGeom.center();
  const board = new THREE.Mesh(boardGeom, materials.wood);
  board.position.y = height / 2 + 0.06;
  board.rotation.x = -0.12;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.86, height * 0.84), new THREE.MeshStandardMaterial({ map: texture, color: '#ffffff', roughness: 0.7 }));
  face.position.set(0, height / 2 + 0.063, 0.023);
  face.rotation.x = -0.12;
  const legA = cylinder(0.014, 0.014, 0.62, materials.wood, [-width * 0.28, 0.28, -0.1], [0.28, 0, 0], 6);
  const legB = legA.clone();
  legB.position.x = width * 0.28;
  group.add(board, face, legA, legB);
  return group;
}

export function createShutter(materials, width = 1.8, height = 1.9) {
  const group = new THREE.Group();
  const shutterMat = new THREE.MeshStandardMaterial({ color: '#59626c', roughness: 0.56, metalness: 0.55 });
  group.add(box(0.06, height, width, shutterMat, [0, height / 2, 0]));
  for (let i = 0; i < Math.floor(height / 0.11); i++) {
    group.add(box(0.066, 0.018, width + 0.015, materials.blackMetal, [-0.004, 0.1 + i * 0.11, 0], [0, 0, 0], false, false));
  }
  return group;
}

export function createPipe(materials, height = 6, radius = 0.035) {
  const group = new THREE.Group();
  group.add(cylinder(radius, radius, height, materials.rust, [0, height / 2, 0], [0, 0, 0], 10));
  for (let y = 0.65; y < height; y += 1.4) {
    group.add(cylinder(radius * 1.35, radius * 1.35, 0.045, materials.blackMetal, [0, y, 0], [0, 0, 0], 10, false, false));
  }
  return group;
}

export function createWire(points, material = new THREE.LineBasicMaterial({ color: '#050608', transparent: true, opacity: 0.82 })) {
  const curve = new THREE.CatmullRomCurve3(points);
  const geometry = new THREE.TubeGeometry(curve, 16, 0.012, 5, false);
  return new THREE.Mesh(geometry, material);
}

export function createPuddle(materials, x, z, radius, seed) {
  const geometry = irregularDiscGeometry(radius, 36, seed, 0.42);
  const puddle = new THREE.Mesh(geometry, materials.puddle);
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.set(x, 0.018, z);
  puddle.scale.z = 0.52 + (seed % 5) * 0.09;
  puddle.renderOrder = 2;
  return puddle;
}

export function createSteamVent(materials, count = 8) {
  const geometry = new THREE.PlaneGeometry(0.72, 0.72, 1, 1);
  const pieces = [];
  for (let i = 0; i < count; i++) {
    const geom = geometry.clone();
    const seeds = new Float32Array(geom.attributes.position.count).fill(i / count);
    geom.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));
    const matrix = new THREE.Matrix4()
      .makeRotationY((i / count) * Math.PI)
      .setPosition(0, 0.35 + i * 0.08, 0);
    geom.applyMatrix4(matrix);
    pieces.push(geom);
  }
  const merged = mergeGeometries(pieces, false);
  const plane = new THREE.Mesh(merged, materials.steam);
  plane.renderOrder = 4;
  return plane;
}

export function createPerson(materials, coatColor = '#252a35', umbrellaColor = '#31516c') {
  const group = new THREE.Group();
  const coat = new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.72 });
  const skin = new THREE.MeshStandardMaterial({ color: '#b98764', roughness: 0.62 });
  const body = roundedBox(0.34, 0.74, 0.2, 0.04, coat, [0, 0.88, 0]);
  const head = roundedBox(0.2, 0.23, 0.18, 0.05, skin, [0, 1.38, 0]);
  const legA = box(0.11, 0.48, 0.12, materials.blackMetal, [-0.08, 0.27, 0]);
  const legB = legA.clone();
  legB.position.x = 0.08;
  const umbrellaMat = new THREE.MeshStandardMaterial({ color: umbrellaColor, roughness: 0.3, metalness: 0.03, emissive: umbrellaColor, emissiveIntensity: 0.18, side: THREE.DoubleSide });
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.24, 18, 1, true), umbrellaMat);
  canopy.position.set(0.08, 1.76, 0);
  const shaft = cylinder(0.012, 0.012, 0.74, materials.blackMetal, [0.08, 1.44, 0], [0, 0, 0], 6);
  for (let rib = 0; rib < 6; rib++) {
    const angle = (rib / 6) * Math.PI * 2;
    const spoke = cylinder(0.004, 0.004, 0.54, materials.blackMetal, [0.08 + Math.cos(angle) * 0.22, 1.68, Math.sin(angle) * 0.22], [Math.PI / 2.7, angle, 0], 5, false, false);
    group.add(spoke);
  }
  group.add(body, head, legA, legB, canopy, shaft);
  group.userData.walkingParts = { legA, legB, canopy, head };
  return group;
}

export function createCat(materials) {
  const group = new THREE.Group();
  const fur = new THREE.MeshStandardMaterial({ color: '#16181d', roughness: 0.72 });
  const body = roundedBox(0.34, 0.16, 0.13, 0.04, fur, [0, 0.18, 0]);
  const head = roundedBox(0.15, 0.14, 0.13, 0.04, fur, [0.21, 0.25, 0]);
  const earGeom = new THREE.ConeGeometry(0.035, 0.08, 4);
  const earA = new THREE.Mesh(earGeom, fur);
  earA.position.set(0.19, 0.35, -0.04);
  const earB = earA.clone();
  earB.position.z = 0.04;
  const tail = cylinder(0.018, 0.026, 0.42, fur, [-0.22, 0.28, 0], [0, 0, -0.8], 8);
  group.add(body, head, earA, earB, tail);
  group.userData.catParts = { tail, head };
  return group;
}
