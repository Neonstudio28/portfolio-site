// Neon Glyphs background, ported to framework-free WebGL2 from React Bits
// (https://reactbits.dev/backgrounds/neon-glyphs, MIT + Commons Clause, (c) David Haz).
// Pointer interaction is dropped; density is driven by load progress and the
// composite pass gains a whiteout. Runs on the main thread or in a worker.

const MAX_COLORS = 8;
const MAX_CLICKS = 4;
const MAX_STEPS = 56;
const MAX_RENDER_DIM = 1920;
const BLOOM_LEVELS = 6;
const CLICK_SECONDS = 1.6;
const ATLAS_CELL = 64;
const ATLAS_COLUMNS = 16;
const DEFAULT_COLORS = ['#a6f3fa', '#ea6fe0', '#6fd6f7', '#d351b6', '#5aaef0'];
const DEFAULT_CHARACTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*+=<>?!';
const DEFAULT_FONT = '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const SCENE = `#version 300 es
precision highp float;
uniform sampler2D uAtlas;
uniform vec2 uRes;
uniform vec2 uAtlasGrid;
uniform float uCount;
uniform float uCell;
uniform mat3 uBasis;
uniform float uFocal;
uniform float uDepth;
uniform float uTime;
uniform float uGlyphTime;
uniform float uDensity;
uniform float uFlicker;
uniform float uBrightness;
uniform float uSeed;
uniform vec3 uColors[${MAX_COLORS}];
uniform float uColorCount;
uniform vec4 uHover;
uniform vec4 uClicks[${MAX_CLICKS}];
uniform float uIntro;
out vec4 outColor;

