export class NBodySystem {
  constructor(G = 1) {
    this.G = G;
    this.bodies = [];
    this.ax = [];
    this.ay = [];
    this.az = [];
    this.steps = 0;
    this.collisionCount = 0;
    this.energy0 = null;
  }

  setBodies(bodies) {
    this.bodies = bodies;
    this.computeAccelerations();
    this.steps = 0;
    this.collisionCount = 0;
    this.energy0 = this.totalEnergy();
  }

  computeAccelerations(pos) {
    const n = this.bodies.length;
    const ax = new Float64Array(n), ay = new Float64Array(n), az = new Float64Array(n);
    const eps2 = 1e-4;
    const px = pos ? pos.x : null;
    const pz = pos ? pos.z : null;
    const py = pos ? pos.y : null;
    for (let i = 0; i < n; i++) {
      const bi = this.bodies[i];
      const xi = px ? px[i] : bi.x, yi = py ? py[i] : bi.y, zi = pz ? pz[i] : bi.z;
      for (let j = i + 1; j < n; j++) {
        const bj = this.bodies[j];
        const dx = (px ? px[j] : bj.x) - xi;
        const dy = (py ? py[j] : bj.y) - yi;
        const dz = (pz ? pz[j] : bj.z) - zi;
        const d2 = dx * dx + dy * dy + dz * dz + eps2;
        const inv = 1 / (d2 * Math.sqrt(d2));
        const fi = this.G * bj.mass * inv;
        const fj = this.G * bi.mass * inv;
        ax[i] += fi * dx; ay[i] += fi * dy; az[i] += fi * dz;
        if (bj.mass > 0) { ax[j] -= fj * dx; ay[j] -= fj * dy; az[j] -= fj * dz; }
      }
    }
    this.ax = ax; this.ay = ay; this.az = az;
  }

  step(dt) {
    const n = this.bodies.length;
    const halfDt2 = 0.5 * dt * dt;
    const px = new Float64Array(n), py = new Float64Array(n), pz = new Float64Array(n);
    const oldAx = this.ax.slice(), oldAy = this.ay.slice(), oldAz = this.az.slice();
    for (let i = 0; i < n; i++) {
      const b = this.bodies[i];
      px[i] = b.x + b.vx * dt + this.ax[i] * halfDt2;
      py[i] = b.y + b.vy * dt + this.ay[i] * halfDt2;
      pz[i] = b.z + b.vz * dt + this.az[i] * halfDt2;
    }
    this.computeAccelerations({ x: px, y: py, z: pz });
    for (let i = 0; i < n; i++) {
      const b = this.bodies[i];
      b.vx += 0.5 * (oldAx[i] + this.ax[i]) * dt;
      b.vy += 0.5 * (oldAy[i] + this.ay[i]) * dt;
      b.vz += 0.5 * (oldAz[i] + this.az[i]) * dt;
      b.x = px[i]; b.y = py[i]; b.z = pz[i];
    }
    this.steps += 1;
    this.resolveCollisions();
  }

  resolveCollisions() {
    const remove = new Set();
    for (let i = 0; i < this.bodies.length; i++) {
      if (remove.has(i)) continue;
      const a = this.bodies[i];
      for (let j = i + 1; j < this.bodies.length; j++) {
        if (remove.has(j)) continue;
        const b = this.bodies[j];
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        const minDist = (a.radius + b.radius) * 0.7;
        if (dist < minDist) {
          this.collisionCount += 1;
          if (a.mass > 0 && b.mass > 0) {
            const total = a.mass + b.mass;
            a.x = (a.x * a.mass + b.x * b.mass) / total;
            a.y = (a.y * a.mass + b.y * b.mass) / total;
            a.z = (a.z * a.mass + b.z * b.mass) / total;
            a.vx = (a.vx * a.mass + b.vx * b.mass) / total;
            a.vy = (a.vy * a.mass + b.vy * b.mass) / total;
            a.vz = (a.vz * a.mass + b.vz * b.mass) / total;
            a.mass = total;
            a.radius = Math.cbrt(a.radius ** 3 + b.radius ** 3);
            remove.add(j);
          } else {
            remove.add(a.mass === 0 ? i : j);
          }
        }
      }
    }
    if (remove.size) {
      this.bodies = this.bodies.filter((_, idx) => !remove.has(idx));
      this.computeAccelerations();
    }
  }

  totalEnergy() {
    let ke = 0, pe = 0;
    const n = this.bodies.length;
    for (let i = 0; i < n; i++) {
      const b = this.bodies[i];
      ke += 0.5 * b.mass * (b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);
      for (let j = i + 1; j < n; j++) {
        const c = this.bodies[j];
        const dx = c.x - b.x, dy = c.y - b.y, dz = c.z - b.z;
        pe -= this.G * b.mass * c.mass / Math.sqrt(dx * dx + dy * dy + dz * dz + 1e-12);
      }
    }
    return ke + pe;
  }

  angularMomentum() {
    let ly = 0;
    for (const b of this.bodies) ly += b.mass * (b.z * b.vx - b.x * b.vz);
    return ly;
  }

  energyDrift() {
    if (!this.energy0 || Math.abs(this.energy0) < 1e-10) return 0;
    return (this.totalEnergy() - this.energy0) / Math.abs(this.energy0);
  }

