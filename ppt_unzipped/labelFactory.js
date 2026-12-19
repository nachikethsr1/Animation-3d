/**
 * THE LIVING PLANET — labelFactory.js
 * Cached canvas label textures. One texture per unique text+style,
 * shared across scenes (userData.shared survives disposeObject).
 * Redraws once web fonts finish loading so labels never stay on
 * the fallback face.
 */
import * as THREE from 'three';

const _cache = new Map();

export function getLabelTexture(text, {
  width = 512,
  height = 96,
  font = '600 40px "Inter", system-ui, sans-serif',
  color = '#faf5e8',
  letterSpacing = '4px',
} = {}) {
  const key = `${text}|${width}|${height}|${font}|${color}|${letterSpacing}`;
  if (_cache.has(key)) return _cache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const draw = () => {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = color;
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = letterSpacing;
    ctx.fillText(text, width / 2, height / 2);
  };
  draw();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.userData.shared = true;

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => { draw(); tex.needsUpdate = true; }).catch(() => {});
  }

  _cache.set(key, tex);
  return tex;
}
