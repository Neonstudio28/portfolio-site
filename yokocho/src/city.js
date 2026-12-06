import * as THREE from 'three';
import { mulberry32, range, pick, canvasTexture, clamp } from './utils.js';
import { signCatalog, signById } from './signs.js';
import {
  box,
  roundedBox,
  cylinder,
  mesh,
  createPerpendicularSign,
  createFacadeSign,
  createLantern,
  createVendingMachine,
  createACUnit,
  createBicycle,
  createCrates,
  createTrafficCone,
  createMenuBoard,
  createShutter,
  createPipe,
  createWire,
  createPuddle,
  createSteamVent,
  createPerson,
  createCat
} from './props.js';

export function buildYokocho(materials) {
  const random = mulberry32(90731);
  const root = new THREE.Group();
  root.name = 'Yokocho procedural alley';
  const animated = [];
  const collision = {
    minX: -2.92,
    maxX: 2.92,
    minZ: -67,
    maxZ: 39,
    obstacles: []
  };
  const landmarks = {
    entrance: new THREE.Vector3(0, 2.05, 34),
    ramen: new THREE.Vector3(0.85, 1.9, 13.2),
    lanterns: new THREE.Vector3(-0.45, 2.2, -8.5),
    crossing: new THREE.Vector3(0, 2.3, -55)
  };

  createGround(root, materials, random);
  createBuildings(root, materials, random, collision);
  createOverhead(root, materials, random);
  createStreetLife(root, materials, random, animated, collision);
  createDistantCity(root, materials, random, animated);
  createWeatherDetails(root, materials, random);
  const fans = [];
  root.traverse((object) => { if (object.userData.acFan) fans.push(object); });
  animated.push((time) => {
    for (const fan of fans) fan.rotation.z = time * 8.5;
  });
  collectFlickers(root);
  return { root, animated, collision, landmarks };
}

function createGround(root, materials, random) {
  const ground = box(10.4, 0.08, 128, materials.asphalt, [0, -0.045, -15], [0, 0, 0], false, true);
  ground.name = 'wet asphalt lane';
  root.add(ground);

  const curbMat = new THREE.MeshStandardMaterial({ color: '#2b3138', roughness: 0.72, metalness: 0.03 });
  for (const side of [-1, 1]) {
    root.add(box(0.34, 0.12, 118, curbMat, [side * 3.42, 0.03, -14], [0, 0, 0], false, true));
    const drainMat = new THREE.MeshStandardMaterial({ color: '#12171b', roughness: 0.62, metalness: 0.38 });
    root.add(box(0.22, 0.018, 104, drainMat, [side * 2.78, 0.022, -15], [0, 0, 0], false, true));
    for (let z = 31; z > -62; z -= 5.8) {
      for (let bar = 0; bar < 5; bar++) {
        root.add(box(0.24, 0.012, 0.025, materials.blackMetal, [side * 2.78, 0.038, z + bar * 0.09], [0, 0, 0], false, false));
      }
    }
  }

  const manholeMat = new THREE.MeshStandardMaterial({ color: '#252c31', roughness: 0.48, metalness: 0.7 });
  for (const z of [24, 2, -23, -49]) {
    const cover = cylinder(0.36, 0.36, 0.018, manholeMat, [range(random, -0.5, 0.5), 0.032, z], [0, 0, 0], 32, false, true);
    root.add(cover);
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      root.add(box(0.035, 0.008, 0.11, materials.blackMetal, [cover.position.x + Math.cos(angle) * 0.22, 0.046, z + Math.sin(angle) * 0.22], [0, angle, 0], false, false));
    }
  }

  const paintMat = new THREE.MeshBasicMaterial({ color: '#c8d3d5', transparent: true, opacity: 0.34, depthWrite: false });
  for (const z of [18, -35]) {
    const arrow = new THREE.Group();
    arrow.position.set(0, 0.043, z);
    arrow.add(mesh(new THREE.PlaneGeometry(0.16, 1.3), paintMat, [0, 0, 0], [-Math.PI / 2, 0, 0], false, false));
    const headShape = new THREE.Shape();
    headShape.moveTo(0, 0.48);
    headShape.lineTo(-0.34, 0.02);
    headShape.lineTo(0.34, 0.02);
    headShape.closePath();
    const head = new THREE.Mesh(new THREE.ShapeGeometry(headShape), paintMat);
    head.rotation.x = -Math.PI / 2;
    head.position.z = -0.88;
    arrow.add(head);
    root.add(arrow);
  }

  const puddlePositions = [
    [-1.6, 30, 0.9], [1.3, 24, 0.68], [-0.4, 16, 1.2], [2.0, 10, 0.72],
    [-1.9, 3, 0.82], [0.7, -5, 1.05], [-1.2, -13, 0.78], [1.65, -20, 0.98],
    [-0.1, -29, 1.2], [1.7, -38, 0.86], [-1.5, -47, 0.88], [0.8, -58, 1.12]
  ];
  puddlePositions.forEach(([x, z, radius], index) => root.add(createPuddle(materials, x, z, radius, index + 3)));
}

