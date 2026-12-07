import * as THREE from 'three';
import { clamp } from './utils.js';

const PICKUP = { x: -2.28, z: 7.2, title: 'Ramen counter', action: 'Pick up the order' };
const DROPOFFS = [
  { x: 2.28, z: -12.5, title: 'Blue bar', action: 'Deliver the ramen' },
  { x: -2.2, z: -29.5, title: 'Lantern seats', action: 'Deliver the ramen' },
  { x: 2.24, z: -46.5, title: 'Hotel stoop', action: 'Deliver the ramen' }
];

export class DeliveryGame {
  constructor({ rig, city, scene, audio }) {
    this.rig = rig;
    this.city = city;
    this.scene = scene;
    this.audio = audio;
    this.button = document.getElementById('quest-button');
    this.panel = document.getElementById('quest-panel');
    this.kicker = document.getElementById('quest-kicker');
    this.timer = document.getElementById('quest-timer');
    this.title = document.getElementById('quest-title');
    this.copy = document.getElementById('quest-copy');
    this.progress = document.getElementById('quest-progress');
    this.distance = document.getElementById('quest-distance');
    this.best = document.getElementById('quest-best');
    this.prompt = document.getElementById('quest-prompt');
    this.state = 'idle';
    this.phase = 'pickup';
    this.deliveries = 0;
    this.timeLeft = 150;
    this.totalTime = 150;
    this.bumpCooldown = 0;
    this.bestRun = this.readBest();
    this.beacon = this.createBeacon();
    this.scene.add(this.beacon);
    this.bind();
    this.updateHud();
  }

  bind() {
    this.button.addEventListener('click', () => this.start());
    window.addEventListener('keydown', (event) => {
      const key = event.key.toLowerCase();
      if (key === 'g' && !event.repeat && this.state !== 'active') this.start();
      if (key === 'f' && !event.repeat) this.interact();
    });
  }

  createBeacon() {
    const group = new THREE.Group();
    const beamMaterial = new THREE.MeshBasicMaterial({
      color: '#76e7ff',
      transparent: true,
      opacity: 0.13,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const ringMaterial = new THREE.MeshBasicMaterial({
      color: '#ffbd66',
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 3.8, 36, 1, true), beamMaterial);
    beam.position.y = 1.9;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.018, 8, 48), ringMaterial);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.055;
    group.add(beam, ring);
    group.userData = { beam, ring, beamMaterial, ringMaterial };
    group.visible = false;
    return group;
  }

  readBest() {
    try { return JSON.parse(localStorage.getItem('yokocho-delivery-best') || 'null'); }
    catch { return null; }
  }

  writeBest(result) {
    const better = !this.bestRun || result.deliveries > this.bestRun.deliveries || (result.deliveries === this.bestRun.deliveries && result.remaining > this.bestRun.remaining);
    if (better) {
      this.bestRun = result;
      localStorage.setItem('yokocho-delivery-best', JSON.stringify(result));
    }
  }

  start() {
    this.state = 'active';
    this.phase = 'pickup';
    this.deliveries = 0;
    this.timeLeft = this.totalTime;
    this.rig.setMode('explore');
    this.rig.position.set(0, 2.05, 24);
    this.rig.velocity.set(0, 0, 0);
    this.rig.yaw = 0;
    this.rig.pitch = -0.03;
    this.button.textContent = 'Restart';
    this.button.classList.add('is-active');
    this.panel.hidden = false;
    this.updateHud();
  }

  finish(completed) {
    const remaining = Math.max(0, Math.round(this.timeLeft));
    this.writeBest({ deliveries: this.deliveries, remaining });
    this.state = completed ? 'complete' : 'failed';
    this.button.textContent = 'Run again';
    this.button.classList.remove('is-active');
    this.beacon.visible = false;
    this.prompt.hidden = true;
    this.updateHud();
  }

  target() {
    if (this.phase === 'pickup') return PICKUP;
    return DROPOFFS[this.deliveries % DROPOFFS.length];
  }

  playerDistance(target) {
    return Math.hypot(this.rig.position.x - target.x, this.rig.position.z - target.z);
  }