  clone() {
    const sys = new NBodySystem(this.G);
    sys.setBodies(this.bodies.map((b) => ({ ...b })));
    sys.collisionCount = this.collisionCount;
    return sys;
  }

  predict(steps, dt) {
    const sim = this.clone();
    sim.collisionCount = -1;
    sim.resolveCollisions = () => {};
    const points = [];
    for (let i = 0; i < steps; i++) {
      sim.step(dt);
      if (i % 4 === 0 && sim.bodies[0]) points.push([sim.bodies[0].x, sim.bodies[0].y, sim.bodies[0].z]);
    }
    return points;
  }
}

function body(name, mass, radius, x, y, z, vx, vy, vz, color, opts = {}) {
  return { name, mass, radius, x, y, z, vx, vy, vz, color, ...opts };
}

function circularSpeed(G, M, r) {
  return Math.sqrt(G * M / r);
}

export function keplerSystem(G = 1) {
  const M = 40;
  const bodies = [
    body('Helios', M, 0.3, 0, 0, 0, 0, 0, 0, '#ffb000', { emissive: true }),
  ];
  const planets = [
    { r: 1.8, m: 0.04, rad: 0.1, c: '#e8845a', name: 'Ares', period: 2.2 },
    { r: 3.1, m: 0.09, rad: 0.14, c: '#76e7ff', name: 'Nereus', period: 4.8 },
    { r: 5.0, m: 0.12, rad: 0.16, c: '#a8e063', name: 'Gaia', period: 9.8 },
    { r: 7.4, m: 0.06, rad: 0.11, c: '#c9a1ff', name: 'Theia', period: 17.6 },
  ];
  for (const p of planets) {
    const v = circularSpeed(G, M, p.r);
    const angle = Math.random() * Math.PI * 2;
    bodies.push(body(p.name, p.m, p.rad, Math.cos(angle) * p.r, 0, Math.sin(angle) * p.r, -Math.sin(angle) * v, 0, Math.cos(angle) * v, p.c));
  }
  for (let i = 0; i < 80; i++) {
    const r = 5.6 + Math.random() * 2.4;
    const v = circularSpeed(G, M, r) * (0.94 + Math.random() * 0.1);
    const angle = Math.random() * Math.PI * 2;
    bodies.push(body(null, 0, 0.015, Math.cos(angle) * r, (Math.random() - 0.5) * 0.12, Math.sin(angle) * r, -Math.sin(angle) * v, 0, Math.cos(angle) * v, '#8a94a0', { debris: true }));
  }
  return bodies;
}

export function binaryCascade(G = 1) {
  const m1 = 12, m2 = 12, sep = 1.1;
  const v = Math.sqrt(G * m1 / (4 * sep));
  const bodies = [
    body('Alpha', m1, 0.22, -sep, 0, 0, 0, 0, v, '#ffcf66', { emissive: true }),
    body('Beta', m2, 0.2, sep, 0, 0, 0, 0, -v, '#ff9966', { emissive: true }),
  ];
  const circumbinary = [
    { r: 4.2, m: 0.03, rad: 0.09, c: '#76e7ff', name: 'Tatoo' },
    { r: 6.8, m: 0.05, rad: 0.12, c: '#a8e063', name: 'Nimbus' },
    { r: 9.6, m: 0.02, rad: 0.08, c: '#c9a1ff', name: 'Drift' },
  ];
  const totalMass = m1 + m2;
  for (const p of circumbinary) {
    const spd = circularSpeed(G, totalMass, p.r) * 0.85;
    const angle = Math.random() * Math.PI * 2;
    bodies.push(body(p.name, p.m, p.rad, Math.cos(angle) * p.r, 0, Math.sin(angle) * p.r, -Math.sin(angle) * spd, 0, Math.cos(angle) * spd, p.c));
  }
  for (let i = 0; i < 60; i++) {
    const r = 3.5 + Math.random() * 5;
    const spd = circularSpeed(G, totalMass, r) * (0.7 + Math.random() * 0.5);
    const angle = Math.random() * Math.PI * 2;
    bodies.push(body(null, 0, 0.015, Math.cos(angle) * r, (Math.random() - 0.5) * 0.3, Math.sin(angle) * r, -Math.sin(angle) * spd, 0, Math.cos(angle) * spd, '#7a8a96', { debris: true }));
  }
  return bodies;
}

export function figureEight(G = 1) {
  // Chenciner–Montgomery figure-eight initial conditions (equal masses, G = 1)
  const x1 = 0.97000436, y1 = 0.24308753;
  const vx = 0.466203685, vz = 0.43236573;
  return [
    body('One', 1, 0.12, -x1, 0, y1, vx, 0, vz, '#ff6b6b', { emissive: true }),
    body('Two', 1, 0.12, x1, 0, -y1, vx, 0, vz, '#76e7ff', { emissive: true }),
    body('Three', 1, 0.12, 0, 0, 0, -2 * vx, 0, -2 * vz, '#a8e063', { emissive: true }),
  ];
}

export function launchProbe(system, ox, oy, oz, dx, dy, dz, power = 1) {
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
  const capped = Math.min(len, 4);
  const scale = (capped / len) * 0.55 * power;
  const probe = body('Probe', 0.001, 0.035, ox, oy, oz, dx * scale, dy * scale, dz * scale, '#ffffff', { probe: true });
  system.bodies.push(probe);
  system.computeAccelerations();
  system.energy0 = system.totalEnergy();
  return probe;
}
