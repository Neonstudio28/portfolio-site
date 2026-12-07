// Physarum polycephalum agent simulation.
// Agents deposit pheromone onto a trail grid, sense ahead with three
// sensors, and steer toward the strongest gradient. The trail diffuses
// and decays each tick — the classic emergent-network model that
// replicated the Tokyo rail system (Tero et al., 2010).

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Physarum {
  constructor(w, h, opts = {}) {
    this.w = w; this.h = h;
    this.trail = new Float32Array(w * h);
    this.diffused = new Float32Array(w * h);
    this.food = new Float32Array(w * h);   // food amount per cell
    this.attract = new Float32Array(w * h); // static long-range attractant halo
    this.foodSources = [];                  // {x,y} placement centers
    this.hazard = new Float32Array(w * h); // salt — repellent
    this.params = {
      sensorAngle: 0.45,      // radians between sensors
      sensorDist: 9,          // px ahead
      turnAngle: 0.45,        // max turn per tick
      stepSize: 1.0,          // px per tick
      deposit: 2.6,
      decay: 0.965,
      diffusion: 0.65,        // blend toward blurred
      agents: 30000,
      foodPull: 2.2,          // how strongly food overrides trail sensing
      seed: 1,
    };
    Object.assign(this.params, opts);
    this.agentsX = null; this.agentsY = null; this.agentsH = null;
    this.spawn(this.params.agents, this.params.seed);
    this.steps = 0;
  }

  spawn(count, seed) {
    const rand = mulberry32(seed * 7919 + 13);
    const n = this.n = count;
    this.agentsX = new Float32Array(n);
    this.agentsY = new Float32Array(n);
    this.agentsH = new Float32Array(n);
    // ring spawn — classic physarum inoculation
    const cx = this.w / 2, cy = this.h / 2;
    const r0 = Math.min(this.w, this.h) * 0.06;
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2;
      const rr = r0 * (0.4 + rand() * 0.6);
      this.agentsX[i] = cx + Math.cos(a) * rr;
      this.agentsY[i] = cy + Math.sin(a) * rr;
      this.agentsH[i] = a; // facing outward-ish
    }
  }

  placeFood(x, y, r = 4, amount = 30) {
    const x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(this.w - 1, Math.ceil(x + r));
    const y0 = Math.max(0, Math.floor(y - r)), y1 = Math.min(this.h - 1, Math.ceil(y + r));
    for (let yy = y0; yy <= y1; yy++) {
      for (let xx = x0; xx <= x1; xx++) {
        const d = Math.hypot(xx - x, yy - y);
        if (d <= r) this.food[yy * this.w + xx] = amount * (1 - d / (r + 1));
      }
    }
    // long-range attractant halo so distant networks bend toward this source
    const R = 42;
    const hx0 = Math.max(0, Math.floor(x - R)), hx1 = Math.min(this.w - 1, Math.ceil(x + R));
    const hy0 = Math.max(0, Math.floor(y - R)), hy1 = Math.min(this.h - 1, Math.ceil(y + R));
    for (let yy = hy0; yy <= hy1; yy++) {
      for (let xx = hx0; xx <= hx1; xx++) {
        const d = Math.hypot(xx - x, yy - y);
        if (d < R) {
          const i = yy * this.w + xx;
          const v = amount * (1 - d / R) * 0.27;
          if (v > this.attract[i]) this.attract[i] = v;
        }
      }
    }
    if (!this.foodSources.some(f => Math.hypot(f.x - x, f.y - y) < 9)) {
      this.foodSources.push({ x, y });
    }
  }

  placeHazard(x, y, r = 8) {
    const x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(this.w - 1, Math.ceil(x + r));
    const y0 = Math.max(0, Math.floor(y - r)), y1 = Math.min(this.h - 1, Math.ceil(y + r));
    for (let yy = y0; yy <= y1; yy++) {
      for (let xx = x0; xx <= x1; xx++) {
        const d = Math.hypot(xx - x, yy - y);
        if (d <= r) this.hazard[yy * this.w + xx] = Math.max(this.hazard[yy * this.w + xx], 1 - d / r);
      }
    }
  }

  // spread the food attractant a few cells outward so distant agents can
  // pick up the gradient — cheap repeated small-radius blur on demand
  diffuseFoodField(iterations = 1) {
    const { w, h, food } = this;
    for (let it = 0; it < iterations; it++) {
      const src = Float32Array.from(food);
      for (let y = 1; y < h - 1; y++) {
        const row = y * w;
        for (let x = 1; x < w - 1; x++) {
          const i = row + x;
          const avg = (src[i - 1] + src[i + 1] + src[i - w] + src[i + w] + src[i] * 2) / 6;
          // halo spreads outward with attenuation; eating erodes it but the
          // source keeps re-seeding it while food remains
          food[i] = Math.max(food[i], avg * 0.55);
        }
      }
    }
  }

  clearCells(x, y, r = 10) {
    const x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(this.w - 1, Math.ceil(x + r));
    const y0 = Math.max(0, Math.floor(y - r)), y1 = Math.min(this.h - 1, Math.ceil(y + r));
    for (let yy = y0; yy <= y1; yy++) {
      for (let xx = x0; xx <= x1; xx++) {
        if (Math.hypot(xx - x, yy - y) <= r) {
          const i = yy * this.w + xx;
          this.food[i] = 0; this.hazard[i] = 0; this.attract[i] = 0; this.trail[i] = 0;
        }
      }
    }
    this.foodSources = this.foodSources.filter(f => Math.hypot(f.x - x, f.y - y) > r);
  }

  sense(x, y, angle, dist) {
    const sx = Math.min(this.w - 1, Math.max(0, Math.round(x + Math.cos(angle) * dist)));
    const sy = Math.min(this.h - 1, Math.max(0, Math.round(y + Math.sin(angle) * dist)));
    const i = sy * this.w + sx;
    // food attractant halo pulls from afar; hazard repels; dish edge repels
    const edge = Math.min(sx, sy, this.w - 1 - sx, this.h - 1 - sy);
    const edgeRepel = edge < 6 ? (6 - edge) * 9 : 0;
    return this.trail[i] + this.attract[i] * this.params.foodPull * 8 - this.hazard[i] * 30 - edgeRepel;
  }

  tick() {
    const p = this.params;
    const { w, h, trail, food } = this;
    const n = this.n;
    const ax = this.agentsX, ay = this.agentsY, ah = this.agentsH;
    const sa = p.sensorAngle, sd = p.sensorDist, ta = p.turnAngle;

    for (let i = 0; i < n; i++) {
      let x = ax[i], y = ay[i], hd = ah[i];
      const c = this.sense(x, y, hd, sd);
      const l = this.sense(x, y, hd - sa, sd);
      const r = this.sense(x, y, hd + sa, sd);
      if (c >= l && c >= r) {
        // keep heading
      } else if (l > r) {
        hd -= ta;
      } else if (r > l) {
        hd += ta;
      } else {
        hd += (Math.random() - 0.5) * ta * 2;
      }
      // hazard inside current cell pushes random jitter
      const ci = (Math.min(h - 1, Math.max(0, y | 0)) * w + Math.min(w - 1, Math.max(0, x | 0))) | 0;
      if (this.hazard[ci] > 0.4) hd += (Math.random() - 0.5) * 2.4;

      x += Math.cos(hd) * p.stepSize;
      y += Math.sin(hd) * p.stepSize;
      // reflect off arena walls — bounded like the real experiment dish
      if (x < 1) { x = 1; hd = Math.PI - hd + (Math.random() - 0.5) * 1.2; }
      else if (x >= w - 1) { x = w - 1.01; hd = Math.PI - hd + (Math.random() - 0.5) * 1.2; }
      if (y < 1) { y = 1; hd = -hd + (Math.random() - 0.5) * 1.2; }
      else if (y >= h - 1) { y = h - 1.01; hd = -hd + (Math.random() - 0.5) * 1.2; }
      ax[i] = x; ay[i] = y; ah[i] = hd;
      const di = (y | 0) * w + (x | 0);
      trail[di] += p.deposit;
      // eating: agents on food consume a little and deposit extra
      if (food[di] > 0.5) {
        food[di] = Math.max(0, food[di] - 0.012);
        trail[di] += p.deposit * 0.5;
      }
    }

    // diffuse (separable 3x3 box) + decay
    const d = this.diffused;
    const diff = p.diffusion, keep = 1 - diff;
    // horizontal pass into d
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const i = row + x;
        const xl = row + ((x - 1 + w) % w), xr = row + ((x + 1) % w);
        d[i] = (trail[xl] + trail[i] + trail[xr]) / 3;
      }
    }
    // vertical pass back into trail with decay
    const dec = p.decay;
    for (let y = 0; y < h; y++) {
      const yu = ((y - 1 + h) % h) * w, yd = ((y + 1) % h) * w, row = y * w;
      for (let x = 0; x < w; x++) {
        const i = row + x;
        const blur = (d[yu + x] + d[i] + d[yd + x]) / 3;
        trail[i] = Math.min(255, (trail[i] * keep + blur * diff) * dec);
      }
    }
    this.steps++;
  }

  // ---- analysis ----

  // fraction of food cells connected to the main blob via thresholded trails
  connectivity(threshold = 8) {
    const { w, h, trail, food } = this;
    const visited = new Uint8Array(w * h);
    // seed: strongest trail cell
    let maxT = 0, seedI = -1;
    for (let i = 0; i < trail.length; i++) if (trail[i] > maxT) { maxT = trail[i]; seedI = i; }
    if (seedI < 0 || maxT < threshold) return { connected: 0, total: 0, ratio: 0, networkMass: 0 };
    const stack = [seedI];
    visited[seedI] = 1;
    let mass = 0;
    while (stack.length) {
      const i = stack.pop();
      mass += trail[i];
      const x = i % w, y = (i / w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = (x + dx + w) % w, ny = (y + dy + h) % h;
        const ni = ny * w + nx;
        if (!visited[ni] && trail[ni] >= threshold) {
          visited[ni] = 1;
          stack.push(ni);
        }
      }
    }
    // count food sources touching the network
    let total = 0, connected = 0;
    for (const f of this.foodSources) {
      total++;
      let hit = false;
      const fx = Math.round(f.x), fy = Math.round(f.y);
      for (let dy = -5; dy <= 5 && !hit; dy++) {
        for (let dx = -5; dx <= 5 && !hit; dx++) {
          const nx = fx + dx, ny = fy + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          if (visited[ny * w + nx]) hit = true;
        }
      }
      if (hit) connected++;
    }
    return { connected, total, ratio: total ? connected / total : 0, networkMass: mass };
  }
}
