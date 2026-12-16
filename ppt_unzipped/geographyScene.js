/**
 * THE LIVING PLANET — geographyScene.js
 * Scene 2: GEOGRAPHICAL REGIONS
 *
 * Step 1 (initial): off-white background + India map SVG overlay
 *   – 7 locations marked with labels and pointer lines
 * Step 2 (TAP: SHOW_REGION_COMPARISON):
 *   – fade out map
 *   – three tall cinematic vertical dioramas appear side-by-side:
 *       LADAKH  (snow, mountains, snow leopard, ibex, yak)
 *       ODISHA  (wetland, birds, olive ridley turtle)
 *       KERALAM (forest, elephants, Nilgiri tahr, birds)
 *   – separated by two diagonal divider lines
 *   – each diorama has its own ambience
 */

import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import gsap from 'gsap';
import { createIndiaMap } from './indiaMap.js';
import { createBird } from './birdModel.js';
import { AnimationDirector } from './animationDirector.js';
import { delay, damp } from './animationHelpers.js';
import { disposeObject } from './disposeUtils.js';

const BG_COLOR = 0xefeae0;
const CAM_OVERVIEW = { pos: new THREE.Vector3(0, 6, 20), look: new THREE.Vector3(0, 4, 0) };

// Dioreama positions on X
const DIORAMA_X = { ladakh: -6.5, odisha: 0, keralam: 6.5 };

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────

