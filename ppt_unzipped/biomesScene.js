/**
 * THE LIVING PLANET — biomesScene.js
 * Scene 3: BIOMES AND LIVING BEINGS
 *
 * Step 1 (initial): 3D forest with trees, flowers, bees, birds
 * Step 2 (SHOW_NATURAL_INTERACTIONS): three vertical sections
 *   Section 1 — POLLINATION (bee + flower loop)
 *   Section 2 — SEED DISPERSAL (bird + fruit branch loop)
 *   Section 3 — NUTRIENT RECYCLING (soil cutaway)
 * Step 3 (SHOW_HUMAN_ACTIVITIES): three vertical sections
 *   Section 1 — FARMING
 *   Section 2 — CONSTRUCTION
 *   Section 3 — MINING
 */

import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { gsap } from 'gsap';
import { createBee } from './beeModel.js';
import { createBird } from './birdModel.js';
import { createFarmer, createWorker, createExcavator } from './humanActivityModels.js';
import { AnimationDirector } from './animationDirector.js';
import { getQuality } from './qualityManager.js';
import { getLabelTexture } from './labelFactory.js';
import { delay, damp } from './animationHelpers.js';
import { disposeObject } from './disposeUtils.js';

const BG_COLOR = 0x1a1e14;
const MAT = new THREE.MeshPhysicalMaterial({
  vertexColors: true,
  flatShading: true,
  roughness: 0.85,
  sheen: 0.2,
  sheenColor: new THREE.Color(0x9ab86a),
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
      throw new Error('Could not merge biome geometries with incompatible attributes.');
    }
    merged.computeVertexNormals();
    return merged;
  } finally {
    for (let i = 0; i < normalizedParts.length; i++) {
      if (normalizedParts[i] !== parts[i]) normalizedParts[i].dispose();
    }
  }
}

const SECTION_X = { left: -5.5, center: 0, right: 5.5 };

export class BiomesScene {
  constructor({ app, renderer, sceneManager, audioManager, controller }) {
    this.app = app;
    this.renderer = renderer;
    this.sceneManager = sceneManager;
    this.audioManager = audioManager;
    this.controller = controller;
    this.anim = new AnimationDirector();

    this.forestGroup = null;
    this.sectionGroups = [];
    this.lights = [];
    this.activeSections = null; // 'natural' or 'human'
    this._updaters = [];
    this._elapsed = 0;

    this._cameraPos = new THREE.Vector3(0, 4, 14);
    this._cameraLook = new THREE.Vector3(0, 2.5, 0);
    this._cameraTarget = {
      pos: new THREE.Vector3(0, 4, 14),
      look: new THREE.Vector3(0, 2.5, 0),
    };
  }

  async enter() {
    const scene = this.renderer.scene;
    const camera = this.renderer.camera;
    this.sectionGroups = [];
    this.lights = [];
    this._updaters = [];
    this.activeSections = null;
    this._elapsed = 0;

    scene.background = new THREE.Color(BG_COLOR);
    scene.fog = new THREE.FogExp2(BG_COLOR, 0.03);

    // Lights
    const sun = new THREE.DirectionalLight(0xfff1c8, 1.3);
    sun.position.set(8, 16, 10);
    sun.castShadow = true;
    const SHADOW_SIZE = getQuality().shadowMapSize;
    sun.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 40;
    sun.shadow.camera.left = -12;
    sun.shadow.camera.right = 12;
    sun.shadow.camera.top = 12;
    sun.shadow.camera.bottom = -12;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.3;
    sun.target.position.set(0, 1.5, 0);

    // Cool rim + warm bounce lift the dark stage
    const rim = new THREE.DirectionalLight(0x86b0ff, 0.6);
    rim.position.set(-12, 14, -10);
    rim.target.position.set(0, 2, 0);
    const bounce = new THREE.DirectionalLight(0xff9a5a, 0.22);
    bounce.position.set(6, 3, 12);
    bounce.target.position.set(0, 2, 0);

    const hemi = new THREE.HemisphereLight(0x8fb4d8, 0x3a4a2a, 0.65);
    const ambient = new THREE.AmbientLight(0xffffff, 0.2);

    scene.add(sun, sun.target, rim, rim.target, bounce, bounce.target, hemi, ambient);
    this.lights = [sun, sun.target, rim, rim.target, bounce, bounce.target, hemi, ambient];

    // Forest
    this._buildForest();

    // Camera
    camera.position.copy(this._cameraPos);
    camera.lookAt(this._cameraLook);
    camera.fov = 50;
    camera.updateProjectionMatrix();

    this._elapsed = 0;

    // Ambience
    this.audioManager.startAmbience('forest');
    // Faint buzz — the forest bees are visible, so they must be audible
    this.audioManager.startAmbience('bee');
    this.audioManager.setAmbienceLevel('bee', 0.4);
  }

