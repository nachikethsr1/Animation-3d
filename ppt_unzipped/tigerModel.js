/**
 * THE LIVING PLANET — tigerModel.js
 * Procedural low-poly Bengal tiger:
 *   muscular torso with procedural stripe vertex colours · 4 legs with
 *   paws · long tail with dark tip · rounded head · muzzle · rounded ears
 *   · amber eyes · faint white cheeks.
 *
 * Faces +Z. Ground at y=0. Shoulder height ≈ 1.5 units.
 * Animation: walk cycle (4 legs, diagonal gait), subtle tail sway, and
 * an optional crouched "stalk" pose.
 *
 * Returns: { group, setWalk, setCrouch, update, dispose }
 */

import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

const MAT = new THREE.MeshPhysicalMaterial({
  vertexColors: true,
  flatShading: true,
  roughness: 0.8,
  metalness: 0.02,
  sheen: 0.5,
  sheenColor: new THREE.Color(0xffc890),
  sheenRoughness: 0.65,
});
MAT.userData.shared = true;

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

// ── Torso with tiger stripes ────────────────────────────────

function buildTorso() {
  // Muscular torso — slightly bigger, longer than the deer's
  const geo = new THREE.SphereGeometry(0.55, 24, 14);
  geo.scale(0.95, 0.95, 1.9);
  geo.translate(0, 1.15, 0);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const orange = new THREE.Color(0xdd7f26);
  const dark   = new THREE.Color(0x120a04);
  const white  = new THREE.Color(0xf0e8d8);
  const tmp    = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    // Irregular stripes: perpendicular to spine (long Z axis)
    // Break them up with a secondary frequency + angle wobble.
    const angle = Math.atan2(y, x);
    const stripeSignal =
      Math.sin(z * 8.5 + Math.sin(z * 2.4) * 1.6) +
      Math.sin(angle * 3 + z * 4) * 0.25;
    const isStripe = stripeSignal > 0.55;

    // Belly = lower than mid-line
    const bellyBlend = Math.max(0, Math.min(1, (1.15 - y) / 0.45));

    tmp.copy(orange);
    if (isStripe) tmp.lerp(dark, 0.92);
    tmp.lerp(white, bellyBlend * 0.55);

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function buildHead() {
  const parts = [];

  // Head
  const head = new THREE.SphereGeometry(0.28, 12, 9);
  head.scale(1.0, 0.95, 1.05);
  head.translate(0, 1.55, 1.15);
  // Paint: orange with a dark forehead + white cheeks
  {
    const pos = head.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const orange = new THREE.Color(0xdd7f26);
    const dark = new THREE.Color(0x120a04);
    const white = new THREE.Color(0xf0e8d8);
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      tmp.copy(orange);
      // Darker top of head / forehead stripes
      if (y > 1.65 && Math.sin(z * 8) > 0.2) tmp.lerp(dark, 0.8);
      // White cheeks (sides near muzzle)
      if (y < 1.5 && Math.abs(x) > 0.12 && z > 1.15) tmp.lerp(white, 0.6);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    head.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  parts.push(head);

  // Muzzle
  const muzzle = new THREE.ConeGeometry(0.16, 0.42, 8);
  muzzle.rotateX(Math.PI / 2 + 0.1);
  muzzle.translate(0, 1.48, 1.5);
  paint(muzzle, 0xdc9a55);
  parts.push(muzzle);

  // Nose
  const nose = new THREE.SphereGeometry(0.055, 8, 6);
  nose.translate(0, 1.48, 1.72);
  paint(nose, 0x0e0806);
  parts.push(nose);

  // Rounded ears
  for (const s of [-1, 1]) {
    const ear = new THREE.SphereGeometry(0.11, 8, 6);
    ear.scale(0.9, 0.9, 0.4);
    ear.translate(s * 0.18, 1.82, 1.03);
    paint(ear, 0x2a1a0a);
    parts.push(ear);
  }

  // Amber eyes
  for (const s of [-1, 1]) {
    const eye = new THREE.SphereGeometry(0.045, 8, 6);
    eye.translate(s * 0.15, 1.62, 1.28);
    paint(eye, 0xe6a33c);
    parts.push(eye);
    // Tiny black pupil in front
    const pupil = new THREE.SphereGeometry(0.022, 6, 5);
    pupil.translate(s * 0.15, 1.62, 1.31);
    paint(pupil, 0x000000);
    parts.push(pupil);
  }

  return mergeColored(parts);
}

function buildLeg(side, front, length = 1.5) {
  const group = new THREE.Group();
  const upperLen = length * 0.45;
  const lowerLen = length * 0.48;
  const pawLen   = length * 0.1;

  // Upper leg — thicker & more muscular
  const upper = new THREE.CylinderGeometry(0.16, 0.13, upperLen, 7);
  upper.translate(0, -upperLen / 2, 0);
  // Paint stripes on legs — diagonal dark bands
  {
    const pos = upper.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const orange = new THREE.Color(0xdd7f26);
    const dark   = new THREE.Color(0x120a04);
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const stripe = Math.sin(y * 22 + 0.5) > 0.55;
      tmp.copy(orange);
      if (stripe) tmp.lerp(dark, 0.85);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    upper.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  const upperMesh = new THREE.Mesh(mergeColored([upper]), MAT);
  upperMesh.castShadow = true;
  group.add(upperMesh);

  const knee = new THREE.Group();
  knee.position.y = -upperLen;
  group.add(knee);

  // Lower leg
  const lower = new THREE.CylinderGeometry(0.11, 0.09, lowerLen, 7);
  lower.translate(0, -lowerLen / 2, 0);
  paint(lower, 0xdd7f26);
  const lowerMesh = new THREE.Mesh(mergeColored([lower]), MAT);
  lowerMesh.castShadow = true;
  knee.add(lowerMesh);

  // Paw — rounded dark blob
  const paw = new THREE.SphereGeometry(0.13, 7, 5);
  paw.scale(1.1, 0.6, 1.4);
  paw.translate(0, -lowerLen - 0.03, 0.05);
  paint(paw, 0x1a0d04);
  const pawMesh = new THREE.Mesh(mergeColored([paw]), MAT);
  pawMesh.castShadow = true;
  knee.add(pawMesh);

  group.userData = { knee, upperLen, lowerLen, pawLen };
  return group;
}

function buildTail() {
  // Long segmented tail curving upward at the tip
  const parts = [];
  const segments = 5;
  const segLen = 0.35;
  const thickness = [0.1, 0.09, 0.08, 0.07, 0.055];

  let y = 1.35;
  let z = -1.05;

  for (let i = 0; i < segments; i++) {
    const t = i / (segments - 1);
    const seg = new THREE.CylinderGeometry(
      thickness[i],
      thickness[i] * 0.9,
      segLen,
      6
    );
    seg.rotateX(Math.PI / 2);
    // Curl upward toward the tip
    const curl = t * 0.8;
    seg.rotateX(curl * 0.4);
    seg.translate(0, y, z);
    if (i === segments - 1) {
      paint(seg, 0x1a0d04); // dark tip
    } else {
      paint(seg, 0xdd7f26);
    }
    parts.push(seg);

    y += 0.05 * t;
    z -= segLen * (1 - curl * 0.3);
  }
  return mergeColored(parts);
}

// ── Factory ────────────────────────────────────────────────

export function createTiger() {
  const group = new THREE.Group();

  const torso = new THREE.Mesh(buildTorso(), MAT);
  torso.castShadow = true;
  torso.receiveShadow = true;
  group.add(torso);

  const head = new THREE.Mesh(buildHead(), MAT);
  head.castShadow = true;
  group.add(head);

  const tail = new THREE.Mesh(buildTail(), MAT);
  tail.castShadow = true;
  group.add(tail);

  // Legs — hips at y ≈ 1.15 (torso centre) with legs extending to ground
  const legLength = 1.15;
  const legs = {
    FL: buildLeg(-1, true, legLength),
    FR: buildLeg(1, true, legLength),
    BL: buildLeg(-1, false, legLength),
    BR: buildLeg(1, false, legLength),
  };
  legs.FL.position.set(-0.36, 1.15, 0.62);
  legs.FR.position.set(0.36, 1.15, 0.62);
  legs.BL.position.set(-0.36, 1.15, -0.62);
  legs.BR.position.set(0.36, 1.15, -0.62);
  group.add(legs.FL, legs.FR, legs.BL, legs.BR);

  // ── State ─────────────────────────────────────────────
  const state = {
    walkSpeed: 0,
    walkPhase: 0,
    crouch: 0,
    crouchTarget: 0,
    tailPhase: 0,
    headBob: 0,
  };

  // ── Update ────────────────────────────────────────────

  function update(dt) {
    // Crouch smoothing
    state.crouch += (state.crouchTarget - state.crouch) * Math.min(1, dt * 4);

    // Walk cycle
    const ws = state.walkSpeed;
    state.walkPhase += dt * 3.0 * ws;
    state.tailPhase += dt * 1.3;

    const amp = 0.4 * ws;
    const bend = 0.5 * ws;

    const swing = (phase) => Math.sin(phase) * amp;
    const lift  = (phase) => Math.max(0, Math.sin(phase + Math.PI * 0.35)) * bend;

    legs.FL.rotation.x = swing(state.walkPhase);
    legs.FL.userData.knee.rotation.x = -lift(state.walkPhase);
    legs.BR.rotation.x = swing(state.walkPhase);
    legs.BR.userData.knee.rotation.x = -lift(state.walkPhase);

    legs.FR.rotation.x = swing(state.walkPhase + Math.PI);
    legs.FR.userData.knee.rotation.x = -lift(state.walkPhase + Math.PI);
    legs.BL.rotation.x = swing(state.walkPhase + Math.PI);
    legs.BL.userData.knee.rotation.x = -lift(state.walkPhase + Math.PI);

    // Body bob (double freq)
    const bob = Math.abs(Math.sin(state.walkPhase)) * 0.035 * ws;
    torso.position.y = bob;
    head.position.y = bob + 0.005;
    tail.position.y = bob;

    // Crouch — lower body + head
    const crouchDrop = state.crouch * 0.35;
    group.position.y = (group.userData.baseY ?? 0) - crouchDrop;
    torso.rotation.x = state.crouch * 0.1;
    head.rotation.x = state.crouch * 0.15;

    // Tail sway
    tail.rotation.y = Math.sin(state.tailPhase) * 0.15;
    tail.rotation.z = Math.sin(state.tailPhase * 0.7) * 0.08;

    // Subtle head turn while walking
    head.rotation.y = Math.sin(state.walkPhase * 0.5) * 0.05 * ws;
  }

  return {
    group,
    state,
    setWalk(speed) { state.walkSpeed = speed; },
    setCrouch(flag) { state.crouchTarget = flag ? 1 : 0; },
    update,
    dispose() {
      group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    },
  };
}