// Cartographer — procedural fantasy atlas generator.
// Pipeline: fbm heightfield + island falloff → hydraulic erosion → river/water
// analysis → biome classification → settlement placement → parchment rendering.
import { mulberry32, fbm, ridged, Terrain } from '../../alluvial/src/erosion.js';

const SIZE = 220;
const canvas = document.getElementById('map');
const ctx = canvas.getContext('2d');

const state = {
  seed: 1207, seaLevel: 0.38, rainfall: 0.65, labels: true,
  cam: { x: 0, y: 0, zoom: 1 },
  world: null, render: null,
};

// ---------- name generation ----------
const SYL = {
  pre: ['Ae', 'Bal', 'Cor', 'Dun', 'El', 'Fal', 'Gar', 'Hal', 'Is', 'Kal', 'Lor', 'Mar', 'Nor', 'Ost', 'Pel', 'Rav', 'Sel', 'Tar', 'Ul', 'Vel', 'Wil', 'Yar', 'Zer', 'Thal', 'Bran', 'Cae'],
  mid: ['a', 'e', 'i', 'o', 'u', 'ae', 'ia', 'ara', 'eri', 'on', 'an', 'en', 'il', 'or'],
  end: ['holm', 'wick', 'ford', 'haven', 'mouth', 'shire', 'fall', 'mere', 'gard', 'hold', 'port', 'crest', 'vale', 'moor', 'fell', 'gate', 'watch', 'rest', 'shore', 'deep'],
};
const REGION = ['The {x} Reach', '{x}marches', 'The {x} Vale', '{x}land', 'The {x} Coast', '{x}wood', 'The {x} Hills', '{x}moor'];
function makeNamer(seed) {
  const rand = mulberry32(seed);
  const pick = arr => arr[Math.floor(rand() * arr.length)];
  return {
    place() {
      const n = pick(SYL.pre) + (rand() < 0.7 ? pick(SYL.mid) : '') + pick(SYL.end);
      return n.charAt(0).toUpperCase() + n.slice(1);
    },
    region() {
      const stem = pick(SYL.pre) + pick(['a', 'e', 'i', 'en', 'ar']);
      return pick(REGION).replace('{x}', stem.charAt(0).toUpperCase() + stem.slice(1));
    },
  };
}

// ---------- world generation ----------
function generateWorld(seed, seaLevel, rainfall) {
  const rand = mulberry32(seed);
  // base heightfield: two octaves of fbm at different scales + island falloff
  const base = fbm(SIZE, seed, 5, 2.2);
  const detail = fbm(SIZE, seed + 31, 4, 6);
  const ridge = ridged(SIZE, seed + 53, 4, 2.6);
  const height = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      const nx = x / SIZE - 0.5, ny = y / SIZE - 0.5;
      const d = Math.sqrt(nx * nx + ny * ny) * 1.42;
      const fall = Math.max(0, 1 - d * d);
      // ridged noise concentrated near the interior guarantees a mountainous spine
      const spine = Math.max(0, ridge[i] - 0.45) * fall * 0.9;
      height[i] = Math.max(0, Math.min(1.2, (base[i] * 0.72 + detail[i] * 0.28) * fall * 1.1 + spine));
    }
  }
  // erosion pass — reuse the alluvial droplet engine
  const terr = new Terrain(SIZE);
  terr.height.set(height);
  const droplets = Math.floor(14000 + rainfall * 44000);
  terr.simulateDroplets(droplets, { rand });
  for (let i = 0; i < height.length; i++) height[i] = terr.height[i];

  // analysis grids
  const water = terr.water ? new Float32Array(terr.water) : new Float32Array(SIZE * SIZE);
  const moisture = new Float32Array(SIZE * SIZE);
  const temp = fbm(SIZE, seed + 77, 3, 2);
  const flowAcc = new Float32Array(SIZE * SIZE);

  // flow accumulation proxy: water grid carried by droplets
  for (let i = 0; i < water.length; i++) flowAcc[i] = water[i];

  const world = {
    seed, height, size: SIZE, seaLevel, rainfall,
    flow: flowAcc, moisture, temp, biome: new Uint8Array(SIZE * SIZE),
    rivers: [], settlements: [], regions: [], namer: makeNamer(seed),
  };

  // moisture: base rainfall noise + proximity bonus from water/rivers
  const rainNoise = fbm(SIZE, seed + 101, 3, 3);
  for (let i = 0; i < moisture.length; i++) moisture[i] = Math.min(1, rainNoise[i] * 0.85 + rainfall * 0.18 - 0.08);
  // spread moisture near rivers (simple blur of flow signal)
  for (let pass = 0; pass < 2; pass++) {
    const src = new Float32Array(flowAcc);
    for (let y = 1; y < SIZE - 1; y++) for (let x = 1; x < SIZE - 1; x++) {
      const i = y * SIZE + x;
      const f = (src[i] + src[i-1] + src[i+1] + src[i-SIZE] + src[i+SIZE]) / 5;
      if (f > 0.4) moisture[i] = Math.min(1, moisture[i] + 0.025);
    }
  }

  classifyBiomes(world);
  traceRivers(world, rand);
  placeSettlements(world, rand);
  return world;
}

