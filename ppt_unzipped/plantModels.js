/**
 * THE LIVING PLANET — plantModels.js
 * Small procedural plant geometries (bushes, grass tufts, ferns, flowers)
 * used by forestModel and later by Scene 1 (pyramid base) / Scene 3.
 * All return BufferGeometry with vertex colors baked in so they can be
 * instanced with a single shared material.
 */

import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

// ── Colour helpers ──────────────────────────────────────────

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

function paintPerVertex(geo, fn) {
  const pos = geo.attributes.position;
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    fn(c, pos.getX(i), pos.getY(i), pos.getZ(i));
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

// ── Bush — clustered low-poly foliage blobs ─────────────────

export function createBushGeometry(rng = Math.random) {
  const parts = [];
  const blobCount = 3 + Math.floor(rng() * 3);

  for (let i = 0; i < blobCount; i++) {
    const r = 0.5 + rng() * 0.5;
    const blob = new THREE.IcosahedronGeometry(r, 0);
    blob.translate(
      (rng() - 0.5) * 0.7,
      0.4 + rng() * 0.4,
      (rng() - 0.5) * 0.7
    );
    const hue = 0.28 + rng() * 0.06;
    const sat = 0.4 + rng() * 0.2;
    const lum = 0.22 + rng() * 0.1;
    paint(blob, new THREE.Color().setHSL(hue, sat, lum).getHex());
    parts.push(blob);
  }

  return BufferGeometryUtils.mergeGeometries(parts);
}

// ── Grass tuft — a few thin cones as blades ─────────────────

export function createGrassTuftGeometry(rng = Math.random) {
  const parts = [];
  const bladeCount = 3 + Math.floor(rng() * 4);

  for (let i = 0; i < bladeCount; i++) {
    const height = 0.5 + rng() * 0.5;
    const blade = new THREE.ConeGeometry(0.08, height, 3, 1);
    const angle = rng() * Math.PI * 2;
    const tilt = (rng() - 0.5) * 0.5;
    blade.rotateZ(tilt);
    blade.rotateY(angle);
    blade.translate(
      (rng() - 0.5) * 0.2,
      height / 2,
      (rng() - 0.5) * 0.2
    );
    const hue = 0.25 + rng() * 0.08;
    const lum = 0.3 + rng() * 0.15;
    paint(blade, new THREE.Color().setHSL(hue, 0.5, lum).getHex());
    parts.push(blade);
  }

  return BufferGeometryUtils.mergeGeometries(parts);
}

// ── Fern — radial elongated leaves ──────────────────────────

export function createFernGeometry(rng = Math.random) {
  const parts = [];
  const leafCount = 5 + Math.floor(rng() * 4);

  for (let i = 0; i < leafCount; i++) {
    const angle = (i / leafCount) * Math.PI * 2 + rng() * 0.3;
    const length = 0.8 + rng() * 0.5;

    const leaf = new THREE.ConeGeometry(0.14, length, 3, 1);
    leaf.translate(0, length / 2, 0);
    leaf.rotateZ(Math.PI / 2 - 0.35); // arch outward
    leaf.rotateY(angle);
    leaf.translate(0, 0.15, 0);

    const hue = 0.26 + rng() * 0.05;
    paint(leaf, new THREE.Color().setHSL(hue, 0.5, 0.28).getHex());
    parts.push(leaf);
  }

  return BufferGeometryUtils.mergeGeometries(parts);
}

// ── Flower — stem + petals + center ─────────────────────────

export function createFlowerGeometry(colorHex = 0xffd54a, rng = Math.random) {
  const parts = [];

  // Stem
  const stem = new THREE.CylinderGeometry(0.03, 0.04, 0.7, 5);
  stem.translate(0, 0.35, 0);
  paint(stem, 0x3a6a2a);
  parts.push(stem);

  // Petals — a ring of small planes tilted upward
  const petalColor = new THREE.Color(colorHex);
  const petalCount = 5 + Math.floor(rng() * 3);
  for (let i = 0; i < petalCount; i++) {
    const angle = (i / petalCount) * Math.PI * 2;
    const petal = new THREE.CircleGeometry(0.15, 5);
    petal.rotateX(-Math.PI / 2 + 0.4);
    petal.translate(Math.cos(angle) * 0.14, 0.72, Math.sin(angle) * 0.14);
    paint(petal, petalColor.getHex());
    parts.push(petal);
  }

  // Centre
  const centre = new THREE.SphereGeometry(0.07, 6, 4);
  centre.translate(0, 0.74, 0);
  paint(centre, 0xffd54a);
  parts.push(centre);

  return BufferGeometryUtils.mergeGeometries(parts);
}

// ── Small rock / pebble ─────────────────────────────────────

export function createPebbleGeometry(rng = Math.random) {
  const geo = new THREE.IcosahedronGeometry(0.35 + rng() * 0.35, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setX(i, pos.getX(i) * (0.8 + rng() * 0.4));
    pos.setY(i, pos.getY(i) * (0.6 + rng() * 0.3));
    pos.setZ(i, pos.getZ(i) * (0.8 + rng() * 0.4));
  }
  geo.computeVertexNormals();
  paintPerVertex(geo, (c, x, y, z) => {
    c.setHSL(0.08, 0.06, 0.35 + (rng() - 0.5) * 0.1);
  });
  return geo;
}