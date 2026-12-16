/**
 * THE LIVING PLANET — humanActivityModels.js
 * Three simple, recognisable low-poly models for Scene 3:
 *   - Farmer   (standing figure with a hoe, animates a chopping motion)
 *   - Worker   (standing figure carrying bricks, animates stacking motion)
 *   - Excavator (tracked machine with articulated arm + bucket)
 *
 * All return { group, update(dt), dispose() }.
 */

import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

const MAT = new THREE.MeshPhysicalMaterial({
  vertexColors: true,
  flatShading: true,
  roughness: 0.85,
  sheen: 0.18,
  sheenColor: new THREE.Color(0xd8c8a8),
  sheenRoughness: 0.8,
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

function merge(parts) {
  const m = BufferGeometryUtils.mergeGeometries(parts, false);
  m.computeVertexNormals();
  return m;
}

// ── Generic human base ─────────────────────────────────────
// Returns { group, torso, head, legL, legR, armL, armR }

function buildHuman({ skin = 0xc09060, shirt = 0x5a7aa0, pants = 0x4a3a2a } = {}) {
  const group = new THREE.Group();

  // Torso — box
  const torso = new THREE.BoxGeometry(0.5, 0.65, 0.28);
  torso.translate(0, 1.05, 0);
  paint(torso, shirt);
  const torsoMesh = new THREE.Mesh(merge([torso]), MAT);
  torsoMesh.castShadow = true;
  group.add(torsoMesh);

  // Head — sphere
  const head = new THREE.SphereGeometry(0.16, 10, 8);
  head.translate(0, 1.6, 0);
  paint(head, skin);
  const headMesh = new THREE.Mesh(merge([head]), MAT);
  headMesh.castShadow = true;
  group.add(headMesh);

  // Legs — two cylinders from hips (y=0.72) to ground (y=0)
  function makeLeg(side) {
    const g = new THREE.Group();
    g.position.set(side * 0.14, 0.72, 0);
    const leg = new THREE.CylinderGeometry(0.09, 0.08, 0.72, 6);
    leg.translate(0, -0.36, 0);
    paint(leg, pants);
    const mesh = new THREE.Mesh(merge([leg]), MAT);
    mesh.castShadow = true;
    g.add(mesh);
    return g;
  }
  const legL = makeLeg(-1);
  const legR = makeLeg(1);
  group.add(legL, legR);

  // Arms — two cylinders from shoulders
  function makeArm(side, armColor = shirt) {
    const g = new THREE.Group();
    g.position.set(side * 0.3, 1.3, 0);
    const arm = new THREE.CylinderGeometry(0.07, 0.06, 0.62, 6);
    arm.translate(0, -0.31, 0);
    paint(arm, armColor);
    const mesh = new THREE.Mesh(merge([arm]), MAT);
    mesh.castShadow = true;
    g.add(mesh);
    return g;
  }
  const armL = makeArm(-1);
  const armR = makeArm(1);
  group.add(armL, armR);

  return { group, torsoMesh, headMesh, legL, legR, armL, armR };
}

// ── Farmer with a hoe ───────────────────────────────────────

export function createFarmer() {
  const human = buildHuman({
    skin: 0xb88a5c,
    shirt: 0xd4a878,
    pants: 0x5a4a3a,
  });
  const group = human.group;

  // Hat — wide flat cone
  const hat = new THREE.ConeGeometry(0.32, 0.12, 8);
  hat.translate(0, 1.78, 0);
  paint(hat, 0xc8a058);
  const hatMesh = new THREE.Mesh(merge([hat]), MAT);
  hatMesh.castShadow = true;
  group.add(hatMesh);

  // Hoe — long pole + blade, attached to right arm
  const hoeGroup = new THREE.Group();
  // Pole
  const pole = new THREE.CylinderGeometry(0.03, 0.03, 1.5, 5);
  pole.translate(0, 0.75, 0);
  paint(pole, 0x6a4a2a);
  hoeGroup.add(new THREE.Mesh(merge([pole]), MAT));
  // Blade — flat box at the bottom
  const blade = new THREE.BoxGeometry(0.25, 0.08, 0.3);
  blade.translate(0, -0.04, -0.15);
  paint(blade, 0x4a4038);
  hoeGroup.add(new THREE.Mesh(merge([blade]), MAT));

  // Attach hoe to right arm's hand position — arm pivot is at shoulder
  hoeGroup.position.set(0, -0.62, 0.05);
  hoeGroup.rotation.x = -0.4;
  human.armR.add(hoeGroup);

  // ── Animation: hoeing motion ─────────────────────────
  let phase = 0;

  function update(dt) {
    phase += dt * 2.2;
    // Arms swing together — right arm (with hoe) raises & drops
    const swing = Math.sin(phase);
    human.armR.rotation.x = -1.0 + swing * 0.9;   // large lift/drop
    human.armL.rotation.x = -0.7 + swing * 0.6;
    // Slight torso lean forward
    group.rotation.x = -0.12 + Math.sin(phase) * 0.04;
  }

  return {
    group,
    update,
    dispose() {
      group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    },
  };
}

// ── Worker carrying bricks ──────────────────────────────────

export function createWorker() {
  const human = buildHuman({
    skin: 0xa87a52,
    shirt: 0x9a7a5a,
    pants: 0x4a4a4a,
  });
  const group = human.group;

  // Hard hat — small hemisphere
  const hat = new THREE.SphereGeometry(0.17, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  hat.translate(0, 1.66, 0);
  paint(hat, 0xe8c820);
  group.add(new THREE.Mesh(merge([hat]), MAT));

  // Brick carried in front — held by both arms
  const brick = new THREE.BoxGeometry(0.32, 0.14, 0.2);
  brick.translate(0, 0.9, 0.28);
  paint(brick, 0xa85a3a);
  const brickMesh = new THREE.Mesh(merge([brick]), MAT);
  brickMesh.castShadow = true;
  group.add(brickMesh);

  // Both arms extended forward to hold the brick
  human.armL.rotation.x = -1.2;
  human.armR.rotation.x = -1.2;

  // ── Animation: gentle walking bob + arm sway ─────────
  let phase = 0;
  const baseY = 0;

  function update(dt) {
    phase += dt * 1.5;
    const bob = Math.abs(Math.sin(phase)) * 0.03;
    human.torsoMesh.position.y = bob;
    human.headMesh.position.y = bob;
    // Legs alternate
    human.legL.rotation.x = Math.sin(phase) * 0.25;
    human.legR.rotation.x = Math.sin(phase + Math.PI) * 0.25;
    // Subtle arm sway (they're holding the brick, so just wobble)
    human.armL.rotation.x = -1.2 + Math.sin(phase) * 0.05;
    human.armR.rotation.x = -1.2 + Math.sin(phase) * 0.05;
    // Brick bobs with torso
    brickMesh.position.y = bob;
  }

  return {
    group,
    update,
    dispose() {
      group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    },
  };
}

// ── Excavator ───────────────────────────────────────────────

export function createExcavator() {
  const group = new THREE.Group();

  // ── Tracked base ─────────────────────────────────────
  const track = new THREE.BoxGeometry(2.2, 0.35, 1.1);
  track.translate(0, 0.18, 0);
  paint(track, 0x2a2420);
  group.add(new THREE.Mesh(merge([track]), MAT));

  // Tread detail — 4 small cylinders front/back edges
  for (const s of [-1, 1]) {
    for (const z of [-0.5, 0.5]) {
      const wheel = new THREE.CylinderGeometry(0.18, 0.18, 1.1, 8);
      wheel.rotateZ(Math.PI / 2);
      wheel.translate(s * 0.9, 0.18, z);
      paint(wheel, 0x181410);
      group.add(new THREE.Mesh(merge([wheel]), MAT));
    }
  }

  // ── Rotating cab ─────────────────────────────────────
  const cab = new THREE.Group();
  cab.position.set(0, 0.35, 0);
  group.add(cab);

  // Body — box
  const body = new THREE.BoxGeometry(1.3, 0.75, 0.95);
  body.translate(0, 0.375, 0);
  paint(body, 0xd8a018);
  const bodyMesh = new THREE.Mesh(merge([body]), MAT);
  bodyMesh.castShadow = true;
  cab.add(bodyMesh);

  // Cabin — smaller box on top with window
  const cabin = new THREE.BoxGeometry(0.6, 0.55, 0.75);
  cabin.translate(0.28, 1.05, 0);
  paint(cabin, 0xd8a018);
  const cabinMesh = new THREE.Mesh(merge([cabin]), MAT);
  cabinMesh.castShadow = true;
  cab.add(cabinMesh);

  // Cabin window — dark
  const win = new THREE.BoxGeometry(0.5, 0.35, 0.05);
  win.translate(0.28, 1.08, 0.38);
  paint(win, 0x2a3a48);
  cab.add(new THREE.Mesh(merge([win]), MAT));

  // ── Arm (pivot at front of body) ─────────────────────
  const armRoot = new THREE.Group();
  armRoot.position.set(0.65, 0.7, 0);
  cab.add(armRoot);

  // Upper arm — long box angled up-forward
  const upperArm = new THREE.BoxGeometry(0.22, 1.6, 0.35);
  upperArm.translate(0, 0.8, 0);
  paint(upperArm, 0xd8a018);
  const upperArmMesh = new THREE.Mesh(merge([upperArm]), MAT);
  upperArmMesh.castShadow = true;
  armRoot.add(upperArmMesh);

  // Elbow joint
  const elbow = new THREE.Group();
  elbow.position.y = 1.6;
  armRoot.add(elbow);

  // Forearm
  const forearm = new THREE.BoxGeometry(0.18, 1.2, 0.3);
  forearm.translate(0, 0.6, 0);
  paint(forearm, 0xd8a018);
  const forearmMesh = new THREE.Mesh(merge([forearm]), MAT);
  forearmMesh.castShadow = true;
  elbow.add(forearmMesh);

  // Bucket — attached at end of forearm
  const bucket = new THREE.Group();
  bucket.position.y = 1.2;
  elbow.add(bucket);

  // Bucket scoop
  const scoop = new THREE.BoxGeometry(0.35, 0.35, 0.5);
  scoop.translate(0, -0.05, 0.25);
  paint(scoop, 0x5a5250);
  const scoopMesh = new THREE.Mesh(merge([scoop]), MAT);
  scoopMesh.castShadow = true;
  bucket.add(scoopMesh);

  // Bucket teeth — 3 small cones pointing forward-down
  for (const dx of [-0.12, 0, 0.12]) {
    const tooth = new THREE.ConeGeometry(0.05, 0.18, 4);
    tooth.rotateX(Math.PI / 2);
    tooth.translate(dx, -0.05, 0.6);
    paint(tooth, 0x3a3634);
    bucket.add(new THREE.Mesh(merge([tooth]), MAT));
  }

  // Set initial pose — arm raised, ready
  armRoot.rotation.z = -0.8;
  elbow.rotation.z = 0.9;
  bucket.rotation.z = -0.3;

  // ── Animation: dig cycle ─────────────────────────────
  let phase = 0;

  function update(dt) {
    phase += dt * 0.7;

    // Slow dig cycle — 4 stages
    const t = (phase % (Math.PI * 2)) / (Math.PI * 2);
    // Stage 0-0.25: reach forward
    // Stage 0.25-0.5: lower to scoop
    // Stage 0.5-0.75: lift
    // Stage 0.75-1: dump (rotate bucket)
    let armZ, elbowZ, bucketZ;
    if (t < 0.25) {
      const k = t / 0.25;
      armZ = -0.8 - k * 0.4;
      elbowZ = 0.9 + k * 0.3;
      bucketZ = -0.3;
    } else if (t < 0.5) {
      const k = (t - 0.25) / 0.25;
      armZ = -1.2;
      elbowZ = 1.2 - k * 0.6;
      bucketZ = -0.3 - k * 0.4;
    } else if (t < 0.75) {
      const k = (t - 0.5) / 0.25;
      armZ = -1.2 + k * 0.4;
      elbowZ = 0.6 + k * 0.3;
      bucketZ = -0.7;
    } else {
      const k = (t - 0.75) / 0.25;
      armZ = -0.8;
      elbowZ = 0.9;
      bucketZ = -0.7 + k * 1.5;
    }

    armRoot.rotation.z = armZ;
    elbow.rotation.z = elbowZ;
    bucket.rotation.z = bucketZ;

    // Very subtle cab sway
    cab.rotation.y = Math.sin(phase * 0.5) * 0.02;
  }

  return {
    group,
    update,
    dispose() {
      group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    },
  };
}