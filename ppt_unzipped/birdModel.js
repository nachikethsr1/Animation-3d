/**
 * THE LIVING PLANET — birdModel.js
 * Low-poly bird: body, head, beak, tail fan, two flapping wings, two legs.
 * Faces +Z. Body centred at y≈0.5. Wings flap while flying; legs extend
 * when landed.
 *
 * Returns: { group, update(dt), setFlying(bool), dispose() }
 */

import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

const MAT = new THREE.MeshPhysicalMaterial({
  vertexColors: true,
  flatShading: true,
  roughness: 0.8,
  sheen: 0.35,
  sheenColor: new THREE.Color(0xe8d8b8),
  sheenRoughness: 0.7,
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

export function createBird({
  bodyColor = 0x8a6a3a,
  wingColor = 0x5a4420,
  breastColor = 0xd8a060,
  size = 1,
} = {}) {
  const group = new THREE.Group();
  group.scale.setScalar(size);

  // Body
  const body = new THREE.SphereGeometry(0.22, 12, 8);
  body.scale(0.85, 0.9, 1.4);
  body.translate(0, 0.5, 0);
  {
    const pos = body.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const bc = new THREE.Color(bodyColor);
    const br = new THREE.Color(breastColor);
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const z = pos.getZ(i);
      tmp.copy(bc);
      if (y < 0.45 && z > 0.05) tmp.lerp(br, 0.7);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    body.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  group.add(new THREE.Mesh(merge([body]), MAT));

  // Head
  const head = new THREE.SphereGeometry(0.14, 10, 7);
  head.translate(0, 0.7, 0.28);
  paint(head, bodyColor);
  group.add(new THREE.Mesh(merge([head]), MAT));

  // Beak — small cone pointing forward
  const beak = new THREE.ConeGeometry(0.05, 0.16, 5);
  beak.rotateX(Math.PI / 2);
  beak.translate(0, 0.67, 0.44);
  paint(beak, 0xe0a018);
  group.add(new THREE.Mesh(merge([beak]), MAT));

  // Eyes
  for (const s of [-1, 1]) {
    const eye = new THREE.SphereGeometry(0.022, 6, 5);
    eye.translate(s * 0.08, 0.74, 0.36);
    paint(eye, 0x080604);
    group.add(new THREE.Mesh(merge([eye]), MAT));
  }

  // Tail fan — a flat triangular plane pointing back
  const tailGeo = new THREE.ConeGeometry(0.16, 0.4, 4);
  tailGeo.rotateX(-Math.PI / 2);
  tailGeo.scale(1, 0.3, 1);
  tailGeo.translate(0, 0.48, -0.36);
  paint(tailGeo, wingColor);
  group.add(new THREE.Mesh(merge([tailGeo]), MAT));

  // Wings — pivot from body sides, flap up/down
  const wings = [];
  for (const side of [-1, 1]) {
    const wingPivot = new THREE.Group();
    wingPivot.position.set(side * 0.14, 0.55, 0.05);

    // Wing plane — flat elongated
    const wingGeo = new THREE.PlaneGeometry(0.55, 0.28, 1, 1);
    wingGeo.rotateX(-Math.PI / 2);
    wingGeo.translate(side * 0.28, 0, 0);
    const wingMat = new THREE.MeshStandardMaterial({
      color: wingColor,
      roughness: 0.85,
      side: THREE.DoubleSide,
      flatShading: true,
    });
    const wingMesh = new THREE.Mesh(wingGeo, wingMat);
    wingMesh.castShadow = true;
    wingPivot.add(wingMesh);

    wingPivot.rotation.z = side * 0.2;
    group.add(wingPivot);
    wings.push({ pivot: wingPivot, side });
  }

  // Legs — thin cylinders
  const legs = [];
  for (const s of [-1, 1]) {
    const legGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.22, 4);
    legGeo.translate(0, -0.11, 0);
    paint(legGeo, 0x4a3a20);
    const legMesh = new THREE.Mesh(merge([legGeo]), MAT);
    legMesh.position.set(s * 0.1, 0.42, 0.05);
    group.add(legMesh);
    legs.push({ mesh: legMesh });
  }

  // ── Animation state ────────────────────────────────
  let flying = false;
  let wingPhase = 0;
  let legTuck = 0; // 0 = legs extended, 1 = tucked

  function setFlying(f) { flying = f; }

  function update(dt) {
    // Smoothly tuck legs when flying
    const targetTuck = flying ? 1 : 0;
    legTuck += (targetTuck - legTuck) * Math.min(1, dt * 6);
    for (const l of legs) {
      l.mesh.rotation.x = -legTuck * Math.PI * 0.5;
    }

    // Wing flap only when flying
    if (flying) {
      wingPhase += dt * 16;
      const flap = Math.sin(wingPhase) * 1.0;
      for (const w of wings) {
        w.pivot.rotation.z = w.side * (0.2 + flap * 0.6);
      }
    } else {
      // Landed — fold wings against body
      for (const w of wings) {
        w.pivot.rotation.z = w.side * 0.1;
      }
    }
  }

  return {
    group,
    update,
    setFlying,
    dispose() {
      group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    },
  };
}