const reflectionTexture = (() => {
  let texture;
  return () => {
    if (!texture) {
      texture = canvasTexture(96, 384, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        const randomTexture = mulberry32(441);
        for (let x = 0; x < w; x++) {
          const center = 1 - Math.abs(x / w - 0.5) * 2;
          for (let y = 0; y < h; y++) {
            const vertical = Math.sin((y / h) * Math.PI);
            const broken = randomTexture() > 0.24 ? 1 : 0.22;
            const alpha = Math.max(0, center ** 1.7 * vertical ** 0.72 * broken * 190);
            ctx.fillStyle = `rgba(255,255,255,${alpha / 255})`;
            ctx.fillRect(x, y, 1, 1);
          }
        }
      });
    }
    return texture;
  };
})();
const reflectionMaterials = new Map();
function addNeonReflection(root, random, side, z, color) {
  if (!reflectionMaterials.has(color)) {
    reflectionMaterials.set(color, new THREE.MeshBasicMaterial({
      color,
      map: reflectionTexture(),
      alphaMap: reflectionTexture(),
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    }));
  }
  const length = range(random, 2.6, 4.8);
  const reflection = new THREE.Mesh(new THREE.PlaneGeometry(range(random, 0.34, 0.58), length), reflectionMaterials.get(color));
  reflection.rotation.x = -Math.PI / 2;
  reflection.rotation.z = range(random, -0.08, 0.08);
  reflection.position.set(side * range(random, 2.18, 2.7), 0.052, z + range(random, -0.35, 0.35));
  reflection.renderOrder = 3;
  root.add(reflection);
}

function createBuildings(root, materials, random, collision) {
  const facadeMats = [materials.facade, materials.facadeDark, materials.facadeWarm, materials.facadeTile];
  const signOrder = ['ramen', 'izakaya', 'karaoke', 'luna', 'bar', 'tachinomi', 'pharmacy', 'soba', 'coin', 'game', 'coffee', 'hotel', 'tofu', 'yokocho'];
  let signIndex = 0;

  for (const side of [-1, 1]) {
    let zCursor = 41;
    let bayIndex = 0;
    while (zCursor > -70) {
      const length = range(random, 6.4, 9.8);
      const z = zCursor - length / 2;
      const height = range(random, 7.4, 15.5) + (bayIndex % 4 === 2 ? 3.5 : 0);
      const depth = range(random, 4.7, 7.2);
      const wallX = side * 4.05;
      const centerX = wallX + side * depth / 2;
      const material = facadeMats[(bayIndex + (side > 0 ? 1 : 0)) % facadeMats.length];
      const building = box(depth, height, length, material, [centerX, height / 2, z], [0, 0, 0], true, true);
      building.name = `facade ${side > 0 ? 'east' : 'west'} ${bayIndex}`;
      root.add(building);

      addShopfront(root, materials, random, side, z, length, wallX, bayIndex);
      addUpperDetails(root, materials, random, side, z, length, height, wallX, bayIndex);

      if (bayIndex % 2 === 0 || random() > 0.34) {
        const definition = signById(signOrder[signIndex++ % signOrder.length]);
        const verticalSign = definition.vertical;
        const sign = createPerpendicularSign(definition, materials, {
          side,
          position: new THREE.Vector3(wallX - side * 0.48, range(random, 3.6, Math.min(6.2, height - 1)), z + range(random, -length * 0.28, length * 0.28)),
          width: verticalSign ? range(random, 0.58, 0.82) : range(random, 1.18, 1.52),
          height: verticalSign ? range(random, 1.35, 2.25) : range(random, 0.48, 0.7),
          seed: signIndex * 13 + bayIndex,
          intensity: range(random, 1.1, 1.8)
        });
        root.add(sign);
        addNeonReflection(root, random, side, sign.position.z, definition.accent);
      }

      if (bayIndex % 3 !== 1) {
        const definition = signById(signOrder[(signIndex + 3) % signOrder.length]);
        const facadeSign = createFacadeSign(definition, materials, {
          side,
          position: new THREE.Vector3(wallX - side * 0.075, range(random, 2.65, 3.3), z + range(random, -length * 0.18, length * 0.18)),
          width: range(random, 1.8, Math.max(2.1, length * 0.58)),
          height: range(random, 0.48, 0.72),
          seed: signIndex * 7 + bayIndex,
          intensity: range(random, 0.8, 1.35)
        });
        root.add(facadeSign);
      }

      zCursor -= length + range(random, 0.02, 0.28);
      bayIndex++;
    }
  }

  createRamenShop(root, materials, -1, 7.2);
  createBlueBar(root, materials, 1, -12.5);
  createLanternRun(root, materials);
  createEntranceGate(root, materials);
}

function createEntranceGate(root, materials) {
  const z = 29.4;
  const postMat = materials.blackMetal;
  for (const side of [-1, 1]) {
    root.add(box(0.22, 4.45, 0.28, postMat, [side * 3.42, 2.2, z], [0, 0, 0], true, true));
    root.add(box(0.34, 0.18, 0.44, materials.rust, [side * 3.42, 4.36, z], [0, 0, 0], false, false));
  }
  root.add(box(7.25, 0.28, 0.34, postMat, [0, 4.42, z], [0, 0, 0], true, false));
  root.add(box(7.0, 0.045, 0.38, new THREE.MeshBasicMaterial({ color: '#22a9cf' }), [0, 4.24, z + 0.01], [0, 0, 0], false, false));

  const texture = canvasTexture(768, 160, (ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, w, 0);
    gradient.addColorStop(0, '#10141e');
    gradient.addColorStop(0.52, '#211225');
    gradient.addColorStop(1, '#0b1a25');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ff4fa3';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff4df';
    ctx.font = '900 76px "Hiragino Sans", "Yu Gothic", system-ui, sans-serif';
    ctx.fillText('横丁', w * 0.28, h * 0.52);
    ctx.fillStyle = '#80edff';
    ctx.font = '900 54px Arial, system-ui, sans-serif';
    ctx.fillText('YOKOCHO', w * 0.64, h * 0.53);
    ctx.fillStyle = '#ffbd66';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText('RAIN STUDY / 24H', w * 0.64, h * 0.82);
  });
  const signBack = box(5.35, 1.08, 0.12, materials.blackMetal, [0, 3.62, z + 0.02], [0, 0, 0], false, false);
  root.add(signBack);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(5.08, 0.92), new THREE.MeshBasicMaterial({ map: texture }));
  front.position.set(0, 3.62, z + 0.18);
  root.add(front);
  const back = front.clone();
  back.rotation.y = Math.PI;
  back.position.z = z - 0.08;
  root.add(back);

  for (const x of [-2.25, 2.25]) {
    const lantern = createLantern(materials, '#ff7040', 0.15, 0.32);
    lantern.position.set(x, 3.12, z + 0.04);
    root.add(lantern);
  }
}

