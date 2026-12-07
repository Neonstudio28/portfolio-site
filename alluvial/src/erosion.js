// Hydraulic droplet erosion on a heightfield, implemented on flat typed arrays.
// Droplet model after Hans Theobald Beyer's implementation of classical
// particle-based hydraulic erosion: each droplet carries water, sediment and
// velocity, descends the bilinear gradient, erodes or deposits depending on
// capacity, and evaporates over its lifetime.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function valueNoise2D(size, seed, frequency) {
  const rand = mulberry32(seed);
  const grid = Math.max(2, Math.round(frequency));
  const values = new Float32Array((grid + 1) * (grid + 1));
  for (let i = 0; i < values.length; i++) values[i] = rand();
  const out = new Float32Array(size * size);
  const smooth = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = (x / size) * grid;
      const gy = (y / size) * grid;
      const x0 = Math.floor(gx), y0 = Math.floor(gy);
      const tx = smooth(gx - x0), ty = smooth(gy - y0);
      const i00 = y0 * (grid + 1) + x0;
      const v00 = values[i00], v10 = values[i00 + 1];
      const v01 = values[i00 + grid + 1], v11 = values[i00 + grid + 2];
      const top = v00 + (v10 - v00) * tx;
      const bot = v01 + (v11 - v01) * tx;
      out[y * size + x] = top + (bot - top) * ty;
    }
  }
  return out;
}