// biome ids
const BIOME = {
  OCEAN: 0, LAKE: 1, BEACH: 2, GRASS: 3, FOREST: 4, DENSE_FOREST: 5,
  DESERT: 6, SAVANNA: 7, ROCK: 8, SNOW: 9, TUNDRA: 10, MARSH: 11,
};
function classifyBiomes(w) {
  const { height, moisture, temp, size, seaLevel } = w;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const h = height[i], m = moisture[i];
      // temperature: latitude gradient + altitude drop
      const t = temp[i] * 0.55 + (1 - y / size) * 0.35 - h * 0.38 + 0.22;
      let b;
      if (h < seaLevel - 0.05) b = BIOME.OCEAN;
      else if (h < seaLevel) b = BIOME.LAKE;
      else if (h < seaLevel + 0.02) b = BIOME.BEACH;
      else if (h > 0.82) b = t < 0.42 ? BIOME.SNOW : BIOME.ROCK;
      else if (t < 0.3) b = m > 0.55 ? BIOME.TUNDRA : BIOME.SNOW;
      else if (t > 0.62 && m < 0.38) b = BIOME.DESERT;
      else if (m < 0.3) b = BIOME.SAVANNA;
      else if (h > 0.62) b = BIOME.ROCK;
      else if (m > 0.72 && h < seaLevel + 0.06) b = BIOME.MARSH;
      else if (m > 0.68) b = BIOME.DENSE_FOREST;
      else if (m > 0.5) b = BIOME.FOREST;
      else b = BIOME.GRASS;
      w.biome[i] = b;
    }
  }
}

// rivers: walk downhill from high-flow seed cells
function traceRivers(w, rand) {
  const { size, seaLevel } = w;
  // smooth a copy of the heightfield for tracing — erosion micro-pits otherwise
  // trap the downhill walk after a few steps
  const height = new Float32Array(w.height);
  for (let pass = 0; pass < 3; pass++) {
    const src = new Float32Array(height);
    for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) {
      const i = y * size + x;
      height[i] = (src[i] * 2 + src[i-1] + src[i+1] + src[i-size] + src[i+size]) / 6;
    }
  }
  const candidates = [];
  for (let y = 4; y < size - 4; y += 3) {
    for (let x = 4; x < size - 4; x += 3) {
      const i = y * size + x;
      if (height[i] > seaLevel + 0.1 && height[i] < 0.62) {
        // prefer valley bottoms: lower than average of ring at distance 3
        const i = y * size + x;
        let ring = 0, cnt = 0;
        for (const [dx, dy] of [[3,0],[-3,0],[0,3],[0,-3],[2,2],[-2,-2],[2,-2],[-2,2]]) {
          const ni = (y+dy) * size + (x+dx);
          if (ni >= 0 && ni < size*size) { ring += height[ni]; cnt++; }
        }
        if (cnt && height[i] < ring / cnt - 0.004) candidates.push([x, y]);
      }
    }
  }
  candidates.sort(() => rand() - 0.5);
  const used = new Set();
  for (const [sx, sy] of candidates.slice(0, 30)) {
    if (used.has(sx + ',' + sy)) continue;
    const path = [];
    let x = sx, y = sy, steps = 0;
    while (steps++ < 240) {
      path.push([x, y]);
      used.add(x + ',' + y);
      const i = y * size + x;
      if (height[i] < seaLevel) break;
      // steepest descent neighbor
      let best = null, bh = height[i];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 1 || ny < 1 || nx >= size - 1 || ny >= size - 1) continue;
        const nh = height[ny * size + nx];
        if (nh < bh - 0.0001) { bh = nh; best = [nx, ny]; }
      }
      if (!best) break;
      [x, y] = best;
    }
    if (path.length > 9) w.rivers.push(path);
  }
}

