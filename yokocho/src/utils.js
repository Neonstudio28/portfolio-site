import * as THREE from 'three';

export function mulberry32(seed) {
  let value = seed >>> 0;
  return function random() {
    value += 0x6D2B79F5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick(random, values) {
  return values[Math.floor(random() * values.length)];
}

export function range(random, min, max) {
  return min + (max - min) * random();
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function canvasTexture(width, height, draw, options = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = options.anisotropy ?? 4;
  texture.wrapS = options.wrapS ?? THREE.ClampToEdgeWrapping;
  texture.wrapT = options.wrapT ?? THREE.ClampToEdgeWrapping;
  texture.repeat.copy(options.repeat ?? new THREE.Vector2(1, 1));
  texture.needsUpdate = true;
  return texture;
}

export function noiseTexture(size = 256, seed = 12, contrast = 0.22, base = 128) {
  const random = mulberry32(seed);
  return canvasTexture(size, size, (ctx) => {
    const image = ctx.createImageData(size, size);
    for (let i = 0; i < image.data.length; i += 4) {
      const v = Math.max(0, Math.min(255, base + (random() - 0.5) * 255 * contrast));
      image.data[i] = v;
      image.data[i + 1] = v;
      image.data[i + 2] = v;
      image.data[i + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
  }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
}

export function makeTextSpriteTexture({
  text,
  subtext = '',
  width = 256,
  height = 512,
  vertical = false,
  background = '#111820',
  foreground = '#f6fbff',
  accent = '#ff4fa3',
  border = true,
  font = '700 54px "Hiragino Sans", "Yu Gothic", "Noto Sans JP", system-ui, sans-serif',
  subFont = '500 24px system-ui, sans-serif',
  seed = 1
}) {
  const random = mulberry32(seed);
  return canvasTexture(width, height, (ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, vertical ? 0 : w, vertical ? h : 0);
    gradient.addColorStop(0, background);
    gradient.addColorStop(1, shade(background, -18));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);

    if (border) {
      ctx.strokeStyle = 'rgba(255,255,255,.32)';
      ctx.lineWidth = Math.max(3, w * 0.012);
      ctx.strokeRect(ctx.lineWidth * 1.5, ctx.lineWidth * 1.5, w - ctx.lineWidth * 3, h - ctx.lineWidth * 3);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = foreground;
    ctx.shadowColor = accent;
    ctx.shadowBlur = Math.max(8, w * 0.07);
    ctx.font = font;

    if (vertical) {
      const chars = [...text];
      const lineHeight = Math.min((h - 70) / Math.max(chars.length, 1), w * 0.42);
      const start = h / 2 - lineHeight * (chars.length - 1) / 2;
      chars.forEach((char, index) => {
        ctx.fillText(char, w / 2, start + index * lineHeight);
      });
    } else {
      wrapCenteredText(ctx, text, w / 2, h * (subtext ? 0.42 : 0.5), w * 0.82, parseFontSize(font) * 1.08);
    }

    if (subtext) {
      ctx.shadowBlur = 0;
      ctx.font = subFont;
      ctx.fillStyle = accent;
      ctx.fillText(subtext, w / 2, h * 0.78);
    }

    ctx.shadowBlur = 0;
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = '#000';
    for (let i = 0; i < 24; i++) {
      ctx.fillRect(random() * w, random() * h, random() * 18 + 2, random() * 2 + 0.6);
    }
    ctx.globalAlpha = 1;
  });
}

function parseFontSize(font) {
  const match = font.match(/(\d+(?:\.\d+)?)px/);
  return match ? Number(match[1]) : 40;
}

function wrapCenteredText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = test;
  }
  lines.push(line);
  const start = y - (lines.length - 1) * lineHeight / 2;
  lines.forEach((entry, index) => ctx.fillText(entry, x, start + index * lineHeight));
}

export function shade(hex, amount) {
  const color = new THREE.Color(hex);
  color.offsetHSL(0, 0, amount / 100);
  return `#${color.getHexString()}`;
}

export function createRoundedRectShape(width, height, radius) {
  const x = -width / 2;
  const y = -height / 2;
  const shape = new THREE.Shape();
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

export function irregularDiscGeometry(radius = 1, segments = 32, seed = 1, wobble = 0.18) {
  const random = mulberry32(seed);
  const shape = new THREE.Shape();
  for (let i = 0; i <= segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    const r = radius * (1 + (random() - 0.5) * wobble);
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  return new THREE.ShapeGeometry(shape, segments);
}

export function setObjectLayer(root, layer) {
  root.traverse((object) => object.layers.set(layer));
}

export function formatNumber(value) {
  if (value > 1_000_000) return `${(value / 1_000_000).toFixed(1)}m`;
  if (value > 1_000) return `${(value / 1_000).toFixed(0)}k`;
  return `${value}`;
}
