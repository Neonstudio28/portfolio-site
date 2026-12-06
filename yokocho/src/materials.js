import * as THREE from 'three';
import { canvasTexture, noiseTexture } from './utils.js';

export function createMaterials() {
  const uniforms = {
    time: { value: 0 },
    wind: { value: new THREE.Vector2(0.34, 0.12) },
    rainIntensity: { value: 0.82 },
    lightning: { value: 0 }
  };

  const asphaltNoise = noiseTexture(256, 24, 0.52, 118);
  asphaltNoise.repeat.set(8, 48);
  const asphalt = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#101820'),
    roughness: 0.23,
    metalness: 0.08,
    map: asphaltNoise,
    bumpMap: asphaltNoise,
    bumpScale: 0.035
  });
  asphalt.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.time;
    shader.uniforms.uRain = uniforms.rainIntensity;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorldPosition;');
    shader.vertexShader = shader.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorldPosition;\nuniform float uTime;\nuniform float uRain;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float laneFade = smoothstep(4.2, 0.5, abs(vWorldPosition.x));
      float drainage = smoothstep(0.16, 0.0, abs(abs(vWorldPosition.x) - 2.58));
      float reflectionBand = pow(max(0.0, 1.0 - abs(vWorldPosition.x) / 3.8), 2.0);
      float movingSheen = 0.5 + 0.5 * sin(vWorldPosition.z * 0.54 + uTime * 0.72 + sin(vWorldPosition.x * 2.1));
      vec3 wetBlue = vec3(0.055, 0.105, 0.16);
      vec3 neonPink = vec3(0.45, 0.035, 0.20);
      vec3 neonCyan = vec3(0.02, 0.24, 0.32);
      vec3 reflected = mix(neonCyan, neonPink, smoothstep(-1.8, 1.8, vWorldPosition.x));
      diffuseColor.rgb = mix(diffuseColor.rgb, wetBlue, 0.38 * laneFade);
      diffuseColor.rgb += reflected * reflectionBand * (0.06 + 0.07 * movingSheen) * uRain;
      diffuseColor.rgb += vec3(0.025, 0.04, 0.05) * drainage;
    `);
  };

  const concreteNoise = noiseTexture(192, 3, 0.36, 150);
  concreteNoise.repeat.set(1.5, 4);
  const facade = new THREE.MeshStandardMaterial({
    color: '#323842',
    roughness: 0.82,
    metalness: 0.02,
    map: concreteNoise,
    bumpMap: concreteNoise,
    bumpScale: 0.018,
    emissive: '#07111b',
    emissiveIntensity: 0.12
  });

  const facadeDark = facade.clone();
  facadeDark.color = new THREE.Color('#303844');
  const facadeWarm = facade.clone();
  facadeWarm.color = new THREE.Color('#5a5048');
  const facadeTile = facade.clone();
  facadeTile.color = new THREE.Color('#405a64');
  facade.color = new THREE.Color('#46505c');

  const windowTextureWarm = canvasTexture(96, 144, (ctx, w, h) => {
    ctx.fillStyle = '#090d12';
    ctx.fillRect(0, 0, w, h);
    const gradient = ctx.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, '#ffe2ae');
    gradient.addColorStop(0.58, '#d98b55');
    gradient.addColorStop(1, '#3d2630');
    ctx.fillStyle = gradient;
    ctx.fillRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = 'rgba(5,8,12,.82)';
    ctx.fillRect(w / 2 - 3, 6, 6, h - 12);
    ctx.fillRect(6, h / 2 - 3, w - 12, 6);
    ctx.fillStyle = 'rgba(255,255,255,.2)';
    ctx.fillRect(12, 12, 16, h - 24);
  });
  const windowTextureCool = canvasTexture(96, 144, (ctx, w, h) => {
    ctx.fillStyle = '#070b10';
    ctx.fillRect(0, 0, w, h);
    const gradient = ctx.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, '#bdeeff');
    gradient.addColorStop(0.52, '#4d8bad');
    gradient.addColorStop(1, '#182235');
    ctx.fillStyle = gradient;
    ctx.fillRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = 'rgba(5,8,12,.84)';
    ctx.fillRect(w / 2 - 3, 6, 6, h - 12);
    ctx.fillRect(6, h / 2 - 3, w - 12, 6);
  });
  const windowTextureDark = canvasTexture(96, 144, (ctx, w, h) => {
    ctx.fillStyle = '#070b10';
    ctx.fillRect(0, 0, w, h);
    const gradient = ctx.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, '#24394b');
    gradient.addColorStop(0.45, '#101b29');
    gradient.addColorStop(1, '#070b12');
    ctx.fillStyle = gradient;
    ctx.fillRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = 'rgba(160,220,255,.11)';
    ctx.fillRect(13, 12, 12, h - 24);
    ctx.fillStyle = 'rgba(3,6,10,.9)';
    ctx.fillRect(w / 2 - 3, 6, 6, h - 12);
    ctx.fillRect(6, h / 2 - 3, w - 12, 6);
  });
  const windowLitWarm = new THREE.MeshBasicMaterial({ map: windowTextureWarm });
  const windowLitCool = new THREE.MeshBasicMaterial({ map: windowTextureCool });
  const windowDark = new THREE.MeshStandardMaterial({ map: windowTextureDark, color: '#b8c7d8', roughness: 0.22, metalness: 0.18 });

  const indicatorGreen = new THREE.MeshBasicMaterial({ color: '#78ffb4' });
  const indicatorAmber = new THREE.MeshBasicMaterial({ color: '#ffbd66' });
  const lampWarm = new THREE.MeshBasicMaterial({ color: '#ffbd66' });
  const blackMetal = new THREE.MeshStandardMaterial({ color: '#101419', roughness: 0.45, metalness: 0.65 });
  const paintedMetal = new THREE.MeshStandardMaterial({ color: '#273344', roughness: 0.36, metalness: 0.48 });
  const rust = new THREE.MeshStandardMaterial({ color: '#593b2c', roughness: 0.88, metalness: 0.18 });
  const plasticRed = new THREE.MeshStandardMaterial({ color: '#8e1e2f', roughness: 0.48, metalness: 0.02 });
  const plasticBlue = new THREE.MeshStandardMaterial({ color: '#173d63', roughness: 0.44, metalness: 0.02 });
  const plasticWhite = new THREE.MeshStandardMaterial({ color: '#ccd4d6', roughness: 0.38, metalness: 0.01 });
  const rubber = new THREE.MeshStandardMaterial({ color: '#050607', roughness: 0.8, metalness: 0.02 });
  const wood = new THREE.MeshStandardMaterial({ color: '#5f3f28', roughness: 0.68, metalness: 0.01 });
  const paper = new THREE.MeshStandardMaterial({ color: '#f2dfb7', roughness: 0.78, metalness: 0.0 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#a9d7e6',
    roughness: 0.08,
    metalness: 0,
    transmission: 0.24,
    transparent: true,
    opacity: 0.34,
    ior: 1.42,
    thickness: 0.04,
    envMapIntensity: 1.8
  });
  const warmGlass = new THREE.MeshPhysicalMaterial({
    color: '#c98250',
    roughness: 0.18,
    metalness: 0,
    transparent: true,
    opacity: 0.3,
    emissive: '#ff7a28',
    emissiveIntensity: 0.34
  });

  const puddle = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vUv = uv;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vWorld;
      uniform float time;
      uniform float rainIntensity;
      void main() {
        vec2 centered = vUv - 0.5;
        float d = length(centered * vec2(1.2, 1.0));
        float edge = smoothstep(0.5, 0.35, d);
        float rippleA = sin(d * 52.0 - time * 5.1) * 0.5 + 0.5;
        float rippleB = sin((centered.x - centered.y) * 42.0 + time * 3.3) * 0.5 + 0.5;
        float ripple = (rippleA * 0.65 + rippleB * 0.35) * rainIntensity;
        float neonSide = smoothstep(-2.8, 2.8, vWorld.x);
        vec3 cyan = vec3(0.06, 0.48, 0.68);
        vec3 pink = vec3(0.78, 0.06, 0.28);
        vec3 amber = vec3(0.72, 0.32, 0.07);
        vec3 reflected = mix(cyan, pink, neonSide);
        reflected = mix(reflected, amber, 0.24 + 0.18 * sin(vWorld.z * 0.3));
        float streak = pow(max(0.0, 1.0 - abs(centered.x * 2.4)), 2.1);
        vec3 base = vec3(0.018, 0.035, 0.055);
        vec3 color = base + reflected * (0.13 + streak * 0.38) * (0.72 + ripple * 0.22);
        color += vec3(0.12, 0.2, 0.25) * pow(ripple, 9.0) * 0.08;
        float alpha = edge * (0.38 + 0.13 * ripple) * rainIntensity;
        gl_FragColor = vec4(color, alpha);
      }
    `
  });

  const steam = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms,
    vertexShader: `
      attribute float seed;
      varying vec2 vUv;
      varying float vSeed;
      uniform float time;
      void main() {
        vUv = uv;
        vSeed = seed;
        vec3 p = position;
        float rise = fract(time * (0.055 + seed * 0.025) + seed);
        p.y += rise * 1.7;
        p.x += sin(time * 0.38 + seed * 18.0 + rise * 4.0) * 0.2 * rise;
        vec4 world = modelMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying float vSeed;
      uniform float time;
      void main() {
        vec2 c = vUv - 0.5;
        float d = length(c);
        float plume = smoothstep(0.52, 0.05, d);
        float holes = sin((vUv.x + vSeed) * 16.0 + time * 0.6) * sin((vUv.y - vSeed) * 13.0 - time * 0.4);
        float alpha = plume * (0.038 + holes * 0.012);
        gl_FragColor = vec4(vec3(0.42, 0.62, 0.72), alpha);
      }
    `
  });

  const glowTexture = canvasTexture(128, 128, (ctx, w, h) => {
    const gradient = ctx.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.22, 'rgba(255,255,255,.52)');
    gradient.addColorStop(0.58, 'rgba(255,255,255,.13)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
  });

  const glow = new THREE.SpriteMaterial({
    map: glowTexture,
    alphaMap: glowTexture,
    color: '#ffffff',
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  return {
    uniforms,
    asphalt,
    facade,
    facadeDark,
    facadeWarm,
    facadeTile,
    windowLitWarm,
    windowLitCool,
    windowDark,
    indicatorGreen,
    indicatorAmber,
    lampWarm,
    blackMetal,
    paintedMetal,
    rust,
    plasticRed,
    plasticBlue,
    plasticWhite,
    rubber,
    wood,
    paper,
    glass,
    warmGlass,
    puddle,
    steam,
    glowTexture,
    glow
  };
}

export function emissiveSignMaterial(texture, color = '#ffffff', intensity = 1.25) {
  return new THREE.MeshStandardMaterial({
    color: '#111111',
    map: texture,
    emissive: new THREE.Color(color),
    emissiveMap: texture,
    emissiveIntensity: intensity,
    roughness: 0.34,
    metalness: 0.02
  });
}

export function coloredLightMaterial(color, intensity = 1) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity: Math.min(1, intensity) });
}