// settlements: coast-adjacent land or river-adjacent flat grass/forest
function placeSettlements(w, rand) {
  const { height, biome, size, seaLevel, rivers } = w;
  const nearRiver = new Uint8Array(size * size);
  for (const r of rivers) for (const [x, y] of r) {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < size && ny < size) nearRiver[ny * size + nx] = 1;
    }
  }
  const spots = [];
  for (let y = 6; y < size - 6; y += 2) {
    for (let x = 6; x < size - 6; x += 2) {
      const i = y * size + x;
      const b = biome[i];
      if (![BIOME.GRASS, BIOME.FOREST, BIOME.SAVANNA, BIOME.BEACH].includes(b)) continue;
      if (height[i] < seaLevel + 0.015 || height[i] > 0.55) continue;
      // near coast?
      let coast = false;
      for (let dy = -5; dy <= 5 && !coast; dy++) for (let dx = -5; dx <= 5 && !coast; dx++) {
        const ni = (y + dy) * size + (x + dx);
        if (ni >= 0 && ni < size * size && biome[ni] === BIOME.OCEAN) coast = true;
      }
      const score = (coast ? 2 : 0) + (nearRiver[i] ? 2.5 : 0) + rand();
      if (score > 1.4) spots.push({ x, y, score, coast, river: !!nearRiver[i] });
    }
  }
  spots.sort((a, b) => b.score - a.score);
  const chosen = [];
  for (const s of spots) {
    if (chosen.length >= 9) break;
    if (chosen.some(c => Math.hypot(c.x - s.x, c.y - s.y) < 26)) continue;
    chosen.push({ ...s, name: w.namer.place(), city: s.score > 3.4 });
  }
  w.settlements = chosen;
  // regions: 3-5 named areas at spread lowland positions
  const regs = [];
  let guard = 0;
  while (regs.length < 4 && guard++ < 60) {
    const x = Math.floor(20 + rand() * (size - 40)), y = Math.floor(20 + rand() * (size - 40));
    if (biome[y * size + x] === BIOME.OCEAN) continue;
    if (regs.some(r => Math.hypot(r.x - x, r.y - y) < 55)) continue;
    regs.push({ x, y, name: w.namer.region() });
  }
  w.regions = regs;
}

// ---------- parchment rendering ----------
const BIOME_STYLE = {
  [BIOME.OCEAN]: { fill: [163, 176, 150], deep: true },
  [BIOME.LAKE]: { fill: [175, 188, 158] },
  [BIOME.BEACH]: { fill: [224, 208, 162] },
  [BIOME.GRASS]: { fill: [200, 192, 140] },
  [BIOME.FOREST]: { fill: [158, 168, 112] },
  [BIOME.DENSE_FOREST]: { fill: [128, 148, 92] },
  [BIOME.DESERT]: { fill: [228, 200, 148] },
  [BIOME.SAVANNA]: { fill: [212, 188, 130] },
  [BIOME.ROCK]: { fill: [172, 158, 138] },
  [BIOME.SNOW]: { fill: [232, 230, 220] },
  [BIOME.TUNDRA]: { fill: [196, 198, 178] },
  [BIOME.MARSH]: { fill: [148, 168, 132] },
};

