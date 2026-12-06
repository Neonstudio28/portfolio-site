// Procedurally authored sample bitmaps for the overlapping WFC model.
// Each sample is a small palette-indexed bitmap with strong local structure:
// coastlines, maze corridors, circuit traces — structures the collapse can
// reassemble into large convincing output.

import { mulberry32, fbm } from '../../alluvial/src/erosion.js';

export const palettes = {
  coast: [
    [16, 42, 86],    // 0 deep water
    [38, 92, 150],   // 1 shallow water
    [214, 190, 132], // 2 sand
    [72, 132, 62],   // 3 grass
    [34, 92, 44],    // 4 forest
    [128, 120, 112], // 5 rock
  ],
  maze: [
    [10, 10, 16],    // 0 wall dark
    [34, 30, 48],    // 1 wall lit
    [190, 176, 150], // 2 floor
    [232, 210, 160], // 3 corridor highlight
    [120, 60, 40],   // 4 accent/red door
    [40, 100, 90],   // 5 accent/teal door
  ],
  circuit: [
    [8, 18, 14],     // 0 board
    [18, 34, 24],    // 1 board alt
    [200, 160, 60],  // 2 copper trace
    [120, 70, 30],   // 3 dark trace
    [220, 220, 210], // 4 silkscreen/solder
    [60, 180, 120],  // 5 component green
  ],
  garden: [
    [30, 60, 34],    // 0 soil-dark grass
    [52, 96, 46],    // 1 grass
    [110, 86, 52],   // 2 dirt path
    [196, 178, 140], // 3 stone path
    [220, 90, 110],  // 4 flower red/pink
    [240, 200, 80],  // 5 flower yellow
  ],
};

export function coastSample(size = 26, seed = 11) {
  const rand = mulberry32(seed);
  const noise = fbm(size, seed, 4, 2.5);
  const detail = fbm(size, seed + 5, 3, 6);
  const out = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const h = noise[i] * 0.82 + detail[i] * 0.18;
      const nx = x / size - 0.5, ny = y / size - 0.5;
      const dd = Math.sqrt(nx * nx + ny * ny);
      const v = h - dd * 0.35 + 0.12;
      if (v < 0.32) out[i] = 0;
      else if (v < 0.4) out[i] = 1;
      else if (v < 0.46) out[i] = 2;
      else if (v < 0.58) out[i] = 3;
      else if (v < 0.68) out[i] = 4;
      else out[i] = 5;
    }
  }
  // sprinkle beach irregularity deterministically
  for (let i = 0; i < 20; i++) {
    const x = Math.floor(rand() * size), y = Math.floor(rand() * size);
    if (out[y * size + x] === 3 && rand() < 0.5) out[y * size + x] = 2;
  }
  return { data: out, width: size, height: size, palette: palettes.coast };
}

export function mazeSample(size = 24, seed = 23) {
  const rand = mulberry32(seed);
  const out = new Uint8Array(size * size).fill(0);
  // carve a perfect maze with recursive backtracker on odd cells
  const cellsX = Math.floor((size - 1) / 2), cellsY = Math.floor((size - 1) / 2);
  const visited = new Set();
  const stack = [[0, 0]];
  visited.add('0,0');
  const carve = (cx, cy) => { out[(cy * 2 + 1) * size + (cx * 2 + 1)] = 2; };
  carve(0, 0);
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => {
      const nx = cx + dx, ny = cy + dy;
      return nx >= 0 && ny >= 0 && nx < cellsX && ny < cellsY && !visited.has(nx + ',' + ny);
    });
    if (!dirs.length) { stack.pop(); continue; }
    const [dx, dy] = dirs[Math.floor(rand() * dirs.length)];
    const nx = cx + dx, ny = cy + dy;
    visited.add(nx + ',' + ny);
    out[(cy * 2 + 1 + dy) * size + (cx * 2 + 1 + dx)] = 2;
    carve(nx, ny);
    stack.push([nx, ny]);
  }
  // light walls facing floors, add door accents
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      if (out[i] !== 0) continue;
      const nearFloor = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
        const nx = x + dx, ny = y + dy;
        return nx >= 0 && ny >= 0 && nx < size && ny < size && out[ny * size + nx] === 2;
      });
      if (nearFloor && rand() < 0.7) out[i] = 1;
    }
  }
  for (let i = 0; i < 4; i++) {
    const x = 1 + Math.floor(rand() * (size - 2)), y = 1 + Math.floor(rand() * (size - 2));
    if (out[y * size + x] === 2) out[y * size + x] = rand() < 0.5 ? 4 : 5;
  }
  // occasional corridor highlights
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      if (out[y * size + x] === 2 && rand() < 0.06) out[y * size + x] = 3;
    }
  }
  return { data: out, width: size, height: size, palette: palettes.maze };
}