float h21(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float h31(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

vec3 pick(float h) {
  return uColors[int(min(floor(h * uColorCount), uColorCount - 1.0))];
}

float glyph(float id, vec2 local, float lod) {
  vec2 q = (floor(clamp(local, 0.0, 0.999) * 14.0) + 0.5) / 14.0;
  float index = min(floor(id * uCount), uCount - 1.0);
  float column = mod(index, uAtlasGrid.x);
  float row = floor(index / uAtlasGrid.x);
  vec2 uv = vec2((column + q.x) / uAtlasGrid.x, (row + 1.0 - q.y) / uAtlasGrid.y);
  return textureLod(uAtlas, uv, lod).a;
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 p = (frag - 0.5 * uRes) / uRes.y;
  vec3 rd = normalize(vec3(p, -uFocal));
  vec3 U = uBasis[0];
  vec3 V = uBasis[1];
  vec3 N = uBasis[2];
  vec3 C = vec3(0.0, 0.0, -uFocal);
  float half_ = 0.5 * uDepth * uCell;
  float dn = dot(rd, N);
  float cn = dot(C, N);
  float tNear = 0.0;
  float tFar = 40.0 * uFocal;
  if (abs(dn) > 1e-5) {
    float ta = (cn - half_) / dn;
    float tb = (cn + half_) / dn;
    tNear = max(min(ta, tb), 0.0);
    tFar = max(ta, tb);
  } else if (abs(cn) > half_) {
    outColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  if (tFar <= tNear) {
    outColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  float stepLen = 0.5 * uCell;
  float count = min(ceil((tFar - tNear) / stepLen), ${MAX_STEPS.toFixed(1)});
  vec3 right = normalize(cross(rd, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, rd);
  float jitter = fract(52.9829189 * fract(dot(frag, vec2(0.06711056, 0.00583715))));
  float t = tNear + stepLen * jitter;
  vec3 P0 = rd * t - C;
  vec3 L = vec3(dot(P0, U), dot(P0, V), dot(P0, N)) / uCell;
  vec3 dL = vec3(dot(rd, U), dot(rd, V), dot(rd, N)) * 0.5;
  float depthScale = uFocal * uRes.y * uCell / max(-rd.z, 0.05);
  vec3 flow = vec3(0.9 * sin(uTime * 0.05), uTime * 0.22, 0.6 * sin(uTime * 0.037));
  vec3 accum = vec3(0.0);

  for (int i = 0; i < ${MAX_STEPS}; i++) {
    if (float(i) >= count) break;
    float tt = t + float(i) * stepLen;
    float layer = floor(L.z);
    vec3 Lp = L + vec3(h21(vec2(layer, 5.3) + uSeed), h21(vec2(layer, 8.1) + uSeed), 0.0) - flow;
    vec3 cell = floor(Lp);
    float appear = clamp((uIntro - abs(cell.x) * 0.012 - abs(cell.y) * 0.016 - h31(cell + uSeed + 19.0) * 0.7) / 0.35, 0.0, 1.0);
    if (appear > 0.0) {
      float cycle = uTime * (0.06 + 0.07 * h31(cell + uSeed + 2.7)) + h31(cell + uSeed + 4.9);
      float slot = floor(cycle);
      float phase = cycle - slot;
      vec3 id = cell + slot * 31.0;
      bool present = h31(id + uSeed + 13.7) < uDensity;
      float power = present ? (1.0 + 1.6 * h31(id + uSeed + 9.0)) * smoothstep(0.0, 0.2, phase) * (1.0 - smoothstep(0.7, 1.0, phase)) : 0.0;
      vec3 color = pick(h31(id + uSeed + 3.0));
      float rate = 4.0;
      if (uHover.w > 0.001) {
        vec2 hv = (cell.xy + 0.5 - uHover.xy) / uHover.z;
        float w = exp(-dot(hv, hv)) * uHover.w;
        if (present) {
          power *= 1.0 + 1.2 * w;
          rate += 10.0 * w;
        } else if (w > 0.02 && h31(cell + uSeed + 63.0) < w * 0.25) {
          present = true;
          power = 1.4 * w;
          rate = 12.0;
        }
      }
      for (int c = 0; c < ${MAX_CLICKS}; c++) {
        vec4 click = uClicks[c];
        if (click.w <= 0.0) continue;
        float reach = length(cell.xy + 0.5 - click.xy) - click.z * 16.0;
        float fade = 1.0 - click.z / ${CLICK_SECONDS.toFixed(1)};
        float ring = exp(-reach * reach / 5.0) * fade * fade;
        if (ring < 0.03) continue;
        if (present) {
          power *= 1.0 + 2.5 * ring;
          color = mix(color, vec3(1.0), 0.4 * ring);
          rate = max(rate, 16.0);
        } else if (h31(cell + uSeed + float(c) * 5.1 + 71.0) < ring * 0.5) {
          present = true;
          power = 2.0 * ring;
          color = mix(color, vec3(1.0), 0.3);
          rate = 16.0;
        }
      }
      if (present && power > 0.001) {
        vec3 bob = 0.1 * sin(uTime * (0.4 + 0.5 * vec3(h31(id + 1.1), h31(id + 2.2), h31(id + 3.3))) + 6.2831 * vec3(h31(id + 4.4), h31(id + 5.5), h31(id + 6.6)));
        vec3 offset = (Lp - cell - 0.5 - bob) / 0.8;
        vec3 world = U * offset.x + V * offset.y + N * offset.z;
        vec2 local = vec2(dot(world, right), dot(world, up)) + 0.5;
        if (local.x > 0.0 && local.x < 1.0 && local.y > 0.0 && local.y < 1.0) {
          float pixels = depthScale / tt * 0.8;
          float lod = clamp(log2(64.0 / max(pixels, 1.0)), 2.0, 6.0);
          float seedHash = h31(id + uSeed + 11.0);
          float charId = h31(id * 1.31 + floor(uGlyphTime * rate + seedHash * 9.0) * 17.17 + uSeed);
          float ink = glyph(charId, local, lod);
          float cover = smoothstep(0.25, 0.45, ink) * ink;
          if (cover > 0.0) {
            float beat = floor(uTime * 3.5 + seedHash * 3.0);
            if (h31(id * 0.73 + beat * 9.13 + uSeed) > 1.0 - uFlicker) {
              power *= 5.5;
              color = mix(color, vec3(1.0), 0.4);
            }
            color = mix(color, pick(fract(seedHash + 0.37 + uTime * 0.05 + Lp.y * 0.012)), 0.25);
            float fog = exp(-tt / uCell * 0.0086);
            accum += color * cover * power * appear * fog * smoothstep(1.5, 4.0, pixels);
          }
        }
      }
    }
    L += dL;
  }

  outColor = vec4(accum * 0.3 * uBrightness, 1.0);
}`;

const DOWN = `#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform vec2 uTexel;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy * 2.0 * uTexel;
  vec3 c = texture(uSource, uv + vec2(-0.5, -0.5) * uTexel).rgb;
  c += texture(uSource, uv + vec2(0.5, -0.5) * uTexel).rgb;
  c += texture(uSource, uv + vec2(-0.5, 0.5) * uTexel).rgb;
  c += texture(uSource, uv + vec2(0.5, 0.5) * uTexel).rgb;
  outColor = vec4(min(c * 0.25, vec3(2.0)), 1.0);
}`;

const BLUR = `#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform vec2 uStep;
uniform vec2 uSize;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec3 c = texture(uSource, uv).rgb * 0.2270270;
  c += texture(uSource, uv + uStep * 1.3846154).rgb * 0.3162162;
  c += texture(uSource, uv - uStep * 1.3846154).rgb * 0.3162162;
  c += texture(uSource, uv + uStep * 3.2307692).rgb * 0.0702703;
  c += texture(uSource, uv - uStep * 3.2307692).rgb * 0.0702703;
  outColor = vec4(c, 1.0);
}`;

const UP = `#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform sampler2D uBase;
uniform vec2 uSize;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  outColor = vec4(texture(uBase, uv).rgb + texture(uSource, uv).rgb * 0.8, 1.0);
}`;

const ACCUM = `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform sampler2D uPrev;
uniform vec2 uRes;
uniform float uGlow;
uniform float uBlend;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec3 bloom = texture(uBloom, uv).rgb;
  vec3 current = texture(uScene, uv).rgb + bloom * uGlow;
  vec3 previous = texture(uPrev, uv).rgb;
  outColor = vec4(mix(previous, current, uBlend), 1.0);
}`;

const COMPOSITE = `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform vec2 uRes;
uniform float uFade;
uniform float uAberration;
uniform float uLightMode;
uniform float uOpacity;
uniform float uWhite;
out vec4 outColor;

float feather(float x, float w) {
  if (w <= 0.0) return 1.0;
  float t = clamp(min(x, 1.0 - x) / w, 0.0, 1.0);
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

float mask(vec2 uv) {
  return feather(uv.x, uFade * 0.34) * feather(uv.y, uFade * 0.44);
}

vec3 lightAt(vec2 uv) {
  return texture(uScene, uv).rgb;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float m = mask(uv);
  vec2 dir = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
  float edge = 1.0 - m;
  vec2 shift = dir * uAberration * (0.004 + 0.05 * edge * edge) / vec2(uRes.x / uRes.y, 1.0);
  vec2 ur = uv + shift;
  vec2 ub = uv - shift;
  vec3 c = vec3(lightAt(ur).r * mask(ur), lightAt(uv).g * m, lightAt(ub).b * mask(ub));
  float peak = max(max(c.r, c.g), c.b);
  if (peak <= 0.0005) {
    outColor = vec4(uWhite);
    return;
  }
  float mapped = peak < 0.75 ? peak : 0.75 + 0.25 * (1.0 - exp(-(peak - 0.75) / 0.25));
  vec3 col = c * (mapped / peak);
  col = mix(col, vec3(mapped), smoothstep(0.9, 2.6, peak) * 0.55);
  float alpha;
  if (uLightMode > 0.5) {
    vec3 hue = c / peak;
    float lum = dot(hue, vec3(0.2126, 0.7152, 0.0722));
    hue = clamp(mix(vec3(lum), hue, 1.7), 0.0, 1.0);
    lum = dot(hue, vec3(0.2126, 0.7152, 0.0722));
    vec3 ink = clamp(hue * (0.46 / max(lum, 0.2)), 0.0, 1.0);
    float lift = max(peak - 0.14, 0.0) / 0.86;
    alpha = (1.0 - exp(-3.2 * lift)) * 0.95;
    col = ink * alpha;
  } else {
    alpha = max(max(col.r, col.g), col.b);
  }
  outColor = mix(vec4(col, alpha) * uOpacity, vec4(1.0), uWhite);
}`;

const SCENE_UNIFORMS = [
  'uAtlas',
  'uRes',
  'uAtlasGrid',
  'uCount',
  'uCell',
  'uBasis',
  'uFocal',
  'uDepth',
  'uTime',
  'uGlyphTime',
  'uDensity',
  'uFlicker',
  'uBrightness',
  'uSeed',
  'uColors',
  'uColorCount',
  'uHover',
  'uClicks',
  'uIntro'
];

const PROGRAMS = {
  scene: { source: SCENE, uniforms: SCENE_UNIFORMS },
  down: { source: DOWN, uniforms: ['uSource', 'uTexel'] },
  blur: { source: BLUR, uniforms: ['uSource', 'uStep', 'uSize'] },
  up: { source: UP, uniforms: ['uSource', 'uBase', 'uSize'] },
  accum: { source: ACCUM, uniforms: ['uScene', 'uBloom', 'uPrev', 'uRes', 'uGlow', 'uBlend'] },
  composite: { source: COMPOSITE, uniforms: ['uScene', 'uRes', 'uFade', 'uAberration', 'uLightMode', 'uOpacity', 'uWhite'] }
};

const NAMES = Object.keys(PROGRAMS);

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const compileShader = (gl, type, source) => {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
};

const startProgram = (gl, source) => {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, source);
  const program = vertex && fragment ? gl.createProgram() : null;
  if (!vertex || !fragment || !program) {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    return null;
  }
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  return { program, vertex, fragment };
};

const finishProgram = (gl, job, names) => {
  const { program, vertex, fragment } = job;
  const linked = gl.getProgramParameter(program, gl.LINK_STATUS);
  if (!linked && !gl.isContextLost()) {
    const broken = [vertex, fragment].filter(shader => !gl.getShaderParameter(shader, gl.COMPILE_STATUS));
    if (broken.length) broken.forEach(shader => console.error(gl.getShaderInfoLog(shader)));
    else console.error(gl.getProgramInfoLog(program));
  }
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!linked) {
    gl.deleteProgram(program);
    return null;
  }
  const uniforms = {};
  for (const name of names) uniforms[name] = gl.getUniformLocation(program, name);
  return { program, uniforms };
};

const buildAtlas = (gl, characters, fontFamily) => {
  const list = [...new Set([...characters].filter(char => char.trim()))];
  if (!list.length) list.push('#');
  const columns = Math.min(ATLAS_COLUMNS, list.length);
  const rows = Math.ceil(list.length / columns);
  const canvas =
    typeof OffscreenCanvas === 'function'
      ? new OffscreenCanvas(ATLAS_CELL * columns, ATLAS_CELL * rows)
      : Object.assign(document.createElement('canvas'), { width: ATLAS_CELL * columns, height: ATLAS_CELL * rows });
  const context = canvas.getContext('2d');
  if (context) {
    context.font = `500 ${Math.round(ATLAS_CELL * 0.74)}px ${fontFamily}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = '#fff';
    list.forEach((char, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      context.fillText(char, column * ATLAS_CELL + ATLAS_CELL / 2, row * ATLAS_CELL + ATLAS_CELL / 2 + 2);
    });
  }
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return { texture, count: list.length, grid: [columns, rows] };
};