const MAT = new THREE.MeshPhysicalMaterial({
  vertexColors: true,
  flatShading: true,
  roughness: 0.85,
  sheen: 0.2,
  sheenColor: new THREE.Color(0xd8c8a0),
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
  const normalizedParts = [];
  const mixedIndices = parts.some((part) => Boolean(part.index) !== Boolean(parts[0]?.index));
  try {
    for (const part of parts) {
      normalizedParts.push(mixedIndices && part.index ? part.toNonIndexed() : part);
    }

    const merged = BufferGeometryUtils.mergeGeometries(normalizedParts, false);
    if (!merged) {
      throw new Error('Could not merge geography geometries with incompatible attributes.');
    }
    merged.computeVertexNormals();
    return merged;
  } finally {
    for (let i = 0; i < normalizedParts.length; i++) {
      if (normalizedParts[i] !== parts[i]) normalizedParts[i].dispose();
    }
  }
}

// ── Inline region-specific animals (scene-only models) ──────

function createSnowLeopard() {
  // Compact cat — white/grey with spots
  const g = new THREE.Group();
  const body = new THREE.SphereGeometry(0.35, 14, 10);
  body.scale(0.85, 0.85, 1.6);
  body.translate(0, 0.7, 0);
  {
    const pos = body.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const base = new THREE.Color(0xd8d0c0);
    const dark = new THREE.Color(0x2a2820);
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      // Spots — random-ish based on position
      const spot = Math.sin(x * 12 + z * 7) + Math.cos(y * 11 - z * 8);
      tmp.copy(base);
      if (spot > 0.9) tmp.copy(dark);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    body.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  const bodyMesh = new THREE.Mesh(merge([body]), MAT);
  bodyMesh.castShadow = true;
  g.add(bodyMesh);

  // Head
  const head = new THREE.SphereGeometry(0.2, 10, 8);
  head.translate(0, 0.85, 0.55);
  paint(head, 0xd8d0c0);
  g.add(new THREE.Mesh(merge([head]), MAT));

  // Rounded ears
  for (const s of [-1, 1]) {
    const ear = new THREE.SphereGeometry(0.07, 6, 5);
    ear.translate(s * 0.13, 1.0, 0.5);
    paint(ear, 0x3a3228);
    g.add(new THREE.Mesh(merge([ear]), MAT));
  }

  // 4 legs
  for (const cfg of [
    { x: -0.22, z: 0.3 },
    { x:  0.22, z: 0.3 },
    { x: -0.22, z: -0.3 },
    { x:  0.22, z: -0.3 },
  ]) {
    const leg = new THREE.CylinderGeometry(0.07, 0.06, 0.7, 6);
    leg.translate(0, -0.35, 0);
    paint(leg, 0xd0c8b8);
    const legMesh = new THREE.Mesh(merge([leg]), MAT);
    legMesh.position.set(cfg.x, 0.7, cfg.z);
    g.add(legMesh);
  }

  // Long tail
  const tail = new THREE.CylinderGeometry(0.05, 0.04, 0.9, 6);
  tail.translate(0, 0.45, 0);
  tail.rotateX(Math.PI / 2.5);
  tail.translate(0, 0.65, -0.85);
  paint(tail, 0xd0c8b8);
  g.add(new THREE.Mesh(merge([tail]), MAT));

  // Very subtle breathing scale
  let phase = 0;
  function update(dt) {
    phase += dt;
    bodyMesh.scale.y = 1 + Math.sin(phase) * 0.02;
  }

  return { group: g, update, dispose() {
    g.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }};
}

function createIbex() {
  // Goat with prominent curved horns
  const g = new THREE.Group();
  const body = new THREE.SphereGeometry(0.32, 12, 8);
  body.scale(0.85, 0.9, 1.7);
  body.translate(0, 0.75, 0);
  paint(body, 0x8a6a48);
  g.add(new THREE.Mesh(merge([body]), MAT));

  const neck = new THREE.CylinderGeometry(0.12, 0.14, 0.4, 6);
  neck.translate(0, 0.2, 0);
  neck.rotateX(0.3);
  neck.translate(0, 0.95, 0.55);
  paint(neck, 0x8a6a48);
  g.add(new THREE.Mesh(merge([neck]), MAT));

  const head = new THREE.SphereGeometry(0.14, 10, 8);
  head.translate(0, 1.2, 0.75);
  paint(head, 0x9a7a58);
  g.add(new THREE.Mesh(merge([head]), MAT));

  // Curved horns — two big arcs
  for (const s of [-1, 1]) {
    const horn = new THREE.CylinderGeometry(0.04, 0.05, 0.7, 6);
    horn.translate(0, 0.35, 0);
    horn.rotateX(-0.4);
    horn.rotateZ(s * 0.3);
    horn.translate(s * 0.08, 1.35, 0.75);
    paint(horn, 0x4a3a20);
    g.add(new THREE.Mesh(merge([horn]), MAT));
  }

  // 4 legs
  for (const cfg of [
    { x: -0.18, z: 0.25 },
    { x:  0.18, z: 0.25 },
    { x: -0.18, z: -0.25 },
    { x:  0.18, z: -0.25 },
  ]) {
    const leg = new THREE.CylinderGeometry(0.06, 0.05, 0.75, 5);
    leg.translate(0, -0.375, 0);
    paint(leg, 0x5a4a30);
    const legMesh = new THREE.Mesh(merge([leg]), MAT);
    legMesh.position.set(cfg.x, 0.75, cfg.z);
    g.add(legMesh);
  }

  return { group: g, update() {}, dispose() {
    g.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }};
}

function createYak() {
  // Large shaggy bovine
  const g = new THREE.Group();
  const body = new THREE.SphereGeometry(0.55, 14, 10);
  body.scale(1.0, 0.95, 1.5);
  body.translate(0, 1.0, 0);
  paint(body, 0x3a2e20);
  const bodyMesh = new THREE.Mesh(merge([body]), MAT);
  bodyMesh.castShadow = true;
  g.add(bodyMesh);

  // Shaggy fringe — layered skirts
  for (let i = 0; i < 6; i++) {
    const fringe = new THREE.ConeGeometry(0.2, 0.5, 5);
    fringe.rotateX(Math.PI);
    fringe.translate((i - 2.5) * 0.15, 0.65, (Math.random() - 0.5) * 0.5);
    paint(fringe, 0x2a2218);
    g.add(new THREE.Mesh(merge([fringe]), MAT));
  }

  // Head
  const head = new THREE.SphereGeometry(0.25, 10, 8);
  head.translate(0, 1.35, 0.7);
  paint(head, 0x3a2e20);
  const headMesh = new THREE.Mesh(merge([head]), MAT);
  g.add(headMesh);

  // Horns — two curved
  for (const s of [-1, 1]) {
    const horn = new THREE.CylinderGeometry(0.05, 0.06, 0.5, 6);
    horn.translate(0, 0.25, 0);
    horn.rotateZ(s * 1.0);
    horn.translate(s * 0.18, 1.4, 0.7);
    paint(horn, 0xd8c8a8);
    g.add(new THREE.Mesh(merge([horn]), MAT));
  }

  // 4 legs
  for (const cfg of [
    { x: -0.25, z: 0.3 },
    { x:  0.25, z: 0.3 },
    { x: -0.25, z: -0.3 },
    { x:  0.25, z: -0.3 },
  ]) {
    const leg = new THREE.CylinderGeometry(0.1, 0.09, 0.75, 6);
    leg.translate(0, -0.375, 0);
    paint(leg, 0x2a2218);
    const legMesh = new THREE.Mesh(merge([leg]), MAT);
    legMesh.position.set(cfg.x, 0.75, cfg.z);
    g.add(legMesh);
  }

  let phase = 0;
  function update(dt) {
    phase += dt * 1.2;
    headMesh.position.y = Math.sin(phase) * 0.02;
  }

  return { group: g, update, dispose() {
    g.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }};
}

function createTurtle() {
  // Olive ridley — oval shell, 4 flippers, head
  const g = new THREE.Group();
  const shell = new THREE.SphereGeometry(0.28, 12, 8);
  shell.scale(1.0, 0.4, 1.35);
  shell.translate(0, 0.15, 0);
  paint(shell, 0x5a5a40);
  g.add(new THREE.Mesh(merge([shell]), MAT));

  // Head
  const head = new THREE.SphereGeometry(0.1, 8, 6);
  head.translate(0, 0.16, 0.42);
  paint(head, 0x6a6a48);
  g.add(new THREE.Mesh(merge([head]), MAT));

  // 4 flippers
  for (const s of [-1, 1]) {
    for (const f of [-1, 1]) {
      const flip = new THREE.ConeGeometry(0.1, 0.35, 5);
      flip.rotateX(Math.PI / 2);
      flip.translate(s * 0.32, 0.1, f * 0.22);
      paint(flip, 0x5a5a40);
      g.add(new THREE.Mesh(merge([flip]), MAT));
    }
  }

  let phase = 0;
  function update(dt) {
    phase += dt * 1.5;
    // Gentle bob
    g.position.y = (g.userData.baseY ?? 0) + Math.sin(phase) * 0.05;
  }

  return { group: g, update, dispose() {
    g.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }};
}

function createElephant() {
  // Large grey elephant with trunk, big ears, tusks
  const g = new THREE.Group();

  // Massive body
  const body = new THREE.SphereGeometry(0.6, 14, 10);
  body.scale(0.95, 0.9, 1.55);
  body.translate(0, 1.15, 0);
  paint(body, 0x5a5a5a);
  const bodyMesh = new THREE.Mesh(merge([body]), MAT);
  bodyMesh.castShadow = true;
  g.add(bodyMesh);

  // Head
  const head = new THREE.SphereGeometry(0.36, 12, 9);
  head.translate(0, 1.35, 0.85);
  paint(head, 0x5a5a5a);
  g.add(new THREE.Mesh(merge([head]), MAT));

  // Big ears — flat half-discs
  for (const s of [-1, 1]) {
    const ear = new THREE.CircleGeometry(0.42, 8);
    ear.rotateY(s * Math.PI / 2);
    ear.translate(s * 0.42, 1.35, 0.7);
    paint(ear, 0x4a4a4a);
    g.add(new THREE.Mesh(merge([ear]), MAT));
  }

  // Trunk — stack of shrinking cylinders curving down
  const trunkParts = [];
  let ty = 1.35, tz = 1.2;
  for (let i = 0; i < 6; i++) {
    const r = 0.14 - i * 0.02;
    const seg = new THREE.CylinderGeometry(r * 0.9, r, 0.3, 6);
    seg.translate(0, ty - 0.15, tz);
    paint(seg, 0x5a5a5a);
    trunkParts.push(seg);
    ty -= 0.28;
    tz += 0.06;
  }
  g.add(new THREE.Mesh(merge(trunkParts), MAT));

  // Tusks
  for (const s of [-1, 1]) {
    const tusk = new THREE.ConeGeometry(0.04, 0.28, 5);
    tusk.rotateX(Math.PI / 2);
    tusk.translate(s * 0.18, 1.15, 1.1);
    paint(tusk, 0xe8e0c8);
    g.add(new THREE.Mesh(merge([tusk]), MAT));
  }

  // 4 legs
  for (const cfg of [
    { x: -0.35, z: 0.4 },
    { x:  0.35, z: 0.4 },
    { x: -0.35, z: -0.4 },
    { x:  0.35, z: -0.4 },
  ]) {
    const leg = new THREE.CylinderGeometry(0.18, 0.2, 1.0, 7);
    leg.translate(0, -0.5, 0);
    paint(leg, 0x5a5a5a);
    const legMesh = new THREE.Mesh(merge([leg]), MAT);
    legMesh.position.set(cfg.x, 1.0, cfg.z);
    g.add(legMesh);
  }

  // Tail
  const tail = new THREE.CylinderGeometry(0.03, 0.05, 0.7, 5);
  tail.translate(0, 1.0, -1.15);
  tail.rotateX(-0.3);
  paint(tail, 0x4a4a4a);
  g.add(new THREE.Mesh(merge([tail]), MAT));

  let phase = 0;
  function update(dt) {
    phase += dt * 0.8;
    // Slow breathing
    bodyMesh.scale.y = 0.9 + Math.sin(phase) * 0.015;
  }

  return { group: g, update, dispose() {
    g.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }};
}

function createTahr() {
  // Nilgiri tahr — small dark goat with backward-curving horns
  const g = new THREE.Group();

  const body = new THREE.SphereGeometry(0.28, 12, 8);
  body.scale(0.85, 0.9, 1.6);
  body.translate(0, 0.65, 0);
  paint(body, 0x4a3a2a);
  g.add(new THREE.Mesh(merge([body]), MAT));

  const head = new THREE.SphereGeometry(0.14, 10, 7);
  head.translate(0, 1.0, 0.55);
  paint(head, 0x5a4a30);
  g.add(new THREE.Mesh(merge([head]), MAT));

  // Horns — curve backward
  for (const s of [-1, 1]) {
    const horn = new THREE.CylinderGeometry(0.03, 0.04, 0.35, 5);
    horn.translate(0, 0.175, 0);
    horn.rotateX(0.9);
    horn.translate(s * 0.06, 1.1, 0.55);
    paint(horn, 0x1a1408);
    g.add(new THREE.Mesh(merge([horn]), MAT));
  }

  // 4 legs
  for (const cfg of [
    { x: -0.14, z: 0.2 },
    { x:  0.14, z: 0.2 },
    { x: -0.14, z: -0.2 },
    { x:  0.14, z: -0.2 },
  ]) {
    const leg = new THREE.CylinderGeometry(0.05, 0.045, 0.65, 5);
    leg.translate(0, -0.325, 0);
    paint(leg, 0x2a1e10);
    const legMesh = new THREE.Mesh(merge([leg]), MAT);
    legMesh.position.set(cfg.x, 0.65, cfg.z);
    g.add(legMesh);
  }

  return { group: g, update() {}, dispose() {
    g.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }};
}

// ─────────────────────────────────────────────────────────────
// Scene
// ─────────────────────────────────────────────────────────────

export class GeographyScene {
  constructor({ app, renderer, sceneManager, audioManager, controller }) {
    this.app = app;
    this.renderer = renderer;
    this.sceneManager = sceneManager;
    this.audioManager = audioManager;
    this.controller = controller;

    this.anim = new AnimationDirector();

    this.map = null;
    this.dioramas = [];
    this.dividers = [];
    this.lights = [];

    this._cameraPos = CAM_OVERVIEW.pos.clone();
    this._cameraLook = CAM_OVERVIEW.look.clone();
    this._cameraTarget = { pos: CAM_OVERVIEW.pos.clone(), look: CAM_OVERVIEW.look.clone() };

    this._elapsed = 0;
  }

  async enter() {
    const scene = this.renderer.scene;
    const camera = this.renderer.camera;

    scene.background = new THREE.Color(BG_COLOR);
    scene.fog = null;

    // ── Lights ────────────────────────────────────────
    const sun = new THREE.DirectionalLight(0xfff4dd, 1.2);
    sun.position.set(12, 20, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 60;
    sun.shadow.camera.left = -15;
    sun.shadow.camera.right = 15;
    sun.shadow.camera.top = 15;
    sun.shadow.camera.bottom = -15;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.3;
    sun.target.position.set(0, 3, 0);

    const fill = new THREE.DirectionalLight(0xbfd4e6, 0.35);
    fill.position.set(-14, 16, -6);
    fill.target.position.set(0, 3, 0);
    const rim = new THREE.DirectionalLight(0xffd9a0, 0.45);
    rim.position.set(0, 12, -22);
    rim.target.position.set(0, 3, 0);

    const hemi = new THREE.HemisphereLight(0xfff2d8, 0x9a8a6a, 0.6);
    const ambient = new THREE.AmbientLight(0xffffff, 0.3);

    scene.add(sun, sun.target, fill, fill.target, rim, rim.target, hemi, ambient);
    this.lights = [sun, sun.target, fill, fill.target, rim, rim.target, hemi, ambient];

    // ── India map SVG overlay ─────────────────────────
    this.map = createIndiaMap(document.body);
    this.map.show();

    // ── Camera ────────────────────────────────────────
    camera.position.copy(CAM_OVERVIEW.pos);
    camera.lookAt(CAM_OVERVIEW.look);
    camera.fov = 50;
    camera.updateProjectionMatrix();

    this._cameraPos.copy(CAM_OVERVIEW.pos);
    this._cameraLook.copy(CAM_OVERVIEW.look);
    this._cameraTarget.pos.copy(CAM_OVERVIEW.pos);
    this._cameraTarget.look.copy(CAM_OVERVIEW.look);

    this._elapsed = 0;

    // No ambience in map view — keep it clean
  }

  async playStep(stepId) {
    if (stepId === 'SHOW_REGION_COMPARISON') {
      await this._showRegions();
    }
  }

  async _showRegions() {
    // Fade out map
    if (this.map) {
      this.map.hide();
      await delay(600);
      this.map.dispose();
      this.map = null;
    }

    // ── Build 3 dioramas ──────────────────────────────
    this._buildLadakhDiorama();
    this._buildOdishaDiorama();
    this._buildKeralamDiorama();

    // ── Dividers ──────────────────────────────────────
    this._buildDividers();

    // ── Camera to a centred view of the dioramas ──────
    this._moveCamera(
      { pos: new THREE.Vector3(0, 5, 16), look: new THREE.Vector3(0, 4, 0) },
      2.0
    );

    // ── Ambience ──────────────────────────────────────
    // Three layered biome ambiences, panned across the triptych:
    // Ladakh wind on the left, Chilika water centre, Ghats forest right.
    this.audioManager.startAmbience('wind');
    this.audioManager.setAmbiencePan('wind', -0.5);
    this.audioManager.startAmbience('water');
    this.audioManager.setAmbiencePan('water', 0.0);
    this.audioManager.startAmbience('forest');
    this.audioManager.setAmbiencePan('forest', 0.55);
    this.audioManager.setAmbienceLevel('forest', 0.7);

    await delay(1800);
  }

  // ── Diorama builders ─────────────────────────────────

  _buildLadakhDiorama() {
    const x = DIORAMA_X.ladakh;
    const g = new THREE.Group();
    g.position.set(x, 0, 0);
    this.renderer.scene.add(g);

    // Ground — snow white plane
    const ground = new THREE.PlaneGeometry(5.6, 3.6);
    ground.rotateX(-Math.PI / 2);
    ground.translate(0, 0, 0);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0xf2f4f8,
      roughness: 0.95,
      flatShading: false,
    });
    const groundMesh = new THREE.Mesh(ground, groundMat);
    groundMesh.receiveShadow = true;
    g.add(groundMesh);

    // 2 jagged snow mountains
    for (const cfg of [
      { x: -1.2, z: -0.6, h: 2.4, r: 1.2 },
      { x:  1.0, z: -0.8, h: 2.0, r: 1.0 },
    ]) {
      const cone = new THREE.ConeGeometry(cfg.r, cfg.h, 6);
      cone.translate(cfg.x, cfg.h / 2, cfg.z);
      const pos = cone.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) > 0.2) {
          pos.setX(i, pos.getX(i) + (Math.random() - 0.5) * 0.15);
          pos.setZ(i, pos.getZ(i) + (Math.random() - 0.5) * 0.15);
        }
      }
      cone.computeVertexNormals();
      // Paint: snow on top, grey on bottom
      const colors = new Float32Array(pos.count * 3);
      const rock = new THREE.Color(0x8a8074);
      const snow = new THREE.Color(0xf8f8f8);
      const tmp = new THREE.Color();
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const blend = Math.max(0, Math.min(1, (y - cfg.h * 0.3) / (cfg.h * 0.4)));
        tmp.copy(rock).lerp(snow, blend);
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
      }
      cone.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.9,
      });
      const mesh = new THREE.Mesh(cone, mat);
      mesh.castShadow = true;
      g.add(mesh);
    }

    // Animals
    const snowLeopard = createSnowLeopard();
    snowLeopard.group.position.set(-0.8, 0, 0.6);
    snowLeopard.group.rotation.y = Math.PI * 0.3;
    snowLeopard.group.scale.setScalar(0.75);
    g.add(snowLeopard.group);
    this.dioramas.push({ group: g, update: (dt) => snowLeopard.update(dt) });

    const ibex = createIbex();
    ibex.group.position.set(0.6, 0, 0.9);
    ibex.group.rotation.y = -Math.PI * 0.3;
    ibex.group.scale.setScalar(0.75);
    g.add(ibex.group);

    const yak = createYak();
    yak.group.position.set(1.6, 0, -0.3);
    yak.group.rotation.y = Math.PI * 0.15;
    yak.group.scale.setScalar(0.75);
    g.add(yak.group);
    this.dioramas.push({ group: g, update: (dt) => yak.update(dt) });

    // Snow particles — instanced small spheres drifting down
    const count = 200;
    const snowGeo = new THREE.SphereGeometry(0.04, 4, 3);
    const snowMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const snowInst = new THREE.InstancedMesh(snowGeo, snowMat, count);
    snowInst.frustumCulled = false;
    const snowData = [];
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const p = {
        x: (Math.random() - 0.5) * 5.2,
        y: Math.random() * 5,
        z: (Math.random() - 0.5) * 3.2,
        vy: -0.3 - Math.random() * 0.4,
        drift: (Math.random() - 0.5) * 0.2,
      };
      snowData.push(p);
    }
    g.add(snowInst);

    // ── Section label (canvas texture) ────────────────
    this._addRegionLabel(g, 'LADAKH', 0, 4.5, 0);
    // Subtitle
    this._addRegionSubtitle(g, 'Snowy Himalaya', 0, 4.15, 0);

    // Add to update list
    this.dioramas.push({
      group: g,
      update: (dt) => {
        for (let i = 0; i < snowData.length; i++) {
          const p = snowData[i];
          p.y += p.vy * dt;
          p.x += p.drift * dt;
          if (p.y < 0) {
            p.y = 5;
            p.x = (Math.random() - 0.5) * 5.2;
            p.z = (Math.random() - 0.5) * 3.2;
          }
          dummy.position.set(p.x, p.y, p.z);
          dummy.updateMatrix();
          snowInst.setMatrixAt(i, dummy.matrix);
        }
        snowInst.instanceMatrix.needsUpdate = true;
      },
    });
  }

  _buildOdishaDiorama() {
    const x = DIORAMA_X.odisha;
    const g = new THREE.Group();
    g.position.set(x, 0, 0);
    this.renderer.scene.add(g);

    // Wetland ground — muted green
    const ground = new THREE.PlaneGeometry(5.6, 3.6);
    ground.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x6a7a4a,
      roughness: 0.95,
    });
    const groundMesh = new THREE.Mesh(ground, groundMat);
    groundMesh.receiveShadow = true;
    g.add(groundMesh);

    // Water plane — slightly raised, reflective-ish blue
    const water = new THREE.PlaneGeometry(3.5, 2.2, 20, 12);
    water.rotateX(-Math.PI / 2);
    water.translate(0, 0.05, 0.3);
    const waterPos = water.attributes.position;
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x4a7a9a,
      roughness: 0.1,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.15,
      transparent: true,
      opacity: 0.9,
    });
    const waterMesh = new THREE.Mesh(water, waterMat);
    waterMesh.receiveShadow = true;
    g.add(waterMesh);

    // Reeds — a cluster of thin tall cones
    const reedParts = [];
    for (let i = 0; i < 20; i++) {
      const rx = (Math.random() - 0.5) * 4;
      const rz = -0.5 + Math.random() * -0.3;
      const h = 0.8 + Math.random() * 0.5;
      const reed = new THREE.CylinderGeometry(0.03, 0.05, h, 4);
      reed.translate(rx, h / 2, rz);
      paint(reed, 0x5a6a2a);
      reedParts.push(reed);
    }
    const reedMesh = new THREE.Mesh(merge(reedParts), MAT);
    reedMesh.castShadow = true;
    g.add(reedMesh);

    // Birds — 3
    const birds = [];
    for (let i = 0; i < 3; i++) {
      const bird = createBird({
        bodyColor: 0xd8d8d0,
        wingColor: 0x5a5a4a,
        breastColor: 0xe8e8d8,
        size: 0.5,
      });
      bird.group.position.set(
        -1.5 + i * 1.5,
        2.5 + i * 0.4,
        0
      );
      bird.group.rotation.y = Math.PI * 0.1 * i;
      bird.setFlying(true);
      g.add(bird.group);
      birds.push({ bird, phaseOffset: i * 1.5 });
    }

    // Turtle — swimming in water
    const turtle = createTurtle();
    turtle.group.position.set(0.8, 0.25, 0.5);
    turtle.group.scale.setScalar(0.8);
    turtle.group.userData.baseY = 0.25;
    g.add(turtle.group);
    this.dioramas.push({ group: g, update: (dt) => turtle.update(dt) });

    // Subtle water bob + bird flight
    this.dioramas.push({
      group: g,
      update: (dt, e) => {
        for (const b of birds) {
          b.phaseOffset += dt * 0.6;
          b.bird.group.position.y = 2.5 + Math.sin(b.phaseOffset) * 0.3;
          b.bird.update(dt);
        }
        // Gentle vertex ripple — living lagoon surface
        for (let i = 0; i < waterPos.count; i++) {
          const x = waterPos.getX(i);
          const z = waterPos.getZ(i);
          waterPos.setY(i, 0.05 + Math.sin(x * 2.6 + e * 1.5) * 0.02 + Math.cos(z * 3.2 + e * 1.1) * 0.015);
        }
        waterPos.needsUpdate = true;
        water.computeVertexNormals();
      },
    });

    this._addRegionLabel(g, 'ODISHA', 0, 4.5, 0);
    this._addRegionSubtitle(g, 'Chilika Lagoon', 0, 4.15, 0);
  }

  _buildKeralamDiorama() {
    const x = DIORAMA_X.keralam;
    const g = new THREE.Group();
    g.position.set(x, 0, 0);
    this.renderer.scene.add(g);

    // Forest ground — deep green
    const ground = new THREE.PlaneGeometry(5.6, 3.6);
    ground.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x3a5a2a,
      roughness: 0.95,
    });
    const groundMesh = new THREE.Mesh(ground, groundMat);
    groundMesh.receiveShadow = true;
    g.add(groundMesh);

    // 4 tree trunks (distant)
    const trunkParts = [];
    for (const cfg of [
      { x: -2, z: -1, h: 3 },
      { x:  2.2, z: -1.2, h: 3.2 },
      { x: -0.5, z: -1.5, h: 3.8 },
      { x:  1, z: -0.8, h: 2.8 },
    ]) {
      const trunk = new THREE.CylinderGeometry(0.15, 0.25, cfg.h, 6);
      trunk.translate(cfg.x, cfg.h / 2, cfg.z);
      paint(trunk, 0x4a3a20);
      trunkParts.push(trunk);
      // Foliage — 2 blobs at top
      for (let j = 0; j < 2; j++) {
        const blob = new THREE.IcosahedronGeometry(0.7, 1);
        blob.translate(
          cfg.x + (Math.random() - 0.5) * 0.5,
          cfg.h + j * 0.4,
          cfg.z + (Math.random() - 0.5) * 0.3
        );
        paint(blob, 0x2e4a1c);
        trunkParts.push(blob);
      }
    }
    const treeMesh = new THREE.Mesh(merge(trunkParts), MAT);
    treeMesh.castShadow = true;
    g.add(treeMesh);

    // Small water stream
    const water = new THREE.PlaneGeometry(0.8, 3.5);
    water.rotateX(-Math.PI / 2);
    water.translate(1.8, 0.03, 0.5);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x4a8a9a,
      roughness: 0.12,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.2,
      transparent: true,
      opacity: 0.85,
    });
    g.add(new THREE.Mesh(water, waterMat));

    // Elephant
    const elephant = createElephant();
    elephant.group.position.set(-0.8, 0, 0.7);
    elephant.group.rotation.y = Math.PI * 0.2;
    elephant.group.scale.setScalar(0.65);
    g.add(elephant.group);
    this.dioramas.push({ group: g, update: (dt) => elephant.update(dt) });

    // Tahr
    const tahr = createTahr();
    tahr.group.position.set(1.5, 0, 0.4);
    tahr.group.rotation.y = -Math.PI * 0.3;
    tahr.group.scale.setScalar(0.7);
    g.add(tahr.group);

    // Birds
    const birds = [];
    for (let i = 0; i < 2; i++) {
      const bird = createBird({
        bodyColor: 0x4a3a2a,
        wingColor: 0x2a1a0a,
        breastColor: 0xd8a060,
        size: 0.4,
      });
      bird.group.position.set(-1 + i * 1.5, 3.5, -0.5);
      bird.group.rotation.y = i * 1.2;
      bird.setFlying(true);
      g.add(bird.group);
      birds.push({ bird, phaseOffset: i * 2 });
    }

    this.dioramas.push({
      group: g,
      update: (dt) => {
        for (const b of birds) {
          b.phaseOffset += dt * 0.8;
          b.bird.group.position.y = 3.5 + Math.sin(b.phaseOffset) * 0.25;
          b.bird.update(dt);
        }
      },
    });

    this._addRegionLabel(g, 'KERALAM', 0, 4.5, 0);
    this._addRegionSubtitle(g, 'Western Ghats', 0, 4.15, 0);
  }

  _addRegionLabel(group, text, x, y, z) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(0,0,0,0)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#2a241a';
    ctx.font = '600 48px "Inter", system-ui, sans-serif';
    ctx.letterSpacing = '5px';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
    const geo = new THREE.PlaneGeometry(3.5, 0.7);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    group.add(mesh);
  }

  _addRegionSubtitle(group, text, x, y, z) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(0,0,0,0)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#6a5a3a';
    ctx.font = '500 28px "Inter", system-ui, sans-serif';
    ctx.letterSpacing = '2px';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
    const geo = new THREE.PlaneGeometry(2.4, 0.4);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    group.add(mesh);
  }

  _buildDividers() {
    // Two thin tall diagonal divider planes between dioramas
    const dividerMat = new THREE.MeshBasicMaterial({
      color: 0x3a3228,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
    });

    for (const xPos of [-3.25, 3.25]) {
      const geo = new THREE.PlaneGeometry(0.06, 5.5);
      const mesh = new THREE.Mesh(geo, dividerMat);
      mesh.position.set(xPos, 2.5, 0.05);
      mesh.rotation.z = 0.12; // slight diagonal slant
      this.renderer.scene.add(mesh);
      this.dividers.push(mesh);
    }
  }

  // ── Camera ────────────────────────────────────────────

  _moveCamera(target, duration) {
    this._cameraTarget.pos.copy(target.pos);
    this._cameraTarget.look.copy(target.look);
    gsap.to(this._cameraPos, {
      x: target.pos.x, y: target.pos.y, z: target.pos.z,
      duration, ease: 'power3.inOut', overwrite: 'auto',
    });
    gsap.to(this._cameraLook, {
      x: target.look.x, y: target.look.y, z: target.look.z,
      duration, ease: 'power3.inOut', overwrite: 'auto',
    });
  }

  update(dt, t) {
    this._elapsed += dt;
    const camera = this.renderer.camera;
    camera.position.x = damp(camera.position.x, this._cameraPos.x, 5, dt);
    camera.position.y = damp(camera.position.y, this._cameraPos.y, 5, dt);
    camera.position.z = damp(camera.position.z, this._cameraPos.z, 5, dt);
    camera.lookAt(this._cameraLook);
    for (const d of this.dioramas) {
      if (d.update) d.update(dt, this._elapsed);
    }
  }

  async exit() {
    this.anim.killAll();
    this.audioManager.stopAllAmbience();
    if (this.map) {
      this.map.dispose();
      this.map = null;
    }
    const groups = new Set();
    for (const d of this.dioramas) if (d.group) groups.add(d.group);
    for (const g of groups) {
      if (g.parent) g.parent.remove(g);
      disposeObject(g);
    }
    this.dioramas = [];
    for (const d of this.dividers) {
      this.renderer.scene.remove(d);
      disposeObject(d);
    }
    this.dividers = [];
    for (const l of this.lights) {
      this.renderer.scene.remove(l);
      if (l.target && l.target !== l) this.renderer.scene.remove(l.target);
    }
    this.lights = [];
    this.renderer.scene.fog = null;
    this.renderer.scene.background = null;
  }

  dispose() {}
}