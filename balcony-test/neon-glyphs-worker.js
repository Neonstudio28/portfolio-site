import { createNeonGlyphs } from './neon-glyphs.js';

let glyphs = null;

self.onmessage = ({ data }) => {
  if (data.type === 'init') {
    glyphs = createNeonGlyphs(data.canvas, {
      reduceMotion: data.reduceMotion,
      onWhite: () => self.postMessage('white')
    });
    if (!glyphs) {
      self.postMessage('failed');
      return;
    }
    glyphs.resize(data.width, data.height, data.devicePixelRatio);
  } else if (!glyphs) {
    return;
  } else if (data.type === 'resize') {
    glyphs.resize(data.width, data.height, data.devicePixelRatio);
  } else if (data.type === 'progress') {
    glyphs.setProgress(data.value);
  } else if (data.type === 'finish') {
    glyphs.finish();
  } else if (data.type === 'destroy') {
    glyphs.destroy();
    self.close();
  }
};
