/**
 * THE LIVING PLANET — dinosaurModel.js
 * Procedural low-poly Tyrannosaurus rex:
 *   massive head with a hinged jaw + visible tooth silhouette · strong
 *   neck · muscular torso · long tail with taper · two tiny forearms
 *   (with 2 visible fingers each!) · two powerful hind legs · big feet.
 *
 * Faces +Z. Ground at y=0. Hip height ≈ 4.0 units. Length ≈ 11 units.
 * Animation: walk cycle (bipedal — long stride), roar (jaw opens, body
 * lifts, tail whips), idle breathing.
 *
 * Returns: { group, setWalk, roar, update, dispose }
 */

import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

const MAT = new THREE.MeshPhysicalMaterial({
  vertexColors: true,
  flatShading: true,
  roughness: 0.8,
  metalness: 0.02,
  clearcoat: 0.12,
  clearcoatRoughness: 0.75,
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

// ── Torso ──────────────────────────────────────────────────

function buildTorso() {
  // Heavy torso — thick at hips, tapering slightly toward shoulders
  const geo = new THREE.SphereGeometry(1.15, 16, 12);
  geo.scale(0.95, 1.05, 1.55);
  geo.translate(0, 4.2, 0);
  // Paint: mottled grey-brown with darker back
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const back = new THREE.Color(0x4c3c2a);
  const belly = new THREE.Color(0x8a7555);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const noise = Math.sin(z * 1.5) * 0.1 + Math.cos(y * 1.7) * 0.08;
    const bellyBlend = Math.max(0, Math.min(1, (4.2 - y) / 1.0));
    tmp.copy(back).lerp(belly, bellyBlend * 0.8);
    tmp.offsetHSL(0, 0, noise * 0.5);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

// ── Neck ────────────────────────────────────────────────────

function buildNeck() {
  // Strong S-curved neck — use a stack of cylinders along a curve
  const parts = [];
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 4.6, 1.2),
    new THREE.Vector3(0, 5.2, 1.85),
    new THREE.Vector3(0, 5.4, 2.5),
  ]);
  const N = 8;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const p = curve.getPoint(t);
    const r = 0.75 - t * 0.15;
    const seg = new THREE.CylinderGeometry(r * 0.9, r, 0.42, 8);
    seg.rotateX(Math.PI / 2);
    // Tilt each segment to follow the curve direction
    const tangent = curve.getTangent(t);
    const pitch = Math.atan2(tangent.z, tangent.y);
    seg.rotateX(pitch - Math.PI / 2);
    seg.translate(p.x, p.y, p.z);
    paint(seg, 0x4c3c2a);
    parts.push(seg);
  }
  return mergeColored(parts);
}

// ── Head (upper + jaw + teeth) ──────────────────────────────

function buildHeadUpper() {
  const parts = [];

  // Massive skull — box-ish with slight taper toward snout
  const skull = new THREE.BoxGeometry(0.95, 0.8, 1.6, 1, 1, 2);
  {
    // Taper the front end by scaling Z-facing vertices
    const pos = skull.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      if (z > 0.3) {
        const taper = 1 - (z - 0.3) / 1.6 * 0.5;
        pos.setX(i, pos.getX(i) * taper);
        pos.setY(i, pos.getY(i) * (0.75 + 0.25 * taper));
      }
    }
    skull.computeVertexNormals();
  }
  skull.translate(0, 5.5, 3.1);
  paint(skull, 0x4c3c2a);
  parts.push(skull);

  // Brow ridge — two small angular bumps above eyes
  for (const s of [-1, 1]) {
    const brow = new THREE.BoxGeometry(0.28, 0.16, 0.32);
    brow.translate(s * 0.36, 5.82, 3.2);
    paint(brow, 0x3a2e1e);
    parts.push(brow);
  }

  // Nostril bumps at snout tip
  for (const s of [-1, 1]) {
    const n = new THREE.SphereGeometry(0.08, 6, 5);
    n.translate(s * 0.1, 5.48, 3.9);
    paint(n, 0x2a1e10);
    parts.push(n);
  }

  // Upper teeth — a row of small cones along the upper jawline
  const teeth = [];
  for (let i = 0; i < 10; i++) {
    const z = 3.4 + i * 0.09;
    const x = (i % 2 === 0 ? -1 : 1) * 0.28;
    const tooth = new THREE.ConeGeometry(0.05, 0.2, 5);
    tooth.rotateX(Math.PI);
    tooth.translate(x, 5.28, z);
    paint(tooth, 0xf0e8d8);
    teeth.push(tooth);
  }
  parts.push(...teeth);

  return mergeColored(parts);
}

