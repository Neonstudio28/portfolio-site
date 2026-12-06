import * as THREE from 'three';
import { mulberry32, range } from './utils.js';

export class RainSystem {
  constructor(materials, { maxDrops = 3800, maxSplashes = 360 } = {}) {
    this.materials = materials;
    this.group = new THREE.Group();
    this.group.name = 'GPU rain and splash field';
    this.maxDrops = maxDrops;
    this.maxSplashes = maxSplashes;
    this.dropGeometryA = createDropGeometry(maxDrops, 3, false);
    this.dropGeometryB = createDropGeometry(maxDrops, 19, true);
    this.dropMaterial = createDropMaterial(materials.uniforms);
    this.dropsA = new THREE.Mesh(this.dropGeometryA, this.dropMaterial);
    this.dropsB = new THREE.Mesh(this.dropGeometryB, this.dropMaterial);
    this.dropsA.frustumCulled = false;
    this.dropsB.frustumCulled = false;
    this.dropsA.renderOrder = 8;
    this.dropsB.renderOrder = 8;
    this.group.add(this.dropsA, this.dropsB);

    this.splashGeometry = createSplashGeometry(maxSplashes, 71);
    this.splashMaterial = createSplashMaterial(materials.uniforms);
    this.splashes = new THREE.Mesh(this.splashGeometry, this.splashMaterial);
    this.splashes.frustumCulled = false;
    this.splashes.renderOrder = 6;
    this.group.add(this.splashes);
    this.setQuality('high');
  }

  setQuality(quality) {
    const dropRatio = quality === 'low' ? 0.34 : quality === 'medium' ? 0.62 : 1;
    const splashRatio = quality === 'low' ? 0.28 : quality === 'medium' ? 0.6 : 1;
    this.dropGeometryA.instanceCount = Math.floor(this.maxDrops * dropRatio);
    this.dropGeometryB.instanceCount = Math.floor(this.maxDrops * dropRatio);
    this.splashGeometry.instanceCount = Math.floor(this.maxSplashes * splashRatio);
  }

  update(time, intensity = 0.82) {
    this.materials.uniforms.rainIntensity.value = intensity;
  }
}

function createDropGeometry(count, seed, orthogonal) {
  const random = mulberry32(seed);
  const base = new THREE.PlaneGeometry(0.018, 0.74, 1, 1);
  if (orthogonal) base.rotateY(Math.PI / 2);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = base.index;
  geometry.attributes.position = base.attributes.position;
  geometry.attributes.uv = base.attributes.uv;
  const offsets = new Float32Array(count * 3);
  const data = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    offsets[i * 3] = range(random, -5.8, 5.8);
    offsets[i * 3 + 1] = range(random, 0, 10.5);
    offsets[i * 3 + 2] = range(random, -74, 42);
    data[i * 3] = range(random, 6.5, 10.8);
    data[i * 3 + 1] = range(random, 0.58, 1.25);
    data[i * 3 + 2] = random();
  }
  geometry.setAttribute('offset', new THREE.InstancedBufferAttribute(offsets, 3));
  geometry.setAttribute('dropData', new THREE.InstancedBufferAttribute(data, 3));
  geometry.instanceCount = count;
  return geometry;
}

function createDropMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: sharedUniforms,
    vertexShader: `
      attribute vec3 offset;
      attribute vec3 dropData;
      varying vec2 vUv;
      varying float vFade;
      uniform float time;
      uniform vec2 wind;
      uniform float rainIntensity;
      void main() {
        vUv = uv;
        float speed = dropData.x;
        float scale = dropData.y;
        float seed = dropData.z;
        float height = 10.5;
        float fall = mod(offset.y - time * speed, height);
        vec3 base = vec3(offset.x, fall, offset.z);
        base.x += wind.x * time * 0.5 + sin(seed * 43.0 + time * 0.3) * 0.08;
        base.z += wind.y * time * 0.32;
        base.x = mod(base.x + 5.8, 11.6) - 5.8;
        base.z = mod(base.z + 74.0, 116.0) - 74.0;
        vec3 p = position;
        p.y *= scale;
        p.x += p.y * wind.x * 0.16;
        p.z += p.y * wind.y * 0.12;
        vec3 world = base + p;
        vFade = smoothstep(0.0, 0.8, fall) * smoothstep(height, height - 1.2, fall) * rainIntensity;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying float vFade;
      void main() {
        float core = pow(max(0.0, 1.0 - abs(vUv.x - 0.5) * 2.0), 2.4);
        float taper = smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.58, vUv.y);
        float alpha = core * taper * 0.24 * vFade;
        gl_FragColor = vec4(vec3(0.55, 0.76, 0.9), alpha);
      }
    `
  });
}

function createSplashGeometry(count, seed) {
  const random = mulberry32(seed);
  const base = new THREE.PlaneGeometry(0.24, 0.24, 1, 1);
  base.rotateX(-Math.PI / 2);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = base.index;
  geometry.attributes.position = base.attributes.position;
  geometry.attributes.uv = base.attributes.uv;
  const offsets = new Float32Array(count * 3);
  const data = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    offsets[i * 3] = range(random, -2.7, 2.7);
    offsets[i * 3 + 1] = 0.045;
    offsets[i * 3 + 2] = range(random, -66, 38);
    data[i * 2] = random();
    data[i * 2 + 1] = range(random, 0.7, 1.5);
  }
  geometry.setAttribute('offset', new THREE.InstancedBufferAttribute(offsets, 3));
  geometry.setAttribute('splashData', new THREE.InstancedBufferAttribute(data, 2));
  geometry.instanceCount = count;
  return geometry;
}

function createSplashMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: sharedUniforms,
    vertexShader: `
      attribute vec3 offset;
      attribute vec2 splashData;
      varying vec2 vUv;
      varying float vPhase;
      varying float vLife;
      uniform float time;
      uniform float rainIntensity;
      void main() {
        vUv = uv;
        float rate = 0.68 * splashData.y;
        float phase = fract(time * rate + splashData.x);
        vPhase = phase;
        vLife = rainIntensity;
        vec3 p = position * (0.42 + phase * 0.88);
        vec3 world = offset + p;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying float vPhase;
      varying float vLife;
      void main() {
        vec2 c = vUv - 0.5;
        float d = length(c) * 2.0;
        float ring = smoothstep(0.12, 0.0, abs(d - (0.28 + vPhase * 0.56)));
        float alpha = ring * (1.0 - vPhase) * 0.075 * vLife;
        gl_FragColor = vec4(vec3(0.42, 0.69, 0.84), alpha);
      }
    `
  });
}
