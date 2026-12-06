// Overlapping-model wave function collapse.
// Extracts N×N patterns from a sample bitmap, derives overlap adjacency rules,
// then synthesizes large output bitmaps through entropy-minimizing collapse
// with queue-based constraint propagation (AC-4 style).

import { mulberry32 } from '../../alluvial/src/erosion.js';

export function extractPatterns(sample, w, h, N = 3, augment = true) {
  // sample: Uint8Array of w*h palette indices, toroidal reads
  const seen = new Map();
  const patterns = [];
  const weights = [];

  const read = (x, y) => sample[((y % h) + h) % h * w + ((x % w) + w) % w];

  function patternAt(ox, oy) {
    const px = new Uint8Array(N * N);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        px[y * N + x] = sample[(((oy + y) % h) + h) % h * w + (((ox + x) % w) + w) % w];
      }
    }
    return px;
  }
  function rotate(p) {
    const out = new Uint8Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) out[y * N + x] = p[(N - 1 - x) * N + y];
    return out;
  }
  function reflect(p) {
    const out = new Uint8Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) out[y * N + x] = p[y * N + (N - 1 - x)];
    return out;
  }
  const key = (p) => Array.from(p).join(',');

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const variants = [];
      let p = patternAt(x, y);
      variants.push(p);
      if (augment) {
        for (let r = 0; r < 3; r++) { p = rotate(p); variants.push(p); }
        const rf = reflect(patternAt(x, y));
        variants.push(rf);
        let q = rf;
        for (let r = 0; r < 3; r++) { q = rotate(q); variants.push(q); }
      }
      for (const v of variants) {
        const k = key(v);
        if (seen.has(k)) {
          weights[seen.get(k)] += 1;
        } else {
          seen.set(k, patterns.length);
          patterns.push(v);
          weights.push(1);
        }
      }
    }
  }
  return { patterns, weights, N };
}

export function buildAdjacency(patterns, N) {
  // compatible[d][a] = list of b that can sit adjacent to a in direction d
  // directions: 0=left,1=right,2=up,3=down
  const count = patterns.length;
  const compatible = [[], [], [], []];
  for (let d = 0; d < 4; d++) compatible[d] = new Array(count);

  const overlaps = (a, b, dx, dy) => {
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const bx = x + dx, by = y + dy;
        if (bx < 0 || by < 0 || bx >= N || by >= N) continue;
        if (a[y * N + x] !== b[by * N + bx]) return false;
      }
    }
    return true;
  };

  // overlaps(a,b,dx,dy) tests a[x,y] == b[x+dx,y+dy] over the shared region.
  // So overlaps(a,b,1,0) means a's left columns match b's right columns:
  // b sits to the LEFT of a. Directions are therefore mapped as below.
  const table = new Uint8Array(4 * count * count);
  for (let a = 0; a < count; a++) {
    const lists = [[], [], [], []];
    for (let b = 0; b < count; b++) {
      if (overlaps(patterns[a], patterns[b], 1, 0)) { lists[0].push(b); table[(0 * count + a) * count + b] = 1; }
      if (overlaps(patterns[a], patterns[b], -1, 0)) { lists[1].push(b); table[(1 * count + a) * count + b] = 1; }
      if (overlaps(patterns[a], patterns[b], 0, 1)) { lists[2].push(b); table[(2 * count + a) * count + b] = 1; }
      if (overlaps(patterns[a], patterns[b], 0, -1)) { lists[3].push(b); table[(3 * count + a) * count + b] = 1; }
    }
    compatible[0][a] = lists[0];
    compatible[1][a] = lists[1];
    compatible[2][a] = lists[2];
    compatible[3][a] = lists[3];
  }
  compatible.table = table;
  compatible.count = count;
  return compatible;
}