function buildJaw() {
  // Lower jaw — hinged at back of skull
  const parts = [];

  const jaw = new THREE.BoxGeometry(0.85, 0.35, 1.45, 1, 1, 2);
  {
    const pos = jaw.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      if (z > 0.3) {
        const taper = 1 - (z - 0.3) / 1.45 * 0.45;
        pos.setX(i, pos.getX(i) * taper);
      }
    }
    jaw.computeVertexNormals();
  }
  jaw.translate(0, 0.15, 0.7);
  paint(jaw, 0x3a2e1e);
  parts.push(jaw);

  // Lower teeth
  for (let i = 0; i < 8; i++) {
    const z = 0.9 + i * 0.09;
    const x = (i % 2 === 0 ? -1 : 1) * 0.22;
    const tooth = new THREE.ConeGeometry(0.045, 0.16, 5);
    tooth.translate(x, 0.33, z);
    paint(tooth, 0xf0e8d8);
    parts.push(tooth);
  }

  return mergeColored(parts);
}

// ── Hind leg ────────────────────────────────────────────────

function buildHindLeg() {
  // Returns Group with hip → thigh → shin → foot
  const group = new THREE.Group();

  // Thigh — massive
  const thigh = new THREE.CylinderGeometry(0.55, 0.42, 1.8, 9);
  thigh.translate(0, -0.9, 0);
  paint(thigh, 0x4c3c2a);
  const thighMesh = new THREE.Mesh(mergeColored([thigh]), MAT);
  thighMesh.castShadow = true;
  group.add(thighMesh);

  const knee = new THREE.Group();
  knee.position.y = -1.8;
  group.add(knee);

  // Shin — angled back slightly
  const shin = new THREE.CylinderGeometry(0.36, 0.28, 1.6, 8);
  shin.translate(0, -0.8, 0);
  paint(shin, 0x4c3c2a);
  const shinMesh = new THREE.Mesh(mergeColored([shin]), MAT);
  shinMesh.castShadow = true;
  knee.add(shinMesh);

  const ankle = new THREE.Group();
  ankle.position.y = -1.6;
  knee.add(ankle);

  // Foot — big, wide, three toes
  const foot = new THREE.BoxGeometry(0.85, 0.35, 1.15, 1, 1, 1);
  foot.translate(0, -0.17, 0.25);
  paint(foot, 0x3a2e1e);
  const footMesh = new THREE.Mesh(mergeColored([foot]), MAT);
  footMesh.castShadow = true;
  ankle.add(footMesh);

  // Toe claws
  for (const dx of [-0.28, 0, 0.28]) {
    const claw = new THREE.ConeGeometry(0.12, 0.35, 5);
    claw.rotateX(Math.PI / 2);
    claw.translate(dx, -0.28, 0.95);
    paint(claw, 0x1a0e05);
    const clawMesh = new THREE.Mesh(mergeColored([claw]), MAT);
    clawMesh.castShadow = true;
    ankle.add(clawMesh);
  }

  group.userData = { knee, ankle };
  return group;
}

// ── Tiny forearm — critical: 2 visible fingers ──────────────

function buildForearm() {
  const group = new THREE.Group();

  // Upper arm — tiny
  const upper = new THREE.CylinderGeometry(0.1, 0.09, 0.35, 6);
  upper.translate(0, -0.175, 0);
  paint(upper, 0x4c3c2a);
  const upperMesh = new THREE.Mesh(mergeColored([upper]), MAT);
  upperMesh.castShadow = true;
  group.add(upperMesh);

  const elbow = new THREE.Group();
  elbow.position.y = -0.35;
  group.add(elbow);

  // Forearm — tiny, bent slightly forward
  const lower = new THREE.CylinderGeometry(0.08, 0.07, 0.3, 6);
  lower.translate(0, -0.15, 0);
  paint(lower, 0x4c3c2a);
  const lowerMesh = new THREE.Mesh(mergeColored([lower]), MAT);
  lowerMesh.castShadow = true;
  elbow.add(lowerMesh);

  // Exactly two fingers
  for (const dx of [-0.06, 0.06]) {
    const finger = new THREE.ConeGeometry(0.035, 0.18, 5);
    finger.rotateX(Math.PI);
    finger.translate(dx, -0.32, 0.02);
    paint(finger, 0x2a1e10);
    const fingerMesh = new THREE.Mesh(mergeColored([finger]), MAT);
    fingerMesh.castShadow = true;
    elbow.add(fingerMesh);
  }

  group.userData = { elbow };
  return group;
}