function addShopfront(root, materials, random, side, z, length, wallX, bayIndex) {
  const inwardX = wallX - side * 0.04;
  const type = bayIndex % 5;
  const frameMat = materials.blackMetal;
  const width = Math.min(length * 0.62, 4.2);
  const zOffset = range(random, -length * 0.12, length * 0.12);

  root.add(box(0.12, 0.18, width + 0.4, frameMat, [wallX - side * 0.02, 0.12, z + zOffset], [0, 0, 0], true, true));

  if (type === 0) {
    const glassMat = bayIndex % 2 ? materials.warmGlass : materials.glass;
    const pane = box(0.035, 1.75, width, glassMat, [inwardX, 1.18, z + zOffset], [0, 0, 0], false, false);
    root.add(pane);
    for (let i = -1; i <= 1; i++) {
      root.add(box(0.052, 1.84, 0.055, frameMat, [inwardX - side * 0.012, 1.18, z + zOffset + i * width * 0.32], [0, 0, 0], false, false));
    }
    for (const y of [0.82, 1.34, 1.86]) {
      root.add(box(0.055, 0.045, width, frameMat, [inwardX - side * 0.014, y, z + zOffset], [0, 0, 0], false, false));
    }
    for (let shelf = 0; shelf < 2; shelf++) {
      const shelfY = 0.82 + shelf * 0.52;
      root.add(box(0.22, 0.045, width * 0.72, materials.wood, [inwardX + side * 0.32, shelfY, z + zOffset], [0, 0, 0], false, false));
      for (let item = 0; item < 5; item++) {
        const itemZ = z + zOffset - width * 0.28 + item * width * 0.14;
        root.add(box(0.12, range(random, 0.12, 0.24), 0.08, item % 2 ? materials.paintedMetal : materials.blackMetal, [inwardX + side * 0.32, shelfY + 0.1, itemZ], [0, 0, 0], false, false));
      }
    }
    const interiorGlow = new THREE.Sprite(materials.glow.clone());
    interiorGlow.material.color.set(bayIndex % 2 ? '#ff9a4f' : '#75dfff');
    interiorGlow.material.opacity = 0.1;
    interiorGlow.scale.set(width * 0.9, 2.2, 1);
    interiorGlow.position.set(inwardX - side * 0.2, 1.35, z + zOffset);
    root.add(interiorGlow);
  } else if (type === 1 || type === 3) {
    const shutter = createShutter(materials, width, range(random, 1.65, 2.05));
    shutter.position.set(inwardX, 0, z + zOffset);
    root.add(shutter);
    if (random() > 0.45) {
      const poster = makePoster(random, bayIndex);
      const posterMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.78), poster);
      posterMesh.position.set(inwardX - side * 0.045, 1.34, z + zOffset + width * 0.31);
      posterMesh.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      root.add(posterMesh);
    }
  } else {
    const opening = box(0.04, 1.9, width, new THREE.MeshStandardMaterial({ color: '#080b0e', roughness: 0.82 }), [inwardX, 1.12, z + zOffset], [0, 0, 0], false, false);
    root.add(opening);
    const curtainMat = new THREE.MeshStandardMaterial({ color: type === 2 ? '#27374d' : '#5f2430', roughness: 0.8, side: THREE.DoubleSide });
    for (let i = 0; i < 3; i++) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(width / 3 - 0.04, 0.52, 1, 3), curtainMat);
      strip.position.set(inwardX - side * 0.045, 1.72, z + zOffset - width / 3 + i * width / 3);
      strip.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      strip.userData.swing = { base: strip.rotation.z, seed: bayIndex * 0.8 + i };
      root.add(strip);
    }
  }
}