export class WFC {
  constructor(patternData, width, height, seed = 1) {
    const { patterns, weights, N } = patternData;
    this.patterns = patterns;
    this.weights = weights;
    this.N = N;
    this.count = patterns.length;
    this.width = width;
    this.height = height;
    this.rand = mulberry32(seed);
    this.compatible = buildAdjacency(patterns, N);
    this.restarts = 0;
    this.logWeights = this.weights.map((w) => Math.log(w));
    this.totalWeight = this.weights.reduce((a, b) => a + b, 0);
    this.totalWeightLog = this.weights.reduce((a, w) => a + w * Math.log(w), 0);
    this.chunks = Math.ceil(this.count / 32);
    this.reset();
  }

  reset() {
    const cells = this.width * this.height;
    const count = this.count;
    const chunks = this.chunks;
    this.waveBits = new Uint32Array(cells * chunks);
    const fullMask = count % 32 === 0 ? 0xFFFFFFFF : (1 << (count % 32)) - 1;
    for (let c = 0; c < cells; c++) {
      for (let ch = 0; ch < chunks; ch++) {
        this.waveBits[c * chunks + ch] = ch === chunks - 1 ? fullMask : 0xFFFFFFFF;
      }
    }
    this.possibleCount = new Int32Array(cells).fill(count);
    this.sums = new Float64Array(cells).fill(this.totalWeight);
    this.sumLog = new Float64Array(cells).fill(this.totalWeightLog);
    this.collapsedState = new Int32Array(cells).fill(-1);
    this.entropyNoise = new Float64Array(cells);
    for (let i = 0; i < cells; i++) this.entropyNoise[i] = this.rand() * 1e-4;
    this.stackI = new Int32Array(cells * count);
    this.stackP = new Int32Array(cells * count);
    this.stackLen = 0;
    this.collapsedCount = 0;
    this.totalBans = 0;
    this.contradiction = false;
    this.done = false;
    this.compatCount = new Int16Array(cells * count * 4);
    for (let c = 0; c < cells; c++) {
      for (let p = 0; p < count; p++) {
        const base = (c * count + p) * 4;
        this.compatCount[base] = this.compatible[0][p].length;
        this.compatCount[base + 1] = this.compatible[1][p].length;
        this.compatCount[base + 2] = this.compatible[2][p].length;
        this.compatCount[base + 3] = this.compatible[3][p].length;
      }
    }
  }

  idx(x, y) { return y * this.width + x; }

  has(i, p) {
    return (this.waveBits[i * this.chunks + (p >>> 5)] >>> (p & 31)) & 1;
  }

  entropy(i) {
    const s = this.sums[i];
    if (s <= 0) return -1;
    return Math.log(s) - this.sumLog[i] / s - this.entropyNoise[i];
  }

  ban(i, p) {
    const wi = i * this.chunks + (p >>> 5);
    const mask = ~(1 << (p & 31));
    if (((this.waveBits[wi] >>> (p & 31)) & 1) === 0) return;
    this.waveBits[wi] &= mask;
    this.possibleCount[i] -= 1;
    this.sums[i] -= this.weights[p];
    this.sumLog[i] -= this.weights[p] * this.logWeights[p];
    this.stackI[this.stackLen] = i;
    this.stackP[this.stackLen] = p;
    this.stackLen += 1;
    this.totalBans += 1;
    if (this.possibleCount[i] === 0 && this.collapsedState[i] < 0) this.contradiction = true;
  }

  collapseAt(i) {
    if (this.possibleCount[i] === 0) { this.contradiction = true; return false; }
    const chunks = this.chunks;
    const base = i * chunks;
    let total = 0;
    for (let ch = 0; ch < chunks; ch++) {
      let bits = this.waveBits[base + ch];
      while (bits) {
        const bit = bits & -bits;
        const p = ch * 32 + (31 - Math.clz32(bit));
        total += this.weights[p];
        bits ^= bit;
      }
    }
    let r = this.rand() * total;
    let chosen = -1;
    const toBan = [];
    for (let ch = 0; ch < chunks; ch++) {
      let bits = this.waveBits[base + ch];
      while (bits) {
        const bit = bits & -bits;
        const p = ch * 32 + (31 - Math.clz32(bit));
        if (chosen < 0) {
          r -= this.weights[p];
          if (r <= 0) chosen = p;
        }
        if (p !== chosen) toBan.push(p);
        bits ^= bit;
      }
    }
    if (chosen < 0) { this.contradiction = true; return false; }
    for (const p of toBan) {
      if (p !== chosen) this.ban(i, p);
    }
    // re-ban check: banning others may have cascaded into contradiction already; still record collapse choice
    this.collapsedState[i] = chosen;
    this.collapsedCount += 1;
    return true;
  }

