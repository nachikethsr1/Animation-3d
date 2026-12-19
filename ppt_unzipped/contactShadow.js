/**
 * THE LIVING PLANET — contactShadow.js
 * Soft baked contact shadow (shared radial texture) that grounds
 * hero animals on the pyramid tiers.
 */
import * as THREE from 'three';

let _mat = null;

function shadowMaterial() {
  if (_mat) return _mat;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(20,16,10,0.38)');
  g.addColorStop(0.55, 'rgba(20,16,10,0.16)');
  g.addColorStop(1, 'rgba(20,16,10,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.userData.shared = true;
  _mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
  _mat.userData.shared = true;
  return _mat;
}

export function createContactShadow(radius = 1) {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, shadowMaterial());
  mesh.position.y = 0.015;
  mesh.renderOrder = 2;
  return mesh;
}