const posterCache = new Map();
function makePoster(random, seed) {
  const cacheKey = seed % 6;
  if (posterCache.has(cacheKey)) return posterCache.get(cacheKey);
  const palette = ['#ff4fa3', '#76e7ff', '#ffbd66', '#b7f26a'];
  const material = new THREE.MeshStandardMaterial({
    map: canvasTexture(180, 250, (ctx, w, h) => {
      ctx.fillStyle = seed % 2 ? '#e8e0cc' : '#151a24';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = palette[seed % palette.length];
      ctx.fillRect(12, 14, w - 24, 54);
      ctx.fillStyle = seed % 2 ? '#111' : '#f4f7ff';
      ctx.font = '800 28px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(seed % 2 ? '夜間上映' : 'LIVE', w / 2, 50);
      ctx.font = '600 17px system-ui';
      ctx.fillText(seed % 2 ? 'MIDNIGHT' : '金曜日', w / 2, 105);
      ctx.fillStyle = palette[(seed + 1) % palette.length];
      ctx.beginPath();
      ctx.arc(w / 2, 164, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = seed % 2 ? '#111' : '#fff';
      ctx.fillRect(26, 218, w - 52, 5);
    }),
    roughness: 0.72
  });
  posterCache.set(cacheKey, material);
  return material;
}

function addUpperDetails(root, materials, random, side, z, length, height, wallX, bayIndex) {
  const floors = Math.max(1, Math.floor((height - 2.5) / 2.2));
  for (let floor = 0; floor < floors; floor++) {
    const y = 3.15 + floor * 2.1;
    if (y > height - 0.8) continue;
    const count = Math.max(1, Math.floor(length / 2.4));
    for (let i = 0; i < count; i++) {
      const wz = z - length * 0.34 + i * (length * 0.68 / Math.max(1, count - 1));
      const lit = random() > 0.78;
      root.add(box(0.042, 0.86, 0.96, materials.blackMetal, [wallX - side * 0.025, y, wz], [0, 0, 0], false, false));
      const mat = lit
        ? (random() > 0.36 ? materials.windowLitWarm : materials.windowLitCool)
        : materials.windowDark;
      const window = box(0.048, 0.68, 0.76, mat, [wallX - side * 0.035, y, wz], [0, 0, 0], false, false);
      root.add(window);
      if (!lit && random() > 0.62) {
        for (let slat = 0; slat < 3; slat++) {
          root.add(box(0.052, 0.018, 0.8, materials.blackMetal, [wallX - side * 0.055, y - 0.18 + slat * 0.17, wz], [0, 0, 0], false, false));
        }
      }
    }
  }

  if (random() > 0.25) {
    const ac = createACUnit(materials, range(random, 0.78, 1.05));
    ac.position.set(wallX - side * 0.22, range(random, 3.3, Math.min(height - 1, 7.2)), z + range(random, -length * 0.32, length * 0.32));
    ac.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    root.add(ac);
  }

  if (random() > 0.35) {
    const pipe = createPipe(materials, height - 0.4, range(random, 0.025, 0.048));
    pipe.position.set(wallX - side * 0.08, 0.15, z + length * 0.42 * (random() > 0.5 ? 1 : -1));
    root.add(pipe);
  }

  if (random() > 0.62) {
    const balcony = new THREE.Group();
    balcony.position.set(wallX - side * 0.42, range(random, 4.0, Math.min(height - 1.5, 8.5)), z + range(random, -length * 0.2, length * 0.2));
    balcony.add(box(0.78, 0.07, 1.7, materials.blackMetal, [0, 0, 0]));
    for (let i = -3; i <= 3; i++) balcony.add(box(0.045, 0.68, 0.025, materials.blackMetal, [-side * 0.34, 0.36, i * 0.22], [0, 0, 0], false, false));
    balcony.add(box(0.045, 0.05, 1.65, materials.blackMetal, [-side * 0.34, 0.7, 0], [0, 0, 0], false, false));
    root.add(balcony);
  }

  for (const conduitY of [2.18, 2.48]) {
    root.add(box(0.038, 0.038, length * 0.84, materials.blackMetal, [wallX - side * 0.075, conduitY + range(random, -0.04, 0.04), z], [0, 0, 0], false, false));
  }

  const meterCount = 1 + (bayIndex % 2);
  for (let meterIndex = 0; meterIndex < meterCount; meterIndex++) {
    const meterZ = z + range(random, -length * 0.34, length * 0.34);
    const meterY = range(random, 1.18, 2.05);
    root.add(box(0.13, 0.34, 0.28, materials.paintedMetal, [wallX - side * 0.13, meterY, meterZ], [0, 0, 0], true, false));
    root.add(box(0.018, 0.055, 0.11, bayIndex % 2 ? materials.indicatorGreen : materials.indicatorAmber, [wallX - side * 0.205, meterY + 0.05, meterZ], [0, 0, 0], false, false));
    root.add(box(0.035, range(random, 0.6, 1.4), 0.035, materials.blackMetal, [wallX - side * 0.13, meterY - 0.55, meterZ + 0.18], [0, 0, 0], false, false));
  }

  if (random() > 0.38) {
    const lampZ = z + range(random, -length * 0.3, length * 0.3);
    root.add(box(0.16, 0.07, 0.28, materials.blackMetal, [wallX - side * 0.18, 2.68, lampZ], [0, 0, 0], false, false));
    root.add(box(0.08, 0.035, 0.2, materials.lampWarm, [wallX - side * 0.22, 2.62, lampZ], [0, 0, 0], false, false));
  }

  if (random() > 0.28) {
    const noticeCount = 1 + Math.floor(random() * 3);
    for (let n = 0; n < noticeCount; n++) {
      const notice = new THREE.Mesh(new THREE.PlaneGeometry(range(random, 0.28, 0.46), range(random, 0.38, 0.64)), makePoster(random, bayIndex * 11 + n));
      notice.position.set(wallX - side * 0.052, range(random, 1.15, 2.25), z + range(random, -length * 0.38, length * 0.38));
      notice.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      notice.rotation.z = range(random, -0.045, 0.045);
      root.add(notice);
    }
  }
}

function createRamenShop(root, materials, side, z) {
  const wallX = side * 4.05;
  const depth = 3.5;
  const width = 5.6;
  const interiorX = wallX + side * depth / 2;
  const inward = -side;

  const opening = box(0.045, 2.2, width, new THREE.MeshStandardMaterial({ color: '#120c08', roughness: 0.72 }), [wallX + inward * 0.04, 1.22, z], [0, 0, 0], false, false);
  root.add(opening);

  const floorMat = new THREE.MeshStandardMaterial({ color: '#62442d', roughness: 0.52 });
  root.add(box(depth, 0.08, width, floorMat, [interiorX, 0.06, z], [0, 0, 0], false, true));
  root.add(box(depth, 0.08, width, new THREE.MeshStandardMaterial({ color: '#1b1510', roughness: 0.78 }), [interiorX, 2.65, z], [0, 0, 0], false, false));
  root.add(box(0.08, 2.6, width, new THREE.MeshStandardMaterial({ color: '#2c1d15', roughness: 0.8 }), [wallX + side * depth, 1.32, z], [0, 0, 0], false, false));

  const counterMat = new THREE.MeshStandardMaterial({ color: '#7b4a2c', roughness: 0.42 });
  const counterX = wallX + side * 1.18;
  root.add(roundedBox(0.55, 0.85, width * 0.82, 0.035, counterMat, [counterX, 0.72, z]));
  for (let i = 0; i < 5; i++) {
    const sz = z - width * 0.32 + i * width * 0.16;
    root.add(cylinder(0.16, 0.16, 0.07, materials.wood, [wallX + inward * 0.52, 0.58, sz], [0, 0, 0], 14));
    root.add(cylinder(0.035, 0.035, 0.52, materials.blackMetal, [wallX + inward * 0.52, 0.3, sz], [0, 0, 0], 8));
  }

  const chef = new THREE.Group();
  const chefMat = new THREE.MeshStandardMaterial({ color: '#e8e1d2', roughness: 0.62 });
  chef.add(roundedBox(0.36, 0.64, 0.22, 0.04, chefMat, [0, 0.92, 0]));
  chef.add(roundedBox(0.2, 0.21, 0.18, 0.04, new THREE.MeshStandardMaterial({ color: '#a97555', roughness: 0.6 }), [0, 1.36, 0]));
  chef.add(box(0.3, 0.08, 0.2, chefMat, [0, 1.51, 0]));
  chef.position.set(wallX + side * 2.12, 0.08, z - 0.6);
  chef.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
  chef.userData.chef = true;
  root.add(chef);

  const norenMat = new THREE.MeshStandardMaterial({ color: '#263b58', roughness: 0.78, side: THREE.DoubleSide });
  for (let i = 0; i < 4; i++) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(width / 4 - 0.06, 0.64, 1, 3), norenMat);
    strip.position.set(wallX + inward * 0.08, 1.93, z - width / 2 + width / 8 + i * width / 4);
    strip.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    strip.userData.swing = { base: 0, seed: i * 1.3 };
    root.add(strip);
  }

  for (let i = 0; i < 4; i++) {
    const lantern = createLantern(materials, '#ff7a3e', 0.13, 0.28);
    lantern.position.set(wallX + inward * 0.42, 2.38, z - width * 0.36 + i * width * 0.24);
    root.add(lantern);
  }

  const steam = createSteamVent(materials, 7);
  steam.position.set(counterX + side * 0.05, 1.02, z + 0.7);
  root.add(steam);

  const light = new THREE.PointLight('#ff8b42', 9.0, 8.5, 1.8);
  light.position.set(wallX + inward * 0.7, 2.05, z);
  light.castShadow = false;
  root.add(light);
}