  _buildForest() {
    const scene = this.renderer.scene;
    const g = new THREE.Group();
    this.forestGroup = g;
    scene.add(g);

    // Ground
    const ground = new THREE.PlaneGeometry(24, 14);
    ground.rotateX(-Math.PI / 2);
    paint(ground, 0x3a5a2a);
    const groundMesh = new THREE.Mesh(merge([ground]), MAT);
    groundMesh.receiveShadow = true;
    g.add(groundMesh);

    // 7 trees scattered
    const treeParts = [];
    for (let i = 0; i < 7; i++) {
      const tx = -6 + i * 2;
      const tz = -2 - (i % 2) * 1.5;
      const th = 3 + (i % 3) * 0.6;
      const trunk = new THREE.CylinderGeometry(0.18, 0.28, th, 6);
      trunk.translate(tx, th / 2, tz);
      paint(trunk, 0x4a3a20);
      treeParts.push(trunk);

      // 2 foliage blobs
      for (let j = 0; j < 2; j++) {
        const blob = new THREE.IcosahedronGeometry(1.0 - j * 0.15, 1);
        blob.translate(tx + (Math.random() - 0.5) * 0.4, th + j * 0.4, tz);
        paint(blob, 0x2e4a1c);
        treeParts.push(blob);
      }
    }
    const treeMesh = new THREE.Mesh(merge(treeParts), MAT);
    treeMesh.castShadow = true;
    g.add(treeMesh);

    // Flowers — 8 small clusters
    const flowerColors = [0xffd54a, 0xff8fb0, 0xa8c8ff, 0xffffff];
    for (let i = 0; i < 8; i++) {
      const fx = -4 + i * 1.1 + (Math.random() - 0.5) * 0.5;
      const fz = 0.5 + (Math.random() - 0.5) * 1.2;
      const fh = 0.7 + Math.random() * 0.3;
      // Stem
      const stem = new THREE.CylinderGeometry(0.03, 0.04, fh, 5);
      stem.translate(fx, fh / 2, fz);
      paint(stem, 0x3a6a2a);
      g.add(new THREE.Mesh(merge([stem]), MAT));

      // Petals
      const petalColor = flowerColors[i % flowerColors.length];
      for (let p = 0; p < 5; p++) {
        const ang = (p / 5) * Math.PI * 2;
        const petal = new THREE.CircleGeometry(0.11, 5);
        petal.rotateX(-Math.PI / 2 + 0.5);
        petal.translate(fx + Math.cos(ang) * 0.09, fh + 0.02, fz + Math.sin(ang) * 0.09);
        paint(petal, petalColor);
        g.add(new THREE.Mesh(merge([petal]), MAT));
      }
      // Centre
      const centre = new THREE.SphereGeometry(0.05, 5, 4);
      centre.translate(fx, fh + 0.05, fz);
      paint(centre, 0xffe070);
      g.add(new THREE.Mesh(merge([centre]), MAT));
    }

    // Bees — 3 hovering around flowers
    const bees = [];
    for (let i = 0; i < 3; i++) {
      const bee = createBee();
      bee.group.position.set(-3 + i * 3, 1.0, 0.7);
      bee.group.userData.baseY = 1.0;
      bee.group.scale.setScalar(1.5);
      g.add(bee.group);
      bees.push({ bee, phase: i * 2, origin: new THREE.Vector3(-3 + i * 3, 1.0, 0.7) });
    }

    // Birds — 2 flying around
    const birds = [];
    for (let i = 0; i < 2; i++) {
      const bird = createBird({
        bodyColor: 0x6a4a2a,
        wingColor: 0x3a2a1a,
        breastColor: 0xd8a060,
        size: 0.6,
      });
      bird.group.position.set(-2 + i * 4, 3.5, -1);
      bird.setFlying(true);
      g.add(bird.group);
      birds.push({ bird, phase: i * 1.5, origin: new THREE.Vector3(-2 + i * 4, 3.5, -1) });
    }

    this._updaters.push({
      update: (dt, elapsed) => {
        for (const b of bees) {
          b.phase += dt * 0.8;
          b.bee.group.position.x = b.origin.x + Math.sin(b.phase * 0.7) * 1.5;
          b.bee.group.position.z = b.origin.z + Math.cos(b.phase * 0.5) * 0.45;
          b.bee.update(dt);
        }
        for (const b of birds) {
          b.phase += dt * 0.6;
          b.bird.group.position.x = b.origin.x + Math.sin(b.phase) * 3;
          b.bird.group.position.z = b.origin.z + Math.cos(b.phase * 0.7) * 1.5;
          b.bird.group.position.y = b.origin.y + Math.sin(b.phase * 2) * 0.3;
          b.bird.update(dt);
        }
      },
    });
  }