function renderAtlas(w) {
  const R = document.createElement('canvas');
  R.width = R.height = 1024;
  const c = R.getContext('2d');
  const S = w.size, cell = 1024 / S;

  // parchment base
  const grad = c.createRadialGradient(512, 512, 200, 512, 512, 760);
  grad.addColorStop(0, '#efe3c2');
  grad.addColorStop(0.75, '#e6d5ae');
  grad.addColorStop(1, '#d4bc8a');
  c.fillStyle = grad;
  c.fillRect(0, 0, 1024, 1024);

  // biome cells with slight jitter for hand-painted feel
  const img = c.getImageData(0, 0, 1024, 1024);
  const d = img.data;
  const rand = mulberry32(w.seed + 5);
  const noiseA = fbm(256, w.seed + 9, 3, 4); // parchment texture
  for (let py = 0; py < 1024; py++) {
    for (let px = 0; px < 1024; px++) {
      const gx = Math.min(S - 1, Math.floor(px / cell)), gy = Math.min(S - 1, Math.floor(py / cell));
      const gi = gy * S + gx;
      const b = w.biome[gi];
      const st = BIOME_STYLE[b];
      const di = (py * 1024 + px) * 4;
      const grain = (noiseA[Math.floor(py / 4) * 256 + Math.floor(px / 4)] - 0.5) * 26;
      if (b === BIOME.OCEAN || b === BIOME.LAKE) {
        // parchment water with depth shading
        const depth = Math.max(0, w.seaLevel - w.height[gi]) * 3;
        d[di] = 202 - depth * 40 + grain * 0.5;
        d[di+1] = 208 - depth * 34 + grain * 0.5;
        d[di+2] = 186 - depth * 18 + grain * 0.4;
      } else {
        // relief shading: slope from height differences
        const hx = gx > 0 ? w.height[gi - 1] : w.height[gi];
        const hy = gy > 0 ? w.height[gi - S] : w.height[gi];
        const slope = (w.height[gi] - hx) * 260 + (w.height[gi] - hy) * 260;
        const shade = Math.max(-30, Math.min(30, slope)) + grain;
        d[di] = st.fill[0] + shade;
        d[di+1] = st.fill[1] + shade;
        d[di+2] = st.fill[2] + shade * 0.8;
      }
      d[di+3] = 255;
    }
  }
  c.putImageData(img, 0, 0);

  // forest texture marks
  c.strokeStyle = 'rgba(72,88,52,0.5)';
  c.lineWidth = 1;
  for (let y = 2; y < S - 2; y += 3) {
    for (let x = 2; x < S - 2; x += 3) {
      const b = w.biome[y * S + x];
      if (b !== BIOME.FOREST && b !== BIOME.DENSE_FOREST) continue;
      const px = x * cell + (rand() - 0.5) * 4, py = y * cell + (rand() - 0.5) * 4;
      c.beginPath();
      c.moveTo(px, py);
      c.lineTo(px + 2.2, py - 4.5);
      c.lineTo(px + 4.4, py);
      c.stroke();
    }
  }

  // mountain marks on rock/snow
  c.strokeStyle = 'rgba(96,78,60,0.55)';
  for (let y = 2; y < S - 2; y += 4) {
    for (let x = 2; x < S - 2; x += 4) {
      const b = w.biome[y * S + x];
      if (b !== BIOME.ROCK && b !== BIOME.SNOW) continue;
      const px = x * cell, py = y * cell;
      c.beginPath();
      c.moveTo(px - 3, py + 3);
      c.lineTo(px, py - 4);
      c.lineTo(px + 3, py + 3);
      c.moveTo(px - 1.5, py - 1);
      c.lineTo(px + 0.5, py + 1.5);
      c.stroke();
    }
  }

  // coastline ink
  c.strokeStyle = 'rgba(74,58,38,0.85)';
  c.lineWidth = 1.4;
  c.beginPath();
  for (let y = 1; y < S - 1; y++) {
    for (let x = 1; x < S - 1; x++) {
      const i = y * S + x;
      const land = w.height[i] >= w.seaLevel;
      if (!land) continue;
      if (w.height[i+1] < w.seaLevel || w.height[i-1] < w.seaLevel || w.height[i+S] < w.seaLevel || w.height[i-S] < w.seaLevel) {
        c.rect(x * cell - 0.7, y * cell - 0.7, 1.6, 1.6);
      }
    }
  }
  c.fillStyle = 'rgba(74,58,38,0.7)';
  c.fill();

  // rivers: tapered blue-brown strokes
  for (const river of w.rivers) {
    if (river.length < 8) continue;
    c.strokeStyle = 'rgba(70,102,120,0.8)';
    for (let k = 0; k < river.length - 1; k++) {
      const t = k / river.length;
      c.lineWidth = 0.7 + t * 2.4;
      c.beginPath();
      c.moveTo(river[k][0] * cell, river[k][1] * cell);
      c.lineTo(river[k+1][0] * cell, river[k+1][1] * cell);
      c.stroke();
    }
  }

  // wave hatching near coasts (sparse)
  c.strokeStyle = 'rgba(90,110,120,0.28)';
  c.lineWidth = 0.8;
  for (let n = 0; n < 240; n++) {
    const x = Math.floor(rand() * S), y = Math.floor(rand() * S);
    if (w.biome[y * S + x] !== BIOME.OCEAN) continue;
    let nearLand = false;
    for (let dy = -8; dy <= 8 && !nearLand; dy += 4) for (let dx = -8; dx <= 8 && !nearLand; dx += 4) {
      const ni = (y + dy) * S + (x + dx);
      if (ni >= 0 && ni < S * S && w.height[ni] >= w.seaLevel) nearLand = true;
    }
    if (!nearLand) continue;
    const px = x * cell, py = y * cell;
    c.beginPath();
    c.moveTo(px - 4, py);
    c.quadraticCurveTo(px, py - 2.5, px + 4, py);
    c.stroke();
  }

  // settlement markers always drawn
  for (const s of w.settlements) {
    const px = s.x * cell, py = s.y * cell;
    c.fillStyle = '#3a2a18';
    c.beginPath();
    if (s.city) {
      c.rect(px - 3.4, py - 3.4, 6.8, 6.8);
    } else {
      c.arc(px, py, 3.1, 0, Math.PI * 2);
    }
    c.fill();
  }
  if (state.labels) {
    for (const s of w.settlements) {
      const px = s.x * cell, py = s.y * cell;
      c.font = `${s.city ? '600 17px' : '400 14px'} 'IM Fell English', serif`;
      c.fillStyle = 'rgba(42,28,14,0.92)';
      c.textAlign = 'center';
      c.fillText(s.name, px, py - 8);
    }
    // region names
    c.font = "italic 400 21px 'IM Fell English', serif";
    c.fillStyle = 'rgba(90,64,34,0.65)';
    for (const r of w.regions) {
      c.fillText(r.name, r.x * cell, r.y * cell);
    }
    // ocean label — placed in the largest deep-water region, not fixed
    {
      let bestX = 512 / cell, bestY = 120 / cell, bestDepth = -1;
      for (let gy = 10; gy < S - 10; gy += 6) {
        for (let gx = 10; gx < S - 10; gx += 6) {
          const gi2 = gy * S + gx;
          if (w.height[gi2] >= w.seaLevel) continue;
          // depth + distance from land score
          const depth = w.seaLevel - w.height[gi2];
          if (depth > bestDepth) { bestDepth = depth; bestX = gx; bestY = gy; }
        }
      }
      c.font = "italic 400 24px 'IM Fell English', serif";
      c.fillStyle = 'rgba(60,90,110,0.55)';
      c.fillText('The Hollow Sea', bestX * cell, bestY * cell);
    }
  }

  // compass rose
  c.save();
  c.translate(940, 92);
  c.strokeStyle = 'rgba(60,44,24,0.8)';
  c.fillStyle = 'rgba(60,44,24,0.8)';
  c.lineWidth = 1.2;
  c.beginPath(); c.arc(0, 0, 26, 0, Math.PI * 2); c.stroke();
  c.beginPath();
  c.moveTo(0, -24); c.lineTo(4.5, 0); c.lineTo(0, 24); c.lineTo(-4.5, 0); c.closePath(); c.fill();
  c.beginPath();
  c.moveTo(-24, 0); c.lineTo(0, 4.5); c.lineTo(24, 0); c.lineTo(0, -4.5); c.closePath();
  c.globalAlpha = 0.45; c.fill(); c.globalAlpha = 1;
  c.font = "13px 'IM Fell English', serif";
  c.textAlign = 'center';
  c.fillText('N', 0, -32);
  c.restore();

  // ornamental border
  c.strokeStyle = 'rgba(60,44,24,0.75)';
  c.lineWidth = 3;
  c.strokeRect(14, 14, 996, 996);
  c.lineWidth = 1;
  c.strokeRect(22, 22, 980, 980);

  // vignette burn
  const burn = c.createRadialGradient(512, 512, 380, 512, 512, 740);
  burn.addColorStop(0, 'rgba(80,50,20,0)');
  burn.addColorStop(1, 'rgba(80,50,20,0.28)');
  c.fillStyle = burn;
  c.fillRect(0, 0, 1024, 1024);

  return R;
}