function createBlueBar(root, materials, side, z) {
  const wallX = side * 4.05;
  const width = 4.4;
  const inward = -side;
  const opening = box(0.045, 2.05, width, new THREE.MeshStandardMaterial({ color: '#050713', roughness: 0.66 }), [wallX + inward * 0.04, 1.16, z], [0, 0, 0], false, false);
  root.add(opening);
  const blueGlass = new THREE.MeshPhysicalMaterial({ color: '#406bff', roughness: 0.12, transparent: true, opacity: 0.28, emissive: '#1d3fff', emissiveIntensity: 0.32 });
  root.add(box(0.032, 1.65, width * 0.72, blueGlass, [wallX + inward * 0.075, 1.12, z], [0, 0, 0], false, false));

  for (let i = 0; i < 4; i++) {
    const bottleMat = new THREE.MeshBasicMaterial({ color: pick(() => i / 4, ['#63e5ff', '#9e7bff', '#ff70b8', '#e6f7ff']) });
    root.add(box(0.04, 0.34, 0.11, bottleMat, [wallX + inward * 0.2, 1.35 + (i % 2) * 0.34, z - 1.2 + i * 0.7], [0, 0, 0], false, false));
  }

  const light = new THREE.PointLight('#4a68ff', 7.0, 7.5, 1.8);
  light.position.set(wallX + inward * 0.7, 1.8, z);
  root.add(light);
}

function createLanternRun(root, materials) {
  const runs = [
    { z: 1.5, count: 8, color: '#ff7040' },
    { z: -17.5, count: 9, color: '#ff405f' },
    { z: -33.5, count: 7, color: '#ffbd66' }
  ];
  for (const run of runs) {
    const wire = createWire([
      new THREE.Vector3(-3.82, 3.2, run.z - 3.2),
      new THREE.Vector3(0, 3.0, run.z),
      new THREE.Vector3(3.82, 3.2, run.z + 3.2)
    ]);
    root.add(wire);
    for (let i = 0; i < run.count; i++) {
      const t = i / (run.count - 1);
      const x = -3.0 + t * 6.0;
      const z = run.z - 2.45 + t * 4.9;
      const lantern = createLantern(materials, run.color, 0.17 + (i % 2) * 0.025, 0.4);
      lantern.position.set(x, 2.86 + Math.sin(t * Math.PI) * -0.12, z);
      root.add(lantern);
    }
  }
}