  async playStep(stepId) {
    if (stepId === 'SHOW_NATURAL_INTERACTIONS' || stepId === 'SHOW_POLLINATION') {
      await this._showNaturalInteractions();
      this._moveCamera({ pos: new THREE.Vector3(-5.5, 3.8, 8.2), look: new THREE.Vector3(-5.5, 1.5, 0) }, 1.4);
      await delay(1400);
    } else if (stepId === 'SHOW_SEED_DISPERSAL') {
      if (this.activeSections !== 'natural') await this._showNaturalInteractions();
      this._moveCamera({ pos: new THREE.Vector3(0, 4.1, 8.5), look: new THREE.Vector3(0, 1.4, 0) }, 1.3);
      await delay(1300);
    } else if (stepId === 'SHOW_NUTRIENT_RECYCLING') {
      if (this.activeSections !== 'natural') await this._showNaturalInteractions();
      this._moveCamera({ pos: new THREE.Vector3(5.5, 3.5, 8.0), look: new THREE.Vector3(5.5, 1.2, 0) }, 1.3);
      await delay(1300);
    } else if (stepId === 'REVEAL_CONNECTED_ECOSYSTEM') {
      if (this.activeSections !== 'natural') await this._showNaturalInteractions();
      this._moveCamera({ pos: new THREE.Vector3(0, 10.5, 21), look: new THREE.Vector3(0, 1.7, 0) }, 1.8);
      await delay(1800);
    } else if (stepId === 'SHOW_HUMAN_ACTIVITIES') {
      await this._showHumanActivities();
    }
  }

  async _showNaturalInteractions() {
    if (this.activeSections !== 'natural') {
      this.activeSections = 'natural';
      this._buildNaturalSections();
      this.audioManager.startAmbience('bee');
      this.audioManager.setAmbienceLevel('bee', 1);
    }
    this._moveCamera(
      { pos: new THREE.Vector3(-5.5, 3.8, 8.2), look: new THREE.Vector3(-5.5, 1.5, 0) },
      1.4
    );
    await delay(1400);
  }

  _buildNaturalSections() {
    this._buildPollinationSection();
    this._buildSeedDispersalSection();
    this._buildNutrientSection();
  }

