import * as THREE from 'three';
import { clamp, lerp } from './utils.js';

export class CameraRig {
  constructor(camera, canvas, collision, landmarks) {
    this.camera = camera;
    this.canvas = canvas;
    this.collision = collision;
    this.landmarks = landmarks;
    this.mode = 'cinematic';
    this.position = new THREE.Vector3(0, 2.05, 42);
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = -0.03;
    this.dragYaw = 0;
    this.dragPitch = 0;
    this.keys = new Set();
    this.look = { active: false, id: -1, x: 0, y: 0 };
    this.moveTouch = { active: false, id: -1, x: 0, y: 0, dx: 0, dy: 0 };
    this.touchNub = document.querySelector('#touch-stick i');
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.onModeChange = null;
    this.bind();
  }

  bind() {
    window.addEventListener('keydown', (event) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      const key = event.key.toLowerCase();
      this.keys.add(key);
      if (key === 'e') this.setMode('explore');
      if (key === 'c') this.setMode('cinematic');
      if (['1', '2', '3', '4'].includes(key)) this.jumpToPreset(Number(key) - 1);
    });
    window.addEventListener('keyup', (event) => this.keys.delete(event.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    this.canvas.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'touch') {
        if (event.clientX < window.innerWidth * 0.45 && this.mode === 'explore') {
          this.moveTouch = { active: true, id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0 };
        } else {
          this.look = { active: true, id: event.pointerId, x: event.clientX, y: event.clientY };
        }
      } else {
        this.look = { active: true, id: event.pointerId, x: event.clientX, y: event.clientY };
      }
      this.canvas.setPointerCapture(event.pointerId);
    });
    this.canvas.addEventListener('pointermove', (event) => {
      if (this.look.active && event.pointerId === this.look.id) {
        const dx = event.clientX - this.look.x;
        const dy = event.clientY - this.look.y;
        this.look.x = event.clientX;
        this.look.y = event.clientY;
        this.applyLook(dx, dy);
      }
      if (this.moveTouch.active && event.pointerId === this.moveTouch.id) {
        this.moveTouch.dx = clamp((event.clientX - this.moveTouch.x) / 52, -1, 1);
        this.moveTouch.dy = clamp((event.clientY - this.moveTouch.y) / 52, -1, 1);
      }
    });
    const release = (event) => {
      if (event.pointerId === this.look.id) this.look.active = false;
      if (event.pointerId === this.moveTouch.id) {
        this.moveTouch.active = false;
        this.moveTouch.dx = 0;
        this.moveTouch.dy = 0;
        this.updateTouchNub();
      }
    };
    this.canvas.addEventListener('pointerup', release);
    this.canvas.addEventListener('pointercancel', release);
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  applyLook(dx, dy) {
    const amount = 0.0032;
    if (this.mode === 'explore') {
      this.yaw -= dx * amount;
      this.pitch = clamp(this.pitch - dy * amount, -1.18, 1.05);
    } else {
      this.dragYaw = clamp(this.dragYaw - dx * amount, -0.72, 0.72);
      this.dragPitch = clamp(this.dragPitch - dy * amount, -0.42, 0.42);
    }
  }

  setMode(mode) {
    if (this.mode === mode) return;
    if (mode === 'explore') {
      const direction = new THREE.Vector3();
      this.camera.getWorldDirection(direction);
      this.yaw = Math.atan2(direction.x, -direction.z);
      this.pitch = Math.asin(clamp(direction.y, -1, 1));
      this.position.copy(this.camera.position);
    }
    this.mode = mode;
    this.onModeChange?.(mode);
  }

  jumpToPreset(index) {
    const keys = ['entrance', 'ramen', 'lanterns', 'crossing'];
    const target = this.landmarks[keys[index]];
    if (!target) return;
    this.position.copy(target);
    this.setMode('explore');
    this.yaw = 0;
    this.pitch = -0.02;
  }

  update(time, dt) {
    if (this.mode === 'cinematic') this.updateCinematic(time, dt);
    else this.updateExplore(time, dt);
  }

  updateTouchNub() {
    if (!this.touchNub) return;
    const x = this.moveTouch.dx * 24;
    const y = this.moveTouch.dy * 24;
    this.touchNub.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
  }

  updateCinematic(time, dt) {
    const loop = this.reducedMotion ? 0.02 : (1 - Math.cos(time * 0.045 + 0.05)) * 0.5;
    const z = lerp(42, -56, loop);
    const x = Math.sin(time * 0.11) * 0.62 + Math.sin(z * 0.17) * 0.24;
    const y = 2.05 + Math.sin(time * 0.17) * 0.12 + Math.sin(z * 0.09) * 0.16;
    this.dragYaw = lerp(this.dragYaw, 0, dt * 0.11);
    this.dragPitch = lerp(this.dragPitch, 0, dt * 0.11);
    this.camera.position.set(x, y, z);
    const target = new THREE.Vector3(
      x * 0.35 + Math.sin(this.dragYaw) * 9,
      1.74 + this.dragPitch * 7 + Math.sin(time * 0.09) * 0.22,
      z - 13
    );
    this.camera.lookAt(target);
    this.camera.rotation.z += Math.sin(time * 0.07) * 0.012;
  }

  updateExplore(time, dt) {
    const forwardAmount = (this.keys.has('w') || this.keys.has('arrowup') ? 1 : 0) - (this.keys.has('s') || this.keys.has('arrowdown') ? 1 : 0) - this.moveTouch.dy;
    const sideAmount = (this.keys.has('d') || this.keys.has('arrowright') ? 1 : 0) - (this.keys.has('a') || this.keys.has('arrowleft') ? 1 : 0) + this.moveTouch.dx;
    const running = this.keys.has('shift');
    const speed = running ? 5.2 : 2.65;
    const forward = new THREE.Vector3(Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, Math.sin(this.yaw));
    const wish = new THREE.Vector3();
    wish.addScaledVector(forward, forwardAmount);
    wish.addScaledVector(right, sideAmount);
    if (wish.lengthSq() > 1) wish.normalize();

    const acceleration = wish.multiplyScalar(speed * 8.5);
    this.velocity.addScaledVector(acceleration, dt);
    this.velocity.multiplyScalar(Math.pow(0.0009, dt));
    if (this.velocity.length() > speed) this.velocity.setLength(speed);
    this.position.addScaledVector(this.velocity, dt);

    this.position.x = clamp(this.position.x, this.collision.minX, this.collision.maxX);
    this.position.z = clamp(this.position.z, this.collision.minZ, this.collision.maxZ);
    for (const obstacle of this.collision.obstacles) {
      const dx = this.position.x - obstacle.x;
      const dz = this.position.z - obstacle.z;
      const dist = Math.hypot(dx, dz);
      if (dist < obstacle.radius && dist > 0.0001) {
        const push = (obstacle.radius - dist) / dist;
        this.position.x += dx * push;
        this.position.z += dz * push;
      }
    }

    this.updateTouchNub();
    const moving = Math.min(1, this.velocity.length() / 2.2);
    const bob = this.reducedMotion ? 0 : Math.sin(time * 8.5) * 0.025 * moving;
    this.camera.position.set(this.position.x, 1.66 + bob, this.position.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }
}