function createOverhead(root, materials, random) {
  const poleMat = new THREE.MeshStandardMaterial({ color: '#2d2c2a', roughness: 0.82, metalness: 0.08 });
  for (const [side, z] of [[-1, 27], [1, 10], [-1, -7], [1, -27], [-1, -48]]) {
    const pole = new THREE.Group();
    pole.position.set(side * 3.18, 0, z);
    pole.add(cylinder(0.09, 0.12, 8.4, poleMat, [0, 4.2, 0], [0, 0, 0], 12));
    pole.add(cylinder(0.045, 0.045, 1.8, poleMat, [0, 7.15, 0], [0, 0, Math.PI / 2], 8));
    pole.add(cylinder(0.04, 0.04, 1.2, poleMat, [0, 6.35, 0], [0, 0, Math.PI / 2], 8));
    const transformer = roundedBox(0.52, 0.78, 0.42, 0.06, materials.paintedMetal, [side * -0.18, 5.6, 0]);
    pole.add(transformer);
    root.add(pole);
  }

  const wireMat = new THREE.LineBasicMaterial({ color: '#050607' });
  for (let z = 34; z > -62; z -= 4.7) {
    const y = range(random, 5.8, 7.8);
    const sag = range(random, 0.2, 0.68);
    root.add(createWire([
      new THREE.Vector3(-4.0, y + range(random, -0.3, 0.3), z + range(random, -1, 1)),
      new THREE.Vector3(range(random, -0.5, 0.5), y - sag, z + range(random, -1.4, 1.4)),
      new THREE.Vector3(4.0, y + range(random, -0.3, 0.3), z + range(random, -1, 1))
    ], wireMat));
  }
  for (let i = 0; i < 10; i++) {
    const side = i % 2 ? 1 : -1;
    const z = range(random, -58, 32);
    root.add(createWire([
      new THREE.Vector3(side * 3.2, range(random, 5.8, 7.5), z),
      new THREE.Vector3(side * range(random, 1.1, 2.4), range(random, 4.6, 6.3), z - range(random, 2, 6)),
      new THREE.Vector3(-side * 3.8, range(random, 4.4, 6.4), z - range(random, 5, 10))
    ], wireMat));
  }
}

function createStreetLife(root, materials, random, animated, collision) {
  const clutterZ = [31, 24, 17, 9, 2, -6, -14, -21, -29, -36, -44, -53, -61];
  clutterZ.forEach((z, index) => {
    const side = index % 2 ? 1 : -1;
    const x = side * range(random, 2.8, 3.15);
    collision.obstacles.push({ x, z, radius: 0.62 });
    if (index % 4 === 0) {
      const vending = createVendingMachine(materials, index);
      vending.position.set(x, 0, z);
      vending.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      root.add(vending);
    } else if (index % 4 === 1) {
      const bike = createBicycle(materials, pick(random, ['#40576d', '#633b4c', '#3d4a3f']));
      bike.position.set(x, 0, z);
      bike.rotation.y = (side > 0 ? -1 : 1) * range(random, 0.1, 0.35);
      bike.rotation.z = side * range(random, 0.04, 0.12);
      root.add(bike);
    } else if (index % 4 === 2) {
      const crates = createCrates(materials, random, 2 + (index % 3));
      crates.position.set(x, 0, z);
      root.add(crates);
      const cone = createTrafficCone(materials);
      cone.position.set(x - side * range(random, 0.3, 0.8), 0, z + range(random, -0.8, 0.8));
      root.add(cone);
    } else {
      const menuTexture = makeMenuTexture(index);
      const menu = createMenuBoard(materials, menuTexture);
      menu.position.set(x - side * 0.28, 0, z);
      menu.rotation.y = side > 0 ? -Math.PI / 2 + 0.18 : Math.PI / 2 - 0.18;
      root.add(menu);
      const trash = roundedBox(0.48, 0.65, 0.42, 0.04, materials.paintedMetal, [x + side * 0.28, 0.34, z + 0.72]);
      root.add(trash);
    }
  });

  for (const [x, z] of [[-2.4, 12], [2.35, -2], [-2.45, -41], [2.2, -57]]) {
    const bags = new THREE.Group();
    bags.position.set(x, 0, z);
    for (let i = 0; i < 3; i++) {
      const bag = roundedBox(range(random, 0.32, 0.5), range(random, 0.28, 0.48), range(random, 0.28, 0.42), 0.09, materials.rubber, [range(random, -0.28, 0.28), 0.18, range(random, -0.22, 0.22)], [range(random, -0.3, 0.3), range(random, -0.8, 0.8), range(random, -0.2, 0.2)]);
      bags.add(bag);
    }
    root.add(bags);
    collision.obstacles.push({ x, z, radius: 0.55 });
  }

  const walkerA = createPerson(materials, '#242d3b', '#315d78');
  walkerA.position.set(-0.9, 0, 8);
  walkerA.userData.laneOffset = -1.48;
  root.add(walkerA);
  const walkerB = createPerson(materials, '#352332', '#6b3349');
  walkerB.scale.setScalar(0.88);
  walkerB.position.set(1.0, 0, -40);
  walkerB.userData.laneOffset = 1.52;
  root.add(walkerB);
  const walkerC = createPerson(materials, '#1f3030', '#2f5b55');
  walkerC.scale.setScalar(0.94);
  walkerC.position.set(0.6, 0, -8);
  walkerC.userData.laneOffset = -1.58;
  root.add(walkerC);
  const walkerD = createPerson(materials, '#3b3024', '#6a5634');
  walkerD.scale.setScalar(0.82);
  walkerD.position.set(-0.4, 0, -56);
  walkerD.userData.laneOffset = 1.42;
  root.add(walkerD);
  root.userData.walkers = [walkerA, walkerB, walkerC, walkerD];
  animated.push((time) => {
    animateWalker(walkerA, time, 8, -63, 0.82, 0);
    animateWalker(walkerB, time, -40, 34, 0.58, 3.2);
    animateWalker(walkerC, time, -8, -64, 0.46, 6.1);
    animateWalker(walkerD, time, -56, 30, 0.68, 9.4);
  });

  const recipients = [
    { x: 2.58, z: -11.75, coat: '#26344a', umbrella: '#4e6f91', scale: 0.9, phase: 0.4 },
    { x: -2.52, z: -28.72, coat: '#463038', umbrella: '#6d4658', scale: 0.86, phase: 2.2 },
    { x: 2.55, z: -45.72, coat: '#2c3d35', umbrella: '#4f6d58', scale: 0.94, phase: 4.1 }
  ].map((spec) => {
    const person = createPerson(materials, spec.coat, spec.umbrella);
    person.scale.setScalar(spec.scale);
    person.position.set(spec.x, 0, spec.z);
    person.rotation.y = spec.x > 0 ? -Math.PI / 2 : Math.PI / 2;
    person.userData.idlePhase = spec.phase;
    root.add(person);
    return person;
  });
  animated.push((time) => {
    for (const person of recipients) {
      const parts = person.userData.walkingParts;
      const phase = person.userData.idlePhase;
      if (!parts) continue;
      parts.canopy.rotation.z = Math.sin(time * 1.2 + phase) * 0.045;
      parts.head.rotation.y = Math.sin(time * 0.72 + phase) * 0.28;
      person.position.y = Math.sin(time * 1.7 + phase) * 0.012;
    }
  });

  const cat = createCat(materials);
  root.add(cat);
  animated.push((time) => {
    const cycle = (time * 0.075) % 1;
    const z = 19 - cycle * 48;
    const x = Math.sin(cycle * Math.PI * 4) * 1.45;
    cat.position.set(x, 0.02, z);
    cat.rotation.y = Math.atan2(Math.cos(cycle * Math.PI * 4) * 1.45, -12) + Math.PI / 2;
    cat.visible = cycle < 0.92;
    const parts = cat.userData.catParts;
    if (parts) {
      parts.tail.rotation.z = -0.8 + Math.sin(time * 5.2) * 0.16;
      parts.head.rotation.y = Math.sin(time * 1.7) * 0.18;
    }
  });

  const chef = [];
  root.traverse((object) => { if (object.userData.chef) chef.push(object); });
  animated.push((time) => {
    for (const person of chef) {
      person.position.z += Math.sin(time * 1.3) * 0.0009;
      person.rotation.z = Math.sin(time * 2.1) * 0.018;
    }
  });
}

