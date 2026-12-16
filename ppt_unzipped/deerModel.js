/**
 * THE LIVING PLANET — deerModel.js
 * Procedural low-poly deer with recognisable anatomy:
 *   torso · 4 legs (upper + lower + hoof) · neck · head · muzzle · ears
 *   · eyes · tail · branching antlers
 *
 * Faces +Z. Ground at y=0. Shoulder height ≈ 2.0 units.
 * Animation states: walk (leg cycle + body bob) · graze (neck lowers,
 * chewing) · idle.
 *
 * Returns: { group, setWalk, setGrazing, update, dispose }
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

function mergeColored(parts) {
  const merged = BufferGeometryUtils.mergeGeometries(parts, false);
  merged.computeVertexNormals();
  return merged;
}

// ── Shared material ─────────────────────────────────────────

const MAT = new THREE.MeshPhysicalMaterial({
  vertexColors: true,
  flatShading: true,
  roughness: 0.82,
  metalness: 0.0,
  sheen: 0.45,
  sheenColor: new THREE.Color(0xc8a878),
  sheenRoughness: 0.7,
});
MAT.userData.shared = true;

// ── Part builders ───────────────────────────────────────────

function buildTorso() {
  // Elongated sphere: body centre at y≈1.55, stretches along Z
  const geo = new THREE.SphereGeometry(0.55, 12, 8);
  geo.scale(0.9, 0.95, 1.8);
  geo.translate(0, 1.55, 0);

  // Paint: medium brown, slightly lighter belly
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const back = new THREE.Color(0x6b4a2a);
  const belly = new THREE.Color(0xc8b595);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const blend = Math.max(0, Math.min(1, (1.55 - y) / 0.55));
    tmp.copy(back).lerp(belly, blend * 0.8);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function buildNeck() {
  // Tapered cylinder angled up + forward from front of torso
  const geo = new THREE.CylinderGeometry(0.22, 0.3, 0.95, 8, 1);
  geo.translate(0, 0.475, 0);
  // Tilt slightly forward
  geo.rotateX(0.35);
  geo.translate(0, 1.85, 0.72);
  paint(geo, 0x6b4a2a);
  return geo;
}

function buildHead() {
  const parts = [];

  // Head — small elongated blob
  const head = new THREE.SphereGeometry(0.24, 10, 7);
  head.scale(0.85, 1.0, 1.15);
  head.translate(0, 2.68, 1.05);
  paint(head, 0x6b4a2a);
  parts.push(head);

  // Muzzle — short tapered cone
  const muzzle = new THREE.ConeGeometry(0.14, 0.36, 7);
  muzzle.rotateX(Math.PI / 2 + 0.15);
  muzzle.translate(0, 2.62, 1.34);
  paint(muzzle, 0x5a3d22);
  parts.push(muzzle);

  // Ears — two flat leaf shapes angled up/out
  for (const s of [-1, 1]) {
    const ear = new THREE.ConeGeometry(0.1, 0.32, 4);
    ear.scale(0.55, 1.0, 1.0);
    ear.rotateZ(s * 0.7);
    ear.rotateX(-0.3);
    ear.translate(s * 0.18, 2.9, 0.88);
    paint(ear, 0x7a5632);
    parts.push(ear);
  }

  // Eyes — dark glossy spheres
  for (const s of [-1, 1]) {
    const eye = new THREE.SphereGeometry(0.045, 8, 6);
    eye.translate(s * 0.14, 2.74, 1.12);
    paint(eye, 0x0a0a0a);
    parts.push(eye);
  }

  return mergeColored(parts);
}

function buildAntlers() {
  // Two branching antlers — main stem + 2 side tines per side
  const parts = [];
  for (const s of [-1, 1]) {
    const base = new THREE.Vector3(s * 0.14, 2.9, 0.85);

    // Main stem
    const main = new THREE.CylinderGeometry(0.03, 0.045, 0.7, 5);
    main.translate(0, 0.35, 0);
    main.rotateZ(s * 0.35);
    main.rotateX(-0.35);
    main.translate(base.x, base.y, base.z);
    paint(main, 0xd8c9a8);
    parts.push(main);

    // Tip of main — compute approximate endpoint
    const tipX = base.x + s * Math.sin(0.35) * 0.7;
    const tipY = base.y + Math.cos(0.35) * 0.7;
    const tipZ = base.z - Math.sin(0.35) * 0.7;

    // Two tines branching off the stem at ~1/3 and ~2/3
    for (const t of [0.3, 0.6]) {
      const tine = new THREE.CylinderGeometry(0.02, 0.03, 0.36, 5);
      tine.translate(0, 0.18, 0);
      tine.rotateZ(s * 0.75);
      tine.rotateX(-0.1);
      const anchorX = base.x + (tipX - base.x) * t;
      const anchorY = base.y + (tipY - base.y) * t;
      const anchorZ = base.z + (tipZ - base.z) * t;
      tine.translate(anchorX, anchorY, anchorZ);
      paint(tine, 0xd8c9a8);
      parts.push(tine);
    }
  }
  return mergeColored(parts);
}

function buildLeg(side, front, length = 1.2) {
  // Returns a Group whose origin is the hip/shoulder joint.
  // Upper leg + knee group + lower leg + hoof.
  const group = new THREE.Group();

  const upperLen = length * 0.45;
  const lowerLen = length * 0.5;
  const hoofLen = length * 0.08;

  // Upper leg
  const upper = new THREE.CylinderGeometry(0.11, 0.09, upperLen, 6);
  upper.translate(0, -upperLen / 2, 0);
  paint(upper, 0x6b4a2a);
  const upperMesh = new THREE.Mesh(mergeColored([upper]), MAT);
  upperMesh.castShadow = true;
  group.add(upperMesh);

  // Knee group (pivots at bottom of upper leg)
  const knee = new THREE.Group();
  knee.position.y = -upperLen;
  group.add(knee);

  // Lower leg — thinner
  const lower = new THREE.CylinderGeometry(0.075, 0.06, lowerLen, 6);
  lower.translate(0, -lowerLen / 2, 0);
  paint(lower, 0x5a3d22);
  const lowerMesh = new THREE.Mesh(mergeColored([lower]), MAT);
  lowerMesh.castShadow = true;
  knee.add(lowerMesh);

  // Hoof — dark stubby cylinder at the bottom
  const hoof = new THREE.CylinderGeometry(0.075, 0.06, hoofLen, 6);
  hoof.translate(0, -lowerLen - hoofLen / 2, 0);
  paint(hoof, 0x1a1410);
  const hoofMesh = new THREE.Mesh(mergeColored([hoof]), MAT);
  hoofMesh.castShadow = true;
  knee.add(hoofMesh);

  group.userData = { knee, upperLen, lowerLen, hoofLen };
  return group;
}

function buildTail() {
  const geo = new THREE.ConeGeometry(0.09, 0.4, 5);
  geo.rotateX(Math.PI / 2 + 0.4);
  geo.translate(0, 1.85, -0.88);
  paint(geo, 0x5a3d22);
  return mergeColored([geo]);
}

// ── Factory ────────────────────────────────────────────────

export function createDeer() {
  const group = new THREE.Group();

  // Static meshes (torso, tail) — one merged mesh each
  const torso = new THREE.Mesh(buildTorso(), MAT);
  torso.castShadow = true;
  torso.receiveShadow = true;
  group.add(torso);

  const tail = new THREE.Mesh(buildTail(), MAT);
  tail.castShadow = true;
  group.add(tail);

  // Neck group — pivots at base (shoulder area)
  const neckGroup = new THREE.Group();
  neckGroup.position.set(0, 1.85, 0.72);
  const neckMesh = new THREE.Mesh(buildNeck(), MAT);
  neckMesh.castShadow = true;
  neckMesh.position.set(0, -1.85, -0.72); // counter the mesh offset
  neckGroup.add(neckMesh);

  // Head group — child of neck
  const headGroup = new THREE.Group();
  const headMesh = new THREE.Mesh(buildHead(), MAT);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  const antlers = new THREE.Mesh(buildAntlers(), MAT);
  antlers.castShadow = true;
  headGroup.add(antlers);

  // Head pivots at neck top
  headGroup.position.set(0, 0.65, 0.2);
  neckGroup.add(headGroup);

  group.add(neckGroup);

  // ── Legs ──────────────────────────────────────────────
  // Positions: front at z=+0.55, back at z=-0.55, sides at x=±0.32
  // Hip y so that total leg length brings hoof to ground (y=0)
  const legLength = 1.4;
  const hipY = legLength; // 1.4 — but body bottom is at ~1.2 — legs slightly overlap torso, fine
  const legs = {
    FL: buildLeg(-1, true, legLength),
    FR: buildLeg(1, true, legLength),
    BL: buildLeg(-1, false, legLength),
    BR: buildLeg(1, false, legLength),
  };
  legs.FL.position.set(-0.32, hipY, 0.55);
  legs.FR.position.set(0.32, hipY, 0.55);
  legs.BL.position.set(-0.32, hipY, -0.55);
  legs.BR.position.set(0.32, hipY, -0.55);
  group.add(legs.FL, legs.FR, legs.BL, legs.BR);

  // ── State ─────────────────────────────────────────────
  const state = {
    walkSpeed: 0,
    grazing: false,
    walkPhase: 0,
    grazeAmount: 0,
    chewPhase: 0,
  };

  const baseHipY = hipY;
  const baseNeckRotX = 0;
  const grazeNeckRotX = 1.1;

  // ── Update ────────────────────────────────────────────

  function update(dt) {
    // ── Walking ────────────────────────────────────────
    const ws = state.walkSpeed;
    state.walkPhase += dt * 3.5 * ws;

    // Diagonal gait: FL+BR in phase, FR+BL opposite
    const amp = 0.42 * ws;
    const bend = 0.55 * ws;

    const swing = (phase) => Math.sin(phase) * amp;
    const lift  = (phase) => Math.max(0, Math.sin(phase + Math.PI * 0.35)) * bend;

    // FL
    legs.FL.rotation.x = swing(state.walkPhase);
    legs.FL.userData.knee.rotation.x = -lift(state.walkPhase);

    // BR (same phase)
    legs.BR.rotation.x = swing(state.walkPhase);
    legs.BR.userData.knee.rotation.x = -lift(state.walkPhase);

    // FR (opposite)
    legs.FR.rotation.x = swing(state.walkPhase + Math.PI);
    legs.FR.userData.knee.rotation.x = -lift(state.walkPhase + Math.PI);

    // BL (opposite)
    legs.BL.rotation.x = swing(state.walkPhase + Math.PI);
    legs.BL.userData.knee.rotation.x = -lift(state.walkPhase + Math.PI);

    // Body bob — subtle vertical motion (twice per stride)
    const bob = Math.abs(Math.sin(state.walkPhase * 1.0)) * 0.04 * ws;
    torso.position.y = bob;
    tail.position.y = bob;

    // Slight torso pitch when walking (head dips forward)
    torso.rotation.x = Math.sin(state.walkPhase * 2) * 0.015 * ws;

    // ── Grazing ────────────────────────────────────────
    const target = state.grazing ? 1 : 0;
    state.grazeAmount += (target - state.grazeAmount) * Math.min(1, dt * 3);

    neckGroup.rotation.x = baseNeckRotX + state.grazeAmount * grazeNeckRotX;

    // Head counter-rotates so muzzle points down toward the ground
    headGroup.rotation.x = state.grazeAmount * -0.5;

    // Chewing — subtle vertical oscillation of the lower muzzle region
    // (we simulate it by nudging the head)
    if (state.grazeAmount > 0.5) {
      state.chewPhase += dt * 6;
      headGroup.position.y = 0.65 + Math.sin(state.chewPhase) * 0.015;
    } else {
      headGroup.position.y = 0.65;
    }
  }

  return {
    group,
    state,
    setWalk(speed) { state.walkSpeed = speed; },
    setGrazing(flag) { state.grazing = flag; },
    update,
    dispose() {
      group.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
      });
    },
  };
}