const planeBasis = (tilt, turn, rotation) => {
  const a = (tilt * Math.PI) / 180;
  const b = (turn * Math.PI) / 180;
  const c = (rotation * Math.PI) / 180;
  const roll = v => [v[0] * Math.cos(c) - v[1] * Math.sin(c), v[0] * Math.sin(c) + v[1] * Math.cos(c), v[2]];
  const pitch = v => [v[0], v[1] * Math.cos(a) + v[2] * Math.sin(a), -v[1] * Math.sin(a) + v[2] * Math.cos(a)];
  const yaw = v => [v[0] * Math.cos(b) + v[2] * Math.sin(b), v[1], -v[0] * Math.sin(b) + v[2] * Math.cos(b)];
  const apply = v => yaw(pitch(roll(v)));
  return [apply([1, 0, 0]), apply([0, 1, 0]), apply([0, 0, 1])];
};


const SETTINGS = {
  cellSize: 22,
  depth: 12,
  tilt: 25,
  turn: 0,
  perspective: 60,
  sway: 0.5,
  speed: 0.15,
  trails: 0.25,
  glow: 0.75,
  flicker: 0.5,
  scramble: 0.5,
  fade: 0.4,
  aberration: 0.5
};
const MIN_DENSITY = 0.03;
const LOADED_DENSITY = 0.5;
const WHITEOUT_SECONDS = 1.7;

const smooth = (edge0, edge1, value) => {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

const hexToRgb = hex => [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255);

export function createNeonGlyphs(canvas, { reduceMotion = false, onWhite = () => {} } = {}) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'default'
  });
  if (!gl) return null;
  const floatTargets = Boolean(gl.getExtension('EXT_color_buffer_float'));
  const programs = {};
  for (const name of NAMES) {
    const job = startProgram(gl, PROGRAMS[name].source);
    const done = job && finishProgram(gl, job, PROGRAMS[name].uniforms);
    if (!done) return null;
    programs[name] = done;
  }
  const vao = gl.createVertexArray();
  const atlas = buildAtlas(gl, DEFAULT_CHARACTERS, DEFAULT_FONT);
  const colorData = new Float32Array(MAX_COLORS * 3);
  DEFAULT_COLORS.forEach((color, index) => colorData.set(hexToRgb(color), index * 3));
  const clickData = new Float32Array(MAX_CLICKS * 4);
  const state = {
    time: 0,
    glyphTime: 0,
    clock: 0,
    height: 1,
    ratio: 1,
    targets: null,
    flip: 0,
    fresh: true,
    progress: 0,
    density: MIN_DENSITY,
    finishing: false,
    finishClock: 0,
    white: 0,
    whiteSent: false
  };
  let raf = 0;
  let last = 0;
  let alive = true;

  const makeTarget = (width, height) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      floatTargets ? gl.RGBA16F : gl.RGBA8,
      width,
      height,
      0,
      gl.RGBA,
      floatTargets ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
      null
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { texture, framebuffer, width, height };
  };

  const freeTarget = target => {
    gl.deleteTexture(target.texture);
    gl.deleteFramebuffer(target.framebuffer);
  };

  const freeTargets = () => {
    if (!state.targets) return;
    freeTarget(state.targets.scene);
    state.targets.trail.forEach(freeTarget);
    state.targets.levels.forEach(level => {
      freeTarget(level.a);
      freeTarget(level.b);
    });
    state.targets = null;
  };

  const syncTargets = () => {
    const w = canvas.width;
    const h = canvas.height;
    if (state.targets && state.targets.width === w && state.targets.height === h) return;
    freeTargets();
    const quality = Math.min(1, 1.5 / Math.max(state.ratio, 1));
    const sw = Math.max(1, Math.round(w * quality));
    const sh = Math.max(1, Math.round(h * quality));
    const levels = [];
    let lw = sw;
    let lh = sh;
    for (let i = 0; i < BLOOM_LEVELS; i++) {
      lw = Math.max(1, Math.round(lw / 2));
      lh = Math.max(1, Math.round(lh / 2));
      levels.push({ a: makeTarget(lw, lh), b: makeTarget(lw, lh) });
    }
    state.targets = { width: w, height: h, scene: makeTarget(sw, sh), trail: [makeTarget(w, h), makeTarget(w, h)], levels };
    state.flip = 0;
    state.fresh = true;
  };

  const draw = (program, target, width, height) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.framebuffer : null);
    gl.viewport(0, 0, width, height);
    gl.useProgram(program.program);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const bind = (unit, texture) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  };

  const render = dt => {
    if (gl.isContextLost()) return;
    const { scene, down, blur, up, accum, composite } = programs;
    const s = SETTINGS;
    syncTargets();
    const targets = state.targets;
    const w = canvas.width;
    const h = canvas.height;
    const surge = smooth(0, 1.1, state.finishClock);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(vao);

    const tilt = s.tilt + s.sway * 4 * Math.sin(state.clock * 0.17 + 1.1);
    const turn = s.turn + s.sway * 9 * Math.sin(state.clock * 0.11);
    const u = scene.uniforms;
    gl.useProgram(scene.program);
    bind(0, atlas.texture);
    gl.uniform1i(u.uAtlas, 0);
    gl.uniform2f(u.uRes, targets.scene.width, targets.scene.height);
    gl.uniform2f(u.uAtlasGrid, atlas.grid[0], atlas.grid[1]);
    gl.uniform1f(u.uCount, atlas.count);
    gl.uniform1f(u.uCell, s.cellSize / state.height);
    const [U, V, N] = planeBasis(tilt, turn, 0);
    gl.uniformMatrix3fv(u.uBasis, false, [...U, ...V, ...N]);
    gl.uniform1f(u.uFocal, 1 / Math.tan((s.perspective * Math.PI) / 180 / 2));
    gl.uniform1f(u.uDepth, s.depth);
    gl.uniform1f(u.uTime, state.time);
    gl.uniform1f(u.uGlyphTime, state.glyphTime);
    gl.uniform1f(u.uDensity, state.density);
    gl.uniform1f(u.uFlicker, s.flicker * 0.07);
    gl.uniform1f(u.uBrightness, 1 + 5 * surge);
    gl.uniform1f(u.uSeed, 0);
    gl.uniform3fv(u.uColors, colorData);
    gl.uniform1f(u.uColorCount, DEFAULT_COLORS.length);
    gl.uniform4f(u.uHover, 0, 0, 5.5, 0);
    gl.uniform4fv(u.uClicks, clickData);
    gl.uniform1f(u.uIntro, 100);
    draw(scene, targets.scene, targets.scene.width, targets.scene.height);

    let source = targets.scene;
    targets.levels.forEach(level => {
      gl.useProgram(down.program);
      bind(0, source.texture);
      gl.uniform1i(down.uniforms.uSource, 0);
      gl.uniform2f(down.uniforms.uTexel, 1 / source.width, 1 / source.height);
      draw(down, level.a, level.a.width, level.a.height);
      gl.useProgram(blur.program);
      gl.uniform1i(blur.uniforms.uSource, 0);
      gl.uniform2f(blur.uniforms.uSize, level.a.width, level.a.height);
      bind(0, level.a.texture);
      gl.uniform2f(blur.uniforms.uStep, 1 / level.a.width, 0);
      draw(blur, level.b, level.a.width, level.a.height);
      bind(0, level.b.texture);
      gl.uniform2f(blur.uniforms.uStep, 0, 1 / level.a.height);
      draw(blur, level.a, level.a.width, level.a.height);
      source = level.a;
    });
    for (let i = targets.levels.length - 2; i >= 0; i--) {
      const level = targets.levels[i];
      gl.useProgram(up.program);
      bind(0, targets.levels[i + 1].a.texture);
      bind(1, level.a.texture);
      gl.uniform1i(up.uniforms.uSource, 0);
      gl.uniform1i(up.uniforms.uBase, 1);
      gl.uniform2f(up.uniforms.uSize, level.b.width, level.b.height);
      draw(up, level.b, level.b.width, level.b.height);
      const swap = level.a;
      level.a = level.b;
      level.b = swap;
    }

    const read = targets.trail[state.flip];
    const write = targets.trail[1 - state.flip];
    const au = accum.uniforms;
    gl.useProgram(accum.program);
    bind(0, targets.scene.texture);
    bind(1, targets.levels[0].a.texture);
    bind(2, read.texture);
    gl.uniform1i(au.uScene, 0);
    gl.uniform1i(au.uBloom, 1);
    gl.uniform1i(au.uPrev, 2);
    gl.uniform2f(au.uRes, w, h);
    gl.uniform1f(au.uGlow, s.glow * 1.8 * (1 + 2 * surge));
    const tau = s.trails * 0.15;
    gl.uniform1f(au.uBlend, state.fresh ? 1 : 1 - Math.exp(-Math.max(dt, 1 / 240) / tau));
    draw(accum, write, w, h);
    state.flip = 1 - state.flip;
    state.fresh = false;

    const cu = composite.uniforms;
    gl.useProgram(composite.program);
    bind(0, write.texture);
    gl.uniform1i(cu.uScene, 0);
    gl.uniform2f(cu.uRes, w, h);
    gl.uniform1f(cu.uFade, s.fade * (1 - surge));
    gl.uniform1f(cu.uAberration, s.aberration);
    gl.uniform1f(cu.uLightMode, 0);
    gl.uniform1f(cu.uOpacity, 1);
    gl.uniform1f(cu.uWhite, state.white);
    draw(composite, null, w, h);
    gl.bindVertexArray(null);
  };

  const frame = now => {
    raf = 0;
    if (!alive) return;
    const elapsed = last ? Math.min(0.25, (now - last) / 1000) : 0;
    const dt = Math.min(0.05, elapsed);
    last = now;
    if (!reduceMotion) {
      state.clock += dt;
      state.time += dt * SETTINGS.speed;
      state.glyphTime += dt * SETTINGS.scramble;
    }
    if (state.finishing) state.finishClock += elapsed;
    // Density follows load progress, eased so each step arrives as a swell rather than a jump.
    const goal = state.finishing ? 1 : MIN_DENSITY + (LOADED_DENSITY - MIN_DENSITY) * state.progress;
    state.density += (goal - state.density) * (1 - Math.exp(-elapsed / (state.finishing ? 0.3 : 0.7)));
    state.white = smooth(0.55, WHITEOUT_SECONDS, state.finishClock);
    render(dt);
    if (state.white >= 1 && !state.whiteSent) {
      state.whiteSent = true;
      onWhite();
    }
    raf = requestAnimationFrame(frame);
  };

  raf = requestAnimationFrame(frame);

  return {
    resize(width, height, devicePixelRatio) {
      const base = Math.min(devicePixelRatio || 1, 1.5);
      const longest = Math.max(width, height) * base;
      const ratio = longest > MAX_RENDER_DIM ? (base * MAX_RENDER_DIM) / longest : base;
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      state.height = Math.max(1, height);
      state.ratio = canvas.height / state.height;
      state.fresh = true;
    },
    setProgress(value) {
      state.progress = Math.max(state.progress, clamp(value, 0, 1));
    },
    finish() {
      state.finishing = true;
    },
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      if (gl.isContextLost()) return;
      gl.deleteVertexArray(vao);
      freeTargets();
      gl.deleteTexture(atlas.texture);
      NAMES.forEach(name => gl.deleteProgram(programs[name].program));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  };
}