  interact() {
    if (this.state !== 'active' || this.rig.mode !== 'explore') return;
    const target = this.target();
    if (this.playerDistance(target) > 1.45) {
      this.audio?.cue('error');
      return;
    }
    if (this.phase === 'pickup') {
      this.phase = 'delivery';
      this.audio?.cue('pickup');
    } else {
      this.deliveries++;
      this.audio?.cue(this.deliveries >= DROPOFFS.length ? 'complete' : 'delivery');
      this.phase = 'pickup';
      if (this.deliveries >= DROPOFFS.length) {
        this.finish(true);
        return;
      }
    }
    this.updateHud();
  }

  update(time, dt) {
    this.animateBeacon(time);
    if (this.state !== 'active') return;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.finish(false);
      return;
    }

    this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);
    for (const walker of this.city.root.userData.walkers ?? []) {
      const distance = Math.hypot(this.rig.position.x - walker.position.x, this.rig.position.z - walker.position.z);
      if (distance < 0.68) {
        this.rig.velocity.multiplyScalar(Math.pow(0.05, dt));
        if (this.bumpCooldown <= 0) {
          this.bumpCooldown = 0.8;
          this.audio?.cue('bump');
          document.body.classList.add('quest-bump');
          window.setTimeout(() => document.body.classList.remove('quest-bump'), 170);
        }
      }
    }
    this.updateHud();
  }

  animateBeacon(time) {
    if (!this.beacon.visible) return;
    const pulse = 0.5 + 0.5 * Math.sin(time * 4.2);
    this.beacon.rotation.y = time * 0.7;
    this.beacon.userData.ring.scale.setScalar(1 + pulse * 0.16);
    this.beacon.userData.ringMaterial.opacity = 0.28 + pulse * 0.2;
    this.beacon.userData.beamMaterial.opacity = 0.09 + pulse * 0.055;
  }

  updateHud() {
    if (this.state === 'idle') {
      this.panel.hidden = true;
      this.beacon.visible = false;
      this.best.textContent = this.bestRun ? `best ${this.bestRun.deliveries}/3 · ${this.bestRun.remaining}s left` : 'best —';
      return;
    }

    this.panel.hidden = false;
    const minutes = Math.floor(this.timeLeft / 60);
    const seconds = Math.max(0, Math.floor(this.timeLeft % 60));
    this.timer.textContent = `${minutes}:${String(seconds).padStart(2, '0')}`;
    this.progress.style.width = `${clamp(this.timeLeft / this.totalTime, 0, 1) * 100}%`;
    this.best.textContent = this.bestRun ? `best ${this.bestRun.deliveries}/3 · ${this.bestRun.remaining}s left` : 'best —';

    if (this.state === 'complete') {
      this.kicker.textContent = 'Delivery complete';
      this.title.textContent = `${this.deliveries}/3 orders delivered`;
      this.copy.textContent = 'The lane keeps moving. Press G or Run again to beat your time.';
      this.distance.textContent = 'finished';
      return;
    }
    if (this.state === 'failed') {
      this.kicker.textContent = 'Delivery failed';
      this.title.textContent = `${this.deliveries}/3 orders delivered`;
      this.copy.textContent = 'The rain won this round. Press G or Run again.';
      this.distance.textContent = 'time out';
      return;
    }

    const target = this.target();
    const distance = this.playerDistance(target);
    this.kicker.textContent = `Midnight delivery · ${this.deliveries}/3`;
    this.title.textContent = this.phase === 'pickup' ? 'Pick up at the ramen counter' : `Deliver to ${target.title}`;
    this.copy.textContent = this.rig.mode === 'explore'
      ? 'Follow the beacon. Umbrellas slow you down.'
      : 'Press E to walk before starting the delivery.';
    this.distance.textContent = `${Math.round(distance)}m`;

    this.beacon.visible = true;
    this.beacon.position.set(target.x, 0, target.z);
    this.beacon.userData.beamMaterial.color.set(this.phase === 'pickup' ? '#76e7ff' : '#ff9fbe');
    this.beacon.userData.ringMaterial.color.set(this.phase === 'pickup' ? '#ffbd66' : '#76e7ff');

    const near = distance < 1.45 && this.rig.mode === 'explore';
    this.prompt.hidden = !near;
    if (near) this.prompt.textContent = `F — ${target.action}`;
  }

  getRainIntensity() {
    if (this.state !== 'active') return 0.82;
    return this.phase === 'delivery' ? 0.96 : 0.88;
  }
}