// ---------- interaction / compositing ----------
function fitCanvas() {
  canvas.width = innerWidth * devicePixelRatio;
  canvas.height = innerHeight * devicePixelRatio;
  canvas.style.width = innerWidth + 'px';
  canvas.style.height = innerHeight + 'px';
}
fitCanvas();
addEventListener('resize', () => { fitCanvas(); composite(); });

function composite() {
  if (!state.render) return;
  const cw = canvas.width, ch = canvas.height;
  ctx.fillStyle = '#2a2118';
  ctx.fillRect(0, 0, cw, ch);
  const scale = Math.min(cw, ch) / 1024 * state.cam.zoom;
  const ox = cw / 2 - 512 * scale + state.cam.x * devicePixelRatio;
  const oy = ch / 2 - 512 * scale + state.cam.y * devicePixelRatio;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(state.render, ox, oy, 1024 * scale, 1024 * scale);
}

let dragging = false, px0 = 0, py0 = 0;
canvas.addEventListener('pointerdown', e => { dragging = true; px0 = e.clientX; py0 = e.clientY; });
addEventListener('pointerup', () => dragging = false);
addEventListener('pointermove', e => {
  if (dragging) {
    state.cam.x += e.movementX;
    state.cam.y += e.movementY;
    composite();
  }
  // hover info
  if (!state.world) return;
  const cw = canvas.width, ch = canvas.height;
  const scale = Math.min(cw, ch) / 1024 * state.cam.zoom;
  const ox = cw / 2 - 512 * scale + state.cam.x * devicePixelRatio;
  const oy = ch / 2 - 512 * scale + state.cam.y * devicePixelRatio;
  const mx = (e.clientX * devicePixelRatio - ox) / scale / 1024 * SIZE;
  const my = (e.clientY * devicePixelRatio - oy) / scale / 1024 * SIZE;
  const info = document.getElementById('info');
  if (mx < 0 || my < 0 || mx >= SIZE || my >= SIZE) { info.hidden = true; return; }
  const gi = Math.floor(my) * SIZE + Math.floor(mx);
  const names = ['open ocean', 'lake shallows', 'beach', 'grassland', 'forest', 'deep forest', 'desert', 'savanna', 'high rock', 'snowcap', 'tundra', 'marsh'];
  const near = state.world.settlements.find(s => Math.hypot(s.x - mx, s.y - my) < 6);
  info.hidden = false;
  info.style.left = (e.clientX + 18) + 'px';
  info.style.top = (e.clientY + 12) + 'px';
  info.innerHTML = (near ? `<b>${near.name}</b><small>${near.city ? 'city' : 'settlement'} · ` : '<small>') + names[state.world.biome[gi]] + '</small>';
});
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  state.cam.zoom = Math.max(0.6, Math.min(4, state.cam.zoom * (e.deltaY > 0 ? 0.9 : 1.1)));
  composite();
}, { passive: false });

