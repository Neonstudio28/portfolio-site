// Loading cover: a blurred still of the balcony with a shimmering character grid over its bright areas.
// The grid is drawn once into a few canvases; all motion is CSS opacity, so it stays smooth while the
// main thread is busy building the scene.
const GLYPHS = ['/', '+', '+', '*', '=', '*', '2', '=', 't', '2'];
const LAYERS = 3;
const CELL = 15;

export function createAsciiLoader(host, stillUrl) {
  const layers = Array.from({ length: LAYERS }, (_, index) => {
    const canvas = document.createElement('canvas');
    canvas.className = 'ascii-layer';
    canvas.style.setProperty('--i', index);
    host.appendChild(canvas);
    return canvas;
  });
  const still = new Image();
  const sample = document.createElement('canvas');
  const sampleContext = sample.getContext('2d', { willReadFrequently: true });

  const draw = () => {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (!still.naturalWidth || !width || !height) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const columns = Math.ceil(width / CELL);
    const rows = Math.ceil(height / CELL);
    // Sample the still with the same "cover" fit the backdrop uses.
    const scale = Math.max(width / still.naturalWidth, height / still.naturalHeight);
    const sourceWidth = width / scale;
    const sourceHeight = height / scale;
    sample.width = columns;
    sample.height = rows;
    sampleContext.drawImage(still, (still.naturalWidth - sourceWidth) / 2, (still.naturalHeight - sourceHeight) / 2, sourceWidth, sourceHeight, 0, 0, columns, rows);
    const pixels = sampleContext.getImageData(0, 0, columns, rows).data;
    const contexts = layers.map(canvas => {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      const context = canvas.getContext('2d');
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.font = `500 ${CELL - 2}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      return context;
    });
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const offset = (row * columns + column) * 4;
        const red = pixels[offset], green = pixels[offset + 1], blue = pixels[offset + 2];
        const light = (.299 * red + .587 * green + .114 * blue) / 255;
        // The still is dark except for its light sources, so characters gather around the glows.
        const energy = Math.min(1, Math.max(0, light - .2) * 2.1);
        if (energy < .1 + Math.random() * .12) continue;
        const x = (column + .5) * CELL;
        const y = (row + .5) * CELL;
        for (const context of contexts) {
          if (Math.random() > .35 + energy * .6) continue;
          const level = Math.min(GLYPHS.length - 1, Math.floor((energy * .8 + Math.random() * .35) * GLYPHS.length));
          context.fillStyle = `rgba(${Math.round(232 + red * .09)}, ${Math.round(226 + green * .09)}, ${Math.round(205 + blue * .12)}, ${Math.min(1, .16 + energy * 1.05)})`;
          context.fillText(GLYPHS[level], x, y);
        }
      }
    }
  };

  still.onload = draw;
  still.src = stillUrl;
  let resizeTimer = 0;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(draw, 150);
  };
  addEventListener('resize', onResize);
  return {
    destroy() {
      clearTimeout(resizeTimer);
      removeEventListener('resize', onResize);
    }
  };
}