  _buildPollinationSection() {
    const x = SECTION_X.left;
    const g = new THREE.Group();
    g.position.set(x, 0, 0);
    this.renderer.scene.add(g);
    this.sectionGroups.push(g);

    // 2 flowers
    const flowerPositions = [
      { x: -1.0, z: 0.5 },
      { x: 1.0, z: 0.5 },
    ];
    const flowers = [];
    for (const pos of flowerPositions) {
      const fh = 1.2;
      const stem = new THREE.CylinderGeometry(0.04, 0.05, fh, 5);
      stem.translate(pos.x, fh / 2, pos.z);
      paint(stem, 0x3a6a2a);
      g.add(new THREE.Mesh(merge([stem]), MAT));

      for (let p = 0; p < 6; p++) {
        const ang = (p / 6) * Math.PI * 2;
        const petal = new THREE.CircleGeometry(0.16, 5);
        petal.rotateX(-Math.PI / 2 + 0.5);
        petal.translate(pos.x + Math.cos(ang) * 0.13, fh + 0.02, pos.z + Math.sin(ang) * 0.13);
        paint(petal, 0xffd54a);
        g.add(new THREE.Mesh(merge([petal]), MAT));
      }
      const centre = new THREE.SphereGeometry(0.06, 5, 4);
      centre.translate(pos.x, fh + 0.05, pos.z);
      paint(centre, 0xff8a3a);
      g.add(new THREE.Mesh(merge([centre]), MAT));

      flowers.push({ x: pos.x, y: fh, z: pos.z });
    }

    // Bee
    const bee = createBee();
    bee.group.position.set(-1.0, 1.5, 0.5);
    bee.group.userData.baseY = 1.5;
    bee.group.scale.setScalar(2.0);
    g.add(bee.group);

    // Animation loop: bee flies to flower 1, hovers, flies to flower 2, repeat
    let phase = 0; // 0..1 in flower 1 approach, 1..2 at flower 1, 2..3 to flower 2, 3..4 at flower 2
    this._updaters.push({
      update: (dt) => {
        phase = (phase + dt * 0.35) % 4;

        const f1 = flowers[0];
        const f2 = flowers[1];
        let target;
        let hovering;

        if (phase < 0.7) {
          // Approach f1
          const k = phase / 0.7;
          target = {
            x: f1.x - (1 - k) * 0.8,
            y: 1.5 + Math.sin(k * Math.PI) * 0.5,
            z: f1.z,
          };
          hovering = false;
        } else if (phase < 1.3) {
          // At f1 — hover & dip
          const k = (phase - 0.7) / 0.6;
          target = {
            x: f1.x,
            y: f1.y + 0.15 + Math.sin(k * Math.PI) * 0.05,
            z: f1.z,
          };
          hovering = true;
        } else if (phase < 2.7) {
          // f1 → f2
          const k = (phase - 1.3) / 1.4;
          target = {
            x: f1.x + (f2.x - f1.x) * k,
            y: 1.5 + Math.sin(k * Math.PI) * 0.5,
            z: f1.z,
          };
          hovering = false;
        } else {
          // At f2
          const k = (phase - 2.7) / 1.3;
          target = {
            x: f2.x,
            y: f2.y + 0.15 + Math.sin(k * Math.PI) * 0.05,
            z: f2.z,
          };
          hovering = true;
        }

        bee.setHovering(hovering);
        // Spatial cue: the buzz follows the bee across the stereo field
        {
          const worldX = SECTION_X.left + bee.group.position.x;
          this.audioManager.setAmbiencePan('bee', Math.max(-1, Math.min(1, worldX / 7)));
          this.audioManager.setAmbienceLevel('bee', hovering ? 1 : 0.7);
        }
        bee.group.position.x += (target.x - bee.group.position.x) * Math.min(1, dt * 4);
        bee.group.userData.baseY += (target.y - bee.group.userData.baseY) * Math.min(1, dt * 4);
        if (!hovering) {
          bee.group.position.y += (target.y - bee.group.position.y) * Math.min(1, dt * 4);
        }
        bee.group.position.z += (target.z - bee.group.position.z) * Math.min(1, dt * 4);
        bee.update(dt);
      },
    });

    this._addSectionLabel(g, 'POLLINATION', 0, 3.2, 0);
    this._addSectionSubtitle(g, 'Bees carry pollen', 0, 2.85, 0);
  }