// ---------- controls ----------
function regenerate() {
  state.world = generateWorld(state.seed, state.seaLevel, state.rainfall);
  state.render = renderAtlas(state.world);
  composite();
}
document.getElementById('regen').addEventListener('click', () => {
  state.seed = Math.floor(Math.random() * 100000);
  regenerate();
});
document.getElementById('sealevel').addEventListener('input', e => {
  state.seaLevel = e.target.value / 100;
  clearTimeout(state._sl);
  state._sl = setTimeout(regenerate, 350);
});
document.getElementById('rainfall').addEventListener('input', e => {
  state.rainfall = e.target.value / 100;
  clearTimeout(state._rl);
  state._rl = setTimeout(regenerate, 350);
});
document.getElementById('labels').addEventListener('change', e => {
  state.labels = e.target.checked;
  if (state.world) { state.render = renderAtlas(state.world); composite(); }
});
document.getElementById('export').addEventListener('click', () => {
  const a = document.createElement('a');
  a.download = `atlas-seed-${state.seed}.png`;
  a.href = state.render.toDataURL('image/png');
  a.click();
});

regenerate();

// ---------- debug API ----------
window.__cartographer = {
  getStats: () => state.world ? {
    seed: state.seed,
    rivers: state.world.rivers.length,
    settlements: state.world.settlements.length,
    regions: state.world.regions.length,
    riverLengths: state.world.rivers.map(r => r.length),
    biomeCounts: state.world.biome.reduce((acc, b) => { acc[b] = (acc[b] || 0) + 1; return acc; }, {}),
    rendered: !!state.render,
  } : null,
  regenerate: (seed) => { if (seed) state.seed = seed; regenerate(); },
  world: () => state.world,
};
