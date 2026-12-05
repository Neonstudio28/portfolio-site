import { createNeonGlyphs } from './neon-glyphs.js';

// Renders the glyph field in a worker where the browser allows it, so it keeps
// animating while the main thread is busy building the balcony.
export function createNeonLoader(host) {
  const canvas = document.createElement('canvas');
  canvas.className = 'neon-glyphs';
  host.prepend(canvas);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const size = () => ({ width: host.clientWidth, height: host.clientHeight, devicePixelRatio });
  let resolveWhite;
  const white = new Promise(resolve => (resolveWhite = resolve));
  let send = () => {};
  let worker = null;
  let local = null;

  if (canvas.transferControlToOffscreen && typeof Worker === 'function') {
    try {
      worker = new Worker(new URL('./neon-glyphs-worker.js', import.meta.url), { type: 'module' });
      const offscreen = canvas.transferControlToOffscreen();
      worker.onmessage = ({ data }) => resolveWhite(data === 'white');
      worker.onerror = () => resolveWhite(false);
      worker.postMessage({ type: 'init', canvas: offscreen, reduceMotion, ...size() }, [offscreen]);
      send = message => worker.postMessage(message);
    } catch {
      worker = null;
      resolveWhite(false);
    }
  } else {
    local = createNeonGlyphs(canvas, { reduceMotion, onWhite: () => resolveWhite(true) });
    if (local) {
      local.resize(host.clientWidth, host.clientHeight, devicePixelRatio);
      send = message => {
        if (message.type === 'resize') local.resize(message.width, message.height, message.devicePixelRatio);
        else if (message.type === 'progress') local.setProgress(message.value);
        else if (message.type === 'finish') local.finish();
        else local.destroy();
      };
    } else {
      resolveWhite(false);
    }
  }

  const onResize = () => send({ type: 'resize', ...size() });
  addEventListener('resize', onResize);

  return {
    progress: value => send({ type: 'progress', value }),
    // Resolves true once the field has blown out to full white, false if it cannot.
    whiteout(timeout) {
      send({ type: 'finish' });
      return Promise.race([white, new Promise(resolve => setTimeout(resolve, timeout, false))]);
    },
    destroy() {
      removeEventListener('resize', onResize);
      send({ type: 'destroy' });
      send = () => {};
    }
  };
}
