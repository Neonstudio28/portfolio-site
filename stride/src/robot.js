import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();

export function terrainHeight(x, z) {
  return Math.sin(x * 0.72) * 0.115 + Math.cos(z * 0.64) * 0.095 + Math.sin((x + z) * 0.42) * 0.065;
}

export function buildTerrain(scene) {
  const size = 11;
  const segments = 82;
  const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
  const pos = geometry.attributes.position;
  const colors = [];
  const low = new THREE.Color('#16222a');
  const high = new THREE.Color('#294238');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getY(i);
    const h = terrainHeight(x, z);
    pos.setZ(i, h);
    const c = low.clone().lerp(high, THREE.MathUtils.clamp((h + 0.18) / 0.36, 0, 1));
    colors.push(c.r, c.g, c.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.04 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  scene.add(mesh);

  const grid = new THREE.GridHelper(size, 22, '#2b5361', '#1a3038');
  grid.position.y = 0.035;
  grid.material.transparent = true;
  grid.material.opacity = 0.28;
  scene.add(grid);

  const base = new THREE.Mesh(new THREE.BoxGeometry(size + 0.5, 0.28, size + 0.5), new THREE.MeshStandardMaterial({ color: '#101820', roughness: 0.65, metalness: 0.18 }));
  base.position.y = -0.28;
  base.receiveShadow = true;
  scene.add(base);
  return mesh;
}

function mesh(geometry, material, cast = true, receive = true) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

function orientSegment(object, a, b, radiusScale = 1) {
  tmpA.subVectors(b, a);
  const length = Math.max(tmpA.length(), 0.001);
  object.position.copy(a).addScaledVector(tmpA, 0.5);
  object.quaternion.setFromUnitVectors(UP, tmpA.normalize());
  object.scale.set(radiusScale, length, radiusScale);
}

function makeSegment(material, radius) {
  const geometry = new THREE.CylinderGeometry(radius, radius * 0.82, 1, 14, 1);
  return mesh(geometry, material);
}

function makeJoint(material, radius) {
  return mesh(new THREE.SphereGeometry(radius, 18, 12), material);
}

function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class Hexapod {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.materials = {
      shell: new THREE.MeshStandardMaterial({ color: '#161d23', roughness: 0.32, metalness: 0.72 }),
      orange: new THREE.MeshStandardMaterial({ color: '#d8622f', roughness: 0.3, metalness: 0.52 }),
      dark: new THREE.MeshStandardMaterial({ color: '#070a0d', roughness: 0.52, metalness: 0.62 }),
      joint: new THREE.MeshStandardMaterial({ color: '#84949c', roughness: 0.24, metalness: 0.86 }),
      rubber: new THREE.MeshStandardMaterial({ color: '#050607', roughness: 0.86, metalness: 0.02 }),
      cyan: new THREE.MeshBasicMaterial({ color: '#76e7ff' }),
      amber: new THREE.MeshBasicMaterial({ color: '#ffb35c' })
    };
    this.position = new THREE.Vector3(0, 0.82, 0);
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.clearance = 0.78;
    this.stride = 0.42;
    this.stepRate = 0.72;
    this.stepCount = 0;
    this.events = [];
    this.gait = 'tripod';
    this.phaseOffsets = this.getPhases('tripod');
    this.buildBody();
    this.buildLegs();
    this.reset();
  }

  getPhases(gait) {
    if (gait === 'wave') return [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6];
    if (gait === 'ripple') return [0, 0.34, 0.67, 0.5, 0.17, 0.84];
    return [0, 0.5, 0, 0.5, 0, 0.5];
  }

  setGait(gait) {
    this.gait = gait;
    this.phaseOffsets = this.getPhases(gait);
  }

  buildBody() {
    const mats = this.materials;
    const chassis = mesh(new THREE.CapsuleGeometry(0.38, 0.72, 8, 18), mats.shell);
    chassis.rotation.x = Math.PI / 2;
    chassis.scale.set(1.15, 0.72, 0.72);
    this.group.add(chassis);

    const deck = mesh(new THREE.BoxGeometry(0.5, 0.08, 0.74), mats.orange);
    deck.position.y = 0.25;
    this.group.add(deck);
    for (const x of [-0.31, 0.31]) {
      const rail = mesh(new THREE.BoxGeometry(0.055, 0.07, 0.72), mats.orange);
      rail.position.set(x, 0.22, 0);
      this.group.add(rail);
    }
    for (const z of [-0.25, 0, 0.25]) {
      const rib = mesh(new THREE.BoxGeometry(0.48, 0.035, 0.045), mats.dark);
      rib.position.set(0, 0.305, z);
      this.group.add(rib);
    }
    const sensorBar = mesh(new THREE.BoxGeometry(0.44, 0.12, 0.08), mats.dark);
    sensorBar.position.set(0, 0.03, -0.67);
    this.group.add(sensorBar);
    for (const x of [-0.12, 0.12]) {
      const eye = mesh(new THREE.SphereGeometry(0.045, 16, 10), mats.cyan, false, false);
      eye.position.set(x, 0.04, -0.715);
      this.group.add(eye);
    }
    for (const x of [-0.22, 0.22]) {
      const antenna = makeSegment(mats.joint, 0.012);
      orientSegment(antenna, new THREE.Vector3(x, 0.26, 0.44), new THREE.Vector3(x * 1.35, 0.75, 0.72), 1);
      this.group.add(antenna);
      const tip = mesh(new THREE.SphereGeometry(0.028, 12, 8), mats.amber, false, false);
      tip.position.set(x * 1.35, 0.75, 0.72);
      this.group.add(tip);
    }
    const plateTexture = canvasTexture(360, 120, (ctx, w, h) => {
      ctx.fillStyle = '#120b07'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ff8a3d'; ctx.lineWidth = 6; ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = '#ffd0a8'; ctx.textAlign = 'center'; ctx.font = '900 42px monospace';
      ctx.fillText('HX-06', w / 2, 55);
      ctx.font = '700 20px monospace'; ctx.fillText('LOCOMOTION TESTBED', w / 2, 91);
    });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.18), new THREE.MeshBasicMaterial({ map: plateTexture }));
    plate.position.set(0, 0.12, 0.69);
    plate.rotation.x = -0.25;
    this.group.add(plate);
  }

  buildLegs() {
    this.legs = [];
    const mats = this.materials;
    const configs = [];
    for (const side of [-1, 1]) for (const z of [-0.48, 0, 0.48]) configs.push({ side, z });
    // Reorder as LF, LM, LR, RF, RM, RR for gait diagrams.
    configs.sort((a, b) => (a.side - b.side) || (a.z - b.z));
    for (let i = 0; i < 6; i++) {
      const cfg = configs[i];
      const hipLocal = new THREE.Vector3(cfg.side * 0.42, -0.02, cfg.z);
      const homeLocal = new THREE.Vector3(cfg.side * 0.92, 0, cfg.z + (cfg.z === 0 ? 0 : Math.sign(cfg.z) * 0.12));
      const servo = mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.13, 24), mats.orange);
      servo.rotation.z = Math.PI / 2;
      servo.position.copy(hipLocal);
      this.group.add(servo);
      const coxa = makeSegment(mats.dark, 0.045);
      const femur = makeSegment(mats.orange, 0.04);
      const tibia = makeSegment(mats.dark, 0.032);
      const knee = makeJoint(mats.joint, 0.068);
      const ankle = makeJoint(mats.joint, 0.052);
      const foot = mesh(new THREE.SphereGeometry(0.07, 16, 10), mats.rubber);
      foot.scale.set(1.2, 0.48, 1.2);
      this.scene.add(coxa, femur, tibia, knee, ankle, foot);
      this.legs.push({
        index: i,
        side: cfg.side,
        hipLocal,
        homeLocal,
        servo,
        coxa,
        femur,
        tibia,
        knee,
        ankle,
        footMesh: foot,
        foot: new THREE.Vector3(),
        planted: new THREE.Vector3(),
        stepStart: new THREE.Vector3(),
        stepEnd: new THREE.Vector3(),
        stepping: false,
        phase: 0,
        transfer: false,
        hipWorld: new THREE.Vector3()
      });
    }
  }

  reset() {
    this.position.set(0, terrainHeight(0, 0) + this.clearance, 0);
    this.velocity.set(0, 0, 0);
    this.yaw = 0;
    this.group.position.copy(this.position);
    this.group.rotation.set(0, this.yaw, 0);
    this.group.updateMatrixWorld(true);
    for (const leg of this.legs) {
      const home = this.localToWorld(leg.homeLocal, new THREE.Vector3());
      leg.foot.copy(home);
      leg.foot.y = terrainHeight(home.x, home.z) + 0.045;
      leg.planted.copy(leg.foot);
      leg.stepping = false;
      leg.phase = 0;
    }
    this.stepCount = 0;
    this.gaitTime = 0.45;
    this.updateVisual(0);
  }

  localToWorld(local, target = new THREE.Vector3()) {
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    target.copy(local);
    this.group.updateMatrixWorld(true);
    return this.group.localToWorld(target);
  }

  beginStep(leg) {
    leg.stepping = true;
    leg.stepStart.copy(leg.foot);
    const home = this.localToWorld(leg.homeLocal, new THREE.Vector3());
    const lead = tmpC.copy(this.velocity).multiplyScalar(0.26);
    home.add(lead);
    home.y = terrainHeight(home.x, home.z) + 0.045;
    leg.stepEnd.copy(home);
  }

  finishStep(leg) {
    leg.stepping = false;
    leg.planted.copy(leg.stepEnd);
    leg.foot.copy(leg.planted);
    this.stepCount += 1;
    this.events.push({ type: 'step', position: leg.planted.clone(), leg: leg.index });
  }

  update(dt, desiredVelocity, speedScale = 1) {
    const response = Math.min(1, dt * 4.5);
    this.velocity.lerp(desiredVelocity, response);
    this.position.addScaledVector(this.velocity, dt);
    this.position.x = THREE.MathUtils.clamp(this.position.x, -4.4, 4.4);
    this.position.z = THREE.MathUtils.clamp(this.position.z, -4.4, 4.4);
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    if (speed > 0.05) {
      const targetYaw = Math.atan2(this.velocity.x, -this.velocity.z);
      let delta = targetYaw - this.yaw;
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      this.yaw += delta * Math.min(1, dt * 4);
    }
    const ground = terrainHeight(this.position.x, this.position.z);
    this.position.y += ((ground + this.clearance) - this.position.y) * Math.min(1, dt * 5);
    this.gaitTime = (this.gaitTime || 0) + dt * (0.42 + speed * 0.85) * speedScale;

    const transferFraction = this.gait === 'wave' ? 0.28 : 0.38;
    for (const leg of this.legs) {
      const cycle = (this.gaitTime + this.phaseOffsets[leg.index]) % 1;
      leg.phase = cycle;
      leg.transfer = cycle < transferFraction;
      if (leg.transfer) {
        if (!leg.stepping) this.beginStep(leg);
        const linear = Math.min(1, cycle / transferFraction);
        const u = linear * linear * (3 - 2 * linear);
        leg.foot.lerpVectors(leg.stepStart, leg.stepEnd, u);
        leg.foot.y += Math.sin(u * Math.PI) * (0.13 + speed * 0.035);
      } else {
        if (leg.stepping) this.finishStep(leg);
        leg.foot.copy(leg.planted);
      }
    }
    this.updateVisual(dt);
  }

  updateVisual(dt) {
    this.group.position.copy(this.position);
    this.group.rotation.set(0, this.yaw, 0);
    const ahead = terrainHeight(this.position.x + Math.sin(this.yaw) * 0.6, this.position.z - Math.cos(this.yaw) * 0.6);
    const behind = terrainHeight(this.position.x - Math.sin(this.yaw) * 0.6, this.position.z + Math.cos(this.yaw) * 0.6);
    const left = terrainHeight(this.position.x - Math.cos(this.yaw) * 0.55, this.position.z - Math.sin(this.yaw) * 0.55);
    const right = terrainHeight(this.position.x + Math.cos(this.yaw) * 0.55, this.position.z + Math.sin(this.yaw) * 0.55);
    this.group.rotation.x = THREE.MathUtils.clamp((ahead - behind) * 0.55, -0.22, 0.22);
    this.group.rotation.z = THREE.MathUtils.clamp((right - left) * 0.55, -0.22, 0.22);
    this.group.position.y += Math.sin((this.gaitTime || 0) * Math.PI * 2) * 0.012;

    for (const leg of this.legs) {
      const hip = this.localToWorld(leg.hipLocal, leg.hipWorld);
      const foot = leg.foot;
      const horizontal = tmpA.set(foot.x - hip.x, 0, foot.z - hip.z);
      if (horizontal.lengthSq() < 0.0001) horizontal.set(leg.side, 0, 0);
      horizontal.normalize();
      const coxaEnd = new THREE.Vector3().copy(hip).addScaledVector(horizontal, 0.32);
      coxaEnd.y -= 0.04;
      const target = tmpB.subVectors(foot, coxaEnd);
      const a = 0.55;
      const b = 0.74;
      let d = THREE.MathUtils.clamp(target.length(), 0.22, a + b - 0.015);
      const e1 = target.normalize();
      const x = (d * d + a * a - b * b) / (2 * d);
      const h = Math.sqrt(Math.max(0, a * a - x * x));
      const bend = new THREE.Vector3().copy(UP).addScaledVector(e1, -UP.dot(e1));
      if (bend.lengthSq() < 0.0001) bend.crossVectors(horizontal, e1);
      bend.normalize();
      const kneePos = new THREE.Vector3().copy(coxaEnd).addScaledVector(e1, x).addScaledVector(bend, h);
      orientSegment(leg.coxa, hip, coxaEnd, 1);
      orientSegment(leg.femur, coxaEnd, kneePos, 1);
      orientSegment(leg.tibia, kneePos, foot, 1);
      leg.knee.position.copy(kneePos);
      leg.ankle.position.copy(coxaEnd);
      leg.footMesh.position.copy(foot);
      leg.footMesh.position.y += 0.015;
      if (leg.marker) {
        const home = this.localToWorld(leg.homeLocal, tmpC);
        leg.marker.position.set(home.x, terrainHeight(home.x, home.z) + 0.018, home.z);
      }
    }
  }

  setSkeletonVisible(value) {
    for (const leg of this.legs) {
      if (!leg.marker) {
        const markerMaterial = new THREE.MeshBasicMaterial({ color: '#76e7ff', transparent: true, opacity: 0.95, depthTest: false });
        leg.marker = mesh(new THREE.TorusGeometry(0.135, 0.014, 8, 34), markerMaterial, false, false);
        leg.marker.renderOrder = 20;
        leg.marker.rotation.x = Math.PI / 2;
        this.scene.add(leg.marker);
      }
      leg.marker.visible = value;
    }
    this.materials.shell.transparent = value;
    this.materials.shell.opacity = value ? 0.18 : 1;
    this.materials.orange.transparent = value;
    this.materials.orange.opacity = value ? 0.48 : 1;
    this.materials.shell.needsUpdate = true;
    this.materials.orange.needsUpdate = true;
  }
}