export function fbm(size, seed, octaves = 5, baseFrequency = 3, gain = 0.5, lacunarity = 2) {
  const out = new Float32Array(size * size);
  let amp = 1, freq = baseFrequency, norm = 0;
  for (let o = 0; o < octaves; o++) {
    const layer = valueNoise2D(size, seed + o * 101, freq);
    for (let i = 0; i < out.length; i++) out[i] += layer[i] * amp;
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  for (let i = 0; i < out.length; i++) out[i] /= norm;
  return out;
}

export function ridged(size, seed, octaves = 5, baseFrequency = 3) {
  const out = new Float32Array(size * size);
  let amp = 0.55, freq = baseFrequency, norm = 0;
  for (let o = 0; o < octaves; o++) {
    const layer = valueNoise2D(size, seed + o * 733, freq);
    for (let i = 0; i < out.length; i++) {
      const r = 1 - Math.abs(2 * layer[i] - 1);
      out[i] += r * r * amp;
    }
    norm += amp;
    amp *= 0.5;
    freq *= 2.1;
  }
  for (let i = 0; i < out.length; i++) out[i] /= norm;
  return out;
}

export class Terrain {
  constructor(size = 192) {
    this.size = size;
    this.height = new Float32Array(size * size);
    this.water = new Float32Array(size * size);
    this.sediment = new Float32Array(size * size);
    this.flow = new Float32Array(size * size);
    this.dirtyMinX = 0; this.dirtyMinY = 0;
    this.dirtyMaxX = size - 1; this.dirtyMaxY = size - 1;
    this.totalDroplets = 0;
    this.erodedMass = 0;
  }

  idx(x, y) { return y * this.size + x; }

  loadPreset(name, seed = 7) {
    const s = this.size;
    const base = name === 'mesas' ? fbm(s, seed, 4, 2) : ridged(s, seed, 4, 2);
    const soft = fbm(s, seed + 42, 3, 5);
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const i = y * s + x;
        const nx = x / s - 0.5, ny = y / s - 0.5;
        const edge = Math.max(0, 1 - Math.pow(Math.max(Math.abs(nx), Math.abs(ny)) * 2, 3));
        let h = base[i];
        if (name === 'mesas') {
          h = Math.pow(h, 0.55);
          h = Math.floor(h * 5) / 5 + (h % 0.2) * 0.8;
        } else if (name === 'delta') {
          h = soft[i] * 0.35 + (1 - ny + 0.5) * 0.12;
        } else if (name === 'crater') {
          const d = Math.sqrt(nx * nx + ny * ny);
          h = soft[i] * 0.3 + Math.exp(-Math.pow((d - 0.26) * 9, 2)) * 0.55 - Math.exp(-Math.pow(d * 7, 2)) * 0.35;
        }
        this.height[i] = h * edge * 0.9 + 0.02;
      }
    }
    this.water.fill(0);
    this.sediment.fill(0);
    this.flow.fill(0);
    this.totalDroplets = 0;
    this.erodedMass = 0;
    this.markAllDirty();
  }

  markAllDirty() {
    this.dirtyMinX = 0; this.dirtyMinY = 0;
    this.dirtyMaxX = this.size - 1; this.dirtyMaxY = this.size - 1;
  }

  markDirty(x, y, radius) {
    this.dirtyMinX = Math.max(0, Math.min(this.dirtyMinX, Math.floor(x - radius)));
    this.dirtyMinY = Math.max(0, Math.min(this.dirtyMinY, Math.floor(y - radius)));
    this.dirtyMaxX = Math.min(this.size - 1, Math.max(this.dirtyMaxX, Math.ceil(x + radius)));
    this.dirtyMaxY = Math.min(this.size - 1, Math.max(this.dirtyMaxY, Math.ceil(y + radius)));
  }

  resetDirty() {
    this.dirtyMinX = this.size; this.dirtyMinY = this.size;
    this.dirtyMaxX = -1; this.dirtyMaxY = -1;
  }

  heightAt(x, y) {
    const s = this.size;
    x = Math.max(0, Math.min(s - 1.001, x));
    y = Math.max(0, Math.min(s - 1.001, y));
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const tx = x - x0, ty = y - y0;
    const i = y0 * s + x0;
    const h00 = this.height[i], h10 = this.height[i + 1];
    const h01 = this.height[i + s], h11 = this.height[i + s + 1];
    return (h00 * (1 - tx) + h10 * tx) * (1 - ty) + (h01 * (1 - tx) + h11 * tx) * ty;
  }

  gradientAt(x, y, out) {
    const s = this.size;
    const x0 = Math.max(0, Math.min(s - 2, Math.floor(x)));
    const y0 = Math.max(0, Math.min(s - 2, Math.floor(y)));
    const tx = x - x0, ty = y - y0;
    const i = y0 * s + x0;
    const h = this.height;
    const gx0 = h[i + 1] - h[i];
    const gx1 = h[i + s + 1] - h[i + s];
    const gy0 = h[i + s] - h[i];
    const gy1 = h[i + s + 1] - h[i + 1];
    out.x = gx0 * (1 - ty) + gx1 * ty;
    out.y = gy0 * (1 - tx) + gy1 * tx;
    return out;
  }

  // Erode with a circular brush. Weight falls off smoothly with distance so
  // no single-cell pits can form; fx/fy bias weights by the droplet's
  // fractional position (bilinear distribution).
  erodeCell(cx, cy, amount, radius = 3, fx = 0.5, fy = 0.5) {
    const s = this.size;
    let weightSum = 0;
    const weights = [];
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const x = cx + dx, y = cy + dy;
        if (x < 1 || y < 1 || x >= s - 1 || y >= s - 1) continue;
        const dist = Math.sqrt((dx + (0.5 - fx)) ** 2 + (dy + (0.5 - fy)) ** 2) / radius;
        if (dist >= 1) continue;
        const w = 1 - dist * dist;
        weights.push([x, y, w]);
        weightSum += w;
      }
    }
    if (weightSum <= 0) return;
    for (const [x, y, w] of weights) {
      const i = y * s + x;
      const share = amount * (w / weightSum);
      const take = Math.min(Math.max(0, this.height[i] - 0.005), share);
      this.height[i] -= take;
      this.erodedMass += take;
    }
  }


  depositCell(cx, cy, amount, radius = 2) {
    const s = this.size;
    let weightSum = 0;
    const weights = [];
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const x = cx + dx, y = cy + dy;
        if (x < 1 || y < 1 || x >= s - 1 || y >= s - 1) continue;
        const d = Math.sqrt(dx * dx + dy * dy) / (radius + 0.5);
        if (d >= 1) continue;
        const w = 1 - d * d;
        weights.push([x, y, w]);
        weightSum += w;
      }
    }
    if (weightSum <= 0) return;
    for (const [x, y, w] of weights) {
      this.height[y * s + x] += amount * (w / weightSum);
    }
  }


  simulateDroplets(count, options = {}) {
    const s = this.size;
    const rand = options.rand || Math.random;
    const inertia = options.inertia ?? 0.06;
    const capacityFactor = options.capacity ?? 5.5;
    const minSlope = options.minSlope ?? 0.015;
    const erodeSpeed = options.erodeSpeed ?? 0.32;
    const depositSpeed = options.depositSpeed ?? 0.32;
    const evaporateSpeed = options.evaporate ?? 0.012;
    const gravity = options.gravity ?? 5.5;
    const maxLifetime = options.lifetime ?? 42;
    const brush = options.brush || null;
    const grad = { x: 0, y: 0 };

    for (let n = 0; n < count; n++) {
      let x, y;
      if (brush) {
        const angle = rand() * Math.PI * 2;
        const r = Math.sqrt(rand()) * brush.radius;
        x = brush.x + Math.cos(angle) * r;
        y = brush.y + Math.sin(angle) * r;
      } else {
        x = 2 + rand() * (s - 4);
        y = 2 + rand() * (s - 4);
        if (!options.brush && rand() > this.heightAt(x, y) * 1.5) { n -= 1; continue; }
      }
      let dirX = 0, dirY = 0;
      let speed = 0.6;
      let water = 1;
      let sediment = 0;

      for (let life = 0; life < maxLifetime; life++) {
        const cx = Math.floor(x), cy = Math.floor(y);
        if (cx < 1 || cy < 1 || cx >= s - 2 || cy >= s - 2) break;
        this.gradientAt(x, y, grad);
        dirX = dirX * inertia - grad.x * (1 - inertia);
        dirY = dirY * inertia - grad.y * (1 - inertia);
        const len = Math.sqrt(dirX * dirX + dirY * dirY);
        if (len < 1e-6) {
          const angle = rand() * Math.PI * 2;
          dirX = Math.cos(angle); dirY = Math.sin(angle);
        } else {
          dirX /= len; dirY /= len;
        }
        const prevH = this.heightAt(x, y);
        x += dirX; y += dirY;
        if (x < 1 || y < 1 || x >= s - 2 || y >= s - 2) {
          // leaving the map: deposit carried sediment at the edge
          if (sediment > 0) this.depositCell(cx, cy, sediment * 0.4, 2);
          break;
        }
        const newH = this.heightAt(x, y);
        const deltaH = newH - prevH;
        const capacity = Math.max(-deltaH, minSlope) * speed * water * capacityFactor;

        const fi = cy * s + cx;
        this.flow[fi] = Math.min(1, this.flow[fi] + 0.008 * water);

        if (sediment > capacity || deltaH > 0) {
          // deposit when uphill or over capacity
          const amount = deltaH > 0 ? Math.min(deltaH, sediment) : (sediment - capacity) * depositSpeed;
          sediment -= amount;
          this.depositCell(cx, cy, amount, 2);
          this.sediment[fi] = Math.min(1, this.sediment[fi] + amount * 2);
        } else {
          const amount = Math.min((capacity - sediment) * erodeSpeed, 0.02);
          sediment += amount;
          this.erodeCell(cx, cy, amount, 3, x - cx, y - cy);
          this.sediment[fi] = Math.max(0, this.sediment[fi] - amount);
        }

        speed = Math.sqrt(Math.max(0.0001, speed * speed + (-deltaH) * gravity));
        water *= (1 - evaporateSpeed);
        this.water[fi] = Math.min(1, this.water[fi] + 0.02);
      }
      this.totalDroplets += 1;
    }

    // slow decay of visualization channels
    if (options.decay !== false) {
      for (let i = 0; i < this.water.length; i++) {
        this.water[i] *= 0.93;
        this.sediment[i] *= 0.95;
        this.flow[i] *= 0.965;
      }
    }
  }

  sculpt(cx, cy, radius, delta) {
    const s = this.size;
    const r = Math.ceil(radius);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const x = Math.floor(cx) + dx, y = Math.floor(cy) + dy;
        if (x < 1 || y < 1 || x >= s - 1 || y >= s - 1) continue;
        const d = Math.sqrt(dx * dx + dy * dy) / radius;
        if (d > 1) continue;
        // plateau-shaped falloff: broad flat center rises uniformly so
        // repeated application builds a mound, not a self-sharpening needle
        const falloff = d < 0.45 ? 1 : Math.max(0, Math.cos((d - 0.45) / 0.55 * Math.PI * 0.5));
        const i = y * s + x;
        this.height[i] = Math.max(0, Math.min(1.6, this.height[i] + delta * falloff));
      }
    }
    this.markDirty(cx, cy, radius + 1);
  }
}