// ── Tail ────────────────────────────────────────────────────

function buildTail() {
  // Long tapering tail with a slight upward curve near the tip
  const parts = [];
  const N = 10;
  const segLen = 0.65;

  let y = 4.05;
  let z = -1.65;
  const pitch = [];

  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const r = 0.65 * (1 - t * 0.85);
    const seg = new THREE.CylinderGeometry(r, r * 0.9, segLen, 8);
    seg.rotateX(Math.PI / 2);

    // Curl up toward tip
    const curl = t * 0.45;
    seg.rotateX(-curl * 0.6);

    // Also apply global lift
    const localY = y + t * t * 0.9;
    seg.translate(0, localY, z);

    paint(seg, 0x4c3c2a);
    parts.push(seg);

    z -= segLen * 0.92;
    y += t * 0.12;
  }

  return mergeColored(parts);
}

// ── Factory ────────────────────────────────────────────────

export function createDinosaur() {
  const group = new THREE.Group();

  // Static merged meshes
  const torso = new THREE.Mesh(buildTorso(), MAT);
  torso.castShadow = true;
  torso.receiveShadow = true;
  group.add(torso);

  const neck = new THREE.Mesh(buildNeck(), MAT);
  neck.castShadow = true;
  group.add(neck);

  // Head group (upper skull + hinged jaw) — pivots at neck top
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 5.55, 2.75);
  group.add(headGroup);

  const headUpper = new THREE.Mesh(buildHeadUpper(), MAT);
  headUpper.castShadow = true;
  headUpper.position.set(0, -5.55, -2.75); // counter the world-space build offset
  headGroup.add(headUpper);

  // Jaw — pivots at back of skull
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, -0.1, -0.4); // in headGroup-local space (back of skull)
  headGroup.add(jawGroup);

  const jawMesh = new THREE.Mesh(buildJaw(), MAT);
  jawMesh.castShadow = true;
  jawMesh.position.set(0, -0.1, -0.4 - 0.7); // counter the jaw build offset
  jawGroup.add(jawMesh);

  // Tail
  const tail = new THREE.Mesh(buildTail(), MAT);
  tail.castShadow = true;
  group.add(tail);

  // ── Hind legs (bipedal) ────────────────────────────
  const legs = {
    L: buildHindLeg(),
    R: buildHindLeg(),
  };
  legs.L.position.set(-0.95, 4.05, -0.45);
  legs.R.position.set(0.95, 4.05, -0.45);
  group.add(legs.L, legs.R);

  // ── Forearms ───────────────────────────────────────
  const arms = {
    L: buildForearm(),
    R: buildForearm(),
  };
  arms.L.position.set(-0.75, 4.45, 1.5);
  arms.R.position.set(0.75, 4.45, 1.5);
  arms.L.rotation.x = -0.35; // tucked forward
  arms.R.rotation.x = -0.35;
  group.add(arms.L, arms.R);

  // ── State ──────────────────────────────────────────
  const state = {
    walkSpeed: 0,
    walkPhase: 0,
    breathPhase: 0,
    jawOpen: 0,
    jawTarget: 0,
    roarShake: 0,
    bodyLift: 0,
    bodyLiftTarget: 0,
  };

  // ── Update ─────────────────────────────────────────

  function update(dt) {
    // Jaw + body-lift smoothing
    state.jawOpen += (state.jawTarget - state.jawOpen) * Math.min(1, dt * 8);
    state.bodyLift += (state.bodyLiftTarget - state.bodyLift) * Math.min(1, dt * 5);

    // Roar shake — decays
    state.roarShake *= Math.exp(-dt * 4);

    // Breathing — subtle torso scale
    state.breathPhase += dt * 1.2;
    const breath = Math.sin(state.breathPhase) * 0.02;
    torso.scale.set(1 + breath * 0.5, 1 + breath, 1 + breath * 0.5);

    // Walking (bipedal — long stride)
    const ws = state.walkSpeed;
    state.walkPhase += dt * 1.8 * ws;

    const amp = 0.42 * ws;
    const bend = 0.35 * ws;

    // Legs alternate (L then R)
    const legL = Math.sin(state.walkPhase) * amp;
    const legR = Math.sin(state.walkPhase + Math.PI) * amp;
    const kneeL = -Math.max(0, Math.sin(state.walkPhase + Math.PI * 0.4)) * bend;
    const kneeR = -Math.max(0, Math.sin(state.walkPhase + Math.PI * 1.4)) * bend;

    legs.L.rotation.x = legL;
    legs.L.userData.knee.rotation.x = kneeL;
    legs.R.rotation.x = legR;
    legs.R.userData.knee.rotation.x = kneeR;

    // Body bob + counter-rotation
    const bob = Math.abs(Math.sin(state.walkPhase)) * 0.12 * ws;
    torso.position.y = bob;
    neck.position.y = bob;
    tail.position.y = bob;
    headGroup.position.y = 5.55 + bob;

    // Torso pitches forward slightly when walking fast (predator lean)
    torso.rotation.x = -0.04 * ws + Math.sin(state.walkPhase * 2) * 0.02 * ws;

    // Tail sways opposite to legs (counterbalance)
    tail.rotation.y = Math.sin(state.walkPhase) * 0.2 * ws + Math.sin(state.breathPhase) * 0.05;
    tail.rotation.z = Math.sin(state.walkPhase * 2) * 0.05 * ws;

    // ── Roar ─────────────────────────────────────────
    jawGroup.rotation.x = state.jawOpen * 0.75; // opens downward

    // Head lifts back during roar
    headGroup.rotation.x = -state.jawOpen * 0.18;

    // Whole body lifts and pitches back slightly
    group.position.y = (group.userData.baseY ?? 0) + state.bodyLift * 0.15;

    // Roar shake — apply small random offset to head
    if (state.roarShake > 0.001) {
      const s = state.roarShake;
      headGroup.position.x = (Math.random() - 0.5) * s * 0.12;
      headGroup.position.z = 2.75 + (Math.random() - 0.5) * s * 0.12;
    } else {
      headGroup.position.x = 0;
      headGroup.position.z = 2.75;
    }

    // Tiny arms idle wiggle
    arms.L.rotation.x = -0.35 + Math.sin(state.breathPhase * 0.7) * 0.03;
    arms.R.rotation.x = -0.35 + Math.sin(state.breathPhase * 0.7 + 0.4) * 0.03;
  }

  // ── Roar sequence ─────────────────────────────────

  function roar() {
    return new Promise((resolve) => {
      const total = 2.2;
      const timings = [
        { t: 0.0, jaw: 0.0, lift: 0.0 },
        { t: 0.25, jaw: 1.0, lift: 1.0, shake: 1.0 },
        { t: 1.7, jaw: 1.0, lift: 1.0, shake: 0.8 },
        { t: 2.2, jaw: 0.0, lift: 0.0, shake: 0.0 },
      ];

      let elapsed = 0;
      const original = { jaw: state.jawTarget, lift: state.bodyLiftTarget };

      // Use GSAP through a custom object instead of the scene's animator
      // (keeps this model self-contained)
      const proxy = { jaw: state.jawTarget, lift: state.bodyLiftTarget };
      const tl = window.__gsapTimeline ? window.__gsapTimeline() : null;

      // Simpler: use a manual timer per frame — but easier with GSAP.
      // We'll import gsap lazily for the roar only.
      import('gsap').then((mod) => {
        const gsap = mod.default || mod.gsap;
        gsap.timeline({ onComplete: resolve })
          .to(proxy, {
            jaw: 1.0,
            duration: 0.25,
            ease: 'power2.out',
            onUpdate: () => {
              state.jawTarget = proxy.jaw;
              state.bodyLiftTarget = proxy.lift;
            },
          }, 0)
          .to(proxy, {
            lift: 1.0,
            duration: 0.35,
            ease: 'power2.out',
            onUpdate: () => {
              state.jawTarget = proxy.jaw;
              state.bodyLiftTarget = proxy.lift;
            },
          }, 0)
          .call(() => { state.roarShake = 1.0; }, null, 0.25)
          .call(() => { state.roarShake = 0.6; }, null, 1.2)
          .to(proxy, {
            jaw: 0.0,
            lift: 0.0,
            duration: 0.5,
            ease: 'power2.inOut',
            onUpdate: () => {
              state.jawTarget = proxy.jaw;
              state.bodyLiftTarget = proxy.lift;
            },
          }, 1.7)
          .call(() => {
            state.jawTarget = original.jaw;
            state.bodyLiftTarget = original.lift;
          });
      }).catch(() => {
        // Fallback — if gsap import fails, just resolve after the duration
        setTimeout(resolve, total * 1000);
      });
    });
  }

  return {
    group,
    state,
    setWalk(speed) { state.walkSpeed = speed; },
    roar,
    update,
    dispose() {
      group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    },
  };
}