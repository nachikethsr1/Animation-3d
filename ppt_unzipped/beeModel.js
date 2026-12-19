/**
 * THE LIVING PLANET — beeModel.js
 * Low-poly bee: striped abdomen, fuzzy thorax, small head, antennae,
 * 2 pairs of translucent wings (flapping), 6 short legs.
 * Faces +Z. Body centred at y≈0.45. Wings animate.
 *
 * Returns: { group, update(dt), setHovering(bool), dispose() }
 */

import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

const MAT = new THREE.MeshPhysicalMaterial({
  vertexColors: true,
  flatShading: true,
  roughness: 0.55,
  metalness: 0.05,
  clearcoat: 0.35,
  clearcoatRoughness: 0.5,
});
MAT.userData.shared = true;

const WING_MAT = new THREE.MeshStandardMaterial({
  color: 0xdce8f2,
  transparent: true,
  opacity: 0.55,
  roughness: 0.3,
  metalness: 0.1,
  side: THREE.DoubleSide,
  depthWrite: false,
});
WING_MAT.userData.shared = true;

function paint(geo, color) {
  const c = new THREE.Color(color);
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function merge(parts) {
  const m = BufferGeometryUtils.mergeGeometries(parts, false);
  m.computeVertexNormals();
  return m;
}

export function createBee() {
  const group = new THREE.Group();

  // ── Abdomen — striped ────────────────────────────────
  const abdomen = new THREE.SphereGeometry(0.17, 12, 9);
  abdomen.scale(0.85, 0.85, 1.5);
  abdomen.translate(0, 0.45, -0.18);
  {
    const pos = abdomen.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const yellow = new THREE.Color(0xf2c318);
    const black = new THREE.Color(0x140e04);
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      tmp.copy(yellow);
      if (Math.sin(z * 16) > 0) tmp.copy(black);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    abdomen.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  const abdMesh = new THREE.Mesh(merge([abdomen]), MAT);
  abdMesh.castShadow = true;
  group.add(abdMesh);

  // ── Thorax ──────────────────────────────────────────
  const thorax = new THREE.SphereGeometry(0.14, 10, 7);
  thorax.translate(0, 0.45, 0.14);
  paint(thorax, 0x5a4020);
  group.add(new THREE.Mesh(merge([thorax]), MAT));

  // ── Head ────────────────────────────────────────────
  const head = new THREE.SphereGeometry(0.1, 10, 7);
  head.translate(0, 0.46, 0.32);
  paint(head, 0x160e04);
  group.add(new THREE.Mesh(merge([head]), MAT));

  // ── Antennae ────────────────────────────────────────
  for (const s of [-1, 1]) {
    const ant = new THREE.CylinderGeometry(0.012, 0.008, 0.18, 4);
    ant.translate(0, 0.09, 0);
    ant.rotateX(-0.6);
    ant.rotateZ(s * 0.35);
    ant.translate(s * 0.03, 0.54, 0.36);
    paint(ant, 0x120c04);
    group.add(new THREE.Mesh(merge([ant]), MAT));
  }

  // ── Eyes ────────────────────────────────────────────
  for (const s of [-1, 1]) {
    const eye = new THREE.SphereGeometry(0.026, 6, 5);
    eye.translate(s * 0.06, 0.49, 0.38);
    paint(eye, 0x080604);
    group.add(new THREE.Mesh(merge([eye]), MAT));
  }

  // ── Legs (6 short) ─────────────────────────────────
  const legConfigs = [
    { x: -0.09, z: 0.10, phase: 0.3 },
    { x:  0.09, z: 0.10, phase: 0.3 },
    { x: -0.10, z: 0.00, phase: 0.0 },
    { x:  0.10, z: 0.00, phase: 0.0 },
    { x: -0.09, z: -0.10, phase: -0.3 },
    { x:  0.09, z: -0.10, phase: -0.3 },
  ];
  for (const l of legConfigs) {
    const seg = new THREE.CylinderGeometry(0.012, 0.008, 0.16, 4);
    seg.translate(0, -0.08, 0);
    seg.rotateX(l.phase);
    seg.translate(l.x, 0.36, l.z);
    paint(seg, 0x120c04);
    group.add(new THREE.Mesh(merge([seg]), MAT));
  }

  // ── Wings (2 pairs) ────────────────────────────────
  const wingsL = [];
  const wingsR = [];
  for (const side of [-1, 1]) {
    const arr = side < 0 ? wingsL : wingsR;
    for (let p = 0; p < 2; p++) {
      const geo = new THREE.CircleGeometry(0.16 - p * 0.03, 6);
      geo.rotateX(-Math.PI / 2);
      geo.scale(1.0, 1.0, 1.55 - p * 0.2);
      const w = new THREE.Mesh(geo, WING_MAT);
      w.position.set(side * 0.06, 0.55, 0.12 - p * 0.1);
      w.rotation.z = side * 0.35;
      group.add(w);
      arr.push(w);
    }
  }

  // ── Animation ──────────────────────────────────────
  let wingPhase = 0;
  let hoverPhase = 0;
  let hovering = true;
  group.userData.baseY = group.userData.baseY ?? 0;

  function update(dt) {
    wingPhase += dt * 55;
    hoverPhase += dt * 2.5;

    const flap = Math.sin(wingPhase) * (hovering ? 0.95 : 0.7);
    for (const w of wingsL) w.rotation.z = -0.35 + flap * 0.85;
    for (const w of wingsR) w.rotation.z =  0.35 + flap * 0.85;

    if (hovering) {
      group.position.y = (group.userData.baseY ?? 0) + Math.sin(hoverPhase) * 0.04;
      group.rotation.z = Math.sin(hoverPhase * 0.7) * 0.04;
    }
  }

  return {
    group,
    update,
    setHovering(f) { hovering = f; },
    dispose() {
      group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    },
  };
}