  _buildSeedDispersalSection() {
    const x = SECTION_X.center;
    const g = new THREE.Group();
    g.position.set(x, 0, 0);
    this.renderer.scene.add(g);
    this.sectionGroups.push(g);

    // Fruit branch — vertical stem with leaves + red fruits
    const branchStem = new THREE.CylinderGeometry(0.1, 0.14, 2.5, 6);
    branchStem.translate(-1.2, 1.25, 0);
    paint(branchStem, 0x4a3a20);
    g.add(new THREE.Mesh(merge([branchStem]), MAT));

    // Leaves
    for (let i = 0; i < 5; i++) {
      const leaf = new THREE.ConeGeometry(0.15, 0.4, 4);
      leaf.rotateZ(Math.PI / 2);
      leaf.translate(-0.8 + Math.random() * 0.6, 1.5 + i * 0.25, 0);
      paint(leaf, 0x2e4a1c);
      g.add(new THREE.Mesh(merge([leaf]), MAT));
    }

    // Fruits — 4 red spheres
    const fruits = [];
    for (let i = 0; i < 4; i++) {
      const fruit = new THREE.SphereGeometry(0.1, 8, 6);
      const fy = 1.4 + i * 0.28;
      fruit.translate(-1.05, fy, 0.05);
      paint(fruit, 0xd83a2a);
      const mesh = new THREE.Mesh(merge([fruit]), MAT);
      g.add(mesh);
      fruits.push({ mesh, y: fy, x: -1.05, visible: true });
    }

    // Bird
    const bird = createBird({
      bodyColor: 0x5a3a2a,
      wingColor: 0x2a1a0a,
      breastColor: 0xd8a060,
      size: 0.85,
    });
    bird.group.position.set(-1.05, 2.4, 0.6);
    bird.group.rotation.y = Math.PI * 0.9;
    g.add(bird.group);

    // Seed landing spot — a small patch of soil on the right
    const soil = new THREE.CircleGeometry(0.25, 8);
    soil.rotateX(-Math.PI / 2);
    soil.translate(1.4, 0.02, 0.3);
    paint(soil, 0x6a4a2a);
    g.add(new THREE.Mesh(merge([soil]), MAT));

    const seed = new THREE.SphereGeometry(0.05, 6, 5);
    seed.translate(1.4, 0.15, 0.3);
    paint(seed, 0x8a6a3a);
    const seedMesh = new THREE.Mesh(merge([seed]), MAT);
    seedMesh.visible = false;
    g.add(seedMesh);

    // Animation loop
    let phase = 0;
    let fruitIndex = 0;

    this._updaters.push({
      update: (dt) => {
        phase += dt * 0.3;

        const p = phase % 1; // 0..1 per cycle
        const cycle = Math.floor(phase) % 3;

        if (cycle === 0) {
          // Bird pecks at fruit
          bird.setFlying(false);
          bird.group.position.x = -1.05;
          bird.group.position.y = 2.35;
          bird.group.position.z = 0.55;
          bird.group.rotation.y = Math.PI * 0.9;
          // Peck bob
          bird.group.rotation.x = Math.sin(p * Math.PI * 4) * 0.25;

          // At p > 0.6, remove fruit
          if (p > 0.6 && fruits[fruitIndex] && fruits[fruitIndex].visible) {
            fruits[fruitIndex].visible = false;
            fruits[fruitIndex].mesh.visible = false;
          }
        } else if (cycle === 1) {
          // Bird flies to soil
          bird.setFlying(true);
          const k = p;
          bird.group.position.x = -1.05 + (1.4 - -1.05) * k;
          bird.group.position.y = 2.35 + Math.sin(k * Math.PI) * 1.2;
          bird.group.position.z = 0.55 + (0.3 - 0.55) * k;
          bird.group.rotation.x = 0;
          bird.group.rotation.y = Math.PI * 0.9 + k * Math.PI * 0.4;
        } else {
          // Bird on soil, drops seed
          bird.setFlying(false);
          bird.group.position.x = 1.4;
          bird.group.position.y = 2.0;
          bird.group.position.z = 0.35;
          bird.group.rotation.y = -Math.PI * 0.5;
          bird.group.rotation.x = Math.sin(p * Math.PI * 4) * 0.2;

          if (p > 0.4) {
            seedMesh.visible = true;
            seedMesh.position.y = 0.15;
          }
        }

        bird.update(dt);
      },
    });

    this._addSectionLabel(g, 'SEED DISPERSAL', 0, 3.2, 0);
    this._addSectionSubtitle(g, 'Birds carry seeds away', 0, 2.85, 0);
  }

  _buildNutrientSection() {
    const x = SECTION_X.right;
    const g = new THREE.Group();
    g.position.set(x, 0, 0);
    this.renderer.scene.add(g);
    this.sectionGroups.push(g);

    // Soil cutaway block
    // Topsoil layer
    const topsoil = new THREE.BoxGeometry(4.0, 0.4, 3.0);
    topsoil.translate(0, 1.4, 0);
    paint(topsoil, 0x5a3a1a);
    g.add(new THREE.Mesh(merge([topsoil]), MAT));

    // Subsoil — lighter brown
    const subsoil = new THREE.BoxGeometry(4.0, 0.9, 3.0);
    subsoil.translate(0, 0.75, 0);
    paint(subsoil, 0x6a4a2a);
    g.add(new THREE.Mesh(merge([subsoil]), MAT));

    // Bedrock — dark grey
    const bedrock = new THREE.BoxGeometry(4.0, 0.6, 3.0);
    bedrock.translate(0, 0.0, 0);
    paint(bedrock, 0x4a4a48);
    g.add(new THREE.Mesh(merge([bedrock]), MAT));

    // Fallen leaves on top
    const leaves = [];
    for (let i = 0; i < 6; i++) {
      const leaf = new THREE.CircleGeometry(0.18, 5);
      leaf.rotateX(-Math.PI / 2);
      leaf.translate(-1.5 + i * 0.5, 1.65, (Math.random() - 0.5) * 1.5);
      paint(leaf, 0x8a6a2a);
      const mesh = new THREE.Mesh(merge([leaf]), MAT);
      g.add(mesh);
      leaves.push(mesh);
    }

    // Roots — vertical cylinders from surface down
    for (const rx of [-1.0, 0.5]) {
      for (const depth of [0, 1]) {
        const root = new THREE.CylinderGeometry(0.04, 0.02, 1.4, 5);
        root.translate(rx + depth * 0.1, 0.9, 0.5);
        paint(root, 0x3a2a1a);
        g.add(new THREE.Mesh(merge([root]), MAT));
      }
    }

    // Microorganisms — small spheres
    const microPositions = [];
    for (let i = 0; i < 15; i++) {
      microPositions.push({
        x: (Math.random() - 0.5) * 3.2,
        y: 0.3 + Math.random() * 1.1,
        z: (Math.random() - 0.5) * 2,
        phase: Math.random() * 6,
      });
    }
    const microMeshes = [];
    for (const p of microPositions) {
      const m = new THREE.SphereGeometry(0.04, 5, 4);
      m.translate(p.x, p.y, p.z);
      paint(m, 0x9aca4a);
      const mesh = new THREE.Mesh(merge([m]), MAT);
      g.add(mesh);
      microMeshes.push({ mesh, phase: p.phase, baseY: p.y });
    }

    // Fungi — mushroom shapes
    for (const fx of [-1.3, 0.3, 1.3]) {
      const stem = new THREE.CylinderGeometry(0.03, 0.04, 0.25, 5);
      stem.translate(fx, 1.5, 0.4);
      paint(stem, 0xe8e0c8);
      g.add(new THREE.Mesh(merge([stem]), MAT));

      const cap = new THREE.SphereGeometry(0.1, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2);
      cap.translate(fx, 1.65, 0.4);
      paint(cap, 0xc04a2a);
      g.add(new THREE.Mesh(merge([cap]), MAT));
    }

    // Nutrient particles — small glowing spheres
    const nutrientCount = Math.max(1, Math.round(20 * getQuality().particleScale));
    const nutrientGeo = new THREE.SphereGeometry(0.04, 5, 4);
    const nutrientMat = new THREE.MeshBasicMaterial({
      color: 0xf0ff5a,
      transparent: true,
      opacity: 0.85,
    });
    const nutrientInst = new THREE.InstancedMesh(nutrientGeo, nutrientMat, nutrientCount);
    // Nutrients stay inside the soil cutaway — static bounds allow culling
    nutrientInst.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.6);
    nutrientInst.frustumCulled = true;
    const nutrientData = [];
    const dummy = new THREE.Object3D();
    for (let i = 0; i < nutrientCount; i++) {
      nutrientData.push({
        x: (Math.random() - 0.5) * 3,
        y: 1.4 + Math.random() * 0.3,
        z: (Math.random() - 0.5) * 1.5,
        vy: -0.15 - Math.random() * 0.1,
        targetX: Math.random() > 0.5 ? -1.0 : 0.5,
      });
    }
    g.add(nutrientInst);

    // Animation
    this._updaters.push({
      update: (dt, elapsed) => {
        // Leaves shrink over time (decomposition)
        for (let i = 0; i < leaves.length; i++) {
          const cycle = (elapsed * 0.15 + i * 0.15) % 1;
          const scale = cycle < 0.7 ? 1 - cycle * 0.5 : 0.65 + (1 - cycle) * 0.2;
          leaves[i].scale.setScalar(Math.max(0.2, scale));
        }

        // Microorganisms bounce slightly
        for (const m of microMeshes) {
          m.phase += dt * 1.5;
          m.mesh.position.y = m.baseY + Math.sin(m.phase) * 0.03;
        }

        // Nutrient particles flow down toward roots
        for (let i = 0; i < nutrientData.length; i++) {
          const n = nutrientData[i];
          n.y += n.vy * dt;
          n.x += (n.targetX - n.x) * dt * 0.5;
          if (n.y < 0.2) {
            n.y = 1.5;
            n.x = (Math.random() - 0.5) * 3;
            n.z = (Math.random() - 0.5) * 1.5;
          }
          dummy.position.set(n.x, n.y, n.z);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          nutrientInst.setMatrixAt(i, dummy.matrix);
        }
        nutrientInst.instanceMatrix.needsUpdate = true;
      },
    });