function animateWalker(walker, time, startZ, endZ, speed, phase) {
  const span = Math.abs(endZ - startZ);
  const direction = Math.sign(endZ - startZ);
  const progress = ((time * speed + phase) % span) / span;
  const z = startZ + direction * progress * span;
  let lane = (walker.userData.laneOffset ?? 0) + Math.sin((time + phase) * 0.42) * 0.32;
  const cameraPosition = walker.parent?.userData.cameraPosition;
  if (cameraPosition) {
    const proximity = clamp(1 - Math.abs(z - cameraPosition.z) / 4.6, 0, 1);
    const away = lane >= cameraPosition.x ? 1 : -1;
    lane += away * proximity * 1.05;
  }
  const x = clamp(lane, -2.35, 2.35);
  walker.position.set(x, 0, z);
  walker.rotation.y = direction > 0 ? 0 : Math.PI;
  const parts = walker.userData.walkingParts;
  if (parts) {
    const stride = Math.sin(time * 6.5 + phase);
    parts.legA.rotation.x = stride * 0.38;
    parts.legB.rotation.x = -stride * 0.38;
    parts.canopy.rotation.z = Math.sin(time * 1.6 + phase) * 0.05;
    parts.head.rotation.y = Math.sin(time * 0.9 + phase) * 0.18;
  }
}

function makeMenuTexture(seed) {
  return canvasTexture(220, 300, (ctx, w, h) => {
    ctx.fillStyle = '#20140e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d8bb7a';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#f5dfb0';
    ctx.textAlign = 'center';
    ctx.font = '800 34px system-ui';
    ctx.fillText(seed % 2 ? '本日' : 'RAMEN', w / 2, 58);
    ctx.font = '600 20px system-ui';
    const lines = seed % 2 ? ['豚骨 ¥850', '餃子 ¥420', 'ビール ¥500'] : ['SHOYU ¥780', 'GYOZA ¥420', 'SAKE ¥500'];
    lines.forEach((line, i) => ctx.fillText(line, w / 2, 118 + i * 48));
  });
}

function createDistantCity(root, materials, random, animated) {
  const crossMat = new THREE.MeshStandardMaterial({ color: '#111923', roughness: 0.24, metalness: 0.06 });
  root.add(box(34, 0.07, 8.8, crossMat, [0, -0.02, -72], [0, 0, 0], false, true));

  const towerMats = [
    new THREE.MeshStandardMaterial({ color: '#07101c', roughness: 0.82 }),
    new THREE.MeshStandardMaterial({ color: '#0b1220', roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ color: '#101521', roughness: 0.72 })
  ];
  for (let i = 0; i < 22; i++) {
    const x = -19 + i * 1.8 + range(random, -0.4, 0.4);
    const h = range(random, 9, 28);
    const z = range(random, -91, -80);
    const tower = box(range(random, 1.2, 2.7), h, range(random, 2, 5), towerMats[i % towerMats.length], [x, h / 2, z], [0, 0, 0], false, false);
    root.add(tower);
    if (i % 2 === 0) {
      const winMat = new THREE.MeshBasicMaterial({ color: pick(random, ['#254e6b', '#5d395e', '#695332']) });
      for (let y = 2; y < h - 1; y += range(random, 2.1, 3.4)) {
        root.add(box(0.04, 0.18, 0.55, winMat, [x + 0.62, y, z + 0.2], [0, 0, 0], false, false));
      }
    }
  }

  const railMat = new THREE.MeshStandardMaterial({ color: '#161b20', roughness: 0.55, metalness: 0.5 });
  root.add(box(38, 0.28, 0.5, railMat, [0, 8.1, -82], [0, 0, 0], false, false));
  root.add(box(38, 0.16, 1.8, railMat, [0, 7.82, -82], [0, 0, 0], false, false));
  const train = new THREE.Group();
  train.userData.dynamic = true;
  const trainMat = new THREE.MeshStandardMaterial({ color: '#232a32', roughness: 0.42, metalness: 0.4 });
  for (let car = 0; car < 5; car++) {
    train.add(roundedBox(3.2, 1.15, 1.1, 0.06, trainMat, [car * 3.35, 0, 0]));
    for (let w = 0; w < 4; w++) {
      train.add(box(0.45, 0.36, 0.025, new THREE.MeshBasicMaterial({ color: '#ffd69b' }), [car * 3.35 - 1.05 + w * 0.7, 0.12, 0.57], [0, 0, 0], false, false));
    }
  }
  train.position.set(-28, 8.8, -82);
  root.add(train);
  animated.push((time) => {
    const loop = 74;
    train.position.x = -38 + ((time * 9.5) % loop);
    train.visible = train.position.x < 42;
  });

  const carGroup = new THREE.Group();
  root.add(carGroup);
  const cars = [];
  for (let i = 0; i < 5; i++) {
    const car = new THREE.Group();
    const color = i % 2 ? '#76e7ff' : '#ff4f73';
    const lightMat = new THREE.MeshBasicMaterial({ color });
    const lightA = box(0.22, 0.11, 0.035, lightMat, [-0.25, 0, 0], [0, 0, 0], false, false);
    const lightB = box(0.22, 0.11, 0.035, lightMat, [0.25, 0, 0], [0, 0, 0], false, false);
    car.add(lightA, lightB);
    car.position.y = 0.5;
    carGroup.add(car);
    cars.push({ object: car, offset: i * 11, speed: i % 2 ? 8.5 : -7.2, lane: i % 2 ? -70.2 : -74.1 });
  }
  animated.push((time) => {
    for (const car of cars) {
      const x = ((time * car.speed + car.offset) % 48 + 48) % 48 - 24;
      car.object.position.x = car.speed > 0 ? x : -x;
      car.object.position.z = car.lane;
    }
  });
}

function createWeatherDetails(root, materials, random) {
  for (const [x, z, scale] of [[-2.55, 4.5, 1.0], [2.5, -25.5, 1.25], [-2.4, -52, 0.9], [2.4, 22, 0.75]]) {
    const steam = createSteamVent(materials, 7);
    steam.position.set(x, 0.04, z);
    steam.scale.setScalar(scale);
    root.add(steam);
  }

  const tarpMat = new THREE.MeshStandardMaterial({ color: '#204e76', roughness: 0.52, metalness: 0.02 });
  for (const [side, z] of [[-1, 21], [1, -33], [-1, -58]]) {
    const tarp = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.05, 5, 3), tarpMat);
    const pos = tarp.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setZ(i, Math.sin(pos.getX(i) * 4.2 + z) * 0.05 + Math.cos(pos.getY(i) * 5.1) * 0.04);
    }
    pos.needsUpdate = true;
    tarp.geometry.computeVertexNormals();
    tarp.position.set(side * 2.95, 0.54, z);
    tarp.rotation.set(-0.35, side > 0 ? -Math.PI / 2 : Math.PI / 2, 0.08 * side);
    root.add(tarp);
  }

  const plantMat = new THREE.MeshStandardMaterial({ color: '#294b32', roughness: 0.78 });
  for (let i = 0; i < 18; i++) {
    const side = i % 2 ? 1 : -1;
    const z = range(random, -58, 32);
    const plant = new THREE.Group();
    plant.position.set(side * range(random, 2.85, 3.18), 0, z);
    plant.add(cylinder(0.14, 0.18, 0.22, materials.rust, [0, 0.11, 0], [0, 0, 0], 10));
    for (let leaf = 0; leaf < 6; leaf++) {
      const blade = box(0.035, range(random, 0.22, 0.48), 0.07, plantMat, [Math.cos(leaf) * 0.05, 0.32, Math.sin(leaf) * 0.05], [range(random, -0.5, 0.5), leaf, range(random, -0.45, 0.45)], false, false);
      plant.add(blade);
    }
    root.add(plant);
  }
}

function collectFlickers(root) {
  const flickering = [];
  root.traverse((object) => {
    if (object.userData.flicker) flickering.push(object);
    if (object.userData.lantern) flickering.push(object);
  });
  root.userData.animateMaterials = (time) => {
    for (const object of flickering) {
      const data = object.userData.flicker ?? object.userData.lantern;
      const noise = Math.sin(time * data.speed + data.seed * 9.1) * 0.5 + Math.sin(time * data.speed * 2.71 + data.seed * 2.3) * 0.5;
      const pulse = 0.88 + noise * 0.08 + (Math.sin(time * 0.37 + data.seed) > 0.965 ? -0.34 : 0);
      if (data.material?.emissiveIntensity !== undefined) data.material.emissiveIntensity = data.base * pulse;
      if (data.sprite) data.sprite.opacity = Math.max(0.04, (data.base * 0.16) * pulse);
    }
  };
}