export function circuitSample(size = 24, seed = 31) {
  const rand = mulberry32(seed);
  const out = new Uint8Array(size * size);
  for (let i = 0; i < out.length; i++) out[i] = rand() < 0.5 ? 0 : 1;
  // traces: random walkers traveling horizontally/vertically
  for (let t = 0; t < 9; t++) {
    let x = Math.floor(rand() * size), y = Math.floor(rand() * size);
    let dir = rand() < 0.5 ? [1, 0] : [0, 1];
    const color = rand() < 0.7 ? 2 : 3;
    const len = 6 + Math.floor(rand() * 14);
    for (let s = 0; s < len; s++) {
      if (x < 0 || y < 0 || x >= size || y >= size) break;
      out[y * size + x] = color;
      if (rand() < 0.25) dir = dir[0] ? [0, rand() < 0.5 ? 1 : -1] : [rand() < 0.5 ? 1 : -1, 0];
      x += dir[0]; y += dir[1];
    }
    // pad at the end
    if (x >= 0 && y >= 0 && x < size && y < size) out[y * size + x] = 4;
  }
  // components: 2x2 green blocks
  for (let c = 0; c < 5; c++) {
    const x = Math.floor(rand() * (size - 2)), y = Math.floor(rand() * (size - 2));
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) out[(y + dy) * size + x + dx] = 5;
  }
  return { data: out, width: size, height: size, palette: palettes.circuit };
}

export function gardenSample(size = 24, seed = 47) {
  const rand = mulberry32(seed);
  const noise = fbm(size, seed + 3, 3, 3);
  const out = new Uint8Array(size * size);
  for (let i = 0; i < out.length; i++) out[i] = noise[i] < 0.45 ? 0 : 1;
  // winding paths: horizontal and vertical stone/dirt bands with jitter
  const py = Math.floor(size / 2);
  for (let x = 0; x < size; x++) {
    const wobble = Math.round(Math.sin(x * 0.5) * 2);
    const y = Math.max(1, Math.min(size - 2, py + wobble));
    out[y * size + x] = 2;
    if (rand() < 0.3) out[y * size + x] = 3;
  }
  const px = Math.floor(size / 2);
  for (let y = 0; y < size; y++) {
    const wobble = Math.round(Math.sin(y * 0.45) * 2);
    const x = Math.max(1, Math.min(size - 2, px + wobble));
    out[y * size + x] = out[y * size + x] === 3 ? 3 : 2;
  }
  // flower beds: clusters away from paths
  for (let c = 0; c < 7; c++) {
    const x = Math.floor(rand() * size), y = Math.floor(rand() * size);
    const color = rand() < 0.5 ? 4 : 5;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        if (rand() < 0.55 && out[ny * size + nx] <= 1) out[ny * size + nx] = color;
      }
    }
  }
  return { data: out, width: size, height: size, palette: palettes.garden };
}

export const sampleFactories = {
  coast: coastSample,
  maze: mazeSample,
  circuit: circuitSample,
  garden: gardenSample,
};
