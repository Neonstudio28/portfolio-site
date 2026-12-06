import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export function createPostPipeline(renderer, scene, camera) {
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.42, 0.5, 0.28);
  bloom.enabled = !new URLSearchParams(window.location.search).has('nobloom');
  composer.addPass(bloom);

  const grade = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      time: { value: 0 },
      lightning: { value: 0 },
      aberration: { value: 0.0011 },
      grain: { value: 0.009 },
      vignette: { value: 0.34 }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float time;
      uniform float lightning;
      uniform float aberration;
      uniform float grain;
      uniform float vignette;
      varying vec2 vUv;

      float random(vec2 st) {
        return fract(sin(dot(st.xy, vec2(12.9898, 78.233))) * 43758.5453123);
      }

      void main() {
        vec2 centered = vUv - 0.5;
        float dist = length(centered);
        vec2 shift = centered * aberration * (0.6 + dist * 2.2);
        float r = texture2D(tDiffuse, vUv + shift).r;
        vec2 gbUv = vUv - shift * 0.45;
        vec4 base = texture2D(tDiffuse, gbUv);
        vec3 color = vec3(r, base.g, base.b);

        color = pow(color, vec3(0.96, 0.99, 1.04));
        color *= vec3(0.91, 0.98, 1.08);
        color += vec3(0.025, 0.04, 0.065) * lightning;

        float scan = sin(vUv.y * 900.0) * 0.0008;
        float noise = (random(vUv * vec2(1920.0, 1080.0) + fract(time) * 43.0) - 0.5) * grain;
        color += noise + scan;
        float vig = smoothstep(0.92, 0.28, dist);
        color *= mix(1.0 - vignette, 1.0, vig);
        gl_FragColor = vec4(color, base.a);
      }
    `
  });
  composer.addPass(grade);
  const output = new OutputPass();
  composer.addPass(output);

  return {
    composer,
    bloom,
    grade,
    output,
    setSize(width, height) {
      composer.setSize(width, height);
      bloom.setSize(width, height);
    },
    update(time, lightning) {
      grade.uniforms.time.value = time;
      grade.uniforms.lightning.value = lightning;
    }
  };
}
