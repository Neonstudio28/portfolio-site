// Full-screen supernova: a red supergiant swells into view, its core collapses,
// and the blast saturates the whole frame to white.

export const APPROACH_SECONDS = 1.5;
const UNSTABLE_SECONDS = 0.75;
const BLAST_AT = APPROACH_SECONDS + UNSTABLE_SECONDS;
export const WHITEOUT_SECONDS = BLAST_AT + 0.9;

const VERTEX = `#version 300 es
in vec2 aPosition;
void main() { gl_Position = vec4(aPosition, 0.0, 1.0); }`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uResolution;
uniform float uTime;
out vec4 outColor;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}

float fbm(vec3 p) {
  float sum = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += amplitude * noise(p);
    p = p * 2.03 + 11.7;
    amplitude *= 0.5;
  }
  return sum / 0.9375;
}

void main() {
  float pixel = 1.0 / min(uResolution.x, uResolution.y);
  vec2 uv = (gl_FragCoord.xy - 0.5 * uResolution) * pixel;
  float r = length(uv);
  vec2 dir = uv / max(r, 1e-4);
  float t = uTime;
  float approach = clamp(t / ${APPROACH_SECONDS.toFixed(2)}, 0.0, 1.0);
  float unstable = clamp((t - ${APPROACH_SECONDS.toFixed(2)}) / ${UNSTABLE_SECONDS.toFixed(2)}, 0.0, 1.0);
  float blast = max(t - ${BLAST_AT.toFixed(2)}, 0.0);

  // Core collapse: the star shudders, shrinks and heats from orange to blue-white.
  float collapse = smoothstep(0.55, 1.0, unstable);
  float radius = 0.003 + 0.165 * pow(approach, 3.0);
  radius *= 1.0 + 0.035 * sin(unstable * 46.0) * unstable * (1.0 - collapse);
  radius *= mix(1.0, 0.34, collapse * collapse);
  float heat = collapse;
  float starLife = 1.0 - smoothstep(0.0, 0.12, blast);

  vec3 energy = vec3(0.0);

  // Photosphere: convection cells on a sphere, with limb darkening.
  float disc = smoothstep(radius, radius - 1.5 * pixel, r);
  if (disc > 0.0) {
    vec2 p = uv / radius;
    float z = sqrt(max(1.0 - dot(p, p), 0.0));
    vec3 n = vec3(p, z);
    float spin = t * 0.12;
    n.xz = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * n.xz;
    float cells = fbm(n * 2.6 + vec3(0.0, t * 0.18, 0.0));
    float grain = fbm(n * 8.5 + vec3(t * 0.35));
    float temperature = cells * 1.25 + grain * 0.45 - 0.3 + unstable * 0.35;
    vec3 surface = mix(vec3(0.5, 0.06, 0.005), vec3(1.0, 0.36, 0.04), smoothstep(0.2, 0.62, temperature));
    surface = mix(surface, vec3(1.0, 0.82, 0.42), smoothstep(0.62, 1.05, temperature));
    surface *= (0.3 + 0.7 * pow(z, 0.55)) * 2.1;
    surface = mix(surface, vec3(0.72, 0.86, 1.0) * 5.0, heat);
    energy += surface * disc * starLife;
  }

  // Corona and ragged outflow around the limb.
  float outside = max(r - radius, 0.0);
  float wisps = fbm(vec3(dir * 2.4, outside * 1.6 / max(radius, 0.01) - t * 0.5));
  float corona = exp(-outside / (radius * (0.22 + 0.5 * wisps))) * 0.75 + radius * radius * 0.5 / (r * r + 1e-4);
  vec3 coronaTint = mix(vec3(1.0, 0.36, 0.07), vec3(0.6, 0.78, 1.0), heat);
  energy += coronaTint * corona * (1.0 - disc) * (1.0 + 2.5 * heat) * starLife * smoothstep(0.0, 0.25, approach);

  // Detonation: white-hot core, turbulent ejecta behind a ragged shock front.
  if (blast > 0.0) {
    float gain = 0.03 * (exp(blast * 12.0) - 1.0);
    energy += vec3(0.82, 0.9, 1.0) * gain * 0.014 / (r * r + 0.0004);
    energy += vec3(0.9, 0.95, 1.0) * gain * 0.0012 / ((abs(uv.y) + 0.002) * (1.0 + 5.0 * uv.x * uv.x));

    float front = 0.05 + 1.9 * pow(blast, 0.7);
    float depth = r / front;
    float clumps = fbm(vec3(dir * 3.4, depth * 2.6 - blast * 1.8));
    float filaments = fbm(vec3(dir * 10.0, depth * 5.0 - blast * 2.6));
    front *= 0.82 + 0.36 * clumps;
    float body = smoothstep(front * 1.06, front * 0.2, r);
    float density = body * (0.25 + 2.6 * clumps * filaments);
    vec3 fire = mix(vec3(1.0, 0.3, 0.05), vec3(1.0, 0.86, 0.6), smoothstep(front, 0.0, r));
    energy += fire * density * (1.6 + blast * 7.0);
    float rim = exp(-pow((r - front) / (0.03 + 0.12 * blast), 2.0));
    energy += vec3(1.0, 0.5, 0.2) * rim * (0.15 + 0.7 * filaments);

    energy += vec3(pow(clamp(blast / 0.85, 0.0, 1.0), 5.0) * 9.0);
  }

  vec3 color = 1.0 - exp(-energy);
  color += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  float alpha = clamp(max(color.r, max(color.g, color.b)), 0.0, 1.0);
  outColor = vec4(clamp(color, 0.0, 1.0), alpha);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
}

/** Returns null when WebGL2 is unavailable so the caller can fall back to a plain fade. */
export function createSupernova(container) {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none';
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
  if (!gl) return null;
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
  gl.bindAttribLocation(program, 0, 'aPosition');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.useProgram(program);
  const uResolution = gl.getUniformLocation(program, 'uResolution');
  const uTime = gl.getUniformLocation(program, 'uTime');
  container.appendChild(canvas);

  let raf = 0;
  return {
    /** Plays once; resolves when the frame is fully white. */
    play(onFrame) {
      const ratio = Math.min(window.devicePixelRatio || 1, 1);
      canvas.width = Math.max(1, Math.round(container.clientWidth * ratio));
      canvas.height = Math.max(1, Math.round(container.clientHeight * ratio));
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uResolution, canvas.width, canvas.height);
      const started = performance.now();
      return new Promise(resolve => {
        const frame = now => {
          const seconds = (now - started) / 1000;
          gl.uniform1f(uTime, seconds);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          onFrame?.(seconds);
          if (seconds >= WHITEOUT_SECONDS) resolve();
          else raf = requestAnimationFrame(frame);
        };
        raf = requestAnimationFrame(frame);
      });
    },
    destroy() {
      cancelAnimationFrame(raf);
      canvas.remove();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  };
}
