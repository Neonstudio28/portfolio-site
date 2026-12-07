import { makeTextSpriteTexture } from './utils.js';

export const signCatalog = [
  { id: 'ramen', text: 'ラーメン', subtext: 'ICHIFUJI', vertical: true, background: '#261116', foreground: '#fff2dd', accent: '#ff4b36' },
  { id: 'izakaya', text: '居酒屋', subtext: 'SAKE', vertical: true, background: '#1b1010', foreground: '#ffe9bf', accent: '#ff9c43' },
  { id: 'luna', text: '喫茶 LUNA', subtext: 'COFFEE', vertical: false, background: '#101a2a', foreground: '#dff8ff', accent: '#76e7ff' },
  { id: 'karaoke', text: 'カラオケ', subtext: '88', vertical: true, background: '#250b26', foreground: '#ffe4fb', accent: '#ff4fa3' },
  { id: 'pharmacy', text: '薬局', subtext: 'OPEN', vertical: true, background: '#0e231d', foreground: '#e9fff1', accent: '#63ffc3' },
  { id: 'bar', text: 'BAR NORTH', subtext: '2F', vertical: false, background: '#101018', foreground: '#f1e8ff', accent: '#9e7bff' },
  { id: 'tachinomi', text: '立飲み', subtext: 'STANDING BAR', vertical: true, background: '#2b1710', foreground: '#fff0d0', accent: '#ffbd66' },
  { id: 'yokocho', text: '横丁', subtext: 'YOKOCHO', vertical: true, background: '#071823', foreground: '#e8fbff', accent: '#76e7ff' },
  { id: 'hotel', text: 'HOTEL 24H', subtext: '', vertical: false, background: '#1d0d18', foreground: '#ffe4ee', accent: '#ff4fa3' },
  { id: 'soba', text: 'そば', subtext: 'since 1968', vertical: true, background: '#191c13', foreground: '#f5ffdc', accent: '#b7f26a' },
  { id: 'coin', text: 'COIN LAUNDRY', subtext: '24H', vertical: false, background: '#0c2030', foreground: '#e4f6ff', accent: '#55aaff' },
  { id: 'game', text: 'GAME CENTER', subtext: '3F', vertical: false, background: '#1a0a12', foreground: '#fff1c8', accent: '#ff3f6e' },
  { id: 'tofu', text: '豆腐', subtext: 'fresh', vertical: true, background: '#1e211d', foreground: '#fff7e5', accent: '#f2dfb7' },
  { id: 'coffee', text: '夜食', subtext: 'MIDNIGHT', vertical: true, background: '#19100e', foreground: '#ffe9cd', accent: '#ff8355' }
];

export function createSignTexture(definition, seed = 1) {
  const vertical = definition.vertical;
  const width = vertical ? 192 : 512;
  const height = vertical ? 640 : 192;
  const font = vertical
    ? '700 64px "Hiragino Sans", "Yu Gothic", "Noto Sans JP", system-ui, sans-serif'
    : '750 58px Inter, "Hiragino Sans", "Yu Gothic", system-ui, sans-serif';
  return makeTextSpriteTexture({
    text: definition.text,
    subtext: definition.subtext,
    width,
    height,
    vertical,
    background: definition.background,
    foreground: definition.foreground,
    accent: definition.accent,
    font,
    subFont: '650 28px Inter, system-ui, sans-serif',
    seed
  });
}

export function signById(id) {
  return signCatalog.find((definition) => definition.id === id) ?? signCatalog[0];
}