  propagate() {
    const count = this.count;
    const w = this.width, h = this.height;
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const opposite = [1, 0, 3, 2];
    const chunks = this.chunks;
    while (this.stackLen > 0) {
      if (this.contradiction) { this.stackLen = 0; return; }
      this.stackLen -= 1;
      const i = this.stackI[this.stackLen];
      const pRemoved = this.stackP[this.stackLen];
      const x = i % w, y = (i / w) | 0;
      for (let d = 0; d < 4; d++) {
        const nx = x + dirs[d][0], ny = y + dirs[d][1];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx;
        const supported = this.compatible[d][pRemoved];
        const od = opposite[d];
        const niBase = ni * chunks;
        for (let si = 0; si < supported.length; si++) {
          const q = supported[si];
          const wi = niBase + (q >>> 5);
          if (((this.waveBits[wi] >>> (q & 31)) & 1) === 0) continue;
          const ci = (ni * count + q) * 4 + od;
          this.compatCount[ci] -= 1;
          if (this.compatCount[ci] === 0) this.ban(ni, q);
        }
      }
    }
  }

  step() {
    if (this.done || this.contradiction) return;
    let best = -1, bestE = Infinity;
    const len = this.possibleCount.length;
    for (let i = 0; i < len; i++) {
      if (this.collapsedState[i] >= 0) continue;
      const pc = this.possibleCount[i];
      if (pc === 0) { this.contradiction = true; return; }
      if (pc === 1) {
        const e = -100 - this.entropyNoise[i];
        if (e < bestE) { bestE = e; best = i; }
        continue;
      }
      const e = this.entropy(i);
      if (e < bestE) { bestE = e; best = i; }
    }
    if (best < 0) { this.done = true; return; }
    if (!this.collapseAt(best)) return;
    this.propagate();
    if (this.collapsedCount >= len) this.done = true;
  }

  centerOffset() {
    return Math.floor(this.N / 2) * this.N + Math.floor(this.N / 2);
  }

  cellColor(i, palette) {
    const center = this.centerOffset();
    if (this.collapsedState[i] >= 0) {
      return palette[this.patterns[this.collapsedState[i]][center]];
    }
    const chunks = this.chunks;
    const base = i * chunks;
    if (this.possibleCount[i] === 1) {
      for (let ch = 0; ch < chunks; ch++) {
        const bits = this.waveBits[base + ch];
        if (bits) {
          const bit = bits & -bits;
          const p = ch * 32 + (31 - Math.clz32(bit));
          return palette[this.patterns[p][center]];
        }
      }
    }
    let r = 0, g = 0, b = 0, total = 0;
    for (let ch = 0; ch < chunks; ch++) {
      let bits = this.waveBits[base + ch];
      while (bits) {
        const bit = bits & -bits;
        const p = ch * 32 + (31 - Math.clz32(bit));
        const c = palette[this.patterns[p][center]];
        const wt = this.weights[p];
        r += c[0] * wt; g += c[1] * wt; b += c[2] * wt; total += wt;
        bits ^= bit;
      }
    }
    if (total === 0) return [255, 0, 80];
    return [r / total, g / total, b / total];
  }

  definite(i) {
    return this.collapsedState[i] >= 0 || this.possibleCount[i] === 1;
  }

  possibilities(i) {
    const out = [];
    const chunks = this.chunks;
    const base = i * chunks;
    for (let ch = 0; ch < chunks; ch++) {
      let bits = this.waveBits[base + ch];
      while (bits) {
        const bit = bits & -bits;
        out.push(ch * 32 + (31 - Math.clz32(bit)));
        bits ^= bit;
      }
    }
    return out;
  }
}