    this._addSectionLabel(g, 'NUTRIENT RECYCLING', 0, 2.4, 0);
    this._addSectionSubtitle(g, 'Decomposers return nutrients to soil', 0, 2.05, 0);
  }

  // ── Human activity sections ──────────────────────────

  async _showHumanActivities() {
    for (const g of this.sectionGroups) {
      gsap.to(g.position, { y: -10, duration: 0.7, ease: 'power2.in' });
    }
    await delay(800);
    for (const g of this.sectionGroups) {
      this.renderer.scene.remove(g);
      disposeObject(g);
    }
    this.sectionGroups = [];
    this._updaters = [];
    this._clearDividers();
    // Nature sounds hand over to the human world — buzz fades out
    this.audioManager.stopAmbience('bee');
    this.activeSections = 'human';
    this._buildHumanSections();
    await delay(1500);
  }

  _buildHumanSections() {
    this._buildFarmingSection();
    this._buildConstructionSection();
    this._buildMiningSection();
  }

  _buildFarmingSection() {
    const x = SECTION_X.left;
    const g = new THREE.Group();
    g.position.set(x, 0, 0);
    this.renderer.scene.add(g);
    this.sectionGroups.push(g);

    // Field ground — brown
    const ground = new THREE.PlaneGeometry(4.2, 3.5);
    ground.rotateX(-Math.PI / 2);
    paint(ground, 0x6a4a2a);
    g.add(new THREE.Mesh(merge([ground]), MAT));

    // Crop rows — 5 rows of small green cones
    const cropParts = [];
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 8; col++) {
        const cx = -1.5 + col * 0.4;
        const cz = -1.2 + row * 0.5;
        const crop = new THREE.ConeGeometry(0.08, 0.35, 4);
        crop.translate(cx, 0.18, cz);
        paint(crop, 0x4a8a2a);
        cropParts.push(crop);
      }
    }
    const cropMesh = new THREE.Mesh(merge(cropParts), MAT);
    cropMesh.castShadow = true;
    g.add(cropMesh);

    // Farmer
    const farmer = createFarmer();
    farmer.group.position.set(-0.5, 0, 0.8);
    farmer.group.scale.setScalar(1.1);
    g.add(farmer.group);

    this._updaters.push({
      update: (dt) => {
        farmer.update(dt);
        // Crops sway gently
        cropMesh.rotation.z = Math.sin(this._elapsed * 2.0) * 0.01;
      },
    });

    this._addSectionLabel(g, 'FARMING', 0, 3.2, 0);
    this._addSectionSubtitle(g, 'Land cultivated for crops', 0, 2.85, 0);
  }

  _buildConstructionSection() {
    const x = SECTION_X.center;
    const g = new THREE.Group();
    g.position.set(x, 0, 0);
    this.renderer.scene.add(g);
    this.sectionGroups.push(g);

    // Ground — grey/brown
    const ground = new THREE.PlaneGeometry(4.2, 3.5);
    ground.rotateX(-Math.PI / 2);
    paint(ground, 0x7a6a5a);
    g.add(new THREE.Mesh(merge([ground]), MAT));

    // Wall under construction — brick rows
    const wallParts = [];
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const brick = new THREE.BoxGeometry(0.4, 0.18, 0.2);
        const bx = 0.8 + col * 0.45 + (row % 2) * 0.2;
        const by = 0.1 + row * 0.2;
        brick.translate(bx, by, -0.5);
        paint(brick, 0xb85a3a);
        wallParts.push(brick);
      }
    }
    const wallMesh = new THREE.Mesh(merge(wallParts), MAT);
    wallMesh.castShadow = true;
    g.add(wallMesh);

    // Pile of bricks on ground
    for (let i = 0; i < 6; i++) {
      const brick = new THREE.BoxGeometry(0.35, 0.15, 0.2);
      brick.translate(-1.2 + (i % 3) * 0.4, 0.1 + Math.floor(i / 3) * 0.16, 0.8);
      paint(brick, 0xb85a3a);
      g.add(new THREE.Mesh(merge([brick]), MAT));
    }

    // Worker
    const worker = createWorker();
    worker.group.position.set(0, 0, 0.5);
    worker.group.scale.setScalar(1.1);
    worker.group.rotation.y = Math.PI * 0.9;
    g.add(worker.group);

    this._updaters.push({
      update: (dt) => worker.update(dt),
    });

    this._addSectionLabel(g, 'CONSTRUCTION', 0, 3.2, 0);
    this._addSectionSubtitle(g, 'Settlements replace natural land', 0, 2.85, 0);
  }

  _buildMiningSection() {
    const x = SECTION_X.right;
    const g = new THREE.Group();
    g.position.set(x, 0, 0);
    this.renderer.scene.add(g);
    this.sectionGroups.push(g);

    // Excavated ground — grey/brown with pit
    const ground = new THREE.PlaneGeometry(4.2, 3.5);
    ground.rotateX(-Math.PI / 2);
    paint(ground, 0x6a5a48);
    g.add(new THREE.Mesh(merge([ground]), MAT));

    // Soil layers — visible cutaway on front
    for (let i = 0; i < 3; i++) {
      const layer = new THREE.BoxGeometry(4.0, 0.25, 0.1);
      layer.translate(0, 0.15 + i * 0.25, 1.75);
      paint(layer, [0x5a3a1a, 0x7a5a3a, 0x9a8a6a][i]);
      g.add(new THREE.Mesh(merge([layer]), MAT));
    }

    // Rocks scattered
    for (let i = 0; i < 6; i++) {
      const rock = new THREE.IcosahedronGeometry(0.18, 0);
      const rx = -1.8 + i * 0.6;
      rock.translate(rx, 0.15, -0.5 + (Math.random() - 0.5));
      paint(rock, 0x8a8078);
      g.add(new THREE.Mesh(merge([rock]), MAT));
    }

    // Excavator
    const excavator = createExcavator();
    excavator.group.position.set(-0.5, 0, 0.3);
    excavator.group.scale.setScalar(0.9);
    excavator.group.rotation.y = Math.PI * 0.15;
    g.add(excavator.group);

    this._updaters.push({
      update: (dt) => excavator.update(dt),
    });

    this._addSectionLabel(g, 'MINING', 0, 3.2, 0);
    this._addSectionSubtitle(g, 'Machinery alters the landscape', 0, 2.85, 0);
  }

  _clearDividers() {
    if (!this._dividers) return;
    for (const d of this._dividers) {
      this.renderer.scene.remove(d);
      disposeObject(d);
    }
    this._dividers = [];
  }

  _buildSectionDividers() {
    this._clearDividers();
    const mat = new THREE.MeshBasicMaterial({
      color: 0x3a3228,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
    });
    for (const xPos of [-2.5, 2.5]) {
      const geo = new THREE.PlaneGeometry(0.06, 5);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(xPos, 2.4, 0.05);
      mesh.rotation.z = 0.12;
      this.renderer.scene.add(mesh);
      if (!this._dividers) this._dividers = [];
      this._dividers.push(mesh);
    }
  }

  // ── Label helpers ────────────────────────────────────

  _addSectionLabel(group, text, x, y, z) {
    const tex = getLabelTexture(text, {
      font: '600 40px "Inter", system-ui, sans-serif',
      color: '#faf5e8',
      letterSpacing: '4px',
    });
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
    const geo = new THREE.PlaneGeometry(3.5, 0.65);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    group.add(mesh);
  }

  _addSectionSubtitle(group, text, x, y, z) {
    const tex = getLabelTexture(text, {
      height: 64,
      font: '500 26px "Inter", system-ui, sans-serif',
      color: '#d8cfb8',
      letterSpacing: '2px',
    });
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
    const geo = new THREE.PlaneGeometry(3.0, 0.5);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    group.add(mesh);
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
    for (const u of this._updaters) {
      if (u.update) u.update(dt, this._elapsed);
    }
  }

  async exit() {
    this.anim.killAll();
    this.audioManager.stopAllAmbience();
    for (const g of this.sectionGroups) {
      this.renderer.scene.remove(g);
      disposeObject(g);
    }
    this.sectionGroups = [];
    this._clearDividers();
    if (this.forestGroup) {
      this.renderer.scene.remove(this.forestGroup);
      disposeObject(this.forestGroup);
      this.forestGroup = null;
    }
    for (const l of this.lights) {
      this.renderer.scene.remove(l);
      if (l.target && l.target !== l) this.renderer.scene.remove(l.target);
    }
    this.lights = [];
    this._updaters = [];
    this.renderer.scene.fog = null;
    this.renderer.scene.background = null;
  }

  dispose() {